import 'dart:async';

import 'package:dio/dio.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../core/errors/app_exception.dart';
import '../core/network/api_client.dart';
import '../core/network/api_endpoints.dart';
import '../core/network/socket_client.dart';
import '../core/network/token_storage.dart';
import '../core/utils/logger.dart';
import '../models/user_model.dart';

/// Wraps Firebase Auth + Google Sign-In and exchanges the Firebase identity
/// for a backend JWT via `POST /api/users/auth/register`.
class AuthService {
  AuthService._();
  static final AuthService instance = AuthService._();

  /// [AppException.code] when email/password sign-in succeeded but email is not verified.
  static const String emailNotVerifiedCode = 'email-not-verified';

  /// Web OAuth client (client_type 3 in `google-services.json`). Required on
  /// Android so [GoogleSignInAuthentication.idToken] is issued for Firebase.
  static const String _googleWebClientId =
      '320932095470-0socrbsgs2q738m7j82g8vn8lfnaep6b.apps.googleusercontent.com';

  final FirebaseAuth _auth = FirebaseAuth.instance;
  final GoogleSignIn _googleSignIn = GoogleSignIn(
    scopes: const ['email', 'profile'],
    serverClientId: _googleWebClientId,
  );

  User? get currentUser => _auth.currentUser;
  Stream<User?> get authStateChanges => _auth.authStateChanges();

  /// Most recent profile returned by the JWT exchange. Used by [AuthController]
  /// to seed `profile.value` without an extra round trip.
  UserModel? lastBackendProfile;

  /// Serializes exchanges so `authStateChanges` and [signInWithGoogle] cannot
  /// POST `/auth/register` concurrently for the same sign-in.
  Future<void>? _exchangeMutex;

  Future<UserCredential> signInWithEmail({
    required String email,
    required String password,
  }) async {
    try {
      final credential = await _auth.signInWithEmailAndPassword(
        email: email.trim(),
        password: password,
      );
      await _exchangeFirebaseUidForBackendJwt(credential.user);
      return credential;
    } on RegisterIncompleteException {
      rethrow;
    } on FirebaseAuthException catch (e) {
      throw _mapFirebaseError(e);
    } catch (e) {
      throw AppException('Sign-in failed: $e', code: 'auth');
    }
  }

  Future<UserCredential> signUpWithEmail({
    required String email,
    required String password,
    required String fullName,
  }) async {
    try {
      final credential = await _auth.createUserWithEmailAndPassword(
        email: email.trim(),
        password: password,
      );
      if (fullName.isNotEmpty) {
        await credential.user?.updateDisplayName(fullName);
      }
      return credential;
    } on FirebaseAuthException catch (e) {
      throw _mapFirebaseError(e);
    } catch (e) {
      throw AppException('Sign-up failed: $e', code: 'auth');
    }
  }

  Future<UserCredential?> signInWithGoogle() async {
    try {
      final googleUser = await _googleSignIn.signIn();
      if (googleUser == null) return null; // user cancelled
      final googleAuth = await googleUser.authentication;
      final credential = GoogleAuthProvider.credential(
        accessToken: googleAuth.accessToken,
        idToken: googleAuth.idToken,
      );
      final result = await _auth.signInWithCredential(credential);
      await _exchangeFirebaseUidForBackendJwt(result.user);
      return result;
    } on RegisterIncompleteException {
      rethrow;
    } on FirebaseAuthException catch (e) {
      throw _mapFirebaseError(e);
    } catch (e) {
      throw AppException(
        'Google sign-in failed ($e). In Firebase Console: enable the Google '
        'provider under Authentication → Sign-in method, add this build’s '
        'SHA-1 under Project settings → Your apps → Android, then download '
        'an updated google-services.json.',
        code: 'google',
        cause: e,
      );
    }
  }

  Future<void> sendPasswordReset(String email) async {
    try {
      await _auth.sendPasswordResetEmail(email: email.trim());
    } on FirebaseAuthException catch (e) {
      throw _mapFirebaseError(e);
    }
  }

  Future<void> changePassword(String currentPassword, String newPassword) async {
    final user = _auth.currentUser;
    if (user == null || user.email == null) {
      throw AppException.unauthorized('You must be logged in.');
    }
    try {
      final cred = EmailAuthProvider.credential(
        email: user.email!,
        password: currentPassword,
      );
      await user.reauthenticateWithCredential(cred);
      await user.updatePassword(newPassword);
    } on FirebaseAuthException catch (e) {
      throw _mapFirebaseError(e);
    }
  }

  Future<void> signOut() async {
    try {
      await _googleSignIn.signOut();
    } catch (_) {/* ignore */}
    await _auth.signOut();
    await TokenStorage.instance.clear();
    SocketClient.instance.disconnect();
    lastBackendProfile = null;
  }

  /// Exchanges the Firebase identity for a backend JWT by upserting the user
  /// at `POST /api/users/auth/register`. Persists the JWT, opens the Socket.IO
  /// connection and returns the parsed [UserModel].
  Future<UserModel?> _exchangeFirebaseUidForBackendJwt(
    User? user, {
    String? fullNameOverride,
  }) async {
    if (user == null) return null;
    final previous = _exchangeMutex;
    late final Completer<void> gate;
    _exchangeMutex = (gate = Completer<void>()).future;
    if (previous != null) {
      try {
        await previous;
      } catch (_) {/* chained waiter; prior attempt already finished */}
    }
    try {
      return await _exchangeFirebaseUidForBackendJwtBody(
        user,
        fullNameOverride: fullNameOverride,
      );
    } finally {
      gate.complete();
    }
  }

  Future<UserModel?> _exchangeFirebaseUidForBackendJwtBody(
    User user, {
    String? fullNameOverride,
  }) async {
    String first = '';
    String last = '';
    final source = (fullNameOverride?.trim().isNotEmpty == true)
        ? fullNameOverride!.trim()
        : (user.displayName ?? '').trim();
    if (source.isNotEmpty) {
      final parts = source.split(RegExp(r'\s+'));
      first = parts.first;
      last = parts.length > 1 ? parts.sublist(1).join(' ') : '';
    }
    // Backend requires non-empty firstName and lastName.
    if (first.isEmpty) {
      final email = user.email?.trim();
      first = (email != null && email.contains('@'))
          ? email.split('@').first
          : 'User';
    }
    if (last.isEmpty) last = '-';
    final body = <String, dynamic>{
      'firebaseUid': user.uid,
      'email': user.email ?? '',
      'firstName': first,
      'lastName': last,
      if (user.phoneNumber != null) 'phone': user.phoneNumber,
      if (user.photoURL != null) 'profilePicture': user.photoURL,
    };
    try {
      final res = await ApiClient.instance.dio.post(
        ApiEndpoints.userAuthRegister,
        data: body,
      );
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final token = (data?['accessToken'] ?? data?['token']) as String?;
      final userJson = (data?['user'] as Map?)?.cast<String, dynamic>();
      if (token == null || token.isEmpty || userJson == null) {
        AppLogger.w('JWT exchange returned no token/user', 'AUTH');
        return null;
      }
      await TokenStorage.instance.save(
        token: token,
        role: 'customer',
        expiresAt: DateTime.now().add(const Duration(days: 7)),
        firebaseUid: user.uid,
      );
      final parsed = UserModel.fromBackend(userJson);
      lastBackendProfile = parsed;
      SocketClient.instance.connect(token);
      AppLogger.d('Backend JWT exchange ok for ${user.uid}', 'AUTH');
      return parsed;
    } on DioException catch (e) {
      if (e.response?.statusCode == 400) {
        final body = e.response?.data;
        if (body is Map) {
          final err = body['error'];
          if (err is Map && err['code'] == 'REGISTER_INCOMPLETE') {
            final raw = err['missingProfileFields'];
            final list = raw is List
                ? raw.map((x) => x.toString()).toList()
                : <String>[];
            throw RegisterIncompleteException(list);
          }
          if (err is List) {
            final msg = err
                .map((x) => x?.toString().trim() ?? '')
                .where((s) => s.isNotEmpty)
                .join(' ');
            if (msg.isNotEmpty) {
              AppLogger.w('JWT exchange validation: $msg', 'AUTH');
            }
            // Same as missing REGISTER_INCOMPLETE envelope: without a JWT the
            // shell must not open while the user still needs backend onboarding.
            throw RegisterIncompleteException(const <String>[]);
          }
        }
      }
      AppLogger.w(
        'JWT exchange failed: ${e.response?.statusCode} ${e.message}',
        'AUTH',
      );
      // Don't throw; UI should still allow Firebase-only login. Backend-bound
      // screens will just show empty states or trigger lazy retries.
      return null;
    } on RegisterIncompleteException {
      rethrow;
    } catch (e) {
      AppLogger.w('JWT exchange unexpected error: $e', 'AUTH');
      return null;
    }
  }

  /// Public re-exchange (used after a 401 clears the stored token).
  Future<UserModel?> refreshBackendSession() =>
      _exchangeFirebaseUidForBackendJwt(_auth.currentUser);

  AppException _mapFirebaseError(FirebaseAuthException e) {
    final message = switch (e.code) {
      'user-not-found' => 'No account found with that email.',
      'wrong-password' => 'Incorrect password.',
      'invalid-credential' => 'Invalid credentials. Please try again.',
      'email-already-in-use' => 'That email is already registered.',
      'weak-password' => 'Password is too weak.',
      'invalid-email' => 'Please enter a valid email address.',
      'network-request-failed' => 'Network error. Check your connection.',
      'too-many-requests' => 'Too many attempts. Try again later.',
      _ => e.message ?? 'Authentication error.',
    };
    return AppException(message, code: e.code);
  }
}

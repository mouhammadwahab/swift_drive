import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../config/routes/app_routes.dart';
import '../core/config/runtime_config.dart';
import '../core/errors/app_exception.dart';
import '../core/network/reachability_probe.dart';
import '../core/network/socket_client.dart';
import '../core/network/token_storage.dart';
import '../core/utils/logger.dart';
import '../models/user_model.dart';
import '../repositories/chat_repository.dart';
import '../repositories/user_repository.dart';
import '../services/auth_service.dart';
import 'booking_controller.dart';
import 'favorites_controller.dart';
import 'home_controller.dart';
import 'notifications_controller.dart';
import 'shell_nav_controller.dart';

class AuthController extends GetxController {
  static AuthController get to => Get.find();

  final AuthService _authService = AuthService.instance;
  final UserRepository _userRepo = Get.find<UserRepository>();

  final Rxn<User> firebaseUser = Rxn<User>();
  final Rxn<UserModel> profile = Rxn<UserModel>();
  final RxBool isBusy = false.obs;
  final RxBool hasBackendSession = false.obs;
  final RxBool isBootstrapped = false.obs;
  final RxnString lastError = RxnString();

  /// Backend returned [REGISTER_INCOMPLETE] (no JWT) or user must finish wizard.
  final RxBool backendRequiresProfileForm = false.obs;
  final RxList<String> registerMissingFields = <String>[].obs;

  /// Mirrors [RuntimeConfig.backendReachable] so other controllers don't need
  /// to import the config singleton.
  RxBool get isBackendOnline => RuntimeConfig.instance.backendReachable;

  bool get isLoggedIn => firebaseUser.value != null;

  /// Renter must finish [CompleteProfileScreen] before using the main shell.
  bool get needsCompleteProfile {
    if (firebaseUser.value == null) return false;
    if (backendRequiresProfileForm.value) return true;
    // Firebase without a backend JWT (e.g. REGISTER_INCOMPLETE, failed exchange,
    // or race with authStateChanges) must never open the main shell.
    if (!TokenStorage.instance.hasToken) return true;
    final p = profile.value;
    if (p == null) return false;
    if (p.missingProfileFields.isNotEmpty) return true;
    if (!p.isProfileComplete) return true;
    return false;
  }

  /// Login identity (Firebase) first so email/photo match the signed-in account
  /// even when the backend profile row is stale.
  String get displayEmail {
    final fb = firebaseUser.value;
    final e = fb?.email;
    if (e != null && e.isNotEmpty) return e;
    return profile.value?.email ?? '';
  }

  String get displayFullName {
    final p = profile.value;
    if (p != null && p.fullName.trim().isNotEmpty) return p.fullName.trim();
    final dn = firebaseUser.value?.displayName?.trim();
    if (dn != null && dn.isNotEmpty) return dn;
    return 'Driver';
  }

  String get displayFirstName {
    final p = profile.value;
    if (p != null && p.firstName.isNotEmpty) return p.firstName;
    final dn = firebaseUser.value?.displayName?.trim();
    if (dn != null && dn.isNotEmpty) {
      return dn.split(RegExp(r'\s+')).first;
    }
    return 'Driver';
  }

  /// Profile picture: prefer Firebase (e.g. Google) then backend-uploaded URL.
  String? get displayPhotoUrl {
    final fb = firebaseUser.value?.photoURL;
    if (fb != null && fb.isNotEmpty) return fb;
    final u = profile.value?.photoUrl;
    if (u != null && u.isNotEmpty) return u;
    return null;
  }

  String get displayInitials {
    final p = profile.value;
    if (p != null && (p.firstName.isNotEmpty || p.lastName.isNotEmpty)) {
      return p.initials;
    }
    return initialsFromDisplayName(displayFullName);
  }

  bool _loggedInInFlight = false;

  @override
  void onInit() {
    super.onInit();
    TokenStorage.instance.setOnJwtCleared(_handleJwtInvalidated);
    firebaseUser.value = _authService.currentUser;
    hasBackendSession.value = TokenStorage.instance.hasToken;

    ever<User?>(firebaseUser, (user) {
      _popStaleChatRoutesIfOnStack();
      hasBackendSession.value = TokenStorage.instance.hasToken;
      if (user != null) {
        // Don't try to hydrate against an offline backend - bootstrap will
        // schedule a retry once reachability is restored.
        if (RuntimeConfig.instance.backendReachable.value) {
          _onLoggedIn(user);
        }
      } else {
        profile.value = null;
        SocketClient.instance.disconnect();
      }
    });
    // When the backend comes online (e.g. user just saved a new API endpoint),
    // automatically finish whatever was deferred during bootstrap. Without
    // this, a user who signed in while offline would see a stuck "Signing
    // in..." chip and have to tap Retry manually.
    ever(RuntimeConfig.instance.backendReachable, (online) {
      if (online == true) {
        final user = firebaseUser.value;
        if (user != null) {
          _onLoggedIn(user);
        }
      }
    });
    _authService.authStateChanges.listen((u) => firebaseUser.value = u);
  }

  /// Pushed chat routes can survive in-memory shell tabs; clear them when the
  /// Firebase identity changes so we never join the previous user's threads.
  void _popStaleChatRoutesIfOnStack() {
    try {
      final nav = Get.key.currentState;
      if (nav == null || !nav.canPop()) return;
      Get.until((Route<dynamic> route) {
        final n = route.settings.name;
        return n != AppRoutes.chatConversation && n != AppRoutes.chats;
      });
    } catch (e) {
      AppLogger.w('Navigator pop chat routes: $e', 'AUTH');
    }
  }

  /// Called from the splash screen. Probes the backend first so a wrong host
  /// (e.g. emulator default `10.0.2.2:6000` on a real device) doesn't trigger
  /// a cascade of timeouts during cold start.
  Future<void> bootstrap() async {
    if (isBootstrapped.value) return;
    try {
      final reachable = await ReachabilityProbe.probe();
      if (!reachable) {
        AppLogger.w(
          'Backend unreachable during bootstrap; deferring profile hydration.',
          'AUTH',
        );
        return;
      }
      final user = firebaseUser.value;
      if (user != null) {
        await _onLoggedIn(user);
      }
    } finally {
      isBootstrapped.value = true;
    }
  }

  /// Called from the offline banner's "Retry" button after the user fixes
  /// connectivity (or the API endpoint). Always forces a fresh probe so the
  /// user gets immediate feedback instead of a stale cached `false`.
  Future<void> retryBackend() async {
    final reachable = await ReachabilityProbe.probe(force: true);
    if (!reachable) return;
    final user = firebaseUser.value;
    if (user != null) {
      await _onLoggedIn(user);
    }
  }

  Future<void> _onLoggedIn(User user) async {
    if (_loggedInInFlight) return;
    if (!RuntimeConfig.instance.backendReachable.value) return;
    _loggedInInFlight = true;
    try {
      final bound = TokenStorage.instance.boundFirebaseUid;
      if (TokenStorage.instance.hasToken &&
          (bound == null || bound != user.uid)) {
        await TokenStorage.instance.clear();
      }

      // Exchange Firebase → JWT when missing, or proactively before stored
      // expiry so API calls do not fail with 401 on long sessions.
      if (!TokenStorage.instance.hasToken ||
          TokenStorage.instance.needsJwtRefresh) {
        AppLogger.d(
          TokenStorage.instance.hasToken
              ? 'JWT near expiry; re-running Firebase→backend exchange.'
              : 'No backend JWT yet; running exchange now.',
          'AUTH',
        );
        UserModel? exchanged;
        try {
          exchanged = await _authService.refreshBackendSession();
        } on RegisterIncompleteException catch (e) {
          registerMissingFields.assignAll(e.missingProfileFields);
          backendRequiresProfileForm.value = true;
          exchanged = null;
        }
        if (exchanged != null) {
          profile.value = exchanged;
          _propagateBackendIdToChat(exchanged);
          if (exchanged.missingProfileFields.isNotEmpty ||
              !exchanged.isProfileComplete) {
            backendRequiresProfileForm.value = true;
            registerMissingFields.assignAll(exchanged.missingProfileFields);
          } else {
            backendRequiresProfileForm.value = false;
            registerMissingFields.clear();
          }
        }
        // Pull the new token state so the StatusChip / banner / controllers
        // see the JWT immediately.
        hasBackendSession.value = TokenStorage.instance.hasToken;
      }

      final token = TokenStorage.instance.token;
      if (token != null && token.isNotEmpty) {
        SocketClient.instance.connect(token);
      }
      await _hydrateProfile(user);
      // Re-check after hydrate in case the upsert path also saved a token.
      hasBackendSession.value = TokenStorage.instance.hasToken;
    } finally {
      _loggedInInFlight = false;
    }
  }

  Future<void> _hydrateProfile(User user) async {
    // Prefer the profile produced by the most recent JWT exchange so the UI
    // immediately reflects backend data without an extra request.
    final fresh = _authService.lastBackendProfile;
    if (fresh != null && fresh.id == user.uid) {
      profile.value = fresh;
      _propagateBackendIdToChat(fresh);
    }
    try {
      final me = await _userRepo.getMe();
      if (me != null) {
        profile.value = me;
        _propagateBackendIdToChat(me);
        return;
      }
    } catch (e) {
      AppLogger.w('getMe failed during hydrate: $e', 'AUTH');
    }

    try {
      final existing = await _userRepo.getById(user.uid);
      if (existing != null) {
        profile.value = existing;
        _propagateBackendIdToChat(existing);
        return;
      }
    } catch (e) {
      AppLogger.w('getById failed during hydrate: $e', 'AUTH');
    }

    // Do not auto-upsert partial OAuth profiles; [CompleteProfileScreen] + POST register.
  }

  void _propagateBackendIdToChat(UserModel user) {
    try {
      final chat = Get.find<ChatRepository>();
      chat.setBackendId(user.backendId);
      if (user.backendId != null && user.backendId!.isNotEmpty) {
        chat.notifyBackendIdReady(user.id);
      }
    } catch (_) {/* chat repo not registered yet */}
  }

  Future<bool> login({required String email, required String password}) async {
    isBusy.value = true;
    try {
      await _authService.signInWithEmail(email: email, password: password);
      return true;
    } on RegisterIncompleteException catch (e) {
      registerMissingFields.assignAll(e.missingProfileFields);
      backendRequiresProfileForm.value = true;
      return true;
    } on AppException catch (e) {
      lastError.value = e.message;
      rethrow;
    } finally {
      isBusy.value = false;
    }
  }

  Future<bool> signup({
    required String email,
    required String password,
    required String firstName,
    required String lastName,
    required String phoneDigits,
    required DateTime dateOfBirth,
    required String addressStreet,
    required String addressCity,
    String? addressState,
    required String addressCountry,
    String? addressZip,
  }) async {
    isBusy.value = true;
    try {
      final cred = await _authService.signUpWithEmail(
        email: email,
        password: password,
        fullName: '$firstName $lastName',
      );
      final user = cred.user;
      if (user == null) return false;
      final saved = await _userRepo.upsert(
        UserModel(
          id: user.uid,
          email: email.trim(),
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phoneDigits,
          photoUrl: user.photoURL,
          country: addressCountry.trim(),
          dateOfBirth: dateOfBirth,
          address: addressStreet.trim(),
          city: addressCity.trim(),
          state: addressState?.trim(),
          zipCode: addressZip?.trim(),
        ),
      );
      profile.value = saved;
      _propagateBackendIdToChat(saved);
      backendRequiresProfileForm.value = false;
      registerMissingFields.clear();
      hasBackendSession.value = TokenStorage.instance.hasToken;
      if (saved.fullName.isNotEmpty) {
        await user.updateDisplayName(saved.fullName);
      }
      return true;
    } on RegisterIncompleteException catch (e) {
      registerMissingFields.assignAll(e.missingProfileFields);
      backendRequiresProfileForm.value = true;
      return false;
    } finally {
      isBusy.value = false;
    }
  }

  Future<bool> loginWithGoogle() async {
    isBusy.value = true;
    try {
      final cred = await _authService.signInWithGoogle();
      if (cred == null) return false; // cancelled
      if (!TokenStorage.instance.hasToken) {
        backendRequiresProfileForm.value = true;
        registerMissingFields.clear();
      } else {
        final p = profile.value ?? _authService.lastBackendProfile;
        if (p != null) {
          if (p.missingProfileFields.isNotEmpty) {
            registerMissingFields.assignAll(p.missingProfileFields);
            backendRequiresProfileForm.value = true;
          } else if (!p.isProfileComplete) {
            backendRequiresProfileForm.value = true;
            registerMissingFields.clear();
          } else {
            backendRequiresProfileForm.value = false;
            registerMissingFields.clear();
          }
        } else {
          backendRequiresProfileForm.value = false;
          registerMissingFields.clear();
        }
      }
      return true;
    } on RegisterIncompleteException catch (e) {
      registerMissingFields.assignAll(e.missingProfileFields);
      backendRequiresProfileForm.value = true;
      return true;
    } finally {
      isBusy.value = false;
    }
  }

  Future<void> resetPassword(String email) async {
    isBusy.value = true;
    try {
      await _authService.sendPasswordReset(email);
    } finally {
      isBusy.value = false;
    }
  }

  Future<void> updateProfile(UserModel updated) async {
    isBusy.value = true;
    try {
      final patch = <String, dynamic>{
        'firstName': updated.firstName,
        'lastName': updated.lastName,
        if (updated.phone != null) 'phone': updated.phone,
        if (updated.photoUrl != null) 'profilePicture': updated.photoUrl,
        if (updated.dateOfBirth != null)
          'dateOfBirth': updated.dateOfBirth!.toIso8601String().split('T').first,
        if (updated.country != null ||
            updated.address != null ||
            updated.city != null ||
            updated.state != null ||
            updated.zipCode != null)
          'address': {
            if (updated.country != null) 'country': updated.country,
            if (updated.address != null) 'street': updated.address,
            if (updated.city != null) 'city': updated.city,
            if (updated.state != null) 'state': updated.state,
            if (updated.zipCode != null) 'zipCode': updated.zipCode,
          },
        if (updated.driverLicenseNumber != null ||
            updated.driverLicenseExpiry != null ||
            updated.driverLicenseIssuingCountry != null)
          'driverLicense': {
            if (updated.driverLicenseNumber != null)
              'number': updated.driverLicenseNumber,
            if (updated.driverLicenseExpiry != null)
              'expiryDate': updated.driverLicenseExpiry!.toIso8601String().split('T').first,
            if (updated.driverLicenseIssuingCountry != null)
              'issuingCountry': updated.driverLicenseIssuingCountry,
          },
        'cnic': (updated.cnic ?? '').trim(),
      };
      final saved = await _userRepo.updateBackendProfile(patch);
      profile.value = saved;
      final user = firebaseUser.value;
      if (user != null && saved.fullName.isNotEmpty) {
        await user.updateDisplayName(saved.fullName);
      }
      if (user != null &&
          saved.photoUrl != null &&
          saved.photoUrl!.isNotEmpty) {
        await user.updatePhotoURL(saved.photoUrl!);
      }
      if (saved.isProfileComplete) {
        backendRequiresProfileForm.value = false;
        registerMissingFields.clear();
      }
    } finally {
      isBusy.value = false;
    }
  }

  /// Saves full renter profile (register when no JWT, else PUT profile).
  Future<void> submitCompleteProfile(UserModel draft) async {
    isBusy.value = true;
    try {
      final fb = firebaseUser.value;
      if (fb == null) {
        throw AppException.unauthorized('Not signed in.');
      }
      final merged = draft.copyWith(
        id: fb.uid,
        email: draft.email.trim().isNotEmpty ? draft.email.trim() : (fb.email ?? ''),
        photoUrl: draft.photoUrl ?? fb.photoURL,
      );
      final phoneDigits =
          (merged.phone ?? '').replaceAll(RegExp(r'\D'), '');
      UserModel saved;
      if (TokenStorage.instance.hasToken) {
        saved = await _userRepo.updateBackendProfile({
          'firstName': merged.firstName,
          'lastName': merged.lastName,
          'phone': phoneDigits,
          if (merged.dateOfBirth != null)
            'dateOfBirth': merged.dateOfBirth!.toIso8601String().split('T').first,
          'address': {
            'street': (merged.address ?? '').trim(),
            'city': (merged.city ?? '').trim(),
            if (merged.state != null && merged.state!.trim().isNotEmpty)
              'state': merged.state!.trim(),
            'country': (merged.country ?? '').trim(),
            if (merged.zipCode != null && merged.zipCode!.trim().isNotEmpty)
              'zipCode': merged.zipCode!.trim(),
          },
          if ((merged.driverLicenseNumber ?? '').trim().isNotEmpty ||
              merged.driverLicenseExpiry != null ||
              (merged.driverLicenseIssuingCountry ?? '').trim().isNotEmpty)
            'driverLicense': {
              if ((merged.driverLicenseNumber ?? '').trim().isNotEmpty)
                'number': merged.driverLicenseNumber!.trim(),
              if (merged.driverLicenseExpiry != null)
                'expiryDate': merged.driverLicenseExpiry!
                    .toIso8601String()
                    .split('T')
                    .first,
              if ((merged.driverLicenseIssuingCountry ?? '').trim().isNotEmpty)
                'issuingCountry': merged.driverLicenseIssuingCountry!.trim(),
            },
          if (merged.photoUrl != null && merged.photoUrl!.isNotEmpty)
            'profilePicture': merged.photoUrl,
          'cnic': (merged.cnic ?? '').trim(),
        });
      } else {
        saved = await _userRepo.upsert(merged.copyWith(phone: phoneDigits));
      }
      profile.value = saved;
      _propagateBackendIdToChat(saved);
      hasBackendSession.value = TokenStorage.instance.hasToken;
      if (saved.fullName.isNotEmpty) {
        await fb.updateDisplayName(saved.fullName);
      }
      if (saved.photoUrl != null && saved.photoUrl!.isNotEmpty) {
        await fb.updatePhotoURL(saved.photoUrl!);
      }
      if (saved.isProfileComplete) {
        backendRequiresProfileForm.value = false;
        registerMissingFields.clear();
      }
    } finally {
      isBusy.value = false;
    }
  }

  Future<void> changePassword(String current, String next) async {
    isBusy.value = true;
    try {
      await _authService.changePassword(current, next);
    } finally {
      isBusy.value = false;
    }
  }

  /// Replaces the cached profile (used after a screen-local mutation like
  /// uploading a profile picture). Doesn't hit the network.
  void setProfile(UserModel user) {
    profile.value = user;
  }

  /// Reload profile from the backend (pull-to-refresh on Profile, etc.).
  Future<void> refreshProfile() async {
    final user = firebaseUser.value;
    if (user == null) return;
    isBusy.value = true;
    try {
      await _hydrateProfile(user);
    } finally {
      isBusy.value = false;
    }
  }

  Future<void> logout() async {
    isBusy.value = true;
    try {
      await _authService.signOut();
      profile.value = null;
      firebaseUser.value = null;
      hasBackendSession.value = false;
      backendRequiresProfileForm.value = false;
      registerMissingFields.clear();
      try {
        Get.find<ChatRepository>().setBackendId(null);
      } catch (_) {/* chat repo missing */}
      _clearPerProfileCaches();
    } finally {
      isBusy.value = false;
    }
  }

  /// Wipes every in-memory per-user cache so signing in as a different
  /// account doesn't briefly show the previous user's bookings / favorites /
  /// notifications during the next bootstrap. The repositories themselves
  /// are stateless beyond these controller-owned RxLists.
  /// Runs after [TokenStorage.clear] (401, socket auth failure, sign-out).
  void _handleJwtInvalidated() {
    hasBackendSession.value = false;
    profile.value = null;
    _authService.lastBackendProfile = null;
    backendRequiresProfileForm.value = false;
    registerMissingFields.clear();
    try {
      Get.find<ChatRepository>().setBackendId(null);
    } catch (_) {/* not registered */}
    SocketClient.instance.disconnect();
    _clearPerProfileCaches();
  }

  void _clearPerProfileCaches() {
    try {
      if (Get.isRegistered<BookingController>()) {
        Get.find<BookingController>().bookings.clear();
      }
    } catch (_) {/* defensive */}
    try {
      if (Get.isRegistered<FavoritesController>()) {
        Get.find<FavoritesController>().ids.clear();
      }
    } catch (_) {/* defensive */}
    try {
      if (Get.isRegistered<NotificationsController>()) {
        Get.find<NotificationsController>().items.clear();
      }
    } catch (_) {/* defensive */}
    try {
      if (Get.isRegistered<HomeController>()) {
        final hc = Get.find<HomeController>();
        hc.featured.clear();
        hc.all.clear();
      }
    } catch (_) {/* defensive */}
  }
}

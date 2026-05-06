import 'package:shared_preferences/shared_preferences.dart';

/// Persists the backend JWT so [ApiClient] can attach `Authorization: Bearer`.
///
/// [setOnJwtCleared] registers a one-shot style callback invoked after [clear]
/// (e.g. HTTP 401 or socket auth failure) so [AuthController] can sync
/// `hasBackendSession`, drop chat state, and disconnect the socket.
class TokenStorage {
  TokenStorage._();
  static final TokenStorage instance = TokenStorage._();

  void Function()? _onJwtCleared;

  /// Called at the end of [clear] when the stored JWT is removed.
  void setOnJwtCleared(void Function()? callback) {
    _onJwtCleared = callback;
  }

  static const _kJwt = 'backend_jwt';
  static const _kRole = 'user_role';
  static const _kExpiresAt = 'backend_jwt_expires_at';
  static const _kFirebaseUid = 'backend_jwt_firebase_uid';

  static const Duration _expirySkew = Duration(seconds: 60);

  String? _cachedJwt;
  String? _cachedRole;
  String? _cachedFirebaseUid;
  DateTime? _cachedExpiresAt;

  String? get token => _cachedJwt;
  String? get role => _cachedRole;
  /// Firebase UID that last obtained [token] (customer JWT exchange).
  String? get boundFirebaseUid => _cachedFirebaseUid;

  /// Parsed JWT expiry from the last [save], when provided.
  DateTime? get expiresAt => _cachedExpiresAt;

  bool get hasToken => _cachedJwt != null && _cachedJwt!.isNotEmpty;

  /// True when [expiresAt] is in the past (minus skew). Unknown expiry returns
  /// false so we rely on HTTP 401 + re-exchange instead.
  bool get needsJwtRefresh {
    if (!hasToken) return false;
    final exp = _cachedExpiresAt;
    if (exp == null) return false;
    return DateTime.now().isAfter(exp.subtract(_expirySkew));
  }

  Future<void> load() async {
    final prefs = await SharedPreferences.getInstance();
    _cachedJwt = prefs.getString(_kJwt);
    _cachedRole = prefs.getString(_kRole);
    _cachedFirebaseUid = prefs.getString(_kFirebaseUid);
    final expMs = prefs.getInt(_kExpiresAt);
    _cachedExpiresAt = expMs != null
        ? DateTime.fromMillisecondsSinceEpoch(expMs)
        : null;
  }

  Future<void> save({
    required String token,
    required String role,
    DateTime? expiresAt,
    String? firebaseUid,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kJwt, token);
    await prefs.setString(_kRole, role);
    if (expiresAt != null) {
      await prefs.setInt(_kExpiresAt, expiresAt.millisecondsSinceEpoch);
      _cachedExpiresAt = expiresAt;
    }
    if (firebaseUid != null && firebaseUid.isNotEmpty) {
      await prefs.setString(_kFirebaseUid, firebaseUid);
      _cachedFirebaseUid = firebaseUid;
    } else {
      await prefs.remove(_kFirebaseUid);
      _cachedFirebaseUid = null;
    }
    _cachedJwt = token;
    _cachedRole = role;
  }

  Future<void> clear() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kJwt);
    await prefs.remove(_kRole);
    await prefs.remove(_kExpiresAt);
    await prefs.remove(_kFirebaseUid);
    _cachedJwt = null;
    _cachedRole = null;
    _cachedFirebaseUid = null;
    _cachedExpiresAt = null;
    _onJwtCleared?.call();
  }
}

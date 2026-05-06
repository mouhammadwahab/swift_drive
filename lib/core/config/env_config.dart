/// Centralized runtime configuration. Override via `--dart-define=KEY=value`.
///
/// Examples:
/// ```bash
/// flutter run --dart-define=API_BASE_URL=https://api.swiftdrive.app \
///             --dart-define=MARKETPLACE_SP_EMAIL=marketplace@swiftdrive.app \
///             --dart-define=MARKETPLACE_SP_PASSWORD=changeme
/// ```
class EnvConfig {
  EnvConfig._();

  /// Base URL for the Node/Express backend.
  ///
  /// Default is the Android emulator loopback alias to the host machine
  /// (`10.0.2.2`). On a physical device or iOS simulator, pass your machine's
  /// LAN IP explicitly, e.g.
  /// `--dart-define=API_BASE_URL=http://192.168.1.10:6000`.
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:6000',
  );

  /// On a **physical** Android phone, the default `10.0.2.2` host is invalid.
  /// When this is non-empty and there is no in-app URL override, it replaces
  /// both [apiBaseUrl] and [socketUrl] for that session (same Wi-Fi as the PC).
  ///
  /// Example:
  /// `--dart-define=DEV_LAN_API_BASE_URL=http://192.168.1.10:6000`
  static const String devLanApiBaseUrl = String.fromEnvironment(
    'DEV_LAN_API_BASE_URL',
    defaultValue: '',
  );

  /// Socket.IO endpoint. Usually identical to [apiBaseUrl].
  static const String socketUrl = String.fromEnvironment(
    'SOCKET_URL',
    defaultValue: 'http://10.0.2.2:6000',
  );

  // -----------------------------------------------------------------------
  // Marketplace service-provider credentials (read-only car browsing).
  //
  // SECURITY NOTE: embedding service-provider credentials in the client is
  // not secure for production. This is a temporary bridge until the backend
  // exposes a public marketplace endpoint. Provide these via --dart-define
  // for any non-development build.
  // -----------------------------------------------------------------------
  static const String marketplaceSpEmail = String.fromEnvironment(
    'MARKETPLACE_SP_EMAIL',
    // Keep in sync with `swiftdrivebackend/backend/.env.example` (MARKETPLACE_SP_EMAIL).
    defaultValue: 'marketplace@swiftdrive.com',
  );

  static const String marketplaceSpPassword = String.fromEnvironment(
    'MARKETPLACE_SP_PASSWORD',
    defaultValue: 'marketplace_dev_password',
  );

  /// Optional service-provider id used as the default chat target for
  /// "Contact support" / "Message dealer when no provider id is known".
  static const String supportProviderId = String.fromEnvironment(
    'SUPPORT_PROVIDER_ID',
    defaultValue: '',
  );
}

import 'dart:io';

import 'package:device_info_plus/device_info_plus.dart';
import 'package:get/get.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'env_config.dart';

/// Runtime-mutable configuration backed by [SharedPreferences].
///
/// The compile-time defaults from [EnvConfig] are used until the user
/// overrides them at runtime via the in-app "Developer -> API Endpoint"
/// screen. Override survives app restarts.
///
/// Reactive [backendReachable] / [lastReachabilityError] flags drive the
/// offline banner and any controller that needs to no-op when there's no
/// backend (e.g. don't even try to fetch bookings on a real device when the
/// `10.0.2.2` default URL won't resolve).
class RuntimeConfig {
  RuntimeConfig._();
  static final RuntimeConfig instance = RuntimeConfig._();

  static const String _kApiBaseUrlKey = 'runtime.apiBaseUrl';

  String? _override;
  bool _loaded = false;

  /// Set in [load] on Android: `true` when this is real hardware (not an AVD).
  bool? _androidIsPhysicalDevice;

  /// When [EnvConfig.devLanApiBaseUrl] is set and this is a physical Android
  /// device with no saved URL override, we substitute the LAN base for dev.
  String? _androidPhysicalLanDefault;

  /// `true` once a successful probe has confirmed the backend is reachable.
  /// Defaults to `true` so we don't flash an "offline" banner on cold start
  /// before the probe has a chance to run.
  final RxBool backendReachable = true.obs;

  /// Human-readable summary of the last reachability failure, or `null` when
  /// the last probe succeeded. Surfaced in the offline banner / API endpoint
  /// screen so users can debug their wiring.
  final RxnString lastReachabilityError = RxnString();

  Future<void> load() async {
    if (_loaded) return;
    final prefs = await SharedPreferences.getInstance();
    _override = prefs.getString(_kApiBaseUrlKey);
    if (Platform.isAndroid) {
      try {
        final info = await DeviceInfoPlugin().androidInfo;
        _androidIsPhysicalDevice = info.isPhysicalDevice;
        final noOverride = _override == null || _override!.trim().isEmpty;
        if (info.isPhysicalDevice && noOverride) {
          final lan = EnvConfig.devLanApiBaseUrl.trim();
          if (lan.isNotEmpty) {
            _androidPhysicalLanDefault = lan;
          }
        }
      } catch (_) {
        _androidIsPhysicalDevice = null;
      }
    }
    _loaded = true;
  }

  /// `10.0.2.2` in the **effective** URL on a physical Android phone — the
  /// usual dev default only works on the emulator; connections will time out.
  bool get isMisconfiguredEmulatorHostOnPhysicalDevice {
    if (!Platform.isAndroid || _androidIsPhysicalDevice != true) return false;
    if (hasOverride) return false;
    return apiBaseUrl.contains('10.0.2.2');
  }

  String get emulatorHostOnPhysicalDeviceMessage =>
      '10.0.2.2 only works on the Android emulator, not on a real phone. '
      'Use your PC\'s LAN IP on the same Wi-Fi (e.g. http://192.168.x.x:6000), '
      'or run adb reverse tcp:6000 tcp:6000 and use http://127.0.0.1:6000. '
      'Open Backend URL / developer setup below, or rebuild with '
      '--dart-define=DEV_LAN_API_BASE_URL=http://YOUR_PC_IP:6000';

  String _resolvedApiBaseRaw() {
    final v = _override?.trim();
    if (v != null && v.isNotEmpty) return v;
    final lan = _androidPhysicalLanDefault?.trim();
    if (lan != null && lan.isNotEmpty) return lan;
    return EnvConfig.apiBaseUrl;
  }

  String _resolvedSocketRaw() {
    final v = _override?.trim();
    if (v != null && v.isNotEmpty) return v;
    final lan = _androidPhysicalLanDefault?.trim();
    if (lan != null && lan.isNotEmpty) return lan;
    return EnvConfig.socketUrl;
  }

  /// Effective API base URL: user override > physical-device LAN dev default >
  /// compile-time default.
  String get apiBaseUrl =>
      _normalizeHostForAndroid(_resolvedApiBaseRaw());

  /// Default Socket.IO URL = the API base URL. Customers using a CDN-fronted
  /// API can still override `SOCKET_URL` at compile time.
  String get socketUrl =>
      _normalizeHostForAndroid(_resolvedSocketRaw());

  /// On some Android devices (e.g. certain Samsung builds) the hostname
  /// `localhost` does not resolve ("Failed host lookup"). `127.0.0.1` works
  /// with the same semantics for USB [adb reverse] tunnels.
  static String _normalizeHostForAndroid(String url) {
    if (!Platform.isAndroid) return url;
    return url.replaceFirstMapped(
      RegExp(r'^(https?)://localhost(?=[:/]|$)', caseSensitive: false),
      (m) => '${m[1]}://127.0.0.1',
    );
  }

  /// Compile-time default - exposed so the API endpoint screen can show what
  /// the user would fall back to if they cleared their override.
  String get compileDefault => EnvConfig.apiBaseUrl;

  bool get hasOverride =>
      _override != null && _override!.trim().isNotEmpty;

  Future<void> setApiBaseUrl(String url) async {
    final prefs = await SharedPreferences.getInstance();
    final cleaned = url.trim();
    if (cleaned.isEmpty) {
      await prefs.remove(_kApiBaseUrlKey);
      _override = null;
      return;
    }
    await prefs.setString(_kApiBaseUrlKey, cleaned);
    _override = cleaned;
  }

  Future<void> clearOverride() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_kApiBaseUrlKey);
    _override = null;
  }
}

import 'package:dio/dio.dart';

import '../config/runtime_config.dart';
import '../utils/logger.dart';

/// One-shot health-check used during bootstrap (and from the offline banner's
/// "Retry" button) to decide whether the backend is reachable before kicking
/// off any heavier requests.
///
/// Uses a separate short-lived [Dio] instance (4s connect, 4s receive) so
/// it never inherits the auth interceptor / longer timeouts of [ApiClient]
/// and a hung backend can't block the probe.
///
/// Concurrency safety:
/// - Single-flight: concurrent callers share the **same** in-flight probe
///   future instead of triggering N parallel HTTP calls.
/// - Cooldown: a probe that finished within [_cooldown] just returns its
///   cached result so rapid Retry taps don't queue up another 4s wait.
class ReachabilityProbe {
  ReachabilityProbe._();

  static Future<bool>? _inFlight;
  static DateTime? _lastProbeAt;
  static bool _lastResult = false;
  static const Duration _cooldown = Duration(seconds: 2);

  /// Probes `GET /health` against [RuntimeConfig.apiBaseUrl] and returns
  /// `true` on a 2xx. Also updates [RuntimeConfig.backendReachable] and
  /// [RuntimeConfig.lastReachabilityError] so reactive UI (the offline banner)
  /// updates without callers needing to wire it up.
  ///
  /// Set [force] to bypass the cooldown (Save & reconnect uses this so the
  /// user doesn't see a stale result after they typed a new URL).
  static Future<bool> probe({
    Duration timeout = const Duration(seconds: 4),
    bool force = false,
  }) {
    if (_inFlight != null) return _inFlight!;
    if (!force && _lastProbeAt != null) {
      final elapsed = DateTime.now().difference(_lastProbeAt!);
      if (elapsed < _cooldown) {
        return Future.value(_lastResult);
      }
    }
    _inFlight = _runProbe(timeout: timeout).whenComplete(() {
      _lastProbeAt = DateTime.now();
      _inFlight = null;
    });
    return _inFlight!;
  }

  static Future<bool> _runProbe({required Duration timeout}) async {
    final cfg = RuntimeConfig.instance;
    if (cfg.isMisconfiguredEmulatorHostOnPhysicalDevice) {
      cfg.backendReachable.value = false;
      cfg.lastReachabilityError.value = cfg.emulatorHostOnPhysicalDeviceMessage;
      AppLogger.w(
        'Skipped probe: emulator loopback host on physical Android device.',
        'PROBE',
      );
      _lastResult = false;
      return false;
    }

    final base = cfg.apiBaseUrl;
    final dio = Dio(BaseOptions(
      baseUrl: base,
      connectTimeout: timeout,
      receiveTimeout: timeout,
      sendTimeout: timeout,
    ));
    try {
      final res = await dio.get('/health');
      final ok = res.statusCode != null &&
          res.statusCode! >= 200 &&
          res.statusCode! < 300;
      if (ok) {
        cfg.backendReachable.value = true;
        cfg.lastReachabilityError.value = null;
      } else {
        cfg.backendReachable.value = false;
        cfg.lastReachabilityError.value =
            'Health endpoint returned HTTP ${res.statusCode}';
      }
      _lastResult = ok;
      return ok;
    } on DioException catch (e) {
      cfg.backendReachable.value = false;
      cfg.lastReachabilityError.value = _summarize(e, base);
      AppLogger.w(
        'Reachability probe failed for $base: ${e.message}',
        'PROBE',
      );
      _lastResult = false;
      return false;
    } catch (e) {
      cfg.backendReachable.value = false;
      cfg.lastReachabilityError.value = e.toString();
      _lastResult = false;
      return false;
    } finally {
      dio.close(force: true);
    }
  }

  /// Drops the cooldown so the next [probe] hits the wire. Used by the API
  /// endpoint screen's Test button after the user types a new URL.
  static void invalidateCooldown() {
    _lastProbeAt = null;
  }

  static String _summarize(DioException e, String base) {
    final emulatorHint = base.contains('10.0.2.2')
        ? ' (10.0.2.2 is emulator-only; use your PC\'s LAN IP or adb reverse + 127.0.0.1.)'
        : '';
    switch (e.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.sendTimeout:
        return 'Timed out contacting $base$emulatorHint';
      case DioExceptionType.connectionError:
        return 'Cannot reach $base$emulatorHint';
      case DioExceptionType.badResponse:
        return '$base returned HTTP ${e.response?.statusCode}';
      default:
        return e.message ?? 'Backend unreachable';
    }
  }
}

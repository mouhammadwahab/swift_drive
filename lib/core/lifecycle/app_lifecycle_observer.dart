import 'package:flutter/widgets.dart';
import 'package:get/get.dart';

import '../../controllers/auth_controller.dart';
import '../../controllers/booking_controller.dart';
import '../../controllers/favorites_controller.dart';
import '../../controllers/home_controller.dart';
import '../../controllers/notifications_controller.dart';
import '../config/runtime_config.dart';
import '../network/reachability_probe.dart';
import '../utils/logger.dart';

/// App-resume aware refresh fan-out. Registered from [main] so the same
/// observer survives the entire app lifetime.
///
/// When the user pulls the app to the foreground we:
///   1. Re-probe the backend (the device may have changed network).
///   2. If reachable AND we have a backend session, fan out a `refresh()` to
///      every controller that owns user-scoped data so screens are fresh
///      without manual pull-to-refresh.
class AppLifecycleObserver with WidgetsBindingObserver {
  AppLifecycleObserver._();
  static final AppLifecycleObserver instance = AppLifecycleObserver._();

  bool _registered = false;

  /// Idempotent: safe to call from `main` exactly once.
  void start() {
    if (_registered) return;
    _registered = true;
    WidgetsBinding.instance.addObserver(this);
  }

  void stop() {
    if (!_registered) return;
    _registered = false;
    WidgetsBinding.instance.removeObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _onResumed();
    }
  }

  Future<void> _onResumed() async {
    try {
      final reachable = await ReachabilityProbe.probe(force: true);
      if (!reachable) {
        AppLogger.d('App resumed but backend still unreachable.', 'LIFECYCLE');
        return;
      }
      final auth =
          Get.isRegistered<AuthController>() ? Get.find<AuthController>() : null;
      if (auth == null) return;
      if (auth.firebaseUser.value == null) return;
      if (!auth.hasBackendSession.value) {
        // Try to recover the JWT first (e.g. user had a stale token).
        await auth.retryBackend();
        if (!auth.hasBackendSession.value) return;
      }
      if (!RuntimeConfig.instance.backendReachable.value) return;

      if (Get.isRegistered<HomeController>()) {
        _safeRun(() => Get.find<HomeController>().refreshAll(), tag: 'home');
      }
      if (Get.isRegistered<BookingController>()) {
        _safeRun(() => Get.find<BookingController>().refresh(),
            tag: 'bookings');
      }
      if (Get.isRegistered<FavoritesController>()) {
        _safeRun(() => Get.find<FavoritesController>().reload(),
            tag: 'favorites');
      }
      if (Get.isRegistered<NotificationsController>()) {
        _safeRun(() => Get.find<NotificationsController>().reload(),
            tag: 'notifications');
      }
    } catch (e) {
      AppLogger.w('Lifecycle resume hook failed: $e', 'LIFECYCLE');
    }
  }

  void _safeRun(Future<void> Function() action, {required String tag}) {
    try {
      action().catchError((e) {
        AppLogger.w('Resume refresh ($tag) failed: $e', 'LIFECYCLE');
      });
    } catch (e) {
      AppLogger.w('Resume refresh ($tag) threw: $e', 'LIFECYCLE');
    }
  }
}

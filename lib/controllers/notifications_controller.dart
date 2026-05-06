import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:get/get.dart';

import '../core/config/runtime_config.dart';
import '../core/utils/logger.dart';
import '../models/notification_model.dart';
import '../repositories/notification_repository.dart';
import 'auth_controller.dart';

/// Centralised notifications state. The repository's underlying poll loop
/// drives the [items] list, but this controller adds:
///  - a `reload()` hook the lifecycle observer can call on app resume,
///  - graceful gating so we never poll while the backend is offline or the
///    user is signed out.
class NotificationsController extends GetxController {
  static NotificationsController get to => Get.find();

  final NotificationRepository _repo = Get.find<NotificationRepository>();
  final AuthController _auth = Get.find<AuthController>();

  final RxList<AppNotification> items = <AppNotification>[].obs;
  final RxBool isLoading = false.obs;

  StreamSubscription<List<AppNotification>>? _sub;

  String? get _uid =>
      _auth.firebaseUser.value?.uid ?? FirebaseAuth.instance.currentUser?.uid;

  @override
  void onInit() {
    super.onInit();
    _maybeSubscribe();
    ever<User?>(_auth.firebaseUser, (_) => _maybeSubscribe());
    ever(_auth.hasBackendSession, (_) => _maybeSubscribe());
    ever(RuntimeConfig.instance.backendReachable, (_) => _maybeSubscribe());
  }

  @override
  void onClose() {
    _sub?.cancel();
    super.onClose();
  }

  void _maybeSubscribe() {
    final uid = _uid;
    if (uid == null) {
      _sub?.cancel();
      _sub = null;
      items.clear();
      return;
    }
    if (!_auth.hasBackendSession.value) return;
    if (!RuntimeConfig.instance.backendReachable.value) return;
    if (_sub != null) return;
    _sub = _repo.watch(uid).listen(
      (list) {
        final sorted = [...list]..sort((a, b) => b.createdAt.compareTo(a.createdAt));
        items.value = sorted;
      },
      onError: (e, st) {
        AppLogger.w('NotificationsController watch error: $e', 'NOTIF');
      },
    );
  }

  /// Force a one-shot refresh (used by the lifecycle observer on app resume).
  Future<void> reload() async {
    final uid = _uid;
    if (uid == null) return;
    if (!_auth.hasBackendSession.value) return;
    if (!RuntimeConfig.instance.backendReachable.value) return;
    isLoading.value = true;
    try {
      final list = await _repo.getAll(uid);
      final sorted = [...list]..sort((a, b) => b.createdAt.compareTo(a.createdAt));
      items.value = sorted;
    } catch (e) {
      AppLogger.w('NotificationsController reload failed: $e', 'NOTIF');
    } finally {
      isLoading.value = false;
    }
  }

  Future<void> markAsRead(String id) async {
    await _repo.markAsRead(id);
    final idx = items.indexWhere((n) => n.id == id);
    if (idx >= 0) {
      items[idx] = items[idx].copyWith(isRead: true);
      items.refresh();
    }
  }

  Future<void> markAllAsRead() async {
    final uid = _uid;
    if (uid == null) return;
    await _repo.markAllAsRead(uid);
    items.value = items.map((n) => n.copyWith(isRead: true)).toList();
  }

  Future<void> delete(String id) async {
    await _repo.delete(id);
    items.removeWhere((n) => n.id == id);
  }
}

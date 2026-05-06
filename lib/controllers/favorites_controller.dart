import 'package:get/get.dart';

import '../core/config/runtime_config.dart';
import '../core/errors/app_exception.dart';
import '../repositories/favorite_repository.dart';
import 'auth_controller.dart';

/// Keeps favorite vehicle ids in sync for heart toggles across Home, Detail, etc.
class FavoritesController extends GetxController {
  final FavoriteRepository _repo = Get.find<FavoriteRepository>();

  final RxList<String> ids = <String>[].obs;
  final RxBool loading = false.obs;

  bool isFavorite(String vehicleId) => ids.contains(vehicleId);

  @override
  void onInit() {
    super.onInit();
    final auth = Get.find<AuthController>();
    ever(auth.firebaseUser, (u) {
      if (u == null) {
        ids.clear();
      } else if (auth.hasBackendSession.value &&
          RuntimeConfig.instance.backendReachable.value) {
        reload();
      }
    });
    // Re-pull when the JWT exchange completes (mid-session) or the backend
    // comes back online after being unreachable.
    ever(auth.hasBackendSession, (_) => _maybeReload());
    ever(RuntimeConfig.instance.backendReachable, (_) => _maybeReload());
    _maybeReload();
  }

  void _maybeReload() {
    final auth = Get.find<AuthController>();
    if (auth.firebaseUser.value == null) {
      ids.clear();
      return;
    }
    if (!auth.hasBackendSession.value) return;
    if (!RuntimeConfig.instance.backendReachable.value) return;
    reload();
  }

  Future<void> reload() async {
    final auth = Get.find<AuthController>();
    if (auth.firebaseUser.value == null) {
      ids.clear();
      return;
    }
    if (!auth.hasBackendSession.value) return;
    if (!RuntimeConfig.instance.backendReachable.value) return;
    loading.value = true;
    try {
      final next = await _repo.getFavoriteVehicleIds();
      ids.assignAll(next);
    } catch (_) {
      // Stay quiet on the heart-toggle controller; UI keeps the previous list.
    } finally {
      loading.value = false;
    }
  }

  Future<void> toggle(String vehicleId) async {
    final auth = Get.find<AuthController>();
    if (auth.firebaseUser.value == null) return;
    if (!RuntimeConfig.instance.backendReachable.value) {
      throw AppException.network('You appear to be offline.');
    }
    if (!auth.hasBackendSession.value) {
      throw const AppException(
        'Signing in to server… please try again in a moment.',
        code: 'no_backend_session',
      );
    }
    try {
      if (ids.contains(vehicleId)) {
        await _repo.remove(vehicleId);
      } else {
        await _repo.add(vehicleId);
      }
      await reload();
    } on AppException {
      rethrow;
    } catch (e) {
      throw AppException.unknown(e);
    }
  }
}

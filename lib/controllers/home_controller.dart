import 'dart:async';

import 'package:get/get.dart';

import '../core/config/runtime_config.dart';
import '../core/errors/app_exception.dart';
import '../models/car_model.dart';
import '../models/enums.dart';
import '../repositories/car_repository.dart';

class HomeController extends GetxController {
  final CarRepository _repo = Get.find<CarRepository>();

  final RxBool isLoading = true.obs;
  final RxnString error = RxnString();
  final RxList<CarModel> featured = <CarModel>[].obs;
  final RxList<CarModel> all = <CarModel>[].obs;
  final Rx<CarCategory?> selectedCategory = Rx<CarCategory?>(null);
  // 'all' | 'self' | 'chauffeur' - filters the home list visually.
  final RxString driverFilter = 'all'.obs;

  /// True when category or driver chips narrow the catalogue (empty list then
  /// shows filter-specific copy instead of "no cars in database").
  bool get hasActiveCarFilters =>
      selectedCategory.value != null || driverFilter.value != 'all';

  /// Lightweight client-only "realtime": re-fetch featured/all every 60s while
  /// the controller is alive and the backend is reachable. Cancelled in
  /// [onClose].
  Timer? _poll;
  static const Duration _pollInterval = Duration(seconds: 60);

  @override
  void onInit() {
    super.onInit();
    refreshAll();
    // Auto-retry once the backend comes back online (fixes the case where
    // bootstrap finds the backend offline and Home is rendered before the
    // user fixes their API endpoint or wifi).
    ever(RuntimeConfig.instance.backendReachable, (online) {
      if (online == true && (featured.isEmpty || all.isEmpty)) {
        refreshAll();
      }
    });
    // Re-fetch with the combined filter whenever the driver chip flips so
    // "Without Driver" / "Available" hit the wire too instead of only being
    // sliced on a stale list.
    ever<String>(driverFilter, (_) => _applyFilters());
    _startPolling();
  }

  @override
  void onClose() {
    _poll?.cancel();
    _poll = null;
    super.onClose();
  }

  void _startPolling() {
    _poll?.cancel();
    _poll = Timer.periodic(_pollInterval, (_) => _silentRefresh());
  }

  /// Refresh in the background without flipping `isLoading` (so spinners
  /// don't flash every 60s). Skips when offline.
  Future<void> _silentRefresh() async {
    if (!RuntimeConfig.instance.backendReachable.value) return;
    try {
      final fresh = await _repo.getCars(filter: _buildFilter());
      all.value = fresh;
      // Re-pull featured occasionally too (cheap).
      featured.value = await _repo.getFeatured();
    } catch (_) {
      // swallow - poll loop should never throw
    }
  }

  /// Builds the active CarFilter from selectedCategory + driverFilter.
  CarFilter _buildFilter() {
    final df = driverFilter.value;
    return CarFilter(
      category: selectedCategory.value,
      driverType: switch (df) {
        'chauffeur' => 'chauffeur',
        'self' => 'self',
        _ => null,
      },
    );
  }

  Future<void> refreshAll() async {
    if (!RuntimeConfig.instance.backendReachable.value) {
      isLoading.value = false;
      error.value = 'You appear to be offline.';
      return;
    }
    isLoading.value = true;
    error.value = null;
    try {
      featured.value = await _repo.getFeatured();
      all.value = await _repo.getCars(filter: _buildFilter());
    } on AppException catch (e) {
      error.value = e.message;
    } catch (e) {
      error.value = e.toString();
    } finally {
      isLoading.value = false;
    }
  }

  Future<void> _applyFilters() async {
    if (!RuntimeConfig.instance.backendReachable.value) return;
    isLoading.value = true;
    error.value = null;
    try {
      all.value = await _repo.getCars(filter: _buildFilter());
    } on AppException catch (e) {
      error.value = e.message;
    } catch (e) {
      error.value = e.toString();
    } finally {
      isLoading.value = false;
    }
  }

  Future<void> selectCategory(CarCategory? category) async {
    selectedCategory.value = category;
    await _applyFilters();
  }
}

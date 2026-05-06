import 'package:get/get.dart';

import '../core/errors/app_exception.dart';
import '../models/car_model.dart';
import '../models/enums.dart';
import '../repositories/car_repository.dart';

class SearchControllerX extends GetxController {
  final CarRepository _repo = Get.find<CarRepository>();

  final RxString query = ''.obs;
  final Rx<CarCategory?> category = Rx<CarCategory?>(null);
  final Rx<RangeValues?> priceRange = Rx<RangeValues?>(null);
  final RxnString transmission = RxnString();
  final RxnInt minSeats = RxnInt();

  final RxBool isLoading = false.obs;
  final RxnString error = RxnString();
  final RxList<CarModel> results = <CarModel>[].obs;

  // Track in-flight requests so out-of-order completions don't overwrite a
  // newer query's results.
  int _runId = 0;

  @override
  void onInit() {
    super.onInit();
    debounce<String>(query, (_) => run(),
        time: const Duration(milliseconds: 300));
    ever(category, (_) => run());
    ever(priceRange, (_) => run());
    ever(transmission, (_) => run());
    ever(minSeats, (_) => run());
    run();
  }

  CarFilter _build() => CarFilter(
        query: query.value.isEmpty ? null : query.value,
        category: category.value,
        priceRange: priceRange.value,
        transmission: transmission.value,
        minSeats: minSeats.value,
      );

  Future<void> run() async {
    final myRun = ++_runId;
    isLoading.value = true;
    error.value = null;
    try {
      final list = await _repo.getCars(filter: _build());
      // Drop stale responses.
      if (myRun != _runId) return;
      results.value = list;
    } on AppException catch (e) {
      if (myRun != _runId) return;
      error.value = e.message;
      results.clear();
    } catch (e) {
      if (myRun != _runId) return;
      error.value = 'Could not load cars';
      results.clear();
    } finally {
      if (myRun == _runId) {
        isLoading.value = false;
      }
    }
  }

  /// Public alias for [run] so screens can pass `controller.refresh` to a
  /// retry button or pull-to-refresh widget.
  @override
  Future<void> refresh() => run();

  void clearFilters() {
    category.value = null;
    priceRange.value = null;
    transmission.value = null;
    minSeats.value = null;
  }
}

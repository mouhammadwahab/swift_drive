import '../models/car_model.dart';
import '../models/enums.dart';

class CarFilter {
  final String? query;
  final CarCategory? category;
  final RangeValues? priceRange;
  final String? transmission;
  final int? minSeats;

  /// `null` (no filter) | `'self'` (cars without chauffeur option) |
  /// `'chauffeur'` (cars that offer a chauffeur).
  final String? driverType;

  const CarFilter({
    this.query,
    this.category,
    this.priceRange,
    this.transmission,
    this.minSeats,
    this.driverType,
  });

  bool get isEmpty =>
      (query == null || query!.isEmpty) &&
      category == null &&
      priceRange == null &&
      (transmission == null || transmission!.isEmpty) &&
      minSeats == null &&
      (driverType == null || driverType!.isEmpty);

  CarFilter copyWith({
    Object? query = const _Sentinel(),
    Object? category = const _Sentinel(),
    Object? priceRange = const _Sentinel(),
    Object? transmission = const _Sentinel(),
    Object? minSeats = const _Sentinel(),
    Object? driverType = const _Sentinel(),
  }) {
    return CarFilter(
      query: query is _Sentinel ? this.query : query as String?,
      category: category is _Sentinel ? this.category : category as CarCategory?,
      priceRange: priceRange is _Sentinel ? this.priceRange : priceRange as RangeValues?,
      transmission: transmission is _Sentinel ? this.transmission : transmission as String?,
      minSeats: minSeats is _Sentinel ? this.minSeats : minSeats as int?,
      driverType: driverType is _Sentinel ? this.driverType : driverType as String?,
    );
  }
}

class _Sentinel { const _Sentinel(); }

class RangeValues {
  final double start;
  final double end;
  const RangeValues(this.start, this.end);
}

abstract class CarRepository {
  Future<List<CarModel>> getCars({CarFilter filter = const CarFilter()});
  Future<List<CarModel>> getFeatured();
  Future<CarModel?> getById(String id);
  Future<List<CarModel>> getByIds(List<String> ids);
}

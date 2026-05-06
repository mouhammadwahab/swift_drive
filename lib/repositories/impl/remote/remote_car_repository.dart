import 'package:dio/dio.dart';

import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/utils/logger.dart';
import '../../../models/car_model.dart';
import '../../../models/enums.dart';
import '../../car_repository.dart';

/// Remote car repository: reads the public marketplace catalogue (no SP JWT).
class RemoteCarRepository implements CarRepository {
  final Dio _dio = ApiClient.instance.dio;

  CarModel? _tryParseVehicle(Map<String, dynamic> raw, String context) {
    try {
      return CarModel.fromBackend(raw);
    } catch (e) {
      AppLogger.w('$context skip vehicle: $e', 'CAR_REPO');
      return null;
    }
  }

  @override
  Future<List<CarModel>> getCars({CarFilter filter = const CarFilter()}) async {
    final params = <String, dynamic>{'limit': 50};
    if (filter.category != null) {
      params['category'] = _categoryParam(filter.category!);
    }
    if (filter.priceRange != null) {
      params['minPrice'] = filter.priceRange!.start.toInt();
      params['maxPrice'] = filter.priceRange!.end.toInt();
    }
    if (filter.query != null && filter.query!.isNotEmpty) {
      params['search'] = filter.query;
    }
    if (filter.driverType == 'chauffeur') {
      params['acceptsDriver'] = true;
    } else if (filter.driverType == 'self') {
      params['acceptsDriver'] = false;
    }
    try {
      final res = await _dio.get(ApiEndpoints.marketplaceVehicles,
          queryParameters: params);
      final list = _extractList(res.data);
      var cars = list
          .whereType<Map>()
          .map((m) => _tryParseVehicle(m.cast<String, dynamic>(), 'getCars'))
          .whereType<CarModel>()
          .toList();
      // Client-side fallbacks: applied unconditionally so the result is
      // correct even if the backend ignores a query param.
      if (filter.transmission != null && filter.transmission!.isNotEmpty) {
        final t = filter.transmission!.toLowerCase();
        cars = cars
            .where((c) => c.specifications.transmission.toLowerCase() == t)
            .toList();
      }
      if (filter.minSeats != null) {
        cars = cars
            .where((c) => c.specifications.seats >= filter.minSeats!)
            .toList();
      }
      if (filter.driverType == 'chauffeur') {
        cars = cars.where((c) => c.acceptsDriver).toList();
      } else if (filter.driverType == 'self') {
        cars = cars.where((c) => !c.acceptsDriver).toList();
      }
      if (filter.query != null && filter.query!.isNotEmpty) {
        final q = filter.query!.toLowerCase();
        cars = cars.where((c) {
          return c.make.toLowerCase().contains(q) ||
              c.model.toLowerCase().contains(q) ||
              c.location.city.toLowerCase().contains(q);
        }).toList();
      }
      return cars;
    } on DioException catch (e) {
      AppLogger.w('getCars failed: ${e.message}', 'CAR_REPO');
      throw AppException.fromDio(e);
    }
  }

  @override
  Future<List<CarModel>> getFeatured() async {
    try {
      final res = await _dio.get(ApiEndpoints.marketplaceVehicles, queryParameters: {
        'sortBy': 'rating.average',
        'sortOrder': 'desc',
        'limit': 6,
      });
      final list = _extractList(res.data);
      return list
          .whereType<Map>()
          .map((m) => _tryParseVehicle(m.cast<String, dynamic>(), 'getFeatured'))
          .whereType<CarModel>()
          .toList();
    } on DioException catch (e) {
      AppLogger.w('getFeatured failed: ${e.message}', 'CAR_REPO');
      throw AppException.fromDio(e);
    }
  }

  @override
  Future<CarModel?> getById(String id) async {
    if (id.isEmpty) return null;
    try {
      final res = await _dio.get(ApiEndpoints.marketplaceVehicleById(id));
      final data = (res.data is Map) ? res.data['data'] : null;
      final raw = data is Map
          ? ((data['vehicle'] as Map?) ?? data)
          : (res.data as Map?);
      if (raw == null) return null;
      return _tryParseVehicle(raw.cast<String, dynamic>(), 'getById($id)');
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) return null;
      AppLogger.w('getById($id) failed: ${e.message}', 'CAR_REPO');
      // Single-vehicle fetches: return null so callers (rebook, favorites) don't crash.
      return null;
    }
  }

  @override
  Future<List<CarModel>> getByIds(List<String> ids) async {
    if (ids.isEmpty) return const [];
    final results = await Future.wait(ids.map(getById));
    return results.whereType<CarModel>().toList();
  }

  /// The backend nests the vehicles list under `data` (sometimes as the array,
  /// sometimes as `data.vehicles`). This handles both shapes.
  List _extractList(dynamic body) {
    if (body is Map) {
      final data = body['data'];
      if (data is List) return data;
      if (data is Map) {
        final v = data['vehicles'];
        if (v is List) return v;
      }
    }
    return const [];
  }

  String _categoryParam(CarCategory category) {
    // Backend Vehicle schema accepts the same lowercase tokens.
    return category.name.toLowerCase();
  }
}

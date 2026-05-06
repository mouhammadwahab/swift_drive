import 'package:dio/dio.dart';

import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/utils/json_numbers.dart';
import '../../../core/utils/logger.dart';
import '../../favorite_repository.dart';

/// Resolves a vehicle id from a favorite subdoc: populated object, raw ObjectId
/// string, or extended JSON `{ "$oid": "..." }`.
String? _vehicleIdFromRef(dynamic vehicle) {
  if (vehicle == null) return null;
  if (vehicle is String) {
    final t = vehicle.trim();
    return t.isEmpty ? null : t;
  }
  if (vehicle is Map) {
    final raw = vehicle['_id'] ?? vehicle['id'];
    final id = parseIdLoose(raw);
    if (id != null && id.isNotEmpty) return id;
  }
  return null;
}

class RemoteFavoriteRepository implements FavoriteRepository {
  final Dio _dio = ApiClient.instance.dio;

  @override
  Future<Set<String>> getFavoriteVehicleIds() async {
    try {
      final res = await _dio.get(
        ApiEndpoints.favorites,
        queryParameters: const {'limit': 500, 'page': 1},
      );
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final list = (data?['favorites'] as List?) ?? const [];
      final ids = <String>{};
      var skipped = 0;
      for (final fav in list) {
        if (fav is! Map) {
          skipped++;
          continue;
        }
        final id = _vehicleIdFromRef(fav['vehicle']);
        if (id != null && id.isNotEmpty) {
          ids.add(id);
        } else {
          skipped++;
        }
      }
      if (skipped > 0) {
        AppLogger.w(
          'getFavoriteVehicleIds: skipped $skipped entr(y/ies) without vehicle id',
          'FAV_REPO',
        );
      }
      return ids;
    } on DioException catch (e) {
      AppLogger.w('getFavoriteVehicleIds failed: ${e.message}', 'FAV_REPO');
      return {};
    }
  }

  @override
  Future<void> add(String vehicleId) async {
    try {
      await _dio.post(ApiEndpoints.favorites, data: {'vehicleId': vehicleId});
    } on DioException catch (e) {
      throw AppException.fromDio(e, overrideCode: 'favorite_add');
    }
  }

  @override
  Future<void> remove(String vehicleId) async {
    try {
      await _dio.delete(ApiEndpoints.favoriteVehicle(vehicleId));
    } on DioException catch (e) {
      throw AppException.fromDio(e, overrideCode: 'favorite_remove');
    }
  }
}

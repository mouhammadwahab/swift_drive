import 'package:dio/dio.dart';

import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/utils/logger.dart';
import '../../../models/driver_model.dart';
import '../../../models/driver_review_model.dart';
import '../../driver_repository.dart';

class RemoteDriverRepository implements DriverRepository {
  final Dio _dio = ApiClient.instance.dio;

  @override
  Future<List<DriverModel>> listForShowroom(
    String ownerId, {
    DateTime? start,
    DateTime? end,
  }) async {
    if (ownerId.isEmpty) return const [];
    final params = <String, dynamic>{};
    if (start != null && end != null && end.isAfter(start)) {
      params['startDate'] = start.toIso8601String();
      params['endDate'] = end.toIso8601String();
    }
    try {
      final res = await _dio.get(
        ApiEndpoints.showroomDrivers(ownerId),
        queryParameters: params.isEmpty ? null : params,
      );
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final list = (data?['drivers'] as List?) ?? const [];
      return list
          .whereType<Map>()
          .map((m) => DriverModel.fromBackend(m.cast<String, dynamic>()))
          .toList();
    } on DioException catch (e) {
      AppLogger.w('listForShowroom($ownerId) failed: ${e.message}', 'DRIVER_REPO');
      return const [];
    }
  }

  @override
  Future<List<DriverReviewModel>> reviewsFor(String driverId) async {
    AppLogger.d('reviewsFor($driverId) is provider-only on the public API; returning []', 'DRIVER_REPO');
    return const [];
  }

  @override
  Future<void> submitDriverReview(
    String bookingId, {
    required int rating,
    required String comment,
    List<String>? tags,
  }) async {
    final body = <String, dynamic>{
      'rating': rating,
      'comment': comment,
      if (tags != null && tags.isNotEmpty) 'tags': tags,
    };
    try {
      await _dio.post(ApiEndpoints.submitDriverReview(bookingId), data: body);
    } on DioException catch (e) {
      throw AppException.fromDio(e, overrideCode: 'driver_review');
    }
  }
}

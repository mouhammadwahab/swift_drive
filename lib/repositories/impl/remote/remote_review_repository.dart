import 'package:dio/dio.dart';

import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/utils/logger.dart';
import '../../../models/review_model.dart';
import '../../review_repository.dart';

class RemoteReviewRepository implements ReviewRepository {
  final Dio _dio = ApiClient.instance.dio;

  @override
  Future<List<VehicleReviewModel>> getVehicleReviews(
    String vehicleId, {
    int limit = 10,
    int page = 1,
  }) async {
    if (vehicleId.isEmpty) return const [];
    try {
      final res = await _dio.get(
        ApiEndpoints.marketplaceVehicleReviews(vehicleId),
        queryParameters: {'limit': limit, 'page': page},
      );
      final data = (res.data is Map) ? res.data['data'] : null;
      final root = data is Map ? data : null;
      final list = (root?['reviews'] as List?) ?? const [];
      return list
          .whereType<Map>()
          .map((m) => VehicleReviewModel.fromBackend(m.cast<String, dynamic>()))
          .where((r) => r.id.isNotEmpty)
          .toList();
    } on DioException catch (e) {
      AppLogger.w('getVehicleReviews($vehicleId) failed: ${e.message}', 'REVIEWS');
      throw AppException.fromDio(e);
    }
  }

  @override
  Future<void> submitVehicleReview({
    required String bookingId,
    required int rating,
    required String comment,
    String? title,
  }) async {
    if (bookingId.isEmpty) return;
    try {
      await _dio.post(
        '/api/users/bookings/$bookingId/review',
        data: {
          'rating': rating,
          'comment': comment,
          if (title != null && title.trim().isNotEmpty) 'title': title.trim(),
        },
      );
    } on DioException catch (e) {
      AppLogger.w('submitVehicleReview($bookingId) failed: ${e.message}', 'REVIEWS');
      throw AppException.fromDio(e, overrideCode: 'review_submit');
    }
  }
}


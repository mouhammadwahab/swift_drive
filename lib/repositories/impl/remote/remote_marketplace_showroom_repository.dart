import 'package:dio/dio.dart';

import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/utils/logger.dart';
import '../../../models/driver_review_model.dart';
import '../../../models/showroom_analytics_model.dart';
import '../../marketplace_showroom_repository.dart';

class RemoteMarketplaceShowroomRepository implements MarketplaceShowroomRepository {
  final Dio _dio = ApiClient.instance.dio;

  @override
  Future<ShowroomAnalyticsModel?> analytics(String ownerId) async {
    if (ownerId.isEmpty) return null;
    try {
      final res = await _dio.get(ApiEndpoints.showroomAnalytics(ownerId));
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      if (data == null) return null;
      return ShowroomAnalyticsModel.fromBackend(data.cast<String, dynamic>());
    } on DioException catch (e) {
      AppLogger.w('analytics($ownerId) failed: ${e.message}', 'SHOWROOM_REPO');
      return null;
    }
  }

  @override
  Future<List<ShowroomReviewModel>> reviews(String ownerId, {int limit = 20}) async {
    if (ownerId.isEmpty) return const [];
    try {
      final res = await _dio.get(
        ApiEndpoints.showroomReviews(ownerId),
        queryParameters: {'limit': limit},
      );
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final list = (data?['reviews'] as List?) ?? const [];
      return list
          .whereType<Map>()
          .map((m) => ShowroomReviewModel.fromBackend(m.cast<String, dynamic>()))
          .toList();
    } on DioException catch (e) {
      AppLogger.w('reviews($ownerId) failed: ${e.message}', 'SHOWROOM_REPO');
      return const [];
    }
  }
}

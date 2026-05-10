import '../models/driver_review_model.dart';
import '../models/showroom_analytics_model.dart';

/// Public showroom (service provider) endpoints used by the mobile detail
/// screen — analytics + recent reviews.
abstract class MarketplaceShowroomRepository {
  Future<ShowroomAnalyticsModel?> analytics(String ownerId);
  Future<List<ShowroomReviewModel>> reviews(String ownerId, {int limit = 20});
}

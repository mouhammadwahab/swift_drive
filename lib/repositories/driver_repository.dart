import '../models/driver_model.dart';
import '../models/driver_review_model.dart';

/// Customer-side driver operations: list available drivers for a showroom,
/// fetch a driver profile, list reviews, and submit a review for a completed
/// chauffeur booking.
abstract class DriverRepository {
  /// Returns drivers for a showroom (`status == 'active'`). When [start]/[end]
  /// are provided, the backend marks drivers booked on overlapping chauffeur
  /// trips with `available = false`.
  Future<List<DriverModel>> listForShowroom(
    String ownerId, {
    DateTime? start,
    DateTime? end,
  });

  Future<List<DriverReviewModel>> reviewsFor(String driverId);

  /// Submit a review for a completed chauffeur booking. Throws on failure.
  Future<void> submitDriverReview(
    String bookingId, {
    required int rating,
    required String comment,
    List<String>? tags,
  });
}

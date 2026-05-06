import '../models/review_model.dart';

abstract class ReviewRepository {
  Future<List<VehicleReviewModel>> getVehicleReviews(
    String vehicleId, {
    int limit = 10,
    int page = 1,
  });

  Future<void> submitVehicleReview({
    required String bookingId,
    required int rating,
    required String comment,
    String? title,
  });
}


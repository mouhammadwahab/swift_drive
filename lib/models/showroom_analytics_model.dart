import 'driver_model.dart';

/// Aggregated metrics for a showroom (service provider) used by the mobile
/// "Showroom detail" screen. Backed by GET
/// `/api/marketplace/showrooms/:ownerId/analytics`.
class ShowroomAnalyticsModel {
  final String? showroomId;
  final String? showroomName;

  final double avgRating;
  final int totalReviews;

  final int totalBookings;
  final int completedBookings;
  final int activeBookings;
  final int chauffeurBookings;
  final int selfDriveBookings;

  final List<DriverModel> topDrivers;

  const ShowroomAnalyticsModel({
    this.showroomId,
    this.showroomName,
    this.avgRating = 0,
    this.totalReviews = 0,
    this.totalBookings = 0,
    this.completedBookings = 0,
    this.activeBookings = 0,
    this.chauffeurBookings = 0,
    this.selfDriveBookings = 0,
    this.topDrivers = const [],
  });

  factory ShowroomAnalyticsModel.fromBackend(Map<String, dynamic> map) {
    final provider = map['provider'];
    String? id;
    String? name;
    double avg = 0;
    int reviewsCount = 0;
    if (provider is Map) {
      id = (provider['id'] ?? provider['_id'])?.toString();
      name = provider['companyName'] as String?;
      final r = provider['rating'];
      if (r is Map) {
        avg = ((r['overall'] as num?) ?? 0).toDouble();
        reviewsCount = ((r['totalReviews'] as num?) ?? 0).toInt();
      }
    }

    final apiReviewsCount = (map['reviewsCount'] as num?)?.toInt();
    if (apiReviewsCount != null && apiReviewsCount > reviewsCount) {
      reviewsCount = apiReviewsCount;
    }

    final bookings = map['bookings'];
    int total = 0;
    int completed = 0;
    int active = 0;
    int chauffeur = 0;
    int selfDrive = 0;
    if (bookings is Map) {
      total = ((bookings['total'] as num?) ?? 0).toInt();
      completed = ((bookings['completed'] as num?) ?? 0).toInt();
      active = ((bookings['active'] as num?) ?? 0).toInt();
      chauffeur = ((bookings['chauffeur'] as num?) ?? 0).toInt();
      selfDrive = ((bookings['selfDrive'] as num?) ?? 0).toInt();
    }

    final topDriversRaw = map['topDrivers'];
    final topDrivers = topDriversRaw is List
        ? topDriversRaw
            .whereType<Map>()
            .map((m) => DriverModel.fromBackend(m.cast<String, dynamic>()))
            .toList()
        : <DriverModel>[];

    return ShowroomAnalyticsModel(
      showroomId: id,
      showroomName: name,
      avgRating: avg,
      totalReviews: reviewsCount,
      totalBookings: total,
      completedBookings: completed,
      activeBookings: active,
      chauffeurBookings: chauffeur,
      selfDriveBookings: selfDrive,
      topDrivers: topDrivers,
    );
  }
}

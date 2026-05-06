import '../core/constants/app_assets.dart';
import '../models/car_model.dart';
import '../models/showroom_model.dart';

/// Synthesizes [ShowroomModel]s from a flat list of vehicles by grouping them
/// on `ownerId` (or, if missing, `ownerName`). The backend doesn't currently
/// expose a `/api/showrooms` endpoint, so until it does the carousel on Home
/// is derived client-side from whatever cars are already cached in
/// `HomeController.all`.
class ShowroomRepository {
  static const ShowroomRepository instance = ShowroomRepository._();
  const ShowroomRepository._();

  /// Groups [cars] by their service-provider and turns each group into a
  /// `ShowroomModel`. Stable ordering: the showroom with the most vehicles
  /// (or, ties broken by, highest average rating) comes first so the most
  /// "interesting" providers surface in the Home carousel first.
  List<ShowroomModel> fromCars(List<CarModel> cars) {
    if (cars.isEmpty) return const [];
    final groups = <String, List<CarModel>>{};
    for (final car in cars) {
      final key = (car.ownerId?.isNotEmpty ?? false)
          ? car.ownerId!
          : (car.ownerCompany?.isNotEmpty ?? false)
              ? 'name:${car.ownerCompany}'
              : (car.ownerName?.isNotEmpty ?? false)
                  ? 'name:${car.ownerName}'
                  : 'unknown';
      groups.putIfAbsent(key, () => []).add(car);
    }
    final showrooms = <ShowroomModel>[];
    for (final entry in groups.entries) {
      final group = entry.value;
      if (group.isEmpty) continue;
      final first = group.first;
      final name = (first.ownerCompany?.isNotEmpty ?? false)
          ? first.ownerCompany!
          : (first.ownerName?.isNotEmpty ?? false)
              ? first.ownerName!
              : 'Independent owner';
      final city = (first.ownerCity?.isNotEmpty ?? false)
          ? first.ownerCity!
          : first.location.city;
      // Average the per-car rating; ignore unrated cars (rating == 0).
      final rated = group.where((c) => c.rating.average > 0).toList();
      final avg = rated.isEmpty
          ? 0.0
          : rated
                  .map((c) => c.rating.average)
                  .fold<double>(0, (sum, v) => sum + v) /
              rated.length;
      final reviews = group.fold<int>(0, (sum, c) => sum + c.rating.count);
      // Prefer the first car's primary image for the cover so the carousel
      // shows real inventory instead of a generic asset.
      final cover = first.primaryImage.isNotEmpty
          ? first.primaryImage
          : AppAssets.showroomCover;
      showrooms.add(ShowroomModel(
        id: entry.key,
        name: name,
        city: city,
        address: city.isEmpty ? '—' : city,
        coverImage: cover,
        rating: double.parse(avg.toStringAsFixed(1)),
        reviewsCount: reviews,
        carIds: group.map((c) => c.id).toList(),
      ));
    }
    showrooms.sort((a, b) {
      final byCount = b.carIds.length.compareTo(a.carIds.length);
      if (byCount != 0) return byCount;
      return b.rating.compareTo(a.rating);
    });
    return showrooms;
  }
}

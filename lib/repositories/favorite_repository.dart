abstract class FavoriteRepository {
  Future<Set<String>> getFavoriteVehicleIds();

  Future<void> add(String vehicleId);

  Future<void> remove(String vehicleId);
}

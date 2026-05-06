import 'package:geocoding/geocoding.dart';
import 'package:geolocator/geolocator.dart';

import 'storage_service.dart';

/// Resolves a short "City, Country" label for the home header with caching.
class LocationLabelService {
  LocationLabelService._();

  static const _cacheKey = 'home_location_label_v1';

  static Future<String> resolveHomeLabel() async {
    final cached = await StorageService.instance.getString(_cacheKey);
    final fallback = cached ?? 'Location unavailable';

    var perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied) {
      perm = await Geolocator.requestPermission();
    }
    if (perm == LocationPermission.denied ||
        perm == LocationPermission.deniedForever) {
      return fallback;
    }

    try {
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.low,
          timeLimit: Duration(seconds: 12),
        ),
      );
      final places = await placemarkFromCoordinates(
        pos.latitude,
        pos.longitude,
      );
      if (places.isEmpty) return fallback;
      final p = places.first;
      final city = p.locality ?? p.subAdministrativeArea ?? '';
      final country = p.country ?? '';
      if (city.isEmpty && country.isEmpty) return fallback;
      final label = city.isNotEmpty && country.isNotEmpty
          ? '$city, $country'
          : (city.isNotEmpty ? city : country);
      await StorageService.instance.setString(_cacheKey, label);
      return label;
    } catch (_) {
      return fallback;
    }
  }
}

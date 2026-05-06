import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:get/get.dart';
import 'package:latlong2/latlong.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/utils/formatters.dart';
import '../../../controllers/home_controller.dart';
import '../../../models/car_model.dart';
import '../../widgets/inputs/figma_search_field.dart';

/// Explore tab - shows cars on an OpenStreetMap. Uses synthetic offsets around
/// each car's city centre because the car model doesn't carry lat/lng.
class ExploreScreen extends StatefulWidget {
  const ExploreScreen({super.key});

  @override
  State<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends State<ExploreScreen> {
  final MapController _map = MapController();
  final TextEditingController _search = TextEditingController();
  CarModel? _selected;

  static const Map<String, LatLng> _cityCenters = {
    'lahore': LatLng(31.5204, 74.3587),
    'karachi': LatLng(24.8607, 67.0011),
    'islamabad': LatLng(33.6844, 73.0479),
    'rawalpindi': LatLng(33.5651, 73.0169),
    'multan': LatLng(30.1575, 71.5249),
    'peshawar': LatLng(34.0151, 71.5249),
    'faisalabad': LatLng(31.4504, 73.1350),
    'dubai': LatLng(25.2048, 55.2708),
    'london': LatLng(51.5074, -0.1278),
    'new york': LatLng(40.7128, -74.0060),
  };

  static const LatLng _fallback = LatLng(31.5204, 74.3587);

  LatLng _carLatLng(CarModel car, int index) {
    final city = car.location.city.toLowerCase().trim();
    final centre = _cityCenters[city] ?? _fallback;
    final r = Random(car.id.hashCode ^ index);
    final dx = (r.nextDouble() - 0.5) * 0.04;
    final dy = (r.nextDouble() - 0.5) * 0.04;
    return LatLng(centre.latitude + dy, centre.longitude + dx);
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ctrl = Get.find<HomeController>();
    return Scaffold(
      backgroundColor: Colors.white,
      body: Obx(() {
        final cars = ctrl.all
            .where((c) =>
                _search.text.isEmpty ||
                c.displayName
                    .toLowerCase()
                    .contains(_search.text.toLowerCase()) ||
                c.location.city
                    .toLowerCase()
                    .contains(_search.text.toLowerCase()))
            .toList();
        final markers = <Marker>[];
        for (int i = 0; i < cars.length; i++) {
          final car = cars[i];
          final point = _carLatLng(car, i);
          markers.add(Marker(
            point: point,
            width: 80,
            height: 60,
            child: GestureDetector(
              onTap: () => setState(() => _selected = car),
              child: _PriceMarker(
                price: AppFormat.money(car.pricing.daily),
                selected: _selected?.id == car.id,
              ),
            ),
          ));
        }

        final initialCentre = cars.isNotEmpty
            ? _carLatLng(cars.first, 0)
            : _fallback;

        return Stack(
          children: [
            FlutterMap(
              mapController: _map,
              options: MapOptions(
                initialCenter: initialCentre,
                initialZoom: 12,
                interactionOptions: const InteractionOptions(
                  flags: InteractiveFlag.all & ~InteractiveFlag.rotate,
                ),
                onTap: (_, __) => setState(() => _selected = null),
              ),
              children: [
                TileLayer(
                  urlTemplate:
                      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'com.swiftdrive.app',
                ),
                MarkerLayer(markers: markers),
              ],
            ),
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              child: SafeArea(
                bottom: false,
                child: Padding(
                  padding: const EdgeInsets.all(AppSizes.pagePadding),
                  child: Row(
                    children: [
                      _RoundButton(
                        icon: Icons.arrow_back,
                        onTap: () => Navigator.maybePop(context),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: FigmaSearchField(
                          controller: _search,
                          hint: 'Search location or car',
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            Positioned(
              right: 12,
              bottom: _selected == null ? 30 : 200,
              child: Column(
                children: [
                  _RoundButton(
                    icon: Icons.add,
                    onTap: () => _map.move(_map.camera.center,
                        _map.camera.zoom + 1),
                  ),
                  const SizedBox(height: 8),
                  _RoundButton(
                    icon: Icons.remove,
                    onTap: () => _map.move(_map.camera.center,
                        _map.camera.zoom - 1),
                  ),
                  const SizedBox(height: 8),
                  _RoundButton(
                    icon: Icons.my_location,
                    onTap: () => _map.move(initialCentre, 13),
                  ),
                ],
              ),
            ),
            if (_selected != null)
              Positioned(
                left: 16,
                right: 16,
                bottom: 24,
                child: _CarPreviewCard(
                  car: _selected!,
                  onClose: () => setState(() => _selected = null),
                  onView: () => Get.toNamed(AppRoutes.carDetail,
                      arguments: _selected),
                ),
              ),
          ],
        );
      }),
    );
  }
}

class _RoundButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  const _RoundButton({required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      shape: const CircleBorder(),
      elevation: 4,
      shadowColor: Colors.black.withValues(alpha: 0.15),
      child: InkWell(
        onTap: onTap,
        customBorder: const CircleBorder(),
        child: SizedBox(
          width: 44,
          height: 44,
          child: Icon(icon, color: AppColors.primary),
        ),
      ),
    );
  }
}

class _PriceMarker extends StatelessWidget {
  final String price;
  final bool selected;
  const _PriceMarker({required this.price, required this.selected});

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          decoration: BoxDecoration(
            color: selected ? AppColors.primary : Colors.white,
            borderRadius: BorderRadius.circular(99),
            border: Border.all(color: AppColors.primary, width: 1.5),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.15),
                blurRadius: 6,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Text(
            price,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: selected ? Colors.white : AppColors.primary,
            ),
          ),
        ),
        Container(
          width: 14,
          height: 14,
          decoration: BoxDecoration(
            color: selected ? AppColors.primary : Colors.white,
            shape: BoxShape.circle,
            border: Border.all(color: AppColors.primary, width: 2),
          ),
        ),
      ],
    );
  }
}

class _CarPreviewCard extends StatelessWidget {
  final CarModel car;
  final VoidCallback onClose;
  final VoidCallback onView;
  const _CarPreviewCard({
    required this.car,
    required this.onClose,
    required this.onView,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      elevation: 8,
      shadowColor: Colors.black.withValues(alpha: 0.18),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: Image.asset(
                car.primaryImage,
                width: 90,
                height: 70,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => Container(
                  width: 90,
                  height: 70,
                  color: AppColors.primaryTint,
                  alignment: Alignment.center,
                  child: const Icon(Icons.directions_car,
                      color: AppColors.primary),
                ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          car.displayName,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      InkWell(
                        onTap: onClose,
                        child: const Icon(Icons.close,
                            size: 18, color: AppColors.textMuted),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      const Icon(Icons.location_on_outlined,
                          size: 12, color: AppColors.textMuted),
                      const SizedBox(width: 2),
                      Expanded(
                        child: Text(
                          car.location.city,
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textMuted,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      RichText(
                        text: TextSpan(
                          children: [
                            TextSpan(
                              text: AppFormat.money(car.pricing.daily),
                              style: const TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primary,
                              ),
                            ),
                            const TextSpan(
                              text: '/day',
                              style: TextStyle(
                                fontSize: 11,
                                color: AppColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const Spacer(),
                      FilledButton(
                        onPressed: onView,
                        style: FilledButton.styleFrom(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 8),
                          minimumSize: Size.zero,
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        ),
                        child: const Text(
                          'View',
                          style: TextStyle(fontSize: 12),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

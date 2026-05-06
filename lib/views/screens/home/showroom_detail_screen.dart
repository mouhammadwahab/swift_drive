import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../models/car_model.dart';
import '../../../models/showroom_model.dart';
import '../../../repositories/car_repository.dart';
import '../../widgets/cards/figma_car_card.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/states/empty_view.dart';
import '../../widgets/states/loading_view.dart';

class ShowroomDetailScreen extends StatefulWidget {
  final ShowroomModel showroom;
  const ShowroomDetailScreen({super.key, required this.showroom});

  @override
  State<ShowroomDetailScreen> createState() => _ShowroomDetailScreenState();
}

class _ShowroomDetailScreenState extends State<ShowroomDetailScreen> {
  late Future<List<CarModel>> _cars;

  @override
  void initState() {
    super.initState();
    _cars = Get.find<CarRepository>().getByIds(widget.showroom.carIds);
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.showroom;
    return Scaffold(
      backgroundColor: Colors.white,
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          BlueHeader(
            title: 'Showroom',
            bottom: _ShowroomHero(showroom: s),
          ),
          const SizedBox(height: 18),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
            child: Row(
              children: const [
                Text(
                  'Cars at this showroom',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
                Spacer(),
                Text(
                  'See All',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.primary,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          FutureBuilder<List<CarModel>>(
            future: _cars,
            builder: (context, snap) {
              if (!snap.hasData) {
                return const SizedBox(height: 200, child: LoadingView());
              }
              final list = snap.data!;
              if (list.isEmpty) {
                return const Padding(
                  padding: EdgeInsets.symmetric(vertical: 24),
                  child: EmptyView(
                    icon: Icons.directions_car_outlined,
                    title: 'No cars listed yet',
                  ),
                );
              }
              return Padding(
                padding:
                    const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
                child: Column(
                  children: [
                    for (final car in list) ...[
                      FigmaCarCardWithFavourites(
                        car: car,
                        showroomName: s.name,
                        showroomMeta: s.city,
                        onTap: () => Get.toNamed(AppRoutes.carDetail,
                            arguments: car),
                      ),
                      const SizedBox(height: 14),
                    ],
                  ],
                ),
              );
            },
          ),
          const SizedBox(height: 32),
        ],
      ),
    );
  }
}

class _ShowroomHero extends StatelessWidget {
  final ShowroomModel showroom;
  const _ShowroomHero({required this.showroom});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.08),
            blurRadius: 20,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      padding: const EdgeInsets.all(12),
      child: Row(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: Image.asset(
              showroom.coverImage,
              width: 90,
              height: 90,
              fit: BoxFit.cover,
              errorBuilder: (_, __, ___) => Container(
                width: 90,
                height: 90,
                color: AppColors.primaryTint,
                alignment: Alignment.center,
                child: const Icon(Icons.storefront, color: AppColors.primary),
              ),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  showroom.name,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 4),
                Row(
                  children: [
                    const Icon(Icons.star, size: 14, color: AppColors.star),
                    const SizedBox(width: 2),
                    Text(
                      '${showroom.rating}',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    Text(
                      ' (${showroom.reviewsCount})',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Row(
                  children: [
                    const Icon(
                      Icons.location_on_outlined,
                      size: 14,
                      color: AppColors.textMuted,
                    ),
                    const SizedBox(width: 4),
                    Expanded(
                      child: Text(
                        '${showroom.city} - ${showroom.address}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

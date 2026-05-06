import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/auth_controller.dart';
import '../../../controllers/home_controller.dart';
import '../../../controllers/shell_nav_controller.dart';
import '../../../models/enums.dart';
import '../../../models/showroom_model.dart';
import '../../../repositories/showroom_repository.dart';
import '../../../services/location_label_service.dart';
import '../../widgets/cards/figma_car_card.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/inputs/figma_search_field.dart';
import '../../widgets/states/empty_view.dart';
import '../../widgets/states/error_view.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final ctrl = Get.find<HomeController>();
    return Scaffold(
      backgroundColor: Colors.white,
      body: RefreshIndicator(
        onRefresh: ctrl.refreshAll,
        child: CustomScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          slivers: [
            const SliverToBoxAdapter(child: _HomeHeader()),
            const SliverToBoxAdapter(child: SizedBox(height: 18)),
            SliverToBoxAdapter(child: _CategoryTabs(controller: ctrl)),
            const SliverToBoxAdapter(child: SizedBox(height: 22)),
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
                child: _SectionTitle(
                  title: 'Featured Showrooms',
                  action: 'View All',
                ),
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 12)),
            const SliverToBoxAdapter(child: _ShowroomList()),
            const SliverToBoxAdapter(child: SizedBox(height: 22)),
            const SliverToBoxAdapter(
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
                child: _SectionTitle(
                  title: 'Featured Cars',
                  action: 'See All',
                ),
              ),
            ),
            const SliverToBoxAdapter(child: SizedBox(height: 12)),
            _FeaturedCars(controller: ctrl),
            const SliverToBoxAdapter(child: SizedBox(height: 32)),
          ],
        ),
      ),
    );
  }
}

class _HomeHeader extends StatefulWidget {
  const _HomeHeader();

  @override
  State<_HomeHeader> createState() => _HomeHeaderState();
}

class _HomeHeaderState extends State<_HomeHeader> {
  String _locationLabel = 'Getting location…';

  @override
  void initState() {
    super.initState();
    LocationLabelService.resolveHomeLabel().then((label) {
      if (mounted) setState(() => _locationLabel = label);
    });
  }

  @override
  Widget build(BuildContext context) {
    final auth = Get.find<AuthController>();
    final topPadding = MediaQuery.of(context).padding.top;
    return Container(
      width: double.infinity,
      padding: EdgeInsets.fromLTRB(20, 16 + topPadding, 20, 28),
      decoration: const BoxDecoration(
        gradient: AppColors.headerGradient,
        borderRadius: BorderRadius.vertical(
          bottom: Radius.circular(AppSizes.headerCurve),
        ),
      ),
      child: Column(
        children: [
          Row(
            children: [
              Obx(() {
                final photo = auth.displayPhotoUrl;
                final initials = auth.displayInitials;
                final hasNetwork = photo != null &&
                    (photo.startsWith('http://') ||
                        photo.startsWith('https://'));
                return Material(
                  color: Colors.transparent,
                  child: InkWell(
                    onTap: () {
                      if (Get.isRegistered<ShellNavController>()) {
                        ShellNavController.to.goToTab(3);
                      }
                    },
                    borderRadius: BorderRadius.circular(24),
                    child: CircleAvatar(
                      radius: 22,
                      backgroundColor: Colors.white,
                      backgroundImage:
                          hasNetwork ? CachedNetworkImageProvider(photo) : null,
                      child: hasNetwork
                          ? null
                          : Text(
                              initials,
                              style: const TextStyle(
                                color: AppColors.primary,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                    ),
                  ),
                );
              }),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Obx(() {
                      final first = auth.displayFirstName;
                      return Text(
                        auth.firebaseUser.value == null
                            ? 'Welcome'
                            : 'Hi, $first',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 15,
                          fontWeight: FontWeight.w600,
                        ),
                      );
                    }),
                    const SizedBox(height: 2),
                    Row(
                      children: [
                        const Icon(
                          Icons.location_on,
                          size: 14,
                          color: Colors.white70,
                        ),
                        const SizedBox(width: 3),
                        Expanded(
                          child: Text(
                            _locationLabel,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                              color: Colors.white.withValues(alpha: 0.85),
                              fontSize: 12,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              CircleIconButton(
                icon: Icons.notifications_outlined,
                onTap: () => Get.toNamed(AppRoutes.notifications),
              ),
              const SizedBox(width: 10),
              CircleIconButton(
                icon: Icons.favorite_border,
                onTap: () {
                  if (Get.find<AuthController>().firebaseUser.value == null) {
                    AppSnackBar.warning('Please log in to view saved cars.');
                    return;
                  }
                  Get.toNamed(AppRoutes.favorites);
                },
              ),
            ],
          ),
          const SizedBox(height: 18),
          FigmaSearchField(
            hint: 'Search cars, brands, cities',
            readOnly: true,
            onTap: () => Get.toNamed(AppRoutes.search),
            onFilterTap: () => Get.toNamed(AppRoutes.search),
          ),
        ],
      ),
    );
  }
}

class _CategoryTabs extends StatelessWidget {
  final HomeController controller;
  const _CategoryTabs({required this.controller});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
      child: SizedBox(
        height: 36,
        child: Obx(() {
          final selected = controller.selectedCategory.value;
          return ListView.separated(
            scrollDirection: Axis.horizontal,
            itemCount: CarCategory.values.length + 1,
            separatorBuilder: (_, __) => const SizedBox(width: 10),
            itemBuilder: (context, i) {
              if (i == 0) {
                return _CategoryChip(
                  label: 'All',
                  selected: selected == null,
                  onTap: () => controller.selectCategory(null),
                );
              }
              final cat = CarCategory.values[i - 1];
              return _CategoryChip(
                label: cat.label,
                selected: selected == cat,
                onTap: () =>
                    controller.selectCategory(selected == cat ? null : cat),
              );
            },
          );
        }),
      ),
    );
  }
}

class _CategoryChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;
  const _CategoryChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.primary : Colors.white,
      borderRadius: BorderRadius.circular(20),
      child: InkWell(
        borderRadius: BorderRadius.circular(20),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
          decoration: BoxDecoration(
            border: Border.all(
              color: selected ? AppColors.primary : const Color(0xFFE5E7EB),
            ),
            borderRadius: BorderRadius.circular(20),
          ),
          child: Center(
            child: Text(
              label,
              style: TextStyle(
                color: selected ? Colors.white : AppColors.textPrimary,
                fontSize: 13,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String title;
  final String? action;
  const _SectionTitle({required this.title, this.action});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
        ),
        if (action != null)
          Text(
            action!,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.primary,
            ),
          ),
      ],
    );
  }
}

class _ShowroomList extends StatelessWidget {
  const _ShowroomList();

  @override
  Widget build(BuildContext context) {
    final ctrl = Get.find<HomeController>();
    return Obx(() {
      final showrooms = ShowroomRepository.instance.fromCars(ctrl.all);
      if (showrooms.isEmpty) {
        return const SizedBox.shrink();
      }
      return SizedBox(
        height: 110,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          padding:
              const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
          itemCount: showrooms.length,
          separatorBuilder: (_, __) => const SizedBox(width: 12),
          itemBuilder: (context, i) => _ShowroomCard(showroom: showrooms[i]),
        ),
      );
    });
  }
}

class _ShowroomCard extends StatelessWidget {
  final ShowroomModel showroom;
  const _ShowroomCard({required this.showroom});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 230,
      child: Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => Get.toNamed(AppRoutes.showroomDetail, arguments: showroom),
          child: Container(
            decoration: BoxDecoration(
              color: Colors.white,
              border: Border.all(color: const Color(0xFFEEF1F6)),
              borderRadius: BorderRadius.circular(16),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.04),
                  blurRadius: 12,
                  offset: const Offset(0, 4),
                ),
              ],
            ),
            padding: const EdgeInsets.all(10),
            child: Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: _ShowroomCover(
                    source: showroom.coverImage,
                    size: 76,
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        showroom.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          const Icon(
                            Icons.star,
                            size: 12,
                            color: AppColors.star,
                          ),
                          const SizedBox(width: 2),
                          Text(
                            '${showroom.rating}',
                            style: const TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          Text(
                            ' (${showroom.reviewsCount})',
                            style: const TextStyle(
                              fontSize: 11,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Text(
                        showroom.city,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Renders a showroom thumbnail. Accepts either an asset path or a network
/// URL since synthesized showrooms now reuse the first vehicle's image.
class _ShowroomCover extends StatelessWidget {
  final String source;
  final double size;
  const _ShowroomCover({required this.source, required this.size});

  @override
  Widget build(BuildContext context) {
    final isNetwork =
        source.startsWith('http://') || source.startsWith('https://');
    Widget fallback() => Container(
          width: size,
          height: size,
          color: AppColors.primaryTint,
          alignment: Alignment.center,
          child: const Icon(Icons.storefront, color: AppColors.primary),
        );
    if (source.isEmpty) return fallback();
    if (isNetwork) {
      return CachedNetworkImage(
        imageUrl: source,
        width: size,
        height: size,
        fit: BoxFit.cover,
        placeholder: (_, __) => Container(
          width: size,
          height: size,
          color: AppColors.primaryTint,
        ),
        errorWidget: (_, __, ___) => fallback(),
      );
    }
    return Image.asset(
      source,
      width: size,
      height: size,
      fit: BoxFit.cover,
      errorBuilder: (_, __, ___) => fallback(),
    );
  }
}

class _FeaturedCars extends StatelessWidget {
  final HomeController controller;
  const _FeaturedCars({required this.controller});

  @override
  Widget build(BuildContext context) {
    return Obx(() {
      if (controller.error.value != null && controller.all.isEmpty) {
        return SliverToBoxAdapter(
          child: SizedBox(
            height: 220,
            child: ErrorStateView(
              message: controller.error.value,
              onRetry: controller.refreshAll,
            ),
          ),
        );
      }
      if (controller.isLoading.value && controller.all.isEmpty) {
        return SliverToBoxAdapter(
          child: SizedBox(
            height: 280,
            child: Center(
              child: CircularProgressIndicator(
                color: AppColors.primary.withValues(alpha: 0.6),
              ),
            ),
          ),
        );
      }
      final cars = controller.all.toList();
      if (cars.isEmpty) {
        final filtered = controller.hasActiveCarFilters;
        return SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 32),
            child: EmptyView(
              icon: Icons.directions_car_outlined,
              title: filtered
                  ? 'No cars match this filter'
                  : 'No cars available',
            ),
          ),
        );
      }
      return SliverPadding(
        padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
        sliver: SliverList.separated(
          itemCount: cars.length,
          separatorBuilder: (_, __) => const SizedBox(height: 14),
          itemBuilder: (context, i) {
            final car = cars[i];
            return FigmaCarCardWithFavourites(
              car: car,
              showroomName: car.providerDisplayName,
              showroomMeta: car.providerCity,
              onTap: () =>
                  Get.toNamed(AppRoutes.carDetail, arguments: car),
            );
          },
        ),
      );
    });
  }
}

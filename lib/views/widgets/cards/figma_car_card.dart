import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/theme/app_colors.dart';
import '../../../controllers/auth_controller.dart';
import '../../../controllers/favorites_controller.dart';
import '../../../core/constants/app_assets.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../models/car_model.dart';

/// Big car card matching the new Figma design:
/// - Light surface, rounded corners, soft shadow.
/// - Top image area with a small "showroom badge" pill on the left,
///   a heart toggle on the right, and a yellow star+rating chip bottom-left.
/// - Below the image: name, subtitle, price.
/// - A divider then 3 feature pills (transmission, fuel, seats).
/// - Optional [actions] row pinned to the bottom.
class FigmaCarCard extends StatelessWidget {
  final CarModel car;
  final VoidCallback? onTap;
  final bool favourite;
  final ValueChanged<bool>? onFavouriteChanged;
  final String? showroomName;
  final String? showroomMeta;
  final List<Widget> actions;

  const FigmaCarCard({
    super.key,
    required this.car,
    this.onTap,
    this.favourite = false,
    this.onFavouriteChanged,
    this.showroomName,
    this.showroomMeta,
    this.actions = const [],
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(AppSizes.radiusXl),
      clipBehavior: Clip.antiAlias,
      elevation: 0,
      child: Ink(
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(AppSizes.radiusXl),
          border: Border.all(color: AppColors.outline.withValues(alpha: 0.85)),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.04),
              blurRadius: 18,
              offset: const Offset(0, 6),
            ),
          ],
        ),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(AppSizes.radiusXl),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                _imageStack(context),
                const SizedBox(height: 12),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            car.displayName,
                            style: theme.textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.w700,
                              fontSize: 17,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                          const SizedBox(height: 2),
                          Text(
                            car.description?.isNotEmpty == true
                                ? car.description!
                                : '${car.displayName} - Power Meets Elegance.',
                            style: theme.textTheme.bodySmall?.copyWith(
                              color: AppColors.textMuted,
                            ),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 12),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        RichText(
                          text: TextSpan(
                            style: theme.textTheme.titleMedium?.copyWith(
                              color: AppColors.primary,
                              fontWeight: FontWeight.w700,
                              fontSize: 18,
                            ),
                            children: [
                              TextSpan(
                                text: AppFormat.moneyCompact(car.pricing.daily),
                              ),
                              TextSpan(
                                text: '/hr',
                                style: theme.textTheme.bodySmall?.copyWith(
                                  color: AppColors.textMuted,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                Divider(height: 1, color: AppColors.outline.withValues(alpha: 0.85)),
                const SizedBox(height: 12),
                _features(context),
                if (actions.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      for (int i = 0; i < actions.length; i++) ...[
                        if (i > 0) const SizedBox(width: 10),
                        Expanded(child: actions[i]),
                      ],
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _imageStack(BuildContext context) {
    return AspectRatio(
      aspectRatio: 16 / 10,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(AppSizes.radiusLg),
        child: Stack(
          children: [
            Positioned.fill(
              child: Container(
                color: AppColors.surfaceVariant,
                child: _carImage(context, car.primaryImage),
              ),
            ),
            if (showroomName != null)
              Positioned(
                top: 10,
                left: 10,
                child: _ShowroomBadge(name: showroomName!, meta: showroomMeta),
              ),
            Positioned(
              top: 10,
              right: 10,
              child: _HeartButton(
                value: favourite,
                onChanged: onFavouriteChanged,
              ),
            ),
            Positioned(
              left: 10,
              bottom: 10,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.08),
                      blurRadius: 6,
                      offset: const Offset(0, 2),
                    ),
                  ],
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.star, size: 14, color: AppColors.star),
                    const SizedBox(width: 3),
                    Text(
                      car.rating.average == 0
                          ? '4.9'
                          : car.rating.average.toStringAsFixed(1),
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _features(BuildContext context) {
    final s = car.specifications;
    return Row(
      children: [
        Expanded(
          child: _FeatureChip(
            icon: Icons.settings_input_component_outlined,
            label: _capitalize(s.transmission),
          ),
        ),
        Expanded(
          child: _FeatureChip(
            icon: Icons.local_gas_station_outlined,
            label: _capitalize(s.fuelType),
          ),
        ),
        Expanded(
          child: _FeatureChip(
            icon: Icons.person_outline,
            label: '${s.seats} Seats',
          ),
        ),
      ],
    );
  }

  String _capitalize(String s) =>
      s.isEmpty ? s : (s[0].toUpperCase() + s.substring(1));
}

class _ShowroomBadge extends StatelessWidget {
  final String name;
  final String? meta;
  const _ShowroomBadge({required this.name, this.meta});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(4, 4, 10, 4),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(40),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.08),
            blurRadius: 6,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          ClipOval(
            child: Image.asset(
              AppAssets.showroomCover,
              width: 28,
              height: 28,
              fit: BoxFit.cover,
              errorBuilder: (_, __, ___) => Container(
                width: 28,
                height: 28,
                color: AppColors.primaryTint,
                alignment: Alignment.center,
                child: const Icon(
                  Icons.storefront,
                  size: 14,
                  color: AppColors.primary,
                ),
              ),
            ),
          ),
          const SizedBox(width: 8),
          Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                name,
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
              if (meta != null)
                Text(
                  meta!,
                  style: const TextStyle(
                    fontSize: 9,
                    color: AppColors.textMuted,
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _HeartButton extends StatefulWidget {
  final bool value;
  final ValueChanged<bool>? onChanged;
  const _HeartButton({required this.value, this.onChanged});

  @override
  State<_HeartButton> createState() => _HeartButtonState();
}

class _HeartButtonState extends State<_HeartButton> {
  /// Local state only when [onChanged] is null (uncontrolled).
  late bool _local = widget.value;

  @override
  void didUpdateWidget(_HeartButton oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.onChanged == null && oldWidget.value != widget.value) {
      _local = widget.value;
    }
  }

  bool get _filled =>
      widget.onChanged != null ? widget.value : _local;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      shape: const CircleBorder(),
      elevation: 1,
      shadowColor: Colors.black.withValues(alpha: 0.08),
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: () {
          if (widget.onChanged != null) {
            widget.onChanged!(!widget.value);
          } else {
            setState(() => _local = !_local);
          }
        },
        child: SizedBox(
          width: 36,
          height: 36,
          child: Icon(
            _filled ? Icons.favorite : Icons.favorite_border,
            size: 18,
            color: AppColors.danger,
          ),
        ),
      ),
    );
  }
}

/// Home/search/showroom list entry: heart uses [FavoritesController] like
/// [CarDetailScreen].
class FigmaCarCardWithFavourites extends StatelessWidget {
  final CarModel car;
  final VoidCallback? onTap;
  final String? showroomName;
  final String? showroomMeta;
  final List<Widget> actions;

  const FigmaCarCardWithFavourites({
    super.key,
    required this.car,
    this.onTap,
    this.showroomName,
    this.showroomMeta,
    this.actions = const [],
  });

  @override
  Widget build(BuildContext context) {
    return Obx(() {
      final fav = Get.find<FavoritesController>();
      return FigmaCarCard(
        car: car,
        onTap: onTap,
        favourite: fav.isFavorite(car.id),
        onFavouriteChanged: (want) async {
          final auth = Get.find<AuthController>();
          if (auth.firebaseUser.value == null) {
            AppSnackBar.warning('Please log in to save cars.');
            return;
          }
          final now = fav.isFavorite(car.id);
          if (want == now) return;
          try {
            await fav.toggle(car.id);
          } on AppException catch (e) {
            AppSnackBar.error(e.message);
          } catch (e) {
            AppSnackBar.error('Could not update favorite: $e');
            await fav.reload();
          }
        },
        showroomName: showroomName,
        showroomMeta: showroomMeta,
        actions: actions,
      );
    });
  }
}

class _FeatureChip extends StatelessWidget {
  final IconData icon;
  final String label;
  const _FeatureChip({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 16, color: AppColors.primary),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            label,
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textPrimary,
              fontWeight: FontWeight.w500,
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ),
      ],
    );
  }
}

Widget _carImage(BuildContext context, String url) {
  if (url.isEmpty) {
    return _placeholder(context);
  }
  if (url.startsWith('http')) {
    return CachedNetworkImage(
      imageUrl: url,
      fit: BoxFit.contain,
      placeholder: (_, __) => _placeholder(context),
      errorWidget: (_, __, ___) => _placeholder(context),
    );
  }
  return Image.asset(
    url,
    fit: BoxFit.contain,
    errorBuilder: (_, __, ___) => _placeholder(context),
  );
}

Widget _placeholder(BuildContext context) {
  return Container(
    color: AppColors.surfaceVariant,
    alignment: Alignment.center,
    child: const Icon(
      Icons.directions_car_filled_outlined,
      size: 36,
      color: AppColors.textHint,
    ),
  );
}

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/utils/formatters.dart';
import '../../../models/car_model.dart';
import '../../../models/driver_model.dart';
import '../../../models/driver_review_model.dart';
import '../../../models/showroom_analytics_model.dart';
import '../../../models/showroom_model.dart';
import '../../../repositories/car_repository.dart';
import '../../../repositories/marketplace_showroom_repository.dart';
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

class _ShowroomDetailScreenState extends State<ShowroomDetailScreen>
    with WidgetsBindingObserver {
  static const Duration _kPollEvery = Duration(seconds: 30);

  late Future<List<CarModel>> _cars;
  Timer? _poller;

  ShowroomAnalyticsModel? _analytics;
  List<ShowroomReviewModel> _reviews = const [];
  bool _loadingAnalytics = false;

  String? get _ownerId {
    final id = widget.showroom.id;
    // ShowroomRepository falls back to "name:..." when there's no ownerId.
    if (id.startsWith('name:') || id == 'unknown') return null;
    return id;
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _cars = Get.find<CarRepository>().getByIds(widget.showroom.carIds);
    _refreshAnalytics();
    _poller = Timer.periodic(_kPollEvery, (_) {
      if (mounted) _refreshAnalytics();
    });
  }

  @override
  void dispose() {
    _poller?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _refreshAnalytics();
    }
  }

  Future<void> _refreshAnalytics() async {
    final ownerId = _ownerId;
    if (ownerId == null) return;
    if (!mounted) return;
    setState(() => _loadingAnalytics = true);
    try {
      final repo = Get.find<MarketplaceShowroomRepository>();
      final results = await Future.wait([
        repo.analytics(ownerId),
        repo.reviews(ownerId, limit: 10),
      ]);
      if (!mounted) return;
      setState(() {
        _analytics = results[0] as ShowroomAnalyticsModel?;
        _reviews = (results[1] as List<ShowroomReviewModel>);
      });
    } finally {
      if (mounted) setState(() => _loadingAnalytics = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.showroom;
    final analytics = _analytics;
    final hasAnalytics = analytics != null;
    return Scaffold(
      backgroundColor: Colors.white,
      body: RefreshIndicator(
        color: AppColors.primary,
        onRefresh: _refreshAnalytics,
        child: ListView(
          padding: EdgeInsets.zero,
          physics: const AlwaysScrollableScrollPhysics(),
          children: [
            BlueHeader(
              title: 'Showroom',
              bottom: _ShowroomHero(
                showroom: s,
                liveAvgRating: analytics?.avgRating,
                liveReviewCount: analytics?.totalReviews,
              ),
            ),
            const SizedBox(height: 18),
            if (_ownerId != null) ...[
              Padding(
                padding: const EdgeInsets.symmetric(
                    horizontal: AppSizes.pagePadding),
                child: _StatsStrip(
                  analytics: analytics,
                  loading: _loadingAnalytics,
                ),
              ),
              const SizedBox(height: 18),
            ],
            if (hasAnalytics && analytics.topDrivers.isNotEmpty) ...[
              const Padding(
                padding: EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
                child: _SectionTitle('Top drivers'),
              ),
              const SizedBox(height: 10),
              SizedBox(
                height: 132,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(
                      horizontal: AppSizes.pagePadding),
                  separatorBuilder: (_, __) => const SizedBox(width: 12),
                  itemCount: analytics.topDrivers.length,
                  itemBuilder: (_, i) =>
                      _TopDriverTile(driver: analytics.topDrivers[i]),
                ),
              ),
              const SizedBox(height: 22),
            ],
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
              child: _SectionTitle('Cars at this showroom'),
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
                  padding: const EdgeInsets.symmetric(
                      horizontal: AppSizes.pagePadding),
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
            if (_ownerId != null) ...[
              const SizedBox(height: 22),
              Padding(
                padding: const EdgeInsets.symmetric(
                    horizontal: AppSizes.pagePadding),
                child: _ReviewsSection(
                  reviews: _reviews,
                  loading: _loadingAnalytics && _reviews.isEmpty,
                ),
              ),
            ],
            const SizedBox(height: 32),
          ],
        ),
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String text;
  const _SectionTitle(this.text);
  @override
  Widget build(BuildContext context) => Text(
        text,
        style: const TextStyle(
          fontSize: 16,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
      );
}

class _ShowroomHero extends StatelessWidget {
  final ShowroomModel showroom;
  final double? liveAvgRating;
  final int? liveReviewCount;
  const _ShowroomHero({
    required this.showroom,
    this.liveAvgRating,
    this.liveReviewCount,
  });

  @override
  Widget build(BuildContext context) {
    final rating = (liveAvgRating != null && liveAvgRating! > 0)
        ? liveAvgRating!
        : showroom.rating;
    final reviewCount = (liveReviewCount != null && liveReviewCount! > 0)
        ? liveReviewCount!
        : showroom.reviewsCount;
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
                      rating > 0 ? rating.toStringAsFixed(1) : '—',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    Text(
                      ' ($reviewCount)',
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

class _StatsStrip extends StatelessWidget {
  final ShowroomAnalyticsModel? analytics;
  final bool loading;
  const _StatsStrip({required this.analytics, required this.loading});

  @override
  Widget build(BuildContext context) {
    final a = analytics;
    final tiles = <_StatTile>[
      _StatTile(
        label: 'Rides',
        value: a == null ? '—' : '${a.totalBookings}',
        icon: Icons.directions_car_outlined,
        accent: AppColors.primary,
      ),
      _StatTile(
        label: 'Completed',
        value: a == null ? '—' : '${a.completedBookings}',
        icon: Icons.check_circle_outline,
        accent: AppColors.success,
      ),
      _StatTile(
        label: 'Avg rating',
        value: a == null || a.avgRating <= 0
            ? '—'
            : a.avgRating.toStringAsFixed(1),
        icon: Icons.star_rate_rounded,
        accent: AppColors.star,
      ),
      _StatTile(
        label: 'Reviews',
        value: a == null ? '—' : '${a.totalReviews}',
        icon: Icons.reviews_outlined,
        accent: AppColors.warning,
      ),
    ];
    return Stack(
      children: [
        Row(
          children: [
            for (var i = 0; i < tiles.length; i++) ...[
              Expanded(child: tiles[i]),
              if (i != tiles.length - 1) const SizedBox(width: 8),
            ],
          ],
        ),
        if (loading && analytics == null)
          const Positioned.fill(
            child: Center(
              child: SizedBox(
                width: 22,
                height: 22,
                child: CircularProgressIndicator(strokeWidth: 2.5),
              ),
            ),
          ),
      ],
    );
  }
}

class _StatTile extends StatelessWidget {
  final String label;
  final String value;
  final IconData icon;
  final Color accent;
  const _StatTile({
    required this.label,
    required this.value,
    required this.icon,
    required this.accent,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.outline),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 28,
            height: 28,
            decoration: BoxDecoration(
              color: accent.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(8),
            ),
            alignment: Alignment.center,
            child: Icon(icon, size: 16, color: accent),
          ),
          const SizedBox(height: 8),
          Text(
            value,
            style: const TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            label,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: AppColors.textMuted,
            ),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ],
      ),
    );
  }
}

class _TopDriverTile extends StatelessWidget {
  final DriverModel driver;
  const _TopDriverTile({required this.driver});

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 132,
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.outline),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: Container(
                  width: 38,
                  height: 38,
                  color: AppColors.primaryTint,
                  alignment: Alignment.center,
                  child: driver.photoUrl != null && driver.photoUrl!.isNotEmpty
                      ? Image.network(
                          driver.photoUrl!,
                          width: 38,
                          height: 38,
                          fit: BoxFit.cover,
                          errorBuilder: (_, __, ___) =>
                              const Icon(Icons.person, color: AppColors.primary),
                        )
                      : const Icon(Icons.person, color: AppColors.primary),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  driver.displayName,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
            ],
          ),
          const Spacer(),
          Row(
            children: [
              const Icon(Icons.star, color: AppColors.star, size: 14),
              const SizedBox(width: 2),
              Text(
                driver.ratingCount > 0
                    ? driver.ratingAverage.toStringAsFixed(1)
                    : 'New',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(width: 4),
              if (driver.ratingCount > 0)
                Text(
                  '(${driver.ratingCount})',
                  style: const TextStyle(
                    fontSize: 10,
                    color: AppColors.textMuted,
                  ),
                ),
            ],
          ),
          if (driver.dailyRate != null && driver.dailyRate! > 0) ...[
            const SizedBox(height: 2),
            Text(
              '${AppFormat.moneyCompact(driver.dailyRate!)}/day',
              style: const TextStyle(fontSize: 10, color: AppColors.textMuted),
            ),
          ],
        ],
      ),
    );
  }
}

class _ReviewsSection extends StatelessWidget {
  final List<ShowroomReviewModel> reviews;
  final bool loading;
  const _ReviewsSection({required this.reviews, required this.loading});

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 28),
        child: Center(
          child: SizedBox(
            width: 22,
            height: 22,
            child: CircularProgressIndicator(strokeWidth: 2.5),
          ),
        ),
      );
    }
    final list = reviews.take(5).toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const _SectionTitle('Reviews'),
            const Spacer(),
            if (reviews.length > list.length)
              Text(
                '${reviews.length} total',
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textMuted,
                  fontWeight: FontWeight.w600,
                ),
              ),
          ],
        ),
        const SizedBox(height: 10),
        if (list.isEmpty)
          const _EmptyReviewsTile()
        else
          for (final r in list) ...[
            _ReviewTile(review: r),
            const SizedBox(height: 10),
          ],
      ],
    );
  }
}

class _ReviewTile extends StatelessWidget {
  final ShowroomReviewModel review;
  const _ReviewTile({required this.review});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.outline),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: Container(
              width: 36,
              height: 36,
              color: AppColors.primaryTint,
              alignment: Alignment.center,
              child: review.customerPhotoUrl != null &&
                      review.customerPhotoUrl!.isNotEmpty
                  ? Image.network(
                      review.customerPhotoUrl!,
                      width: 36,
                      height: 36,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) =>
                          const Icon(Icons.person, color: AppColors.primary),
                    )
                  : const Icon(Icons.person, color: AppColors.primary),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        review.customerName ?? 'Anonymous',
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const Icon(Icons.star, color: AppColors.star, size: 14),
                    const SizedBox(width: 2),
                    Text(
                      review.rating.toString(),
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  AppFormat.dateShort(review.createdAt),
                  style: const TextStyle(
                    fontSize: 10,
                    color: AppColors.textMuted,
                  ),
                ),
                if (review.comment.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(
                    review.comment,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _EmptyReviewsTile extends StatelessWidget {
  const _EmptyReviewsTile();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 18),
      decoration: BoxDecoration(
        color: AppColors.primaryTint,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: const [
          Icon(Icons.chat_bubble_outline, color: AppColors.primary, size: 20),
          SizedBox(width: 10),
          Expanded(
            child: Text(
              'No reviews yet — be the first to review this showroom after your trip.',
              style: TextStyle(fontSize: 12.5, color: AppColors.textPrimary),
            ),
          ),
        ],
      ),
    );
  }
}

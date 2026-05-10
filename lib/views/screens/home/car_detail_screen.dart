import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../core/widgets/contact_phone_sheet.dart';
import '../../../controllers/auth_controller.dart';
import '../../../controllers/favorites_controller.dart';
import '../../../models/car_model.dart';
import '../../../models/review_model.dart';
import '../../../repositories/chat_repository.dart';
import '../../../repositories/review_repository.dart';
import '../../widgets/headers/blue_header.dart';

class CarDetailScreen extends StatefulWidget {
  final CarModel car;
  const CarDetailScreen({super.key, required this.car});

  @override
  State<CarDetailScreen> createState() => _CarDetailScreenState();
}

class _CarDetailScreenState extends State<CarDetailScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tab;
  int _selectedThumb = 0;

  @override
  void initState() {
    super.initState();
    _tab = TabController(length: 3, vsync: this);
  }

  @override
  void dispose() {
    _tab.dispose();
    super.dispose();
  }

  Future<void> _messageDealer() async {
    final auth = Get.find<AuthController>();
    if (auth.needsCompleteProfile) {
      AppSnackBar.warning('Complete your profile to use messages.');
      return;
    }
    final user = auth.firebaseUser.value;
    if (user == null) {
      AppSnackBar.warning('Please log in first.');
      return;
    }
    final providerId = widget.car.ownerId?.trim();
    if (providerId == null || providerId.isEmpty) {
      AppSnackBar.warning(
        'Cannot message this dealer: listing has no provider id.',
      );
      return;
    }
    final chatRepo = Get.find<ChatRepository>();
    final ownerName = widget.car.providerDisplayName;
    try {
      final convo = await chatRepo.getOrCreateConversation(
        userId: user.uid,
        otherUserId: providerId,
        otherUserName: ownerName,
        relatedVehicleId:
            widget.car.id.isNotEmpty ? widget.car.id : null,
      );
      if (!mounted) return;
      if (convo.id.trim().isEmpty) {
        AppSnackBar.error('Could not open chat: invalid conversation id.');
        return;
      }
      final phone = convo.otherPartyPhone ?? widget.car.ownerPhone;
      Get.toNamed(AppRoutes.chatConversation, arguments: {
        'conversationId': convo.id,
        'name': ownerName,
        'initialMessage':
            "Hi, I'm interested in the ${widget.car.displayName}.",
        'contactPhone': phone,
      });
    } on AppException catch (e) {
      AppSnackBar.error(e.message);
    } catch (e) {
      AppSnackBar.error('Could not open chat: $e');
    }
  }

  void _callDealer() {
    showContactPhoneSheet(
      context,
      contactName: widget.car.providerDisplayName,
      rawPhone: widget.car.ownerPhone,
    );
  }

  @override
  Widget build(BuildContext context) {
    final car = widget.car;
    final allImages = _allImageUrls();
    final thumbs = allImages.take(5).toList();
    final heroOverflow = (allImages.length - thumbs.length).clamp(0, 999);
    return Scaffold(
      backgroundColor: Colors.white,
      body: Column(
        children: [
          BlueHeader(
            title: 'Detail',
            trailing: [
              Obx(() {
                final fav = Get.find<FavoritesController>();
                final on = fav.isFavorite(car.id);
                return CircleIconButton(
                  icon: on ? Icons.favorite : Icons.favorite_border,
                  iconColor: AppColors.danger,
                  onTap: () async {
                    if (Get.find<AuthController>().firebaseUser.value == null) {
                      AppSnackBar.warning('Please log in to save cars.');
                      return;
                    }
                    try {
                      await fav.toggle(car.id);
                    } on AppException catch (e) {
                      AppSnackBar.error(e.message);
                    } catch (e) {
                      AppSnackBar.error('Could not update favorite: $e');
                      await fav.reload();
                    }
                  },
                );
              }),
            ],
            bottom: _CarHeroPanel(
              car: car,
              thumbs: thumbs,
              heroOverflowCount: heroOverflow,
              selectedIndex: _selectedThumb,
              onThumbTap: (i) => setState(() => _selectedThumb = i),
            ),
          ),
          const SizedBox(height: 18),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        car.displayName,
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          const Icon(Icons.star, color: AppColors.star, size: 14),
                          const SizedBox(width: 2),
                          Text(
                            '${car.rating.average.toStringAsFixed(1)} (${car.rating.count} reviews)',
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: AppColors.primaryTint,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.local_gas_station,
                          size: 14, color: AppColors.primary),
                      const SizedBox(width: 4),
                      Text(
                        car.specifications.fuelType.toUpperCase(),
                        style: const TextStyle(
                          color: AppColors.primary,
                          fontWeight: FontWeight.w700,
                          fontSize: 11,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
            child: TabBar(
              controller: _tab,
              tabs: const [
                Tab(text: 'About'),
                Tab(text: 'Gallery'),
                Tab(text: 'Review'),
              ],
            ),
          ),
          Expanded(
            child: TabBarView(
              controller: _tab,
              children: [
                _AboutTab(
                  car: car,
                  onMessage: _messageDealer,
                  onCall: _callDealer,
                ),
                _GalleryTab(images: allImages),
                _ReviewTab(car: car),
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Container(
          padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
          decoration: BoxDecoration(
            color: Colors.white,
            border: Border(top: BorderSide(color: Colors.black.withValues(alpha: 0.04))),
          ),
          child: Row(
            children: [
              Expanded(
                child: RichText(
                  text: TextSpan(
                    style: const TextStyle(
                      fontSize: 22,
                      color: AppColors.primary,
                      fontWeight: FontWeight.w700,
                    ),
                    children: [
                      TextSpan(text: AppFormat.moneyCompact(car.pricing.daily)),
                      const TextSpan(
                        text: '/hr',
                        style: TextStyle(
                          color: AppColors.textMuted,
                          fontSize: 13,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              SizedBox(
                width: 180,
                child: FilledButton(
                  onPressed: () =>
                      Get.toNamed(AppRoutes.bookRide, arguments: car),
                  child: const Text('Book Now'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// Ordered unique image URLs (primary first). No asset placeholders — only
  /// real listing photos so the hero strip and gallery never show filler tiles.
  List<String> _allImageUrls() {
    final list = <String>[];
    if (widget.car.primaryImage.isNotEmpty) {
      list.add(widget.car.primaryImage);
    }
    for (final img in widget.car.images) {
      if (img.url != widget.car.primaryImage && img.url.isNotEmpty) {
        list.add(img.url);
      }
    }
    return list;
  }
}

class _CarHeroPanel extends StatelessWidget {
  final CarModel car;
  final List<String> thumbs;
  /// Additional listing photos beyond [thumbs] (hero shows at most 5); show "+N" on last thumb.
  final int heroOverflowCount;
  final int selectedIndex;
  final ValueChanged<int> onThumbTap;
  const _CarHeroPanel({
    required this.car,
    required this.thumbs,
    required this.heroOverflowCount,
    required this.selectedIndex,
    required this.onThumbTap,
  });

  @override
  Widget build(BuildContext context) {
    final extra = heroOverflowCount;
    final hero = thumbs.isNotEmpty
        ? thumbs[selectedIndex.clamp(0, thumbs.length - 1)]
        : car.primaryImage;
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
      child: Column(
        children: [
          AspectRatio(
            aspectRatio: 16 / 9,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: Container(
                color: AppColors.surfaceVariant,
                child: _carImage(hero),
              ),
            ),
          ),
          const SizedBox(height: 10),
          if (thumbs.length > 1)
            SizedBox(
              height: 56,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: thumbs.length,
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (context, i) {
                  final last = i == thumbs.length - 1;
                  final selected = i == selectedIndex;
                  return GestureDetector(
                    onTap: () => onThumbTap(i),
                    child: Container(
                      width: 64,
                      decoration: BoxDecoration(
                        color: AppColors.surfaceVariant,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: selected ? AppColors.primary : Colors.transparent,
                          width: 2,
                        ),
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          _carImage(thumbs[i]),
                          if (last && extra > 0)
                            Container(
                              color: Colors.black.withValues(alpha: 0.45),
                              alignment: Alignment.center,
                              child: Text(
                                '+$extra',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}

Widget _carImage(String url) {
  if (url.isEmpty) {
    return Container(
      color: AppColors.surfaceVariant,
      alignment: Alignment.center,
      child: const Icon(
        Icons.directions_car_filled_outlined,
        color: AppColors.textHint,
      ),
    );
  }
  if (url.startsWith('http')) {
    return CachedNetworkImage(
      imageUrl: url,
      fit: BoxFit.contain,
      errorWidget: (_, __, ___) => Container(
        color: AppColors.surfaceVariant,
        alignment: Alignment.center,
        child: const Icon(
          Icons.directions_car_filled_outlined,
          color: AppColors.textHint,
        ),
      ),
    );
  }
  return Image.asset(
    url,
    fit: BoxFit.contain,
    errorBuilder: (_, __, ___) => Container(
      color: AppColors.surfaceVariant,
      alignment: Alignment.center,
      child: const Icon(
        Icons.directions_car_filled_outlined,
        color: AppColors.textHint,
      ),
    ),
  );
}

class _AboutTab extends StatelessWidget {
  final CarModel car;
  final VoidCallback onMessage;
  final VoidCallback onCall;
  const _AboutTab({
    required this.car,
    required this.onMessage,
    required this.onCall,
  });

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(AppSizes.pagePadding),
      children: [
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: AppColors.primaryTint,
            borderRadius: BorderRadius.circular(16),
          ),
          child: Row(
            children: [
              const CircleAvatar(
                backgroundColor: Colors.white,
                child: Icon(Icons.storefront, color: AppColors.primary),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      car.providerDisplayName,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    Text(
                      'Rent Partner - ${car.providerCity}',
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ],
                ),
              ),
              _IconCircle(icon: Icons.chat_bubble_outline, onTap: onMessage),
              const SizedBox(width: 8),
              _IconCircle(icon: Icons.phone_outlined, onTap: onCall),
            ],
          ),
        ),
        const SizedBox(height: 18),
        const Text(
          'About this car',
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w700,
            color: AppColors.textPrimary,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          car.description ??
              'A premium ride for any occasion. Spacious interiors, smooth handling, and ready to drive away after AI inspection.',
          style: const TextStyle(
            fontSize: 13,
            color: AppColors.textMuted,
            height: 1.55,
          ),
        ),
        const SizedBox(height: 16),
        const Text(
          'Specifications',
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w700,
            color: AppColors.textPrimary,
          ),
        ),
        const SizedBox(height: 8),
        _SpecGrid(car: car),
        if (car.features.isNotEmpty) ...[
          const SizedBox(height: 16),
          const Text(
            'Features',
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: car.features
                .map(
                  (f) => Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: AppColors.primaryTint,
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(
                      f,
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: AppColors.primary,
                      ),
                    ),
                  ),
                )
                .toList(),
          ),
        ],
        const SizedBox(height: 24),
      ],
    );
  }
}

class _IconCircle extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  const _IconCircle({required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white,
      shape: const CircleBorder(),
      elevation: 0,
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Icon(icon, color: AppColors.primary, size: 18),
        ),
      ),
    );
  }
}

class _SpecGrid extends StatelessWidget {
  final CarModel car;
  const _SpecGrid({required this.car});

  @override
  Widget build(BuildContext context) {
    final s = car.specifications;
    final items = <(IconData, String, String)>[
      (Icons.event_seat_outlined, 'Seats', '${s.seats}'),
      (Icons.directions_car_outlined, 'Doors', '${s.doors}'),
      (Icons.settings_input_component_outlined, 'Trans.',
          _capitalize(s.transmission)),
      (Icons.local_gas_station_outlined, 'Fuel', _capitalize(s.fuelType)),
      (Icons.color_lens_outlined, 'Color',
          car.color.isEmpty ? '-' : car.color),
      (Icons.calendar_today_outlined, 'Year', '${car.year}'),
    ];
    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      itemCount: items.length,
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        crossAxisSpacing: 10,
        mainAxisSpacing: 10,
        childAspectRatio: 2.2,
      ),
      itemBuilder: (context, i) {
        final (icon, label, value) = items[i];
        return Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: AppColors.surfaceVariant,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Row(
            children: [
              Icon(icon, color: AppColors.primary, size: 18),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      label,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.textMuted,
                      ),
                    ),
                    Text(
                      value,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  String _capitalize(String s) =>
      s.isEmpty ? s : (s[0].toUpperCase() + s.substring(1));
}

class _GalleryTab extends StatelessWidget {
  final List<String> images;
  const _GalleryTab({required this.images});

  @override
  Widget build(BuildContext context) {
    final pad = AppSizes.pagePadding;
    if (images.isEmpty) {
      return Center(
        child: Padding(
          padding: EdgeInsets.all(pad),
          child: Text(
            'No photos for this listing yet.',
            style: TextStyle(color: AppColors.textMuted, fontSize: 14),
            textAlign: TextAlign.center,
          ),
        ),
      );
    }
    return GridView.builder(
      padding: EdgeInsets.all(pad),
      gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: 2,
        crossAxisSpacing: 12,
        mainAxisSpacing: 12,
        childAspectRatio: 4 / 3,
      ),
      itemCount: images.length,
      itemBuilder: (context, i) {
        final url = images[i];
        return ClipRRect(
          borderRadius: BorderRadius.circular(14),
          child: Container(
            color: AppColors.surfaceVariant,
            child: _carImage(url),
          ),
        );
      },
    );
  }
}

class _ReviewTab extends StatelessWidget {
  final CarModel car;
  const _ReviewTab({required this.car});

  Future<List<VehicleReviewModel>> _load() async {
    return Get.find<ReviewRepository>().getVehicleReviews(car.id, limit: 20, page: 1);
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(AppSizes.pagePadding),
      children: [
        Row(
          children: [
            const Icon(Icons.star, color: AppColors.star, size: 22),
            const SizedBox(width: 6),
            Text(
              car.rating.average.toStringAsFixed(1),
              style: const TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(width: 6),
            Text(
              '(${car.rating.count} reviews)',
              style: const TextStyle(color: AppColors.textMuted),
            ),
          ],
        ),
        const SizedBox(height: 12),
        FutureBuilder<List<VehicleReviewModel>>(
          future: _load(),
          builder: (context, snap) {
            if (snap.connectionState != ConnectionState.done) {
              return const Padding(
                padding: EdgeInsets.only(top: 10),
                child: Center(child: CircularProgressIndicator()),
              );
            }
            if (snap.hasError) {
              return Padding(
                padding: const EdgeInsets.only(top: 10),
                child: Text(
                  'Could not load reviews: ${snap.error}',
                  style: const TextStyle(color: AppColors.textMuted),
                ),
              );
            }
            final list = snap.data ?? const [];
            if (list.isEmpty) {
              return const Padding(
                padding: EdgeInsets.only(top: 10),
                child: Text(
                  'No reviews yet.',
                  style: TextStyle(color: AppColors.textMuted),
                ),
              );
            }
            return Column(
              children: [
                const SizedBox(height: 6),
                for (final r in list) ...[
                  _ReviewCard(
                    name: r.customerName,
                    stars: r.rating.round().clamp(1, 5),
                    body: r.comment,
                  ),
                  const SizedBox(height: 10),
                ],
              ],
            );
          },
        ),
      ],
    );
  }
}

class _ReviewCard extends StatelessWidget {
  final String name;
  final int stars;
  final String body;
  const _ReviewCard({
    required this.name,
    required this.stars,
    required this.body,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: AppColors.outline.withValues(alpha: 0.85)),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              CircleAvatar(
                radius: 14,
                backgroundColor: AppColors.primaryTint,
                child: Text(
                  name[0],
                  style: const TextStyle(
                    color: AppColors.primary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  name,
                  style: const TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 13,
                  ),
                ),
              ),
              Row(
                children: List.generate(
                  5,
                  (j) => Icon(
                    j < stars ? Icons.star : Icons.star_border,
                    size: 14,
                    color: AppColors.star,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            body,
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textMuted,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              const Icon(
                Icons.thumb_up_alt_outlined,
                size: 14,
                color: AppColors.textMuted,
              ),
              const SizedBox(width: 6),
              const Text(
                'Helpful',
                style: TextStyle(
                  fontSize: 11,
                  color: AppColors.textMuted,
                ),
              ),
              const SizedBox(width: 12),
              const Icon(
                Icons.reply_outlined,
                size: 14,
                color: AppColors.textMuted,
              ),
              const SizedBox(width: 6),
              const Text(
                'Reply',
                style: TextStyle(
                  fontSize: 11,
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

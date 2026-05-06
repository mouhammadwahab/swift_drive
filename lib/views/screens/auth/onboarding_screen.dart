import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_assets.dart';
import '../../../core/constants/app_sizes.dart';

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingPage {
  final String prefix;
  final String highlight;
  final String suffix;
  final String subtitle;
  final String image;
  final String price;
  final String seats;
  const _OnboardingPage({
    required this.prefix,
    required this.highlight,
    required this.suffix,
    required this.subtitle,
    required this.image,
    required this.price,
    required this.seats,
  });
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final PageController _controller = PageController();
  int _index = 0;

  static const List<_OnboardingPage> _pages = [
    _OnboardingPage(
      prefix: 'Drive your way ',
      highlight: 'with Swift',
      suffix: ' rides',
      subtitle: 'Premium cars on demand. Book in minutes, drive in style.',
      image: AppAssets.onboardingHero,
      price: 'Rs. 8,500/hr',
      seats: '07/Seats',
    ),
    _OnboardingPage(
      prefix: 'Find the perfect ',
      highlight: 'car',
      suffix: ' for any trip',
      subtitle: 'Browse hundreds of cars filtered by price, type, and features.',
      image: AppAssets.homeCarHero,
      price: 'Rs. 12,500/hr',
      seats: '05/Seats',
    ),
    _OnboardingPage(
      prefix: 'Book it. ',
      highlight: 'Inspect with AI',
      suffix: '. Drive away.',
      subtitle: 'No hidden fees, instant confirmation, real-time chat with dealers.',
      image: AppAssets.authHero,
      price: 'Rs. 16,700/hr',
      seats: '04/Seats',
    ),
  ];

  void _next() {
    if (_index < _pages.length - 1) {
      _controller.nextPage(
        duration: const Duration(milliseconds: 320),
        curve: Curves.easeOutCubic,
      );
    } else {
      Get.offAllNamed(AppRoutes.login);
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
              child: Row(
                children: [
                  const Text(
                    'Swift Drive',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primary,
                    ),
                  ),
                  const Spacer(),
                  TextButton(
                    onPressed: () => Get.offAllNamed(AppRoutes.login),
                    style: TextButton.styleFrom(
                      foregroundColor: AppColors.textMuted,
                    ),
                    child: const Text('Skip'),
                  ),
                ],
              ),
            ),
            Expanded(
              child: PageView.builder(
                controller: _controller,
                onPageChanged: (i) => setState(() => _index = i),
                itemCount: _pages.length,
                itemBuilder: (context, i) => _OnboardingSlide(page: _pages[i]),
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSizes.pagePadding,
                vertical: 16,
              ),
              child: Column(
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: List.generate(
                      _pages.length,
                      (i) => AnimatedContainer(
                        duration: const Duration(milliseconds: 220),
                        margin: const EdgeInsets.symmetric(horizontal: 4),
                        width: i == _index ? 24 : 8,
                        height: 8,
                        decoration: BoxDecoration(
                          color: i == _index
                              ? AppColors.primary
                              : const Color(0xFFD8DDE6),
                          borderRadius: BorderRadius.circular(99),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 18),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _next,
                      child: Text(
                        _index == _pages.length - 1
                            ? 'Get started'
                            : 'Continue',
                      ),
                    ),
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

class _OnboardingSlide extends StatelessWidget {
  final _OnboardingPage page;
  const _OnboardingSlide({required this.page});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
      child: Column(
        children: [
          const SizedBox(height: 8),
          Expanded(
            flex: 5,
            child: Stack(
              alignment: Alignment.center,
              children: [
                Image.asset(
                  page.image,
                  fit: BoxFit.contain,
                  errorBuilder: (_, __, ___) => Container(
                    color: const Color(0xFFF7F9FC),
                    alignment: Alignment.center,
                    child: const Icon(
                      Icons.directions_car_filled,
                      size: 96,
                      color: AppColors.primaryTint,
                    ),
                  ),
                ),
                Positioned(
                  top: 12,
                  right: 0,
                  child: _FloatingPill(
                    icon: Icons.attach_money,
                    label: page.price,
                  ),
                ),
                Positioned(
                  bottom: 16,
                  left: 0,
                  child: _FloatingPill(
                    icon: Icons.event_seat_outlined,
                    label: page.seats,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          RichText(
            textAlign: TextAlign.center,
            text: TextSpan(
              style: const TextStyle(
                fontSize: 26,
                fontWeight: FontWeight.w700,
                color: AppColors.textPrimary,
                height: 1.25,
              ),
              children: [
                TextSpan(text: page.prefix),
                TextSpan(
                  text: page.highlight,
                  style: const TextStyle(color: AppColors.primary),
                ),
                TextSpan(text: page.suffix),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Text(
            page.subtitle,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: AppColors.textMuted,
              fontSize: 14,
              height: 1.5,
            ),
          ),
          const SizedBox(height: 16),
        ],
      ),
    );
  }
}

class _FloatingPill extends StatelessWidget {
  final IconData icon;
  final String label;
  const _FloatingPill({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(8, 6, 14, 6),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(40),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.1),
            blurRadius: 14,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 28,
            height: 28,
            decoration: BoxDecoration(
              color: AppColors.primaryTint,
              shape: BoxShape.circle,
            ),
            alignment: Alignment.center,
            child: Icon(icon, size: 14, color: AppColors.primary),
          ),
          const SizedBox(width: 6),
          Text(
            label,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.textPrimary,
            ),
          ),
        ],
      ),
    );
  }
}

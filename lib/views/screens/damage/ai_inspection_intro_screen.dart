import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/damage/ai_status_pill.dart';
import '../../widgets/headers/blue_header.dart';

class AiInspectionIntroScreen extends StatelessWidget {
  /// `pre_rental` (default) or `post_rental`.
  final String mode;
  final String? bookingId;

  const AiInspectionIntroScreen({
    super.key,
    this.mode = 'pre_rental',
    this.bookingId,
  });

  bool get _isPre => mode == 'pre_rental';

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          BlueHeader(
            title: _isPre ? 'AI Inspection' : 'Final Check',
            bottom: const Padding(
              padding: EdgeInsets.symmetric(horizontal: 8),
              child: AiStatusPill(),
            ),
          ),
          const SizedBox(height: 24),
          const _AiHeroBadge(),
          const SizedBox(height: 24),
          Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSizes.pagePadding,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: Text(
                    _isPre
                        ? 'AI Vehicle Inspection'
                        : 'Wrap up with an AI scan',
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ),
                const SizedBox(height: 8),
                Center(
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: Text(
                      _isPre
                          ? 'Document the car\u2019s condition before you drive off. Our AI scans for scratches, dents and paint damage.'
                          : 'Compare against the pre-rental scan. New or worsened damage is highlighted in your return report.',
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        fontSize: 13,
                        color: AppColors.textMuted,
                        height: 1.45,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 24),
                const _FeatureRow(
                  icon: Icons.photo_camera_outlined,
                  title: '4 quick photos',
                  subtitle: 'Front, back and both sides - camera only.',
                ),
                const SizedBox(height: 12),
                const _FeatureRow(
                  icon: Icons.center_focus_strong_outlined,
                  title: 'Computer-vision scan',
                  subtitle:
                      'Detects scratches, dents, cracks and paint chips.',
                ),
                const SizedBox(height: 12),
                const _FeatureRow(
                  icon: Icons.shield_outlined,
                  title: 'Damage report you both sign off on',
                  subtitle:
                      'Stored with your booking - shareable with the dealer.',
                ),
                const SizedBox(height: 24),
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.primaryTint,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.privacy_tip_outlined,
                          color: AppColors.primary),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          _isPre
                              ? 'Photos are captured live and never uploaded from your gallery.'
                              : 'Only fresh damage that wasn\u2019t in the pre-rental scan affects your deposit.',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textPrimary,
                            height: 1.4,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 28),
                PrimaryButton(
                  label: _isPre ? 'Start pre-rental scan' : 'Close',
                  icon: _isPre ? Icons.auto_awesome : Icons.close,
                  onPressed: () {
                    if (_isPre) {
                      Get.offNamed(
                        AppRoutes.damageCheck,
                        arguments: {'mode': mode, 'bookingId': bookingId},
                      );
                    } else {
                      AppSnackBar.info(
                        'Return photos are uploaded by your host. '
                        'Use My Bookings when the trip is ready for return review.',
                      );
                      Get.back();
                    }
                  },
                ),
                const SizedBox(height: 8),
                if (_isPre)
                  TextButton(
                    onPressed: () => Get.back(),
                    child: const Text('Skip for now'),
                  ),
                const SizedBox(height: 16),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _AiHeroBadge extends StatefulWidget {
  const _AiHeroBadge();

  @override
  State<_AiHeroBadge> createState() => _AiHeroBadgeState();
}

class _AiHeroBadgeState extends State<_AiHeroBadge>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ac =
      AnimationController(vsync: this, duration: const Duration(seconds: 3))
        ..repeat();

  @override
  void dispose() {
    _ac.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 180,
      child: Center(
        child: AnimatedBuilder(
          animation: _ac,
          builder: (context, _) {
            final t = _ac.value;
            return Stack(
              alignment: Alignment.center,
              children: [
                _RingPulse(progress: t, size: 170),
                _RingPulse(progress: (t + 0.33) % 1, size: 150),
                _RingPulse(progress: (t + 0.66) % 1, size: 130),
                Container(
                  width: 110,
                  height: 110,
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    gradient: AppColors.headerGradient,
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.primary.withValues(alpha: 0.35),
                        blurRadius: 30,
                        spreadRadius: 2,
                      ),
                    ],
                  ),
                  child: const Icon(Icons.smart_toy_outlined,
                      color: Colors.white, size: 48),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _RingPulse extends StatelessWidget {
  final double progress;
  final double size;
  const _RingPulse({required this.progress, required this.size});

  @override
  Widget build(BuildContext context) {
    final scale = 0.6 + progress * 0.6;
    final opacity = (1 - progress).clamp(0.0, 1.0);
    return Transform.scale(
      scale: scale,
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(
            color: AppColors.primary.withValues(alpha: 0.35 * opacity),
            width: 1.5,
          ),
        ),
      ),
    );
  }
}

class _FeatureRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;

  const _FeatureRow({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.outline),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: AppColors.primaryTint,
              borderRadius: BorderRadius.circular(10),
            ),
            alignment: Alignment.center,
            child: Icon(icon, color: AppColors.primary, size: 20),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textMuted,
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

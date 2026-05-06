import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../controllers/auth_controller.dart';
import '../../../core/config/runtime_config.dart';

/// Persistent banner that appears at the top of [AppShell] whenever the
/// reachability probe indicates the backend is offline. Shows the configured
/// API base URL so users can sanity-check, and offers Retry / Fix buttons.
class OfflineBanner extends StatelessWidget {
  const OfflineBanner({super.key});

  @override
  Widget build(BuildContext context) {
    final cfg = RuntimeConfig.instance;
    return Obx(() {
      if (cfg.backendReachable.value) return const SizedBox.shrink();
      return SafeArea(
        bottom: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
          child: Material(
            elevation: 4,
            borderRadius: BorderRadius.circular(14),
            color: AppColors.warning.withValues(alpha: 0.96),
            shadowColor: Colors.black.withValues(alpha: 0.18),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 10, 12),
              child: Row(
                children: [
                  const Icon(Icons.cloud_off_rounded,
                      color: Colors.white, size: 20),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Working offline',
                          style: TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.w700,
                            fontSize: 13.5,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          cfg.lastReachabilityError.value ??
                              'Cannot reach ${cfg.apiBaseUrl}',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 11.5,
                            height: 1.3,
                          ),
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 6),
                  _BannerButton(
                    label: 'Retry',
                    onTap: () => Get.find<AuthController>().retryBackend(),
                  ),
                  const SizedBox(width: 6),
                  _BannerButton(
                    label: 'Fix',
                    onTap: () => Get.toNamed(AppRoutes.apiEndpoint),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    });
  }
}

class _BannerButton extends StatelessWidget {
  final String label;
  final VoidCallback onTap;
  const _BannerButton({required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.white.withValues(alpha: 0.18),
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        borderRadius: BorderRadius.circular(10),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Text(
            label,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 12,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/tiles/menu_link_tile.dart';

class HelpSupportScreen extends StatelessWidget {
  const HelpSupportScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.scaffoldBg,
      body: Column(
        children: [
          const BlueHeader(title: 'Help & Support'),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(
                  AppSizes.pagePadding, 0, AppSizes.pagePadding, 24),
              children: [
                Transform.translate(
                  offset: const Offset(0, -36),
                  child: _HeroCard(),
                ),
                MenuLinkTile(
                  icon: Icons.quiz_outlined,
                  label: 'FAQs',
                  onTap: () => Get.toNamed(AppRoutes.faq),
                ),
                const SizedBox(height: 10),
                MenuLinkTile(
                  icon: Icons.email_outlined,
                  label: 'Contact us',
                  onTap: () => Get.toNamed(AppRoutes.contactUs),
                ),
                const SizedBox(height: 10),
                MenuLinkTile(
                  icon: Icons.call_outlined,
                  label: 'Call support',
                  onTap: () => Get.toNamed(AppRoutes.callSupport),
                ),
                const SizedBox(height: 10),
                MenuLinkTile(
                  icon: Icons.chat_bubble_outline,
                  label: 'Live chat',
                  onTap: () => Get.toNamed(AppRoutes.chats),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _HeroCard extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.08),
            blurRadius: 14,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: Row(
        children: [
          Container(
            width: 56,
            height: 56,
            decoration: BoxDecoration(
              color: AppColors.primaryTint,
              borderRadius: BorderRadius.circular(16),
            ),
            alignment: Alignment.center,
            child: const Icon(Icons.support_agent,
                color: AppColors.primary, size: 28),
          ),
          const SizedBox(width: 14),
          const Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'How can we help?',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
                SizedBox(height: 4),
                Text(
                  'We typically reply within 1 business day.',
                  style: TextStyle(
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

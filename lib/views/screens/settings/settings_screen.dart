import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/tiles/menu_link_tile.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.scaffoldBg,
      body: Column(
        children: [
          const BlueHeader(title: 'Settings'),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(AppSizes.pagePadding),
              children: [
                const _SectionTitle('Account'),
                MenuLinkTile(
                  icon: Icons.person_outline,
                  label: 'Edit profile',
                  onTap: () => Get.toNamed(AppRoutes.editProfile),
                ),
                const SizedBox(height: 10),
                MenuLinkTile(
                  icon: Icons.lock_outline,
                  label: 'Change password',
                  onTap: () => Get.toNamed(AppRoutes.changePassword),
                ),
                const SizedBox(height: AppSizes.lg),
                const _SectionTitle('Support'),
                MenuLinkTile(
                  icon: Icons.help_outline,
                  label: 'Help & Support',
                  onTap: () => Get.toNamed(AppRoutes.helpSupport),
                ),
                const SizedBox(height: 10),
                MenuLinkTile(
                  icon: Icons.privacy_tip_outlined,
                  label: 'Privacy Policy',
                  onTap: () => Get.toNamed(AppRoutes.privacyPolicy),
                ),
                const SizedBox(height: 10),
                MenuLinkTile(
                  icon: Icons.description_outlined,
                  label: 'Terms of Service',
                  onTap: () => Get.toNamed(AppRoutes.termsOfService),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String text;
  const _SectionTitle(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(2, 0, 0, 10),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
      ),
    );
  }
}

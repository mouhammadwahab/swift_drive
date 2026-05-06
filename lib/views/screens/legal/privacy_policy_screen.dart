import 'package:flutter/material.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../widgets/headers/blue_header.dart';
import 'widgets/legal_section.dart';

class PrivacyPolicyScreen extends StatelessWidget {
  const PrivacyPolicyScreen({super.key});

  static const _sections = [
    (
      'Information we collect',
      'We collect account info (name, email, phone), booking details, location used for pickup, and photos you capture for car inspection. We do not sell your data.'
    ),
    (
      'How we use your data',
      'To provide bookings, communicate with dealers, run damage inspection, and improve the service. We process payments only with your consent.'
    ),
    (
      'Sharing',
      'We share necessary booking details with the relevant dealer or showroom. Aggregate, non-identifying analytics may be used to improve the app.'
    ),
    (
      'Your choices',
      'You can update your profile, change your password, or delete your account at any time from Settings.'
    ),
    (
      'Security',
      'Data is encrypted in transit. Authentication is handled via Firebase. We follow industry-standard security practices.'
    ),
    ('Contact', 'Questions? Reach us at privacy@swiftdrive.app.'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.scaffoldBg,
      body: Column(
        children: [
          const BlueHeader(title: 'Privacy Policy'),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(AppSizes.pagePadding),
              children: [
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.primaryTint,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Row(
                    children: [
                      Icon(Icons.verified_user_outlined,
                          color: AppColors.primary),
                      SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'Effective: April 2026 - Your privacy matters.',
                          style: TextStyle(
                            fontSize: 12,
                            color: AppColors.primary,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: AppSizes.md),
                for (final (title, body) in _sections)
                  LegalSection(title: title, body: body),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

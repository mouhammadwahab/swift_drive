import 'package:flutter/material.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../widgets/headers/blue_header.dart';
import 'widgets/legal_section.dart';

class TermsOfServiceScreen extends StatelessWidget {
  const TermsOfServiceScreen({super.key});

  static const _sections = [
    (
      'Acceptance',
      "By using Swift Drive, you agree to these terms. If you don't agree, please uninstall the app."
    ),
    (
      'Eligibility',
      'You must be 18+ and hold a valid driving license to book a vehicle. The dealer may verify your documents at pickup.'
    ),
    (
      'Bookings',
      'Bookings are agreements between you and the listed dealer. Swift Drive facilitates discovery, communication and inspection.'
    ),
    (
      'Damage & liability',
      'You are responsible for the vehicle during the rental period. Pre/post inspection photos are used to evaluate any damage.'
    ),
    (
      'Cancellations',
      "Free cancellation 24h before pickup. Late cancellations may incur a fee per the dealer's policy."
    ),
    (
      'Termination',
      'We may suspend your account for fraud, misuse, or repeated breach of these terms.'
    ),
    (
      'Changes',
      "We may update these terms; we'll notify you in-app of meaningful changes."
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.scaffoldBg,
      body: Column(
        children: [
          const BlueHeader(title: 'Terms of Service'),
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
                      Icon(Icons.gavel_outlined, color: AppColors.primary),
                      SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'Effective: April 2026',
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

import 'package:flutter/material.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../widgets/headers/blue_header.dart';

class FaqScreen extends StatelessWidget {
  const FaqScreen({super.key});

  static const _faqs = [
    (
      'How do I rent a car?',
      "Browse cars, pick your dates, then tap Book now. You'll get an instant confirmation and an e-receipt."
    ),
    (
      'Can I cancel a booking?',
      'Yes. Open My bookings and choose Cancel for any upcoming booking. Cancellations made 24h ahead are free.'
    ),
    (
      'How does damage inspection work?',
      'Before and after your ride, capture photos of all 4 sides of the car. Our AI flags potential damage and severity.'
    ),
    (
      'Which payment methods do you accept?',
      "You'll pay the dealer directly at pickup. Online payments are coming soon."
    ),
    (
      'How do I contact a dealer?',
      'Open any car detail page and tap Message. You can chat in real time from the Messages tab.'
    ),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.scaffoldBg,
      body: Column(
        children: [
          const BlueHeader(title: 'FAQs'),
          Expanded(
            child: ListView.separated(
              padding: const EdgeInsets.all(AppSizes.pagePadding),
              itemCount: _faqs.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                final (q, a) = _faqs[i];
                return Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.outline.withValues(alpha: 0.85)),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Theme(
                    data: Theme.of(context)
                        .copyWith(dividerColor: Colors.transparent),
                    child: ExpansionTile(
                      tilePadding: const EdgeInsets.symmetric(
                          horizontal: 16, vertical: 4),
                      iconColor: AppColors.primary,
                      collapsedIconColor: AppColors.primary,
                      title: Text(
                        q,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      children: [
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
                          child: Text(
                            a,
                            style: const TextStyle(
                              fontSize: 13,
                              color: AppColors.textMuted,
                              height: 1.5,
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

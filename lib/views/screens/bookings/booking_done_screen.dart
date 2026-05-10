import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/booking_controller.dart';
import '../../../models/booking_model.dart';
import '../../widgets/booking_driver_summary.dart';
import '../../widgets/buttons/primary_button.dart';

class BookingDoneScreen extends StatelessWidget {
  final BookingModel booking;
  const BookingDoneScreen({super.key, required this.booking});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSizes.pagePadding),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SizedBox(height: 12),
              Align(
                alignment: Alignment.topLeft,
                child: IconButton(
                  onPressed: () => Get.offAllNamed(AppRoutes.shell),
                  icon: const Icon(Icons.close, color: AppColors.textPrimary),
                ),
              ),
              Expanded(
                child: SingleChildScrollView(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const SizedBox(height: 8),
                      Center(
                        child: Container(
                          width: 130,
                          height: 130,
                          decoration: BoxDecoration(
                            gradient: AppColors.headerGradient,
                            shape: BoxShape.circle,
                            boxShadow: [
                              BoxShadow(
                                color: AppColors.primary.withValues(alpha: 0.35),
                                blurRadius: 28,
                                offset: const Offset(0, 12),
                              ),
                            ],
                          ),
                          alignment: Alignment.center,
                          child: const Icon(Icons.check_rounded,
                              color: Colors.white, size: 70),
                        ),
                      ),
                      const SizedBox(height: 24),
                      const Center(
                        child: Text(
                          'Booking Confirmed!',
                          style: TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Center(
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 24),
                          child: Text(
                            'Your reservation #${booking.bookingNumber} is locked in. '
                            'See you on ${AppFormat.date(booking.startDate)}.',
                            textAlign: TextAlign.center,
                            style: const TextStyle(
                              fontSize: 13,
                              color: AppColors.textMuted,
                              height: 1.4,
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 24),
                      _SummaryCard(booking: booking),
                      const SizedBox(height: 16),
                      if (!booking.isChauffeurRental)
                        _AiInspectionPromo(
                          onTap: () => Get.toNamed(
                            AppRoutes.aiInspectionIntro,
                            arguments: {
                              'mode': 'pre_rental',
                              'bookingId': booking.id,
                            },
                          ),
                        ),
                      if (booking.isChauffeurRental)
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 8),
                          child: Column(
                            children: [
                              Text(
                                'With-driver rental: you can start the ride without a pre-rental AI scan.',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 13,
                                  color: AppColors.textMuted.withValues(alpha: 0.95),
                                  height: 1.4,
                                ),
                              ),
                              const SizedBox(height: 10),
                              Text(
                                'Payment is collected after your trip: open My Bookings when you finish, '
                                'then pay by card or cash to your host.',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 13,
                                  color: AppColors.textMuted.withValues(alpha: 0.95),
                                  height: 1.4,
                                ),
                              ),
                            ],
                          ),
                        ),
                      const SizedBox(height: 16),
                    ],
                  ),
                ),
              ),
              PrimaryButton(
                label: booking.isChauffeurRental
                    ? 'Start ride (no AI scan)'
                    : 'Run AI Inspection',
                icon: booking.isChauffeurRental
                    ? Icons.directions_car_outlined
                    : Icons.auto_awesome,
                onPressed: () async {
                  if (booking.isChauffeurRental) {
                    try {
                      await Get.find<BookingController>()
                          .startRide(booking.id);
                      AppSnackBar.success('Ride started.');
                      Get.offAllNamed(AppRoutes.shell);
                    } catch (e) {
                      AppSnackBar.error('Could not start ride: $e');
                    }
                    return;
                  }
                  Get.toNamed(
                    AppRoutes.aiInspectionIntro,
                    arguments: {
                      'mode': 'pre_rental',
                      'bookingId': booking.id,
                    },
                  );
                },
              ),
              const SizedBox(height: 10),
              SecondaryButton(
                label: 'View Receipt',
                icon: Icons.receipt_long_outlined,
                onPressed: () =>
                    Get.toNamed(AppRoutes.eReceipt, arguments: booking),
              ),
              const SizedBox(height: 10),
              TextButton(
                onPressed: () => Get.offAllNamed(AppRoutes.shell),
                child: const Text('Back to home'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _SummaryCard extends StatelessWidget {
  final BookingModel booking;
  const _SummaryCard({required this.booking});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.primaryTint,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        children: [
          _row('Car', booking.carName),
          const SizedBox(height: 8),
          _row('Pickup', AppFormat.date(booking.startDate)),
          const SizedBox(height: 8),
          _row('Return', AppFormat.date(booking.endDate)),
          if (booking.isChauffeurRental && booking.assignedDriver != null) ...[
            const Divider(height: 20),
            const Align(
              alignment: Alignment.centerLeft,
              child: Text(
                'Your driver',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
            const SizedBox(height: 8),
            BookingDriverSummary(
              driver: booking.assignedDriver!,
              dense: true,
            ),
          ],
          const Divider(height: 24),
          _row('Total paid', AppFormat.money(booking.totalAmount), bold: true),
        ],
      ),
    );
  }

  Widget _row(String label, String value, {bool bold = false}) {
    return Row(
      children: [
        Text(
          label,
          style: const TextStyle(fontSize: 13, color: AppColors.textMuted),
        ),
        const Spacer(),
        Text(
          value,
          style: TextStyle(
            fontSize: bold ? 16 : 13,
            fontWeight: bold ? FontWeight.w700 : FontWeight.w600,
            color: bold ? AppColors.primary : AppColors.textPrimary,
          ),
        ),
      ],
    );
  }
}

class _AiInspectionPromo extends StatelessWidget {
  final VoidCallback onTap;
  const _AiInspectionPromo({required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            gradient: AppColors.headerGradient,
            borderRadius: BorderRadius.circular(18),
            boxShadow: [
              BoxShadow(
                color: AppColors.primary.withValues(alpha: 0.25),
                blurRadius: 18,
                offset: const Offset(0, 6),
              ),
            ],
          ),
          child: Row(
            children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.2),
                  shape: BoxShape.circle,
                ),
                child: const Icon(Icons.auto_awesome,
                    color: Colors.white, size: 22),
              ),
              const SizedBox(width: 12),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'Next: AI vehicle inspection',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: Colors.white,
                      ),
                    ),
                    SizedBox(height: 2),
                    Text(
                      'Capture 4 photos so our AI can baseline the car before you drive off.',
                      style: TextStyle(
                        fontSize: 11,
                        color: Colors.white,
                        height: 1.4,
                      ),
                    ),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right, color: Colors.white),
            ],
          ),
        ),
      ),
    );
  }
}

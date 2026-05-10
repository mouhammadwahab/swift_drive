import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../models/booking_model.dart';
import '../../../models/enums.dart';
import '../../../repositories/review_repository.dart';
import '../../widgets/booking_driver_summary.dart';
import '../../widgets/headers/blue_header.dart';

class EReceiptScreen extends StatelessWidget {
  final BookingModel booking;
  const EReceiptScreen({super.key, required this.booking});

  Future<void> _submitReview(BuildContext context) async {
    if (booking.status != BookingStatus.completed) {
      AppSnackBar.warning('You can review after the trip is completed.');
      return;
    }

    final rating = ValueNotifier<int>(5);
    final commentCtrl = TextEditingController();
    final titleCtrl = TextEditingController();
    bool submitting = false;

    Future<void> doSubmit() async {
      if (submitting) return;
      final comment = commentCtrl.text.trim();
      if (comment.length < 10) {
        AppSnackBar.warning('Please write at least 10 characters.');
        return;
      }
      submitting = true;
      try {
        await Get.find<ReviewRepository>().submitVehicleReview(
          bookingId: booking.id,
          rating: rating.value,
          comment: comment,
          title: titleCtrl.text.trim().isEmpty ? null : titleCtrl.text.trim(),
        );
        if (context.mounted) Navigator.of(context).pop();
        AppSnackBar.success('Thanks! Your review was submitted.');
      } on AppException catch (e) {
        AppSnackBar.error(e.message);
      } catch (e) {
        AppSnackBar.error('Could not submit review: $e');
      } finally {
        submitting = false;
      }
    }

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      builder: (ctx) {
        final insets = MediaQuery.of(ctx).viewInsets;
        return Padding(
          padding: EdgeInsets.only(
            left: 20,
            right: 20,
            top: 16,
            bottom: 16 + insets.bottom,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Rate your trip',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 10),
              ValueListenableBuilder<int>(
                valueListenable: rating,
                builder: (_, v, __) => Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: List.generate(5, (i) {
                    final on = i < v;
                    return IconButton(
                      onPressed: () => rating.value = i + 1,
                      icon: Icon(
                        on ? Icons.star_rounded : Icons.star_outline_rounded,
                        color: on ? AppColors.star : AppColors.textMuted,
                      ),
                    );
                  }),
                ),
              ),
              TextField(
                controller: titleCtrl,
                decoration: const InputDecoration(
                  labelText: 'Title (optional)',
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: commentCtrl,
                maxLines: 4,
                decoration: const InputDecoration(
                  labelText: 'Comment',
                  hintText: 'Share what went well or what could improve…',
                ),
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: doSubmit,
                icon: const Icon(Icons.send_rounded),
                label: const Text('Submit review'),
              ),
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          BlueHeader(
            title: 'E-Receipt',
            trailing: [
              CircleIconButton(
                icon: Icons.share_outlined,
                onTap: () => AppSnackBar.info('Share is coming soon.'),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Padding(
            padding: const EdgeInsets.all(AppSizes.pagePadding),
            child: Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(20),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.06),
                    blurRadius: 18,
                    offset: const Offset(0, 6),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 48,
                        height: 48,
                        decoration: BoxDecoration(
                          color: AppColors.primaryTint,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        alignment: Alignment.center,
                        child: const Icon(Icons.directions_car_filled,
                            color: AppColors.primary, size: 24),
                      ),
                      const SizedBox(width: 12),
                      const Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Swift Drive',
                              style: TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w700,
                                color: AppColors.textPrimary,
                              ),
                            ),
                            SizedBox(height: 2),
                            Text(
                              'Official receipt',
                              style: TextStyle(
                                fontSize: 11,
                                color: AppColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ),
                      _StatusPill(status: booking.status),
                    ],
                  ),
                  const SizedBox(height: 18),
                  Center(
                    child: Container(
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(16),
                        border: Border.all(color: AppColors.outline),
                      ),
                      child: QrImageView(
                        data: 'SWIFTDRIVE:${booking.bookingNumber}',
                        version: QrVersions.auto,
                        size: 168,
                        gapless: false,
                        eyeStyle: const QrEyeStyle(
                          eyeShape: QrEyeShape.square,
                          color: AppColors.textPrimary,
                        ),
                        dataModuleStyle: const QrDataModuleStyle(
                          dataModuleShape: QrDataModuleShape.square,
                          color: AppColors.textPrimary,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Center(
                    child: Text(
                      'Receipt #${booking.bookingNumber}',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ),
                  const _Dashed(),
                  _row('Issued', AppFormat.dateTime(booking.createdAt)),
                  _row('Status', booking.status.label),
                  const SizedBox(height: 14),
                  const _Section('Trip'),
                  const SizedBox(height: 8),
                  _row('Vehicle', booking.carName),
                  _row('Pickup', AppFormat.date(booking.startDate)),
                  _row('Return', AppFormat.date(booking.endDate)),
                  _row('From', booking.pickupLocation),
                  _row('To', booking.returnLocation),
                  _row(
                    'Type',
                    booking.rentalType == 'chauffeur'
                        ? 'With Driver'
                        : 'Self-Driver',
                  ),
                  if (booking.rentalType == 'chauffeur' &&
                      booking.assignedDriver != null) ...[
                    const SizedBox(height: 14),
                    const _Section('Your driver'),
                    const SizedBox(height: 8),
                    BookingDriverSummary(driver: booking.assignedDriver!),
                  ],
                  const _Dashed(),
                  const _Section('Charges'),
                  const SizedBox(height: 8),
                  _row('Base fare', AppFormat.money(booking.baseAmount)),
                  _row('Taxes & fees', AppFormat.money(booking.taxes)),
                  const _Dashed(),
                  Row(
                    children: [
                      const Text(
                        'Total',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const Spacer(),
                      Text(
                        AppFormat.money(booking.totalAmount),
                        style: const TextStyle(
                          fontSize: 24,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primary,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: AppColors.surfaceVariant,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Row(
                      children: const [
                        Icon(Icons.lock_outline,
                            size: 16, color: AppColors.textMuted),
                        SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Secure receipt - keep this for your records.',
                            style: TextStyle(
                              fontSize: 11,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
            child: Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () =>
                        AppSnackBar.info('PDF download coming soon.'),
                    icon: const Icon(Icons.download_outlined),
                    label: const Text('Download'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: booking.status == BookingStatus.completed
                      ? FilledButton.icon(
                          onPressed: () => _submitReview(context),
                          icon: const Icon(Icons.star_rounded),
                          label: const Text('Add review'),
                        )
                      : FilledButton.icon(
                          onPressed: () => Get.back(),
                          icon: const Icon(Icons.check),
                          label: const Text('Done'),
                        ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _row(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        children: [
          Text(label,
              style:
                  const TextStyle(fontSize: 12, color: AppColors.textMuted)),
          const Spacer(),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppColors.textPrimary,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Section extends StatelessWidget {
  final String text;
  const _Section(this.text);
  @override
  Widget build(BuildContext context) => Text(
        text,
        style: const TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
      );
}

class _Dashed extends StatelessWidget {
  const _Dashed();
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 14),
        child: LayoutBuilder(
          builder: (context, c) {
            const dashWidth = 6.0;
            const dashSpace = 4.0;
            final count = (c.maxWidth / (dashWidth + dashSpace)).floor();
            return Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: List.generate(
                count,
                (_) => Container(
                  width: dashWidth,
                  height: 1,
                  color: AppColors.outline,
                ),
              ),
            );
          },
        ),
      );
}

class _StatusPill extends StatelessWidget {
  final BookingStatus status;
  const _StatusPill({required this.status});

  Color _color() => switch (status) {
        BookingStatus.pending => AppColors.warning,
        BookingStatus.confirmed => AppColors.primary,
        BookingStatus.active => AppColors.success,
        BookingStatus.awaitingReturnInspection => AppColors.warning,
        BookingStatus.completed => AppColors.success,
        BookingStatus.cancelled => AppColors.danger,
        BookingStatus.rejected => AppColors.danger,
      };

  @override
  Widget build(BuildContext context) {
    final c = _color();
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: c.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(99),
      ),
      child: Text(
        status.label,
        style: TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w700,
          color: c,
        ),
      ),
    );
  }
}

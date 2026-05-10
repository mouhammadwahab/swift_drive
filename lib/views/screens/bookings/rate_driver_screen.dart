import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/booking_controller.dart';
import '../../../models/booking_model.dart';
import '../../../models/driver_model.dart';
import '../../../repositories/driver_repository.dart';
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/headers/blue_header.dart';

/// Lightweight 5-star rating + tags + comment screen for a completed
/// chauffeur booking. Posts to `POST /api/users/bookings/:id/driver-review`.
class RateDriverScreen extends StatefulWidget {
  final BookingModel booking;
  const RateDriverScreen({super.key, required this.booking});

  @override
  State<RateDriverScreen> createState() => _RateDriverScreenState();
}

class _RateDriverScreenState extends State<RateDriverScreen> {
  static const List<({String id, String label})> _tagOptions = [
    (id: 'punctual', label: 'Punctual'),
    (id: 'polite', label: 'Polite'),
    (id: 'careful_driver', label: 'Careful driver'),
    (id: 'knowledgeable', label: 'Knowledgeable'),
    (id: 'clean', label: 'Clean car'),
    (id: 'navigation', label: 'Good navigation'),
  ];

  int _rating = 5;
  final Set<String> _tags = {};
  final TextEditingController _comment = TextEditingController();
  bool _submitting = false;

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final comment = _comment.text.trim();
    if (_rating < 1 || _rating > 5) {
      AppSnackBar.warning('Pick a rating from 1 to 5 stars.');
      return;
    }
    if (comment.length < 10) {
      AppSnackBar.warning('Tell other riders a bit more (at least 10 characters).');
      return;
    }

    setState(() => _submitting = true);
    try {
      await Get.find<DriverRepository>().submitDriverReview(
        widget.booking.id,
        rating: _rating,
        comment: comment,
        tags: _tags.toList(),
      );
      if (Get.isRegistered<BookingController>()) {
        await Get.find<BookingController>().refresh();
      }
      if (!mounted) return;
      AppSnackBar.success('Thanks! Your review helps other riders.');
      Get.back(result: true);
    } on AppException catch (e) {
      if (mounted) AppSnackBar.error(e.message);
    } catch (e) {
      if (mounted) AppSnackBar.error('Could not submit your review: $e');
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final driver = widget.booking.assignedDriver;
    return Scaffold(
      backgroundColor: Colors.white,
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          BlueHeader(
            title: 'Rate your driver',
            bottom: _DriverHeaderCard(driver: driver),
          ),
          const SizedBox(height: 18),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const _SectionLabel('Your rating'),
                const SizedBox(height: 12),
                _StarRating(
                  value: _rating,
                  onChanged: (v) => setState(() => _rating = v),
                ),
                const SizedBox(height: 22),
                const _SectionLabel('What stood out?'),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (final t in _tagOptions)
                      _TagChip(
                        label: t.label,
                        selected: _tags.contains(t.id),
                        onTap: () {
                          setState(() {
                            if (!_tags.add(t.id)) _tags.remove(t.id);
                          });
                        },
                      ),
                  ],
                ),
                const SizedBox(height: 22),
                const _SectionLabel('Tell other riders'),
                const SizedBox(height: 10),
                TextField(
                  controller: _comment,
                  minLines: 4,
                  maxLines: 6,
                  maxLength: 1000,
                  textInputAction: TextInputAction.newline,
                  decoration: InputDecoration(
                    hintText: 'How was the drive? Was the driver helpful?',
                    filled: true,
                    fillColor: AppColors.surfaceVariant,
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(14),
                      borderSide: BorderSide.none,
                    ),
                    contentPadding:
                        const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  ),
                ),
                const SizedBox(height: 100),
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
          child: PrimaryButton(
            label: 'Submit review',
            onPressed: _submit,
            loading: _submitting,
          ),
        ),
      ),
    );
  }
}

class _DriverHeaderCard extends StatelessWidget {
  final DriverModel? driver;
  const _DriverHeaderCard({required this.driver});

  @override
  Widget build(BuildContext context) {
    final d = driver;
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.08),
            blurRadius: 18,
            offset: const Offset(0, 6),
          ),
        ],
      ),
      child: Row(
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: Container(
              width: 56,
              height: 56,
              color: AppColors.primaryTint,
              alignment: Alignment.center,
              child: d?.photoUrl != null && d!.photoUrl!.isNotEmpty
                  ? Image.network(
                      d.photoUrl!,
                      width: 56,
                      height: 56,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) =>
                          const Icon(Icons.person, color: AppColors.primary),
                    )
                  : const Icon(Icons.person, color: AppColors.primary),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  d?.displayName ?? 'Your driver',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  d != null && d.ratingCount > 0
                      ? '${d.ratingAverage.toStringAsFixed(1)} \u00b7 ${d.ratingCount} reviews'
                      : 'New on Swift Drive',
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppColors.textMuted,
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

class _SectionLabel extends StatelessWidget {
  final String text;
  const _SectionLabel(this.text);
  @override
  Widget build(BuildContext context) => Text(
        text,
        style: const TextStyle(
          fontSize: 14,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
      );
}

class _StarRating extends StatelessWidget {
  final int value;
  final ValueChanged<int> onChanged;
  const _StarRating({required this.value, required this.onChanged});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: List.generate(5, (index) {
        final filled = index < value;
        return InkResponse(
          onTap: () => onChanged(index + 1),
          radius: 28,
          child: Padding(
            padding: const EdgeInsets.all(4),
            child: Icon(
              filled ? Icons.star_rounded : Icons.star_outline_rounded,
              size: 44,
              color: filled ? AppColors.star : AppColors.outline,
            ),
          ),
        );
      }),
    );
  }
}

class _TagChip extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;
  const _TagChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return ChoiceChip(
      label: Text(label),
      selected: selected,
      onSelected: (_) => onTap(),
      selectedColor: AppColors.primary,
      labelStyle: TextStyle(
        color: selected ? Colors.white : AppColors.textPrimary,
        fontWeight: FontWeight.w600,
        fontSize: 12,
      ),
      backgroundColor: AppColors.surfaceVariant,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(99),
        side: BorderSide(color: selected ? AppColors.primary : AppColors.outline),
      ),
      visualDensity: VisualDensity.compact,
      materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
    );
  }
}

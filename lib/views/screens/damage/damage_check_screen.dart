import 'dart:io';

import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/errors/inspection_rejected_exception.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/booking_controller.dart';
import '../../../models/damage_report_model.dart';
import '../../../models/enums.dart';
import '../../../repositories/damage_repository.dart';
import '../../../services/image_service.dart';
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/damage/ai_corner_frame.dart';
import '../../widgets/damage/ai_status_pill.dart';
import '../../widgets/headers/blue_header.dart';
import 'widgets/ai_processing_overlay.dart';

class DamageCheckScreen extends StatefulWidget {
  /// `pre_rental` or `post_rental`
  final String mode;
  final String? bookingId;

  const DamageCheckScreen({
    super.key,
    this.mode = 'post_rental',
    this.bookingId,
  });

  @override
  State<DamageCheckScreen> createState() => _DamageCheckScreenState();
}

class _DamageCheckScreenState extends State<DamageCheckScreen> {
  final Map<InspectionAngle, File> _images = {};
  bool _isAnalyzing = false;

  static const int _minImagesRequired = 1;
  static const int _maxImagesAllowed = 4;

  bool get _isReadyToAnalyze => _images.length >= _minImagesRequired;

  @override
  void initState() {
    super.initState();
    if (widget.mode == 'post_rental') {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        AppSnackBar.info(
          'Return photos are uploaded by your host when they end the ride. '
          'When the trip status shows return review, open your booking to see the AI comparison.',
        );
        Get.back();
      });
    }
  }

  Future<void> _pickImage(InspectionAngle angle) async {
    final source = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.camera_alt_outlined),
              title: const Text('Use camera'),
              onTap: () => Navigator.of(ctx).pop('camera'),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Choose from gallery'),
              onTap: () => Navigator.of(ctx).pop('gallery'),
            ),
          ],
        ),
      ),
    );
    if (source == null) return;

    try {
      final file = source == 'gallery'
          ? await ImageService.instance.pickFromGallery()
          : await ImageService.instance.captureFromCamera();
      if (file != null) {
        setState(() => _images[angle] = file);
      }
    } catch (e) {
      AppSnackBar.error(e.toString());
    }
  }

  Future<void> _analyze() async {
    if (!_isReadyToAnalyze) {
      AppSnackBar.warning('Capture at least one photo to continue.');
      return;
    }
    setState(() => _isAnalyzing = true);

    showGeneralDialog<void>(
      context: context,
      barrierDismissible: false,
      barrierColor: Colors.transparent,
      transitionDuration: const Duration(milliseconds: 250),
      pageBuilder: (_, __, ___) => AiProcessingOverlay(images: _images),
      transitionBuilder: (_, anim, __, child) =>
          FadeTransition(opacity: anim, child: child),
    );

    void closeOverlay() {
      if (!mounted) return;
      final nav = Navigator.of(context, rootNavigator: true);
      if (nav.canPop()) nav.pop();
    }

    try {
      final sw = Stopwatch()..start();
      final repo = Get.find<DamageRepository>();
      final bid = widget.bookingId;

      DamageReportModel? report;
      // Pre-rental: single server pass on upload (submitCustomerPreInspection).
      // Avoid a separate client-side /detect pass so the report matches persisted AI.
      if (widget.mode == 'pre_rental' && bid != null) {
        await repo.submitCustomerPreInspection(bid, _images);
        if (Get.isRegistered<BookingController>()) {
          try {
            await Get.find<BookingController>().startRide(bid);
          } catch (e) {
            closeOverlay();
            if (!mounted) return;
            AppSnackBar.warning(
              'Pre-inspection was saved but pickup could not be confirmed ($e). '
              'Open this booking from My Bookings to retry.',
            );
            Get.offAllNamed(AppRoutes.shell, arguments: 1);
            return;
          }
        }
      } else {
        report = await repo.analyze(
          DamageDetectionInput(
            reportType: widget.mode,
            images: _images,
            bookingId: bid,
          ),
        );
      }

      const minMs = 2500;
      final left = minMs - sw.elapsedMilliseconds;
      if (left > 0) await Future<void>.delayed(Duration(milliseconds: left));

      if (!mounted) return;
      closeOverlay();
      await Future<void>.delayed(const Duration(milliseconds: 60));
      if (!mounted) return;

      if (widget.mode == 'pre_rental') {
        AppSnackBar.success(
          'Pre-rental inspection saved. Ride started successfully.',
        );
        Get.offAllNamed(AppRoutes.shell, arguments: 1);
        return;
      }

      if (report != null) {
        Get.offNamed(AppRoutes.damageReport, arguments: report);
      }
    } on InspectionImagesRejectedException catch (e) {
      closeOverlay();
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(e.title),
          content: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  e.summary,
                  style: Theme.of(ctx).textTheme.bodyMedium,
                ),
                if (e.hints.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  ...e.hints.map(
                    (h) => Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('• '),
                          Expanded(child: Text(h)),
                        ],
                      ),
                    ),
                  ),
                ],
                if (e.items.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  const Divider(),
                  ...e.items.map(
                    (it) => ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      leading: Icon(
                        Icons.photo_camera_outlined,
                        color: Colors.orange.shade800,
                      ),
                      title: Text(
                        it.filename.isEmpty ? 'Photo' : it.filename,
                        style: const TextStyle(fontWeight: FontWeight.w600),
                      ),
                      subtitle: Text(
                        it.userHint != null && it.userHint!.isNotEmpty
                            ? '${it.userMessage}\n${it.userHint}'
                            : it.userMessage,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            FilledButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('OK'),
            ),
          ],
        ),
      );
    } catch (e) {
      closeOverlay();
      AppSnackBar.error('Detection failed: $e');
    } finally {
      if (mounted) setState(() => _isAnalyzing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isPre = widget.mode == 'pre_rental';
    return Scaffold(
      backgroundColor: Colors.white,
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          BlueHeader(
            title: isPre ? 'Pre-Rental Check' : 'Post-Rental Check',
            bottom: const Padding(
              padding: EdgeInsets.symmetric(horizontal: 8),
              child: AiStatusPill(),
            ),
          ),
          const SizedBox(height: 20),
          Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSizes.pagePadding,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppColors.primaryTint,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Row(
                    children: const [
                      Icon(Icons.info_outline, color: AppColors.primary),
                      SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'Capture 1 to 4 sides of the car. '
                          'You can use your camera or pick photos from gallery.',
                          style: TextStyle(
                            fontSize: 12,
                            color: AppColors.textPrimary,
                            height: 1.4,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    Text(
                      'Photos captured',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const Spacer(),
                    Text(
                      '${_images.length}/$_maxImagesAllowed',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primary,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                ClipRRect(
                  borderRadius: BorderRadius.circular(99),
                  child: LinearProgressIndicator(
                    value: _images.length / _maxImagesAllowed,
                    minHeight: 6,
                    backgroundColor: AppColors.surfaceVariant,
                    valueColor: const AlwaysStoppedAnimation(
                        AppColors.primary),
                  ),
                ),
                const SizedBox(height: 18),
                GridView.count(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisCount: 2,
                  crossAxisSpacing: 12,
                  mainAxisSpacing: 12,
                  childAspectRatio: 0.9,
                  children: InspectionAngle.values
                      .map((a) => _AngleTile(
                            angle: a,
                            file: _images[a],
                            onCapture: () => _pickImage(a),
                          ))
                      .toList(),
                ),
                const SizedBox(height: 24),
                PrimaryButton(
                  label: _isReadyToAnalyze
                      ? 'Run AI inspection'
                      : 'Capture at least one image',
                  icon: Icons.auto_awesome,
                  onPressed: _isReadyToAnalyze ? _analyze : null,
                  loading: _isAnalyzing,
                ),
                const SizedBox(height: 24),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _AngleTile extends StatelessWidget {
  final InspectionAngle angle;
  final File? file;
  final VoidCallback onCapture;

  const _AngleTile({
    required this.angle,
    required this.file,
    required this.onCapture,
  });

  @override
  Widget build(BuildContext context) {
    final captured = file != null;
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onCapture,
        child: Stack(
          fit: StackFit.expand,
          children: [
            if (captured)
              Image.file(file!, fit: BoxFit.cover)
            else
              Container(
                decoration: BoxDecoration(
                  color: AppColors.scaffoldBg,
                  border: Border.all(color: AppColors.outline),
                  borderRadius: BorderRadius.circular(18),
                ),
                child: AiCornerFrame(
                  cornerSize: 22,
                  thickness: 3,
                  color: AppColors.primary.withValues(alpha: 0.6),
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: AppColors.primaryTint,
                          shape: BoxShape.circle,
                        ),
                        alignment: Alignment.center,
                        child: const Icon(Icons.camera_alt_outlined,
                            color: AppColors.primary, size: 22),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        angle.label,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 2),
                      const Text(
                        'Tap to capture',
                        style: TextStyle(
                          fontSize: 11,
                          color: AppColors.textMuted,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            if (captured) ...[
              Positioned.fill(
                child: AiCornerFrame(
                  cornerSize: 22,
                  thickness: 3,
                  color: Colors.white,
                  padding: const EdgeInsets.all(10),
                ),
              ),
              Positioned(
                left: 8,
                top: 8,
                child: Container(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 10, vertical: 4),
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.55),
                    borderRadius: BorderRadius.circular(99),
                  ),
                  child: Text(
                    angle.label,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),
              Positioned(
                right: 8,
                top: 8,
                child: Container(
                  width: 28,
                  height: 28,
                  decoration: const BoxDecoration(
                    color: AppColors.success,
                    shape: BoxShape.circle,
                  ),
                  alignment: Alignment.center,
                  child: const Icon(Icons.check,
                      color: Colors.white, size: 16),
                ),
              ),
              Positioned(
                right: 8,
                bottom: 8,
                child: Material(
                  color: Colors.black.withValues(alpha: 0.55),
                  shape: const CircleBorder(),
                  child: InkWell(
                    onTap: onCapture,
                    customBorder: const CircleBorder(),
                    child: const Padding(
                      padding: EdgeInsets.all(8),
                      child: Icon(Icons.refresh,
                          color: Colors.white, size: 18),
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

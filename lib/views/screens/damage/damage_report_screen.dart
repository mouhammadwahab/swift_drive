import 'dart:io';

import 'package:dio/dio.dart';
import 'package:downloadsfolder/downloadsfolder.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/booking_controller.dart';
import '../../../models/booking_model.dart';
import '../../../models/damage_report_model.dart';
import '../../../repositories/booking_repository.dart';
import '../../../models/enums.dart';
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/headers/blue_header.dart';

class DamageReportScreen extends StatefulWidget {
  final DamageReportModel report;
  final String? bookingId;
  final bool showAcknowledgeReturn;

  const DamageReportScreen({
    super.key,
    required this.report,
    this.bookingId,
    this.showAcknowledgeReturn = false,
  });

  @override
  State<DamageReportScreen> createState() => _DamageReportScreenState();
}

class _DamageReportScreenState extends State<DamageReportScreen> {
  bool _ackLoading = false;
  bool _pdfLoading = false;
  String? _lastDownloadedPdfPath;

  DamageReportModel get report => widget.report;

  bool get _isPre => report.reportType == 'pre_rental';
  bool get _clean => !report.hasDamage;

  String? get _comparisonBookingId =>
      widget.bookingId ?? report.bookingId;

  bool get _canDownloadPdf =>
      _comparisonBookingId != null &&
      _comparisonBookingId!.isNotEmpty;

  String get _headerTitle =>
      report.reportType == 'comparison' ? 'Return report' : 'AI Report';

  Future<void> _presentCheckoutWithRepick({
    required String bookingId,
    required BookingModel booking,
    required String initialPaymentId,
  }) async {
    var payId = initialPaymentId;
    var b = booking;
    while (mounted) {
      final nav = await Get.toNamed(
        AppRoutes.checkoutPayment,
        arguments: <String, Object?>{
          'booking': b,
          'paymentId': payId,
        },
      );
      if (!mounted) return;
      if (nav != AppRoutes.checkoutRepickSettlement) {
        return;
      }
      final method = await _pickSettlementMethodForReturn();
      if (method == null || !mounted) return;
      try {
        final r2 = await Get.find<BookingController>().finishReturnInspection(
          bookingId,
          settlementMethod: method,
        );
        await Get.find<BookingController>().refresh();
        if (!mounted) return;
        switch (r2.settlementKind) {
          case SettlementKind.stripe:
            final p2 = r2.paymentId;
            if (p2 != null && p2.isNotEmpty) {
              payId = p2;
              b = r2.booking;
              continue;
            }
            AppSnackBar.warning(
              'Return confirmed. Payment checkout unavailable.',
            );
            Get.offAllNamed(AppRoutes.shell, arguments: 1);
            return;
          case SettlementKind.cashPending:
            AppSnackBar.success(
              'Return confirmed. Pay your host in cash — they will confirm in their console.',
            );
            Get.offAllNamed(AppRoutes.shell, arguments: 1);
            return;
          case SettlementKind.alreadySettled:
            AppSnackBar.success('Return confirmed.');
            Get.offAllNamed(AppRoutes.shell, arguments: 1);
            return;
        }
      } catch (e) {
        if (mounted) AppSnackBar.error('Could not update payment: $e');
        return;
      }
    }
  }

  Future<String?> _pickSettlementMethodForReturn() async {
    return Get.dialog<String>(
      AlertDialog(
        title: const Text('How will you pay?'),
        content: const Text(
          'Pay with card (secure checkout) or cash to your host after the trip. '
          'Cash requires your host to confirm they received it.',
        ),
        actions: [
          TextButton(
            onPressed: () => Get.back(result: 'cash'),
            child: const Text('Cash to host'),
          ),
          FilledButton(
            onPressed: () => Get.back(result: 'card'),
            child: const Text('Card'),
          ),
        ],
      ),
    );
  }

  Future<void> _onAcknowledgeReturn() async {
    final id = widget.bookingId;
    if (id == null) return;
    final method = await _pickSettlementMethodForReturn();
    if (method == null || !mounted) return;
    setState(() => _ackLoading = true);
    try {
      final result = await Get.find<BookingController>().finishReturnInspection(
        id,
        settlementMethod: method,
      );
      await Get.find<BookingController>().refresh();
      if (!mounted) return;
      switch (result.settlementKind) {
        case SettlementKind.stripe:
          final payId = result.paymentId;
          if (payId != null && payId.isNotEmpty) {
            if (mounted) setState(() => _ackLoading = false);
            await _presentCheckoutWithRepick(
              bookingId: id,
              booking: result.booking,
              initialPaymentId: payId,
            );
          } else {
            AppSnackBar.warning('Return confirmed. Payment checkout unavailable.');
            Get.offAllNamed(AppRoutes.shell, arguments: 1);
          }
          break;
        case SettlementKind.cashPending:
          AppSnackBar.success(
            'Return confirmed. Pay your host in cash — they will confirm in their console.',
          );
          Get.offAllNamed(AppRoutes.shell, arguments: 1);
          break;
        case SettlementKind.alreadySettled:
          AppSnackBar.success('Return confirmed.');
          Get.offAllNamed(AppRoutes.shell, arguments: 1);
          break;
      }
    } catch (e) {
      AppSnackBar.error('Could not complete return: $e');
    } finally {
      if (mounted) setState(() => _ackLoading = false);
    }
  }

  Future<String> _downloadPdfToDevice() async {
    final id = _comparisonBookingId;
    if (id == null || id.isEmpty) {
      throw Exception('Booking id is missing for PDF report.');
    }
    setState(() => _pdfLoading = true);
    try {
      final tempDir = await getTemporaryDirectory();
      final tempPath = '${tempDir.path}/damage-report-$id.pdf';
      await ApiClient.instance.dio.download(
        ApiEndpoints.damageReportPdf(id),
        tempPath,
        options: Options(
          receiveTimeout: const Duration(seconds: 60),
          headers: const {'Accept': 'application/pdf'},
        ),
      );
      _lastDownloadedPdfPath = tempPath;
      final copied = await copyFileIntoDownloadFolder(
        tempPath,
        'damage-report-$id',
        desiredExtension: '.pdf',
      );
      if (copied != true) {
        throw Exception('Could not move PDF to Downloads folder.');
      }
      final downloadsDir = await getDownloadDirectory();
      return downloadsDir.path;
    } catch (e) {
      AppSnackBar.error(
        'Could not download PDF report: $e. '
        'The PDF becomes available after return comparison is generated.',
      );
      rethrow;
    } finally {
      if (mounted) setState(() => _pdfLoading = false);
    }
  }

  Future<void> _downloadPdf() async {
    try {
      await _downloadPdfToDevice();
      AppSnackBar.success('PDF downloaded to your Downloads folder.');
    } catch (_) {
      // Error already surfaced from _downloadPdfToDevice.
    }
  }

  Future<void> _shareTextSummary() async {
    final lines = <String>[
      _headerTitle,
      if (report.humanReadableSummary != null &&
          report.humanReadableSummary!.isNotEmpty)
        report.humanReadableSummary!
      else
        'No summary.',
      if (report.damages.isNotEmpty) 'Damages listed: ${report.damages.length}',
    ];
    await Share.share(lines.join('\n\n'), subject: 'SwiftDrive AI report');
  }

  Future<void> _shareDownloadedPdf() async {
    try {
      final path = _lastDownloadedPdfPath ?? await _downloadPdfToDevice();
      if (!File(path).existsSync()) {
        AppSnackBar.error('PDF file was not found on device.');
        return;
      }
      await Share.shareXFiles(
        [XFile(path)],
        subject: 'SwiftDrive damage report',
      );
    } catch (_) {
      // Error already surfaced from _downloadPdfToDevice.
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          BlueHeader(
            title: _headerTitle,
            trailing: [
              if (_canDownloadPdf)
                CircleIconButton(
                  icon: _pdfLoading
                      ? Icons.hourglass_empty
                      : Icons.picture_as_pdf_outlined,
                  onTap: _pdfLoading ? null : _shareDownloadedPdf,
                ),
              CircleIconButton(
                icon: Icons.share_outlined,
                onTap: _shareTextSummary,
              ),
            ],
          ),
          const SizedBox(height: 18),
          Padding(
            padding: const EdgeInsets.symmetric(
                horizontal: AppSizes.pagePadding),
            child: _AnalysisCompleteCard(
              isPre: _isPre,
              clean: _clean,
              report: report,
            ),
          ),
          const SizedBox(height: 16),
          Padding(
            padding: const EdgeInsets.symmetric(
                horizontal: AppSizes.pagePadding),
            child: _AiNarrativeCard(
                report: report, isPre: _isPre, clean: _clean),
          ),
          if (_canDownloadPdf) ...[
            const SizedBox(height: 12),
            Padding(
              padding:
                  const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
              child: Row(
                children: [
                  Expanded(
                    child: PrimaryButton(
                      label: _pdfLoading
                          ? 'Preparing PDF...'
                          : 'Download PDF report',
                      icon: Icons.picture_as_pdf_outlined,
                      loading: _pdfLoading,
                      onPressed: _pdfLoading ? null : _downloadPdf,
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: SecondaryButton(
                      label: 'Share PDF report',
                      onPressed: _pdfLoading ? null : _shareDownloadedPdf,
                    ),
                  ),
                ],
              ),
            ),
          ],
          if (report.reportType == 'comparison' &&
              (report.preInspectionImages.isNotEmpty ||
                  report.postInspectionImages.isNotEmpty)) ...[
            const SizedBox(height: 16),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
              child: _PhotoStripCard(
                title: 'Pre-rental photos',
                images: report.preInspectionImages,
              ),
            ),
            const SizedBox(height: 12),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
              child: _PhotoStripCard(
                title: 'Post-rental photos',
                images: report.postInspectionImages,
              ),
            ),
          ],
          const SizedBox(height: 22),
          Padding(
            padding: const EdgeInsets.symmetric(
                horizontal: AppSizes.pagePadding),
            child: const Text(
              'Damage map',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
            ),
          ),
          const SizedBox(height: 10),
          Padding(
            padding: const EdgeInsets.symmetric(
                horizontal: AppSizes.pagePadding),
            child: _CarSchematic(damages: report.damages),
          ),
          if (!_clean) ...[
            const SizedBox(height: 22),
            Padding(
              padding: const EdgeInsets.symmetric(
                  horizontal: AppSizes.pagePadding),
              child: const Text(
                'Detected damage',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
            ),
            const SizedBox(height: 10),
            for (final d in report.damages) ...[
              Padding(
                padding: const EdgeInsets.symmetric(
                    horizontal: AppSizes.pagePadding),
                child: _DamageTile(damage: d),
              ),
              const SizedBox(height: 10),
            ],
            const SizedBox(height: 8),
          ],
          const SizedBox(height: 24),
          Padding(
            padding: const EdgeInsets.symmetric(
                horizontal: AppSizes.pagePadding),
            child: widget.showAcknowledgeReturn && widget.bookingId != null
                ? Column(
                    children: [
                      PrimaryButton(
                        label: 'Confirm return & complete booking',
                        icon: Icons.check_circle_outline,
                        loading: _ackLoading,
                        onPressed: _onAcknowledgeReturn,
                      ),
                      const SizedBox(height: 10),
                      SecondaryButton(
                        label: 'Back to bookings',
                        onPressed: () => Get.back(),
                      ),
                    ],
                  )
                : _isPre
                    ? Column(
                        children: [
                          PrimaryButton(
                            label: 'Save & start ride',
                            icon: Icons.directions_car_filled_outlined,
                            onPressed: () => Get.offAllNamed(
                              AppRoutes.shell,
                              arguments: 1,
                            ),
                          ),
                          const SizedBox(height: 10),
                          SecondaryButton(
                            label: 'Back',
                            onPressed: () => Get.back(),
                          ),
                        ],
                      )
                    : PrimaryButton(
                        label: 'Done',
                        icon: Icons.check,
                        onPressed: () => Get.offAllNamed(
                          AppRoutes.shell,
                          arguments: 1,
                        ),
                      ),
          ),
          const SizedBox(height: 32),
        ],
      ),
    );
  }
}

class _AnalysisCompleteCard extends StatelessWidget {
  final bool isPre;
  final bool clean;
  final DamageReportModel report;

  const _AnalysisCompleteCard({
    required this.isPre,
    required this.clean,
    required this.report,
  });

  @override
  Widget build(BuildContext context) {
    final color = clean ? AppColors.success : AppColors.warning;
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: color.withValues(alpha: 0.4), width: 1.5),
        boxShadow: [
          BoxShadow(
            color: color.withValues(alpha: 0.12),
            blurRadius: 18,
            offset: const Offset(0, 8),
          ),
        ],
      ),
      child: Column(
        children: [
          Container(
            width: 64,
            height: 64,
            decoration: BoxDecoration(
              color: color,
              shape: BoxShape.circle,
              boxShadow: [
                BoxShadow(
                  color: color.withValues(alpha: 0.4),
                  blurRadius: 18,
                ),
              ],
            ),
            alignment: Alignment.center,
            child: Icon(
              clean ? Icons.verified_rounded : Icons.report_problem_rounded,
              color: Colors.white,
              size: 32,
            ),
          ),
          const SizedBox(height: 12),
          const Text(
            'AI Analysis Complete',
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            clean
                ? (isPre
                    ? 'Vehicle baseline saved successfully.'
                    : 'No new damage detected.')
                : '${report.damages.length} issue(s) detected',
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 12,
              color: AppColors.textMuted,
            ),
          ),
          if (!clean) ...[
            const SizedBox(height: 14),
            Row(
              children: [
                const Expanded(child: SizedBox.shrink()),
                Container(
                  width: 1,
                  height: 36,
                  color: AppColors.outline,
                ),
                Expanded(
                  child: _Stat(
                    label: 'Avg confidence',
                    value:
                        '${(_avg(report.damages) * 100).toStringAsFixed(0)}%',
                    color: AppColors.primary,
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }

  static double _avg(List<DamageItem> items) {
    if (items.isEmpty) return 0;
    return items.fold<double>(0, (s, d) => s + d.confidence) / items.length;
  }
}

class _Stat extends StatelessWidget {
  final String label;
  final String value;
  final Color color;

  const _Stat({required this.label, required this.value, required this.color});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Text(
          label,
          style: const TextStyle(
            fontSize: 11,
            color: AppColors.textMuted,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          value,
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w700,
            color: color,
          ),
        ),
      ],
    );
  }
}

class _AiNarrativeCard extends StatelessWidget {
  final DamageReportModel report;
  final bool isPre;
  final bool clean;

  const _AiNarrativeCard({
    required this.report,
    required this.isPre,
    required this.clean,
  });

  String _narrative() {
    if (isPre && clean) {
      return 'I scanned all four sides of the vehicle and saved a clean baseline. '
          'At return time I\u2019ll compare against this scan, so anything new will be flagged automatically. You\u2019re good to go.';
    }
    if (isPre && !clean) {
      return 'I noticed some pre-existing imperfections on the vehicle. They\u2019ve been recorded so they won\u2019t be charged to you at return. Drive safe!';
    }
    if (clean) {
      return 'The post-rental scan looks clear. I couldn’t find any new damage compared with the pre-rental baseline.';
    }
    final n = report.damages.length;
    final parts = report.damages
        .map((d) =>
            '${d.type.label.toLowerCase()} on ${d.location.toLowerCase()}')
        .toList();
    return 'I detected $n new issue${n == 1 ? '' : 's'} compared to the pre-rental baseline: ${parts.join(', ')}.';
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.outline),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: const BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: AppColors.headerGradient,
                ),
                alignment: Alignment.center,
                child: const Icon(Icons.smart_toy_outlined,
                    color: Colors.white, size: 20),
              ),
              const SizedBox(width: 10),
              const Text(
                'Swift AI Inspector',
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
              const Spacer(),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.primaryTint,
                  borderRadius: BorderRadius.circular(99),
                ),
                child: const Text(
                  'BETA',
                  style: TextStyle(
                    color: AppColors.primary,
                    fontSize: 10,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            _narrative(),
            style: const TextStyle(
              fontSize: 13,
              color: AppColors.textPrimary,
              height: 1.5,
            ),
          ),
        ],
      ),
    );
  }
}

class _CarSchematic extends StatelessWidget {
  final List<DamageItem> damages;
  const _CarSchematic({required this.damages});

  Offset _placeMarker(String location) {
    final s = location.toLowerCase();
    if (s.contains('front') && s.contains('left')) return const Offset(0.30, 0.18);
    if (s.contains('front') && s.contains('right')) return const Offset(0.70, 0.18);
    if (s.contains('rear') && s.contains('left')) return const Offset(0.30, 0.82);
    if (s.contains('rear') && s.contains('right')) return const Offset(0.70, 0.82);
    if (s.contains('front')) return const Offset(0.50, 0.10);
    if (s.contains('rear') || s.contains('back')) return const Offset(0.50, 0.90);
    if (s.contains('left')) return const Offset(0.18, 0.50);
    if (s.contains('right')) return const Offset(0.82, 0.50);
    if (s.contains('roof') || s.contains('hood')) return const Offset(0.50, 0.30);
    return const Offset(0.50, 0.50);
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: AppColors.outline),
      ),
      child: AspectRatio(
        aspectRatio: 3 / 4,
        child: LayoutBuilder(
          builder: (context, c) {
            final w = c.maxWidth;
            final h = c.maxHeight;
            return Stack(
              children: [
                Center(
                  child: SizedBox(
                    width: w * 0.6,
                    height: h * 0.95,
                    child: CustomPaint(
                      painter: _CarPainter(
                        body: AppColors.surfaceVariant,
                        outline: AppColors.outline,
                      ),
                    ),
                  ),
                ),
                for (final d in damages)
                  Positioned(
                    left: _placeMarker(d.location).dx * w - 14,
                    top: _placeMarker(d.location).dy * h - 14,
                    child: _DamageMarker(damage: d),
                  ),
                if (damages.isEmpty)
                  Positioned(
                    bottom: 12,
                    left: 0,
                    right: 0,
                    child: Center(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 12, vertical: 6),
                        decoration: BoxDecoration(
                          color: AppColors.success.withValues(alpha: 0.15),
                          borderRadius: BorderRadius.circular(99),
                        ),
                        child: const Text(
                          'No flagged areas',
                          style: TextStyle(
                            color: AppColors.success,
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _DamageMarker extends StatelessWidget {
  final DamageItem damage;
  const _DamageMarker({required this.damage});

  Color get _color => switch (damage.severity) {
        DamageSeverity.none => AppColors.success,
        DamageSeverity.minor => AppColors.warning,
        DamageSeverity.moderate => AppColors.secondary,
        DamageSeverity.severe => AppColors.danger,
      };

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: '${damage.type.label} - ${damage.location}',
      child: Container(
        width: 28,
        height: 28,
        decoration: BoxDecoration(
          color: _color,
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white, width: 2),
          boxShadow: [
            BoxShadow(
              color: _color.withValues(alpha: 0.5),
              blurRadius: 10,
            ),
          ],
        ),
        child: const Icon(Icons.priority_high,
            color: Colors.white, size: 16),
      ),
    );
  }
}

class _CarPainter extends CustomPainter {
  final Color body;
  final Color outline;
  _CarPainter({required this.body, required this.outline});

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final h = size.height;
    final paintBody = Paint()..color = body;
    final paintOutline = Paint()
      ..color = outline
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2;

    final body1 = RRect.fromRectAndCorners(
      Rect.fromLTWH(w * 0.10, h * 0.04, w * 0.80, h * 0.92),
      topLeft: Radius.circular(w * 0.32),
      topRight: Radius.circular(w * 0.32),
      bottomLeft: Radius.circular(w * 0.22),
      bottomRight: Radius.circular(w * 0.22),
    );
    canvas.drawRRect(body1, paintBody);
    canvas.drawRRect(body1, paintOutline);

    final glass = Paint()..color = outline.withValues(alpha: 0.30);
    final wind = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.20, h * 0.18, w * 0.60, h * 0.18),
      Radius.circular(w * 0.10),
    );
    canvas.drawRRect(wind, glass);

    final rear = RRect.fromRectAndRadius(
      Rect.fromLTWH(w * 0.22, h * 0.66, w * 0.56, h * 0.16),
      Radius.circular(w * 0.08),
    );
    canvas.drawRRect(rear, glass);

    final mid = Paint()
      ..color = outline.withValues(alpha: 0.6)
      ..strokeWidth = 1;
    canvas.drawLine(
      Offset(w * 0.5, h * 0.36),
      Offset(w * 0.5, h * 0.66),
      mid,
    );
  }

  @override
  bool shouldRepaint(covariant _CarPainter oldDelegate) =>
      oldDelegate.body != body || oldDelegate.outline != outline;
}

class _DamageTile extends StatelessWidget {
  final DamageItem damage;
  const _DamageTile({required this.damage});

  Color get _color => switch (damage.severity) {
        DamageSeverity.none => AppColors.success,
        DamageSeverity.minor => AppColors.warning,
        DamageSeverity.moderate => AppColors.secondary,
        DamageSeverity.severe => AppColors.danger,
      };

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.outline),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 36,
                height: 36,
                decoration: BoxDecoration(
                  color: _color.withValues(alpha: 0.15),
                  borderRadius: BorderRadius.circular(10),
                ),
                alignment: Alignment.center,
                child: Icon(Icons.report_outlined, color: _color, size: 18),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      '${damage.type.label} - ${damage.location}',
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      damage.severity.label,
                      style: TextStyle(
                        fontSize: 11,
                        color: _color,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox.shrink(),
            ],
          ),
          const SizedBox(height: 10),
          ClipRRect(
            borderRadius: BorderRadius.circular(99),
            child: LinearProgressIndicator(
              value: damage.confidence,
              minHeight: 6,
              backgroundColor: AppColors.surfaceVariant,
              valueColor: AlwaysStoppedAnimation(_color),
            ),
          ),
          const SizedBox(height: 4),
          Text(
            'Confidence ${(damage.confidence * 100).toStringAsFixed(0)}%',
            style: const TextStyle(
              fontSize: 11,
              color: AppColors.textMuted,
            ),
          ),
        ],
      ),
    );
  }
}

class _PhotoStripCard extends StatefulWidget {
  final String title;
  final List<InspectionImageModel> images;

  const _PhotoStripCard({required this.title, required this.images});

  @override
  State<_PhotoStripCard> createState() => _PhotoStripCardState();
}

class _PhotoStripCardState extends State<_PhotoStripCard> {
  bool _preferAnnotated = true;

  @override
  Widget build(BuildContext context) {
    final urls = widget.images;
    final anyOverlay = urls.any((e) => e.hasAnnotatedOverlay);
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.outline),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  widget.title,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
              if (anyOverlay)
                SegmentedButton<bool>(
                  segments: const [
                    ButtonSegment(
                      value: true,
                      label: Text('AI overlay', style: TextStyle(fontSize: 11)),
                    ),
                    ButtonSegment(
                      value: false,
                      label: Text('Original', style: TextStyle(fontSize: 11)),
                    ),
                  ],
                  selected: {_preferAnnotated},
                  onSelectionChanged: (s) =>
                      setState(() => _preferAnnotated = s.first),
                ),
            ],
          ),
          const SizedBox(height: 8),
          if (urls.isEmpty)
            const Text(
              'No photos available.',
              style: TextStyle(fontSize: 12, color: AppColors.textMuted),
            )
          else
            SizedBox(
              height: 90,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: urls.length,
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (_, i) {
                  final src = urls[i].displayUrl(preferAnnotated: _preferAnnotated);
                  return ClipRRect(
                    borderRadius: BorderRadius.circular(10),
                    child: Image.network(
                      src,
                      width: 130,
                      height: 90,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => Container(
                        width: 130,
                        height: 90,
                        color: AppColors.surfaceVariant,
                        alignment: Alignment.center,
                        child: const Icon(Icons.broken_image_outlined,
                            color: AppColors.textMuted),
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

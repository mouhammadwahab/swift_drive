import 'package:flutter/material.dart';
import 'package:flutter_stripe/flutter_stripe.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/booking_controller.dart';
import '../../../models/booking_model.dart';
import '../../../repositories/payment_repository.dart';
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/booking_driver_summary.dart';
import '../../widgets/cards/car_card.dart';

/// Stripe Payment Sheet after `POST /api/users/bookings` returns a [paymentId].
class CheckoutPaymentScreen extends StatefulWidget {
  final BookingModel booking;
  final String paymentId;

  const CheckoutPaymentScreen({
    super.key,
    required this.booking,
    required this.paymentId,
  });

  @override
  State<CheckoutPaymentScreen> createState() => _CheckoutPaymentScreenState();
}

class _CheckoutPaymentScreenState extends State<CheckoutPaymentScreen> {
  final PaymentRepository _payments = Get.find<PaymentRepository>();

  PaymentIntentPayload? _payload;
  bool _preparing = true;
  bool _paying = false;
  String? _prepareError;

  @override
  void initState() {
    super.initState();
    _prepareIntent();
  }

  Future<void> _prepareIntent() async {
    setState(() {
      _preparing = true;
      _prepareError = null;
    });
    try {
      final payload = await _payments.createIntent(widget.paymentId);
      Stripe.publishableKey = payload.publishableKey;
      await Stripe.instance.applySettings();
      if (!mounted) return;
      setState(() {
        _payload = payload;
        _preparing = false;
      });
    } on AppException catch (e) {
      if (!mounted) return;
      setState(() {
        _preparing = false;
        _prepareError = e.message;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _preparing = false;
        _prepareError = e.toString();
      });
    }
  }

  Future<void> _pay() async {
    final secret = _payload?.clientSecret;
    if (secret == null || secret.isEmpty) {
      AppSnackBar.error('Payment is not ready yet.');
      return;
    }
    setState(() => _paying = true);
    try {
      await Stripe.instance.initPaymentSheet(
        paymentSheetParameters: SetupPaymentSheetParameters(
          paymentIntentClientSecret: secret,
          merchantDisplayName: 'Swift Drive',
          style: ThemeMode.light,
          appearance: PaymentSheetAppearance(
            colors: PaymentSheetAppearanceColors(
              primary: AppColors.primary,
              background: AppColors.background,
              primaryText: AppColors.textPrimary,
              secondaryText: AppColors.textSecondary,
              componentBackground: AppColors.surfaceVariant,
              componentBorder: AppColors.outline,
              componentDivider: AppColors.outline,
              componentText: AppColors.textPrimary,
              placeholderText: AppColors.textHint,
              icon: AppColors.textSecondary,
            ),
            shapes: const PaymentSheetShape(
              borderRadius: 12,
            ),
            primaryButton: PaymentSheetPrimaryButtonAppearance(
              colors: PaymentSheetPrimaryButtonTheme(
                light: PaymentSheetPrimaryButtonThemeColors(
                  background: AppColors.primary,
                  text: Colors.white,
                  border: AppColors.primaryDark,
                ),
              ),
            ),
          ),
        ),
      );
      await Stripe.instance.presentPaymentSheet();
      if (!mounted) return;
      try {
        await _payments.syncIntentAfterSuccessfulSheet(widget.paymentId);
      } on AppException catch (e) {
        if (mounted) {
          AppSnackBar.error(
            '${e.message} Pull to refresh on My Bookings if you were charged.',
          );
        }
        return;
      }
      if (Get.isRegistered<BookingController>()) {
        BookingController.to.refresh();
      }
      Get.offNamed(AppRoutes.bookingDone, arguments: widget.booking);
    } on StripeException catch (e) {
      if (e.error.code == FailureCode.Canceled) {
        if (mounted) {
          AppSnackBar.warning('Payment cancelled.');
        }
      } else {
        AppSnackBar.error(
          e.error.localizedMessage ?? e.error.message ?? 'Payment failed',
        );
      }
    } finally {
      if (mounted) setState(() => _paying = false);
    }
  }

  void _popToRepickSettlement() {
    Get.back(result: AppRoutes.checkoutRepickSettlement);
  }

  @override
  Widget build(BuildContext context) {
    final b = widget.booking;
    final pk = _payload?.publishableKey ?? '';
    final testMode = pk.contains('pk_test');

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (bool didPop, dynamic result) {
        if (didPop) return;
        _popToRepickSettlement();
      },
      child: Scaffold(
        backgroundColor: Colors.white,
        body: ListView(
          padding: EdgeInsets.zero,
          children: [
            BlueHeader(
              title: 'Secure payment',
              onBack: _popToRepickSettlement,
              bottom: Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  'Booking #${b.bookingNumber}',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
            ),
            const SizedBox(height: 18),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: SizedBox(
                        width: 72,
                        height: 54,
                        child: CarImageView(url: b.carImage),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            b.carName,
                            style: const TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '${AppFormat.date(b.startDate)} – ${AppFormat.date(b.endDate)}',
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
                if (b.isChauffeurRental && b.assignedDriver != null) ...[
                  const SizedBox(height: 16),
                  const Text(
                    'Your driver',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 8),
                  BookingDriverSummary(
                    driver: b.assignedDriver!,
                    dense: true,
                  ),
                ],
                const SizedBox(height: 20),
                const Text(
                  'Total due',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  AppFormat.money(b.totalAmount),
                  style: const TextStyle(
                    fontSize: 22,
                    fontWeight: FontWeight.w800,
                    color: AppColors.textPrimary,
                  ),
                ),
                if (testMode) ...[
                  const SizedBox(height: 12),
                  Text(
                    'Test mode: use Stripe test cards (e.g. 4242 4242 4242 4242).',
                    style: TextStyle(
                      fontSize: 11,
                      color: AppColors.textMuted.withValues(alpha: 0.9),
                      height: 1.35,
                    ),
                  ),
                ],
                if (_prepareError != null) ...[
                  const SizedBox(height: 16),
                  Text(
                    _prepareError!,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.error,
                    ),
                  ),
                  const SizedBox(height: 12),
                  PrimaryButton(
                    label: 'Try again',
                    onPressed: _preparing ? null : _prepareIntent,
                  ),
                ],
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
              label: _preparing ? 'Preparing…' : 'Pay now',
              onPressed: (_preparing || _payload == null || _prepareError != null)
                  ? null
                  : _pay,
              loading: _paying,
            ),
          ),
        ),
      ),
    );
  }
}

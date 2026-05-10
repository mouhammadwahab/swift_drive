import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/auth_controller.dart';
import '../../../controllers/booking_controller.dart';
import '../../../controllers/shell_nav_controller.dart';
import '../../../models/booking_model.dart';
import '../../../models/enums.dart';
import '../../../repositories/booking_repository.dart';
import '../../../repositories/car_repository.dart';
import '../../../repositories/damage_repository.dart';
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/cards/car_card.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/states/empty_view.dart';

class MyBookingsScreen extends StatefulWidget {
  const MyBookingsScreen({super.key});

  @override
  State<MyBookingsScreen> createState() => _MyBookingsScreenState();
}

class _MyBookingsScreenState extends State<MyBookingsScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tab;
  late BookingController _ctrl;

  @override
  void initState() {
    super.initState();
    _tab = TabController(length: 3, vsync: this);
    _ctrl = Get.isRegistered<BookingController>()
        ? Get.find<BookingController>()
        : Get.put(BookingController(), permanent: true);
  }

  @override
  void dispose() {
    _tab.dispose();
    super.dispose();
  }

  Future<void> _rebook(BookingModel booking) async {
    final car = await Get.find<CarRepository>().getById(booking.vehicleId);
    if (car == null) {
      AppSnackBar.warning('That car is no longer available.');
      return;
    }
    Get.toNamed(AppRoutes.bookRide, arguments: car);
  }

  Future<void> _confirmCancel(BookingModel booking) async {
    if (!booking.canCustomerCancel) {
      AppSnackBar.warning(booking.cancelDeniedReason);
      return;
    }
    final ok = await Get.defaultDialog<bool>(
      title: 'Cancel booking?',
      middleText:
          'You\'re about to cancel booking #${booking.bookingNumber}. This cannot be undone.',
      textCancel: 'Keep it',
      textConfirm: 'Cancel booking',
      confirmTextColor: Colors.white,
      onConfirm: () => Get.back(result: true),
      onCancel: () {},
    );
    if (ok == true) {
      try {
        await _ctrl.cancel(booking.id, reason: 'User-initiated');
        AppSnackBar.success('Booking cancelled.');
      } on AppException catch (e) {
        final msg = e.code == 'booking_cancel'
            ? BookingModel.userMessageForCancelApiError(e.message)
            : e.message;
        AppSnackBar.warning(msg);
      } catch (e) {
        AppSnackBar.error('Could not cancel: $e');
      }
    }
  }

  Future<void> _start(BookingModel booking) async {
    if (booking.isChauffeurRental) {
      final ok = await Get.defaultDialog<bool>(
        title: 'Start ride?',
        middleText:
            'With-driver bookings skip the pre-rental AI scan. Confirm when you are ready to begin.',
        textCancel: 'Not yet',
        textConfirm: 'Start ride',
        confirmTextColor: Colors.white,
        onConfirm: () => Get.back(result: true),
        onCancel: () {},
      );
      if (ok != true) return;
      try {
        await _ctrl.startRide(booking.id);
        if (!mounted) return;
        AppSnackBar.success('Ride started.');
        await _ctrl.refresh();
      } catch (e) {
        if (!mounted) return;
        AppSnackBar.error('Could not start ride: $e');
      }
      return;
    }
    // Self-drive: ride becomes "active" after pre-rental scan (see
    // [DamageCheckScreen._analyze]).
    Get.toNamed(AppRoutes.aiInspectionIntro, arguments: {
      'mode': 'pre_rental',
      'bookingId': booking.id,
    });
  }

  Future<String?> _pickSettlementMethod() async {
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

  Future<void> _openStripeCheckout(
    BookingModel booking,
    String paymentId,
  ) async {
    final nav = await Get.toNamed(
      AppRoutes.checkoutPayment,
      arguments: <String, Object?>{
        'booking': booking,
        'paymentId': paymentId,
      },
    );
    if (!mounted) return;
    if (nav == AppRoutes.checkoutRepickSettlement) {
      if (Get.isRegistered<ShellNavController>()) {
        ShellNavController.to.goToTab(1);
      }
      await _handleSettlementRepickFromCheckout(
        booking,
        fallbackPaymentId: paymentId,
      );
    }
  }

  BookingModel? _bookingById(String id) {
    for (final b in _ctrl.bookings) {
      if (b.id == id) return b;
    }
    return null;
  }

  Future<void> _handleSettlementRepickFromCheckout(
    BookingModel booking, {
    required String fallbackPaymentId,
  }) async {
    final method = await _pickSettlementMethod();
    if (method == null || !mounted) return;
    try {
      await _ctrl.refresh();
      if (!mounted) return;
      final fresh = _bookingById(booking.id) ?? booking;
      if (method == 'card') {
        final payId = fresh.pendingStripePaymentId ?? fallbackPaymentId;
        if (payId.isNotEmpty) {
          await _openStripeCheckout(fresh, payId);
        } else {
          AppSnackBar.warning('No pending card payment. Pull to refresh.');
        }
        return;
      }
      final result = await _ctrl.finishReturnInspection(
        booking.id,
        settlementMethod: 'cash',
      );
      if (!mounted) return;
      await _ctrl.refresh();
      if (!mounted) return;
      await _afterFinishReturn(result);
    } catch (e) {
      if (mounted) AppSnackBar.error('Could not update payment: $e');
    }
  }

  Future<void> _payPendingStripe(BookingModel booking) async {
    final payId = booking.pendingStripePaymentId;
    if (payId == null || payId.isEmpty) return;
    await _openStripeCheckout(booking, payId);
  }

  void _onPrimaryCompleted(BookingModel b) {
    if (b.pendingCashSettlement) {
      AppSnackBar.info(
        'Pay your host in cash. They will confirm receipt in their console.',
      );
      return;
    }
    if (b.pendingStripePaymentId != null &&
        b.pendingStripePaymentId!.isNotEmpty) {
      _payPendingStripe(b);
      return;
    }
    _rebook(b);
  }

  Future<void> _afterFinishReturn(FinishReturnResult result) async {
    switch (result.settlementKind) {
      case SettlementKind.stripe:
        final payId = result.paymentId;
        if (payId != null && payId.isNotEmpty) {
          await _openStripeCheckout(result.booking, payId);
        } else {
          AppSnackBar.warning(
            'Trip completed but checkout could not start. Pull to refresh.',
          );
        }
        break;
      case SettlementKind.cashPending:
        AppSnackBar.success(
          'Trip completed. Pay your host in cash — they will confirm receipt in their console.',
        );
        break;
      case SettlementKind.alreadySettled:
        AppSnackBar.success('Trip completed.');
        break;
    }
  }

  Future<void> _complete(BookingModel booking) async {
    if (booking.status != BookingStatus.awaitingReturnInspection) {
      AppSnackBar.warning(
        'Return inspection unlocks after your host ends the ride on their side.',
      );
      return;
    }
    try {
      final list =
          await Get.find<DamageRepository>().getForBooking(booking.id);
      final report = list.isNotEmpty ? list.first : null;
      if (report == null) {
        AppSnackBar.warning(
          'Damage report is not ready yet. Pull to refresh in a moment.',
        );
        return;
      }
      if (!mounted) return;
      Get.toNamed(
        AppRoutes.damageReport,
        arguments: <String, Object?>{
          'report': report,
          'bookingId': booking.id,
          'showAcknowledgeReturn': true,
        },
      );
    } catch (e) {
      AppSnackBar.error('Could not load damage report: $e');
    }
  }

  Future<void> _onPrimaryUpcoming(BookingModel booking) async {
    if (booking.status == BookingStatus.awaitingReturnInspection) {
      await _complete(booking);
      return;
    }
    if (booking.status == BookingStatus.active) {
      if (booking.isChauffeurRental) {
        final ok = await Get.defaultDialog<bool>(
          title: 'End ride?',
          middleText:
              'We’ll mark your trip complete and take you to secure payment.',
          textCancel: 'Not yet',
          textConfirm: 'End ride & pay',
          confirmTextColor: Colors.white,
          onConfirm: () => Get.back(result: true),
          onCancel: () {},
        );
        if (ok != true || !mounted) return;
        final method = await _pickSettlementMethod();
        if (method == null || !mounted) return;
        try {
          final result = await _ctrl.finishReturnInspection(
            booking.id,
            settlementMethod: method,
          );
          if (!mounted) return;
          await _ctrl.refresh();
          if (!mounted) return;
          await _afterFinishReturn(result);
        } catch (e) {
          if (mounted) AppSnackBar.error('Could not complete trip: $e');
        }
        return;
      }
      AppSnackBar.info(
        'Waiting for your host to submit return photos. You will be notified '
        'when you can start the return inspection.',
      );
      return;
    }
    await _start(booking);
  }

  @override
  Widget build(BuildContext context) {
    final auth = Get.find<AuthController>();
    return Scaffold(
      backgroundColor: Colors.white,
      body: Column(
        children: [
          BlueHeader(
            title: 'My Bookings',
            bottom: _Tabs(controller: _tab),
            height: 200,
            onBack: () {
              if (Get.currentRoute == AppRoutes.myBookings) {
                Get.back();
              } else if (Get.isRegistered<ShellNavController>()) {
                ShellNavController.to.goToTab(0);
              } else {
                Get.back();
              }
            },
          ),
          Expanded(
            child: SafeArea(
              top: false,
              child: Obx(() {
                if (auth.firebaseUser.value == null) {
                  return const EmptyView(
                    icon: Icons.lock_outline,
                    title: 'Log in to see your bookings',
                  );
                }
                return AnimatedBuilder(
                  animation: _tab,
                  builder: (context, _) {
                    return IndexedStack(
                      index: _tab.index,
                      sizing: StackFit.expand,
                      children: [
                        _list(_ctrl.upcomingAndActive, kind: _Kind.upcoming),
                        _list(_ctrl.completed, kind: _Kind.completed),
                        _list(_ctrl.cancelled, kind: _Kind.cancelled),
                      ],
                    );
                  },
                );
              }),
            ),
          ),
        ],
      ),
    );
  }

  Widget _list(List<BookingModel> items, {required _Kind kind}) {
    return LayoutBuilder(
      builder: (context, constraints) {
        return RefreshIndicator(
          color: AppColors.primary,
          onRefresh: () => _ctrl.refresh(),
          child: items.isEmpty
              ? SingleChildScrollView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  child: ConstrainedBox(
                    constraints:
                        BoxConstraints(minHeight: constraints.maxHeight),
                    child: EmptyView(
                      icon: Icons.event_busy_outlined,
                      title: 'No bookings here',
                      message: switch (kind) {
                        _Kind.upcoming =>
                          'Browse cars and book your next ride.',
                        _Kind.completed =>
                          'Your past trips will show up here.',
                        _Kind.cancelled =>
                          'Cancelled bookings appear here.',
                      },
                      actionLabel: kind == _Kind.upcoming ? 'Browse cars' : null,
                      onAction: kind == _Kind.upcoming
                          ? () => Get.offAllNamed(AppRoutes.shell)
                          : null,
                    ),
                  ),
                )
              : ListView.separated(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(20, 16, 20, 32),
                  itemCount: items.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 14),
                  itemBuilder: (context, i) {
                    final b = items[i];
                    return _BookingTile(
                      booking: b,
                      kind: kind,
                      onTap: () =>
                          Get.toNamed(AppRoutes.eReceipt, arguments: b),
                      onPrimary: switch (kind) {
                        _Kind.upcoming => () => _onPrimaryUpcoming(b),
                        _Kind.completed => () => _onPrimaryCompleted(b),
                        _Kind.cancelled => () => _rebook(b),
                      },
                      onSecondary: switch (kind) {
                        _Kind.upcoming =>
                          b.canCustomerCancel ? () => _confirmCancel(b) : null,
                        _Kind.completed => () =>
                            Get.toNamed(AppRoutes.eReceipt, arguments: b),
                        _Kind.cancelled => null,
                      },
                      onRateDriver: kind == _Kind.completed && b.canRateDriver
                          ? () async {
                              final result = await Get.toNamed(
                                AppRoutes.rateDriver,
                                arguments: b,
                              );
                              if (result == true) {
                                await _ctrl.refresh();
                              }
                            }
                          : null,
                    );
                  },
                ),
        );
      },
    );
  }
}

enum _Kind { upcoming, completed, cancelled }

class _Tabs extends StatelessWidget {
  final TabController controller;
  const _Tabs({required this.controller});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.18),
        borderRadius: BorderRadius.circular(AppSizes.radiusPill),
      ),
      padding: const EdgeInsets.all(4),
      child: TabBar(
        controller: controller,
        indicator: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(AppSizes.radiusPill),
        ),
        indicatorSize: TabBarIndicatorSize.tab,
        labelColor: AppColors.primary,
        unselectedLabelColor: Colors.white,
        labelStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
        unselectedLabelStyle:
            const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
        dividerColor: Colors.transparent,
        tabs: const [
          Tab(text: 'Upcoming'),
          Tab(text: 'Completed'),
          Tab(text: 'Cancelled'),
        ],
      ),
    );
  }
}

class _BookingTile extends StatelessWidget {
  final BookingModel booking;
  final _Kind kind;
  final VoidCallback onTap;
  final VoidCallback onPrimary;
  final VoidCallback? onSecondary;

  /// Optional CTA shown on completed chauffeur bookings that have not been
  /// reviewed yet. Tapping launches `AppRoutes.rateDriver`.
  final VoidCallback? onRateDriver;

  const _BookingTile({
    required this.booking,
    required this.kind,
    required this.onTap,
    required this.onPrimary,
    required this.onSecondary,
    this.onRateDriver,
  });

  Color _statusColor() => switch (booking.status) {
        BookingStatus.pending => AppColors.warning,
        BookingStatus.confirmed => AppColors.primary,
        BookingStatus.active => AppColors.success,
        BookingStatus.awaitingReturnInspection => AppColors.warning,
        BookingStatus.completed => AppColors.textMuted,
        BookingStatus.cancelled => AppColors.danger,
        BookingStatus.rejected => AppColors.danger,
      };

  String _primaryLabel() => switch (kind) {
        _Kind.upcoming => switch (booking.status) {
            BookingStatus.awaitingReturnInspection => 'Return inspection',
            BookingStatus.active => booking.isChauffeurRental
                ? 'End ride & pay'
                : 'Awaiting host return',
            _ => 'Start ride',
          },
        _Kind.completed => _completedPrimaryLabel(),
        _Kind.cancelled => 'Re-book',
      };

  String _completedPrimaryLabel() {
    final b = booking;
    if (b.pendingStripePaymentId != null &&
        b.pendingStripePaymentId!.isNotEmpty) {
      return 'Pay now';
    }
    if (b.pendingCashSettlement) {
      return 'Awaiting host';
    }
    return 'Re-book';
  }

  List<Widget> _completedSettlementChips() {
    final b = booking;
    Widget pill(String label, Color color) => Container(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
          decoration: BoxDecoration(
            color: color.withValues(alpha: 0.12),
            borderRadius: BorderRadius.circular(99),
          ),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w700,
              color: color,
            ),
          ),
        );

    if (b.pendingCashSettlement) {
      return [pill('Cash to host', AppColors.warning)];
    }
    if (b.pendingStripePaymentId != null &&
        b.pendingStripePaymentId!.isNotEmpty) {
      return [pill('Payment due', AppColors.warning)];
    }
    if (b.isRidePaymentSettled) {
      return [pill('Paid', AppColors.success)];
    }
    return [];
  }

  String? _secondaryLabel() => switch (kind) {
        _Kind.upcoming => 'Cancel',
        _Kind.completed => 'Receipt',
        _Kind.cancelled => null,
      };

  @override
  Widget build(BuildContext context) {
    final c = _statusColor();
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      elevation: 1,
      shadowColor: Colors.black.withValues(alpha: 0.05),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: SizedBox(
                      width: 86,
                      height: 64,
                      child: CarImageView(url: booking.carImage),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          booking.carName,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Booking #${booking.bookingNumber}',
                          style: const TextStyle(
                            fontSize: 11,
                            color: AppColors.textMuted,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 8, vertical: 3),
                              decoration: BoxDecoration(
                                color: c.withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(99),
                              ),
                              child: Text(
                                booking.status.label,
                                style: TextStyle(
                                  fontSize: 10,
                                  fontWeight: FontWeight.w700,
                                  color: c,
                                ),
                              ),
                            ),
                            if (kind == _Kind.completed)
                              ..._completedSettlementChips(),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                decoration: BoxDecoration(
                  color: AppColors.surfaceVariant,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Row(
                  children: [
                    _Block(
                      label: 'Pickup',
                      value: AppFormat.dateShort(booking.startDate),
                    ),
                    Container(
                      width: 1,
                      height: 28,
                      margin: const EdgeInsets.symmetric(horizontal: 10),
                      color: AppColors.outline,
                    ),
                    _Block(
                      label: 'Return',
                      value: AppFormat.dateShort(booking.endDate),
                    ),
                    const Spacer(),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        const Text(
                          'Total',
                          style: TextStyle(
                            fontSize: 10,
                            color: AppColors.textMuted,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          AppFormat.money(booking.totalAmount),
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primary,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              if (onRateDriver != null) ...[
                const SizedBox(height: 12),
                _RateDriverBanner(
                  driverName: booking.assignedDriver?.displayName,
                  onTap: onRateDriver!,
                ),
              ],
              const SizedBox(height: 12),
              Row(
                children: [
                  if (onSecondary != null && _secondaryLabel() != null) ...[
                    Expanded(
                      child: SecondaryButton(
                        label: _secondaryLabel()!,
                        onPressed: onSecondary,
                      ),
                    ),
                    const SizedBox(width: 10),
                  ],
                  Expanded(
                    child: PrimaryButton(
                      label: _primaryLabel(),
                      onPressed: onPrimary,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _RateDriverBanner extends StatelessWidget {
  final String? driverName;
  final VoidCallback onTap;
  const _RateDriverBanner({required this.driverName, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.primary.withValues(alpha: 0.06),
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          child: Row(
            children: [
              Container(
                width: 32,
                height: 32,
                decoration: BoxDecoration(
                  color: AppColors.primary,
                  borderRadius: BorderRadius.circular(8),
                ),
                alignment: Alignment.center,
                child: const Icon(Icons.star_rounded, color: Colors.white, size: 18),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Text(
                      'Rate your driver',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                    ),
                    if (driverName != null && driverName!.isNotEmpty)
                      Text(
                        'How was your trip with $driverName?',
                        style: const TextStyle(fontSize: 11, color: AppColors.textMuted),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                  ],
                ),
              ),
              const Icon(Icons.chevron_right, color: AppColors.primary),
            ],
          ),
        ),
      ),
    );
  }
}

class _Block extends StatelessWidget {
  final String label;
  final String value;
  const _Block({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(
          label,
          style: const TextStyle(
            fontSize: 10,
            color: AppColors.textMuted,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 2),
        Text(
          value,
          style: const TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w700,
            color: AppColors.textPrimary,
          ),
        ),
      ],
    );
  }
}

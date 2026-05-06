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
import '../../../models/car_model.dart';
import '../../../repositories/booking_repository.dart';
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/cards/car_card.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/inputs/figma_text_field.dart';
import '../../widgets/tiles/rent_type_tile.dart';

class BookRideScreen extends StatefulWidget {
  final CarModel car;
  const BookRideScreen({super.key, required this.car});

  @override
  State<BookRideScreen> createState() => _BookRideScreenState();
}

class _BookRideScreenState extends State<BookRideScreen> {
  DateTimeRange? _range;
  TimeOfDay _pickupTime = const TimeOfDay(hour: 10, minute: 0);
  late TextEditingController _pickup;
  late TextEditingController _returnLoc;
  String _rentalType = 'self';

  @override
  void initState() {
    super.initState();
    final start = DateTime.now().add(const Duration(days: 1));
    _range = DateTimeRange(start: start, end: start.add(const Duration(days: 2)));
    _pickup = TextEditingController(text: widget.car.location.address);
    _returnLoc = TextEditingController(text: widget.car.location.address);
    if (!widget.car.acceptsDriver) _rentalType = 'self';
  }

  @override
  void dispose() {
    _pickup.dispose();
    _returnLoc.dispose();
    super.dispose();
  }

  int get _days {
    if (_range == null) return 1;
    final d = _range!.end.difference(_range!.start).inDays;
    return d <= 0 ? 1 : d;
  }

  num get _baseAmount => widget.car.pricing.daily * _days;
  /// Chauffeur add-on in PKR per day (aligned with local market).
  num get _driverFee => _rentalType == 'chauffeur' ? 7000 * _days : 0;
  num get _taxes => (_baseAmount + _driverFee) * 0.08;
  num get _total => _baseAmount + _driverFee + _taxes;

  Future<void> _pickRange() async {
    final now = DateTime.now();
    final result = await showDateRangePicker(
      context: context,
      firstDate: now,
      lastDate: now.add(const Duration(days: 365)),
      initialDateRange: _range,
      builder: (ctx, child) => Theme(
        data: Theme.of(ctx).copyWith(
          colorScheme: Theme.of(ctx).colorScheme.copyWith(
                primary: AppColors.primary,
              ),
        ),
        child: child!,
      ),
    );
    if (result != null) setState(() => _range = result);
  }

  Future<void> _pickTime() async {
    final result = await showTimePicker(
      context: context,
      initialTime: _pickupTime,
    );
    if (result != null) setState(() => _pickupTime = result);
  }

  Future<void> _confirm() async {
    if (_range == null) {
      AppSnackBar.warning('Please pick rental dates.');
      return;
    }
    final user = Get.find<AuthController>().firebaseUser.value;
    if (user == null) {
      AppSnackBar.error('Please log in to continue.');
      return;
    }
    if (_rentalType == 'self') {
      final p = Get.find<AuthController>().profile.value;
      if (p == null) {
        AppSnackBar.error('Load your profile and try again.');
        return;
      }
      if ((p.cnic ?? '').trim().isEmpty) {
        AppSnackBar.warning(
          'Self-drive needs your CNIC. Open Profile → Edit profile, add CNIC, then try again.',
        );
        return;
      }
      if ((p.driverLicenseNumber ?? '').trim().isEmpty ||
          p.driverLicenseExpiry == null) {
        AppSnackBar.warning(
          'Self-drive needs your licence number and expiry. Open Profile → Edit profile, add them, then try again.',
        );
        return;
      }
    }

    try {
      final ctrl = Get.isRegistered<BookingController>()
          ? Get.find<BookingController>()
          : Get.put(BookingController(), permanent: true);
      final result = await ctrl.create(CreateBookingInput(
        car: widget.car,
        customerId: user.uid,
        startDate: _range!.start,
        endDate: _range!.end,
        pickupLocation: _pickup.text.trim(),
        returnLocation: _returnLoc.text.trim(),
        baseAmount: _baseAmount,
        taxes: _taxes,
        totalAmount: _total,
        rentalType: _rentalType,
      ));
      Get.offNamed(AppRoutes.bookingDone, arguments: result.booking);
    } on AppException catch (e) {
      AppSnackBar.error(e.message);
    } catch (e) {
      AppSnackBar.error('Could not create booking: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final car = widget.car;
    return Scaffold(
      backgroundColor: Colors.white,
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          BlueHeader(
            title: 'Book Ride',
            bottom: _CarSummary(car: car),
          ),
          const SizedBox(height: 18),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSizes.pagePadding),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const _SectionLabel('Rental type'),
                const SizedBox(height: 10),
                RentTypeTile(
                  title: 'Self-Driver',
                  subtitle: 'Drive the car yourself',
                  icon: Icons.person_outline,
                  selected: _rentalType == 'self',
                  onTap: () => setState(() => _rentalType = 'self'),
                ),
                const SizedBox(height: 10),
                Opacity(
                  opacity: car.acceptsDriver ? 1 : 0.5,
                  child: RentTypeTile(
                    title: 'With Driver',
                    subtitle: car.acceptsDriver
                        ? 'Add a chauffeur (+${AppFormat.moneyCompact(7000)}/day)'
                        : 'Not available for this car',
                    icon: Icons.support_agent_outlined,
                    selected: _rentalType == 'chauffeur',
                    onTap: car.acceptsDriver
                        ? () => setState(() => _rentalType = 'chauffeur')
                        : null,
                  ),
                ),
                const SizedBox(height: 22),
                const _SectionLabel('Rental period'),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: _PeriodCard(
                        icon: Icons.calendar_today_outlined,
                        label: 'Dates',
                        value: _range == null
                            ? 'Select dates'
                            : AppFormat.dateRange(_range!.start, _range!.end),
                        sub: '$_days day(s)',
                        onTap: _pickRange,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: _PeriodCard(
                        icon: Icons.access_time,
                        label: 'Pickup time',
                        value: _pickupTime.format(context),
                        sub: 'Approx',
                        onTap: _pickTime,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 22),
                const _SectionLabel('Pickup location'),
                const SizedBox(height: 10),
                FigmaTextField(
                  controller: _pickup,
                  hint: 'Where do you want to pick up?',
                  prefixIcon: Icons.location_on_outlined,
                ),
                const SizedBox(height: 14),
                const _SectionLabel('Return location'),
                const SizedBox(height: 10),
                FigmaTextField(
                  controller: _returnLoc,
                  hint: 'Where will you return the car?',
                  prefixIcon: Icons.flag_outlined,
                ),
                const SizedBox(height: 22),
                _PriceBreakdown(
                  pricePerDay: car.pricing.daily,
                  days: _days,
                  baseAmount: _baseAmount,
                  driverFee: _driverFee,
                  taxes: _taxes,
                  deposit: car.pricing.deposit,
                  total: _total,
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
          child: GetBuilder<BookingController>(
            init: Get.isRegistered<BookingController>() ? null : BookingController(),
            global: true,
            builder: (ctrl) => Obx(
              () => PrimaryButton(
                label: 'Confirm  ${AppFormat.money(_total)}',
                onPressed: _confirm,
                loading: ctrl.isLoading.value,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _CarSummary extends StatelessWidget {
  final CarModel car;
  const _CarSummary({required this.car});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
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
            borderRadius: BorderRadius.circular(12),
            child: SizedBox(
              width: 80,
              height: 60,
              child: CarImageView(url: car.primaryImage),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  car.displayName,
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
                const SizedBox(height: 4),
                Row(
                  children: [
                    const Icon(Icons.star, color: AppColors.star, size: 14),
                    const SizedBox(width: 2),
                    Text(
                      car.rating.average.toStringAsFixed(1),
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      '${AppFormat.money(car.pricing.daily)}/day',
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ],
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

class _PeriodCard extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final String sub;
  final VoidCallback onTap;

  const _PeriodCard({
    required this.icon,
    required this.label,
    required this.value,
    required this.sub,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.primaryTint,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    alignment: Alignment.center,
                    child: Icon(icon, size: 16, color: AppColors.primary),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      label,
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: AppColors.textMuted,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              const SizedBox(height: 2),
              Text(
                sub,
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.textMuted,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PriceBreakdown extends StatelessWidget {
  final num pricePerDay;
  final int days;
  final num baseAmount;
  final num driverFee;
  final num taxes;
  final num deposit;
  final num total;

  const _PriceBreakdown({
    required this.pricePerDay,
    required this.days,
    required this.baseAmount,
    required this.driverFee,
    required this.taxes,
    required this.deposit,
    required this.total,
  });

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
        children: [
          _row(
            '${AppFormat.money(pricePerDay)} x $days days',
            AppFormat.money(baseAmount),
          ),
          const SizedBox(height: 8),
          if (driverFee > 0) ...[
            _row('Chauffeur fee', AppFormat.money(driverFee)),
            const SizedBox(height: 8),
          ],
          _row('Taxes & fees', AppFormat.money(taxes)),
          const SizedBox(height: 8),
          _row('Refundable deposit', AppFormat.money(deposit), muted: true),
          const Divider(height: 24),
          Row(
            children: [
              const Text(
                'Total today',
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary,
                ),
              ),
              const Spacer(),
              Text(
                AppFormat.money(total),
                style: const TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primary,
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _row(String label, String value, {bool muted = false}) {
    final color = muted ? AppColors.textMuted : AppColors.textPrimary;
    return Row(
      children: [
        Text(label, style: TextStyle(fontSize: 13, color: color)),
        const Spacer(),
        Text(
          value,
          style: TextStyle(
            fontSize: 13,
            color: color,
            fontWeight: muted ? FontWeight.w500 : FontWeight.w600,
          ),
        ),
      ],
    );
  }
}

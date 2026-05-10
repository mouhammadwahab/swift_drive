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
import '../../../models/driver_model.dart';
import '../../../repositories/booking_repository.dart';
import '../../../repositories/driver_repository.dart';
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

  /// Drivers fetched for the selected showroom/date range.
  List<DriverModel> _drivers = const [];
  DriverModel? _selectedDriver;
  bool _loadingDrivers = false;
  String? _driversError;
  int _driversFetchToken = 0;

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

  /// Default chauffeur add-on in PKR per day used when the picked driver has
  /// no `dailyRate` override set.
  static const num _kDefaultDriverDailyFee = 7000;

  num get _driverDailyFee {
    if (_rentalType != 'chauffeur') return 0;
    final picked = _selectedDriver?.dailyRate;
    if (picked != null && picked > 0) return picked;
    return _kDefaultDriverDailyFee;
  }

  num get _driverFee => _rentalType == 'chauffeur' ? _driverDailyFee * _days : 0;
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
    if (result != null) {
      setState(() => _range = result);
      if (_rentalType == 'chauffeur') {
        await _loadDrivers();
      }
    }
  }

  /// Switch rental type and (lazily) reload the driver list when entering chauffeur mode.
  void _setRentalType(String type) {
    if (_rentalType == type) return;
    setState(() {
      _rentalType = type;
      if (type != 'chauffeur') {
        _selectedDriver = null;
      }
    });
    if (type == 'chauffeur') {
      _loadDrivers();
    }
  }

  Future<void> _loadDrivers() async {
    final ownerId = widget.car.ownerId;
    if (ownerId == null || ownerId.isEmpty) {
      setState(() {
        _drivers = const [];
        _driversError = 'No driver pool is configured for this car.';
        _loadingDrivers = false;
      });
      return;
    }
    final token = ++_driversFetchToken;
    setState(() {
      _loadingDrivers = true;
      _driversError = null;
    });
    try {
      final repo = Get.find<DriverRepository>();
      final drivers = await repo.listForShowroom(
        ownerId,
        start: _range?.start,
        end: _range?.end,
      );
      if (!mounted || token != _driversFetchToken) return;
      DriverModel? selected = _selectedDriver;
      if (selected != null) {
        final still = drivers.where((d) => d.id == selected!.id);
        selected = still.isEmpty ? null : still.first;
        if (selected != null && selected.available == false) selected = null;
      }
      setState(() {
        _drivers = drivers;
        _selectedDriver = selected;
        _loadingDrivers = false;
      });
    } catch (e) {
      if (!mounted || token != _driversFetchToken) return;
      setState(() {
        _drivers = const [];
        _selectedDriver = null;
        _loadingDrivers = false;
        _driversError = 'Could not load drivers right now. Pull to retry.';
      });
    }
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
    if (_rentalType == 'chauffeur' && _selectedDriver == null) {
      AppSnackBar.warning('Pick a driver to continue.');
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
        driverId: _rentalType == 'chauffeur' ? _selectedDriver?.id : null,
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
                  onTap: () => _setRentalType('self'),
                ),
                const SizedBox(height: 10),
                Opacity(
                  opacity: car.acceptsDriver ? 1 : 0.5,
                  child: RentTypeTile(
                    title: 'With Driver',
                    subtitle: car.acceptsDriver
                        ? 'Add a chauffeur (from ${AppFormat.moneyCompact(_kDefaultDriverDailyFee)}/day)'
                        : 'Not available for this car',
                    icon: Icons.support_agent_outlined,
                    selected: _rentalType == 'chauffeur',
                    onTap: car.acceptsDriver
                        ? () => _setRentalType('chauffeur')
                        : null,
                  ),
                ),
                if (_rentalType == 'chauffeur') ...[
                  const SizedBox(height: 16),
                  _DriverPickerSection(
                    drivers: _drivers,
                    selected: _selectedDriver,
                    loading: _loadingDrivers,
                    errorMessage: _driversError,
                    onRetry: _loadDrivers,
                    onSelect: (driver) =>
                        setState(() => _selectedDriver = driver),
                  ),
                ],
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
                  driverDailyFee: _rentalType == 'chauffeur' ? _driverDailyFee : 0,
                  driverLabel: _selectedDriver?.displayName,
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
  final num driverDailyFee;
  final String? driverLabel;
  final num taxes;
  final num deposit;
  final num total;

  const _PriceBreakdown({
    required this.pricePerDay,
    required this.days,
    required this.baseAmount,
    required this.driverFee,
    this.driverDailyFee = 0,
    this.driverLabel,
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
            _row(
              driverLabel != null && driverLabel!.isNotEmpty
                  ? 'Driver: ${driverLabel!}${driverDailyFee > 0 ? ' (${AppFormat.moneyCompact(driverDailyFee)}/day)' : ''}'
                  : 'Chauffeur fee',
              AppFormat.money(driverFee),
            ),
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
        Expanded(
          child: Text(label, style: TextStyle(fontSize: 13, color: color)),
        ),
        const SizedBox(width: 8),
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

/// Driver picker shown for chauffeur rentals. Displays a list of available
/// drivers from the showroom with photo, name, rating, language tags, and
/// optional daily rate. Selection is required to confirm the booking.
class _DriverPickerSection extends StatelessWidget {
  final List<DriverModel> drivers;
  final DriverModel? selected;
  final bool loading;
  final String? errorMessage;
  final VoidCallback onRetry;
  final ValueChanged<DriverModel> onSelect;

  const _DriverPickerSection({
    required this.drivers,
    required this.selected,
    required this.loading,
    required this.errorMessage,
    required this.onRetry,
    required this.onSelect,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: AppColors.primaryTint,
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              const Icon(Icons.support_agent, size: 18, color: AppColors.primary),
              const SizedBox(width: 6),
              const Expanded(
                child: Text(
                  'Choose your driver',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
              if (!loading)
                Text(
                  drivers.isEmpty ? '0 available' : '${drivers.where((d) => d.available != false).length} available',
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: AppColors.textMuted,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 4),
          const Text(
            'Driver shown on the app are managed by the showroom.',
            style: TextStyle(fontSize: 11, color: AppColors.textMuted),
          ),
          const SizedBox(height: 12),
          if (loading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 18),
              child: Center(
                child: SizedBox(
                  height: 22,
                  width: 22,
                  child: CircularProgressIndicator(strokeWidth: 2.5),
                ),
              ),
            )
          else if (errorMessage != null)
            _StateMessage(
              icon: Icons.error_outline,
              text: errorMessage!,
              actionLabel: 'Retry',
              onAction: onRetry,
            )
          else if (drivers.isEmpty)
            _StateMessage(
              icon: Icons.person_search_outlined,
              text: 'This showroom has no drivers available for these dates.',
              actionLabel: 'Refresh',
              onAction: onRetry,
            )
          else
            Column(
              children: [
                for (final d in drivers) _DriverTile(
                  driver: d,
                  selected: selected?.id == d.id,
                  onTap: d.available == false ? null : () => onSelect(d),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

class _StateMessage extends StatelessWidget {
  final IconData icon;
  final String text;
  final String? actionLabel;
  final VoidCallback? onAction;

  const _StateMessage({
    required this.icon,
    required this.text,
    this.actionLabel,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Row(
        children: [
          Icon(icon, size: 20, color: AppColors.textMuted),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: const TextStyle(fontSize: 12.5, color: AppColors.textPrimary),
            ),
          ),
          if (actionLabel != null && onAction != null)
            TextButton(onPressed: onAction, child: Text(actionLabel!)),
        ],
      ),
    );
  }
}

class _DriverTile extends StatelessWidget {
  final DriverModel driver;
  final bool selected;
  final VoidCallback? onTap;

  const _DriverTile({
    required this.driver,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final unavailable = driver.available == false;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: selected ? AppColors.primary.withValues(alpha: 0.06) : Colors.white,
        borderRadius: BorderRadius.circular(14),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(14),
          child: Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(14),
              border: Border.all(
                color: selected ? AppColors.primary : AppColors.outline,
                width: selected ? 1.6 : 1,
              ),
            ),
            child: Row(
              children: [
                _DriverAvatar(url: driver.photoUrl, name: driver.displayName),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              driver.displayName,
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                                color: AppColors.textPrimary,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          if (driver.ratingCount > 0) ...[
                            const Icon(Icons.star, size: 14, color: AppColors.star),
                            const SizedBox(width: 2),
                            Text(
                              driver.ratingAverage.toStringAsFixed(1),
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AppColors.textPrimary,
                              ),
                            ),
                            const SizedBox(width: 2),
                            Text(
                              '(${driver.ratingCount})',
                              style: const TextStyle(
                                fontSize: 11,
                                color: AppColors.textMuted,
                              ),
                            ),
                          ] else
                            const Text(
                              'New',
                              style: TextStyle(
                                fontSize: 11,
                                color: AppColors.textMuted,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 4),
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        children: [
                          if (driver.experienceYears != null && driver.experienceYears! > 0)
                            _Chip(text: '${driver.experienceYears} yr'),
                          for (final lang in driver.languages.take(3))
                            _Chip(text: lang),
                          if (driver.dailyRate != null && driver.dailyRate! > 0)
                            _Chip(text: '${AppFormat.moneyCompact(driver.dailyRate!)}/day'),
                          if (unavailable)
                            const _Chip(text: 'Booked', emphasized: true),
                        ],
                      ),
                    ],
                  ),
                ),
                Icon(
                  selected ? Icons.check_circle : Icons.radio_button_unchecked,
                  color: selected ? AppColors.primary : AppColors.textMuted,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _DriverAvatar extends StatelessWidget {
  final String? url;
  final String name;
  const _DriverAvatar({required this.url, required this.name});

  @override
  Widget build(BuildContext context) {
    final hasUrl = url != null && url!.isNotEmpty;
    final initials = name.trim().isEmpty
        ? '?'
        : name.trim().split(RegExp(r'\s+')).take(2).map((s) => s[0].toUpperCase()).join();
    return ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: Container(
        width: 50,
        height: 50,
        color: AppColors.primaryTint,
        alignment: Alignment.center,
        child: hasUrl
            ? Image.network(
                url!,
                width: 50,
                height: 50,
                fit: BoxFit.cover,
                errorBuilder: (_, __, ___) => Text(
                  initials,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primary,
                  ),
                ),
              )
            : Text(
                initials,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primary,
                ),
              ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  final String text;
  final bool emphasized;
  const _Chip({required this.text, this.emphasized = false});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: emphasized
            ? AppColors.primary.withValues(alpha: 0.08)
            : AppColors.primaryTint,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        text,
        style: TextStyle(
          fontSize: 10.5,
          fontWeight: FontWeight.w600,
          color: emphasized ? AppColors.primary : AppColors.textPrimary,
        ),
      ),
    );
  }
}

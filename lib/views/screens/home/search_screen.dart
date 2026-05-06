import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/utils/formatters.dart';
import '../../../controllers/search_controller.dart' as ctrl;
import '../../../models/enums.dart';
import '../../../repositories/car_repository.dart' as repo;
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/cards/figma_car_card.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/inputs/figma_search_field.dart';
import '../../widgets/states/empty_view.dart';

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  late final ctrl.SearchControllerX _controller;
  final TextEditingController _input = TextEditingController();

  @override
  void initState() {
    super.initState();
    _controller = Get.put(ctrl.SearchControllerX(), permanent: false);
  }

  @override
  void dispose() {
    _input.dispose();
    Get.delete<ctrl.SearchControllerX>();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: Column(
        children: [
          BlueHeader(
            title: 'Search Cars',
            bottom: FigmaSearchField(
              controller: _input,
              hint: 'Search cars, brands, cities',
              onChanged: (v) => _controller.query.value = v,
              onFilterTap: _openFilters,
            ),
          ),
          const SizedBox(height: 12),
          Expanded(child: _Results(controller: _controller)),
        ],
      ),
    );
  }

  void _openFilters() {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (_) => _FilterSheet(controller: _controller),
    );
  }
}

class _Results extends StatelessWidget {
  final ctrl.SearchControllerX controller;
  const _Results({required this.controller});

  @override
  Widget build(BuildContext context) {
    return Obx(() {
      if (controller.isLoading.value && controller.results.isEmpty) {
        return const Center(
          child: CircularProgressIndicator(color: AppColors.primary),
        );
      }
      if (controller.results.isEmpty) {
        return const EmptyView(
          icon: Icons.search_off_rounded,
          title: 'No cars found',
          message: 'Try a different keyword or relax your filters.',
        );
      }
      return ListView.separated(
        padding: const EdgeInsets.fromLTRB(
            AppSizes.pagePadding, 8, AppSizes.pagePadding, 24),
        itemCount: controller.results.length,
        separatorBuilder: (_, __) => const SizedBox(height: 14),
        itemBuilder: (context, i) {
          final c = controller.results[i];
          return FigmaCarCardWithFavourites(
            car: c,
            showroomName: c.providerDisplayName,
            showroomMeta: c.providerCity,
            onTap: () => Get.toNamed(AppRoutes.carDetail, arguments: c),
          );
        },
      );
    });
  }
}

class _FilterSheet extends StatefulWidget {
  final ctrl.SearchControllerX controller;
  const _FilterSheet({required this.controller});

  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late CarCategory? _category = widget.controller.category.value;
  late repo.RangeValues? _range = widget.controller.priceRange.value;
  late String? _trans = widget.controller.transmission.value;
  late int? _minSeats = widget.controller.minSeats.value;

  static const double _priceMax = 200000;

  RangeValues get _flutterRange => RangeValues(
        _range?.start ?? 0,
        _range?.end ?? _priceMax,
      );

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        AppSizes.pagePadding,
        AppSizes.sm,
        AppSizes.pagePadding,
        MediaQuery.of(context).viewInsets.bottom + AppSizes.lg,
      ),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Filters',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w700,
                color: AppColors.textPrimary,
              ),
            ),
            const SizedBox(height: AppSizes.lg),
            const _SectionLabel('Category'),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                ChoiceChip(
                  label: const Text('Any'),
                  selected: _category == null,
                  onSelected: (_) => setState(() => _category = null),
                ),
                for (final c in CarCategory.values)
                  ChoiceChip(
                    label: Text(c.label),
                    selected: _category == c,
                    onSelected: (_) =>
                        setState(() => _category = _category == c ? null : c),
                  ),
              ],
            ),
            const SizedBox(height: AppSizes.lg),
            _SectionLabel(
                'Daily price (${AppFormat.moneyCompact(_flutterRange.start.round())} - ${AppFormat.moneyCompact(_flutterRange.end.round())})'),
            RangeSlider(
              values: _flutterRange,
              min: 0,
              max: _priceMax,
              divisions: 40,
              labels: RangeLabels(
                AppFormat.moneyCompact(_flutterRange.start.round()),
                AppFormat.moneyCompact(_flutterRange.end.round()),
              ),
              onChanged: (v) => setState(
                  () => _range = repo.RangeValues(v.start, v.end)),
            ),
            const SizedBox(height: AppSizes.md),
            const _SectionLabel('Transmission'),
            Wrap(
              spacing: 8,
              children: [
                ChoiceChip(
                  label: const Text('Any'),
                  selected: _trans == null,
                  onSelected: (_) => setState(() => _trans = null),
                ),
                ChoiceChip(
                  label: const Text('Automatic'),
                  selected: _trans == 'automatic',
                  onSelected: (_) => setState(
                      () => _trans = _trans == 'automatic' ? null : 'automatic'),
                ),
                ChoiceChip(
                  label: const Text('Manual'),
                  selected: _trans == 'manual',
                  onSelected: (_) => setState(
                      () => _trans = _trans == 'manual' ? null : 'manual'),
                ),
              ],
            ),
            const SizedBox(height: AppSizes.lg),
            const _SectionLabel('Minimum seats'),
            Wrap(
              spacing: 8,
              children: [2, 4, 5, 7].map((n) {
                final selected = _minSeats == n;
                return ChoiceChip(
                  label: Text('$n+'),
                  selected: selected,
                  onSelected: (_) =>
                      setState(() => _minSeats = selected ? null : n),
                );
              }).toList(),
            ),
            const SizedBox(height: AppSizes.xl),
            Row(
              children: [
                Expanded(
                  child: SecondaryButton(
                    label: 'Reset',
                    onPressed: () {
                      setState(() {
                        _category = null;
                        _range = null;
                        _trans = null;
                        _minSeats = null;
                      });
                    },
                  ),
                ),
                const SizedBox(width: AppSizes.md),
                Expanded(
                  child: PrimaryButton(
                    label: 'Apply',
                    onPressed: () {
                      widget.controller.category.value = _category;
                      widget.controller.priceRange.value = _range;
                      widget.controller.transmission.value = _trans;
                      widget.controller.minSeats.value = _minSeats;
                      Navigator.pop(context);
                    },
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionLabel extends StatelessWidget {
  final String label;
  const _SectionLabel(this.label);
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: Text(
          label,
          style: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
            color: AppColors.textPrimary,
          ),
        ),
      );
}

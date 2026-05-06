import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';

/// Blue gradient banner with a centred title and optional leading/trailing
/// circular icon buttons. Used at the top of nearly every Figma screen.
class BlueHeader extends StatelessWidget {
  final String title;
  final bool showBack;
  final VoidCallback? onBack;
  final List<Widget> trailing;
  final Widget? leading;
  final double height;
  final EdgeInsetsGeometry padding;
  final Widget? bottom;

  const BlueHeader({
    super.key,
    required this.title,
    this.showBack = true,
    this.onBack,
    this.trailing = const [],
    this.leading,
    this.height = AppSizes.headerHeight,
    this.padding = const EdgeInsets.fromLTRB(20, 12, 20, 28),
    this.bottom,
  });

  @override
  Widget build(BuildContext context) {
    final topPadding = MediaQuery.of(context).padding.top;
    return Container(
      width: double.infinity,
      padding: padding.add(EdgeInsets.only(top: topPadding)),
      constraints: BoxConstraints(minHeight: height + topPadding),
      decoration: const BoxDecoration(
        gradient: AppColors.headerGradient,
        borderRadius: BorderRadius.vertical(
          bottom: Radius.circular(AppSizes.headerCurve),
        ),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              SizedBox(
                width: 44,
                height: 44,
                child: leading ??
                    (showBack
                        ? CircleIconButton(
                            icon: Icons.arrow_back,
                            onTap: onBack ?? () => Get.back(),
                          )
                        : const SizedBox.shrink()),
              ),
              Expanded(
                child: Text(
                  title,
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                        color: Colors.white,
                        fontWeight: FontWeight.w600,
                        fontSize: 20,
                      ),
                ),
              ),
              SizedBox(
                width: 44 * trailing.length.toDouble().clamp(1, 3),
                height: 44,
                child: trailing.isEmpty
                    ? const SizedBox.shrink()
                    : Row(
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          for (int i = 0; i < trailing.length; i++) ...[
                            if (i > 0) const SizedBox(width: 8),
                            trailing[i],
                          ],
                        ],
                      ),
              ),
            ],
          ),
          if (bottom != null) ...[
            const SizedBox(height: 14),
            bottom!,
          ],
        ],
      ),
    );
  }
}

/// White circular button used in the blue header (back, bell, heart, etc.).
class CircleIconButton extends StatelessWidget {
  final IconData icon;
  final VoidCallback? onTap;
  final Color background;
  final Color iconColor;
  final double size;

  const CircleIconButton({
    super.key,
    required this.icon,
    required this.onTap,
    this.background = Colors.white,
    this.iconColor = AppColors.primary,
    this.size = 40,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: background,
      shape: const CircleBorder(),
      elevation: 1,
      shadowColor: Colors.black.withValues(alpha: 0.1),
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onTap,
        child: SizedBox(
          width: size,
          height: size,
          child: Icon(icon, color: iconColor, size: 20),
        ),
      ),
    );
  }
}

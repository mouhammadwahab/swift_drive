import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../config/theme/app_colors.dart';

/// Themed snackbars used app-wide. Uses Get.snackbar so they work without a
/// BuildContext (e.g. from controllers). Styling matches web "card + accent" toasts.
class AppSnackBar {
  AppSnackBar._();

  /// Success messages after auth actions (stays out of the way of the bottom nav).
  static const Duration briefSuccess = Duration(seconds: 1);

  static Brightness _brightness() {
    final ctx = Get.context;
    if (ctx == null) return Brightness.light;
    return Theme.of(ctx).brightness;
  }

  static void _show({
    required String title,
    required String message,
    required Color accent,
    required IconData icon,
    Duration duration = const Duration(seconds: 3),
  }) {
    Get.closeAllSnackbars();
    final isDark = _brightness() == Brightness.dark;
    final bg = isDark ? AppColors.surfaceDark : AppColors.surface;
    final titleColor = isDark ? AppColors.textPrimaryDark : AppColors.textPrimary;
    final bodyColor = isDark ? AppColors.textSecondaryDark : AppColors.textSecondary;

    Get.snackbar(
      '',
      '',
      snackPosition: SnackPosition.BOTTOM,
      backgroundColor: bg,
      colorText: titleColor,
      borderRadius: 14,
      margin: const EdgeInsets.fromLTRB(16, 0, 16, 24),
      padding: EdgeInsets.zero,
      borderColor: accent.withValues(alpha: isDark ? 0.45 : 0.35),
      borderWidth: 1,
      boxShadows: [
        BoxShadow(
          color: Colors.black.withValues(alpha: isDark ? 0.4 : 0.12),
          blurRadius: 24,
          offset: const Offset(0, 10),
        ),
      ],
      duration: duration,
      animationDuration: const Duration(milliseconds: 280),
      forwardAnimationCurve: Curves.easeOutCubic,
      reverseAnimationCurve: Curves.easeInCubic,
      titleText: Material(
        color: Colors.transparent,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(14, 14, 16, 14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              DecoratedBox(
                decoration: BoxDecoration(
                  color: accent.withValues(alpha: 0.14),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(10),
                  child: Icon(icon, color: accent, size: 22),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        color: titleColor,
                        fontWeight: FontWeight.w700,
                        fontSize: 15,
                        height: 1.25,
                      ),
                    ),
                    if (message.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        message,
                        style: TextStyle(
                          color: bodyColor,
                          fontWeight: FontWeight.w500,
                          fontSize: 14,
                          height: 1.35,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
      messageText: const SizedBox.shrink(),
    );
  }

  static void success(
    String message, {
    String title = 'Success',
    Duration? duration,
  }) =>
      _show(
        title: title,
        message: message,
        accent: AppColors.success,
        icon: Icons.check_circle_outline_rounded,
        duration: duration ?? const Duration(seconds: 3),
      );

  static void error(String message, {String title = 'Something went wrong'}) =>
      _show(
        title: title,
        message: message,
        accent: AppColors.error,
        icon: Icons.error_outline_rounded,
      );

  static void info(String message, {String title = 'Heads up'}) =>
      _show(
        title: title,
        message: message,
        accent: AppColors.primary,
        icon: Icons.info_outline_rounded,
      );

  static void warning(String message, {String title = 'Warning'}) =>
      _show(
        title: title,
        message: message,
        accent: AppColors.warning,
        icon: Icons.warning_amber_rounded,
      );
}

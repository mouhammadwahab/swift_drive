import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../config/theme/app_colors.dart';

/// Themed snackbars used app-wide. Uses Get.snackbar so they work without a
/// BuildContext (e.g. from controllers).
class AppSnackBar {
  AppSnackBar._();

  /// Success messages after auth actions (stays out of the way of the bottom nav).
  static const Duration briefSuccess = Duration(seconds: 1);

  static void _show({
    required String title,
    required String message,
    required Color background,
    required IconData icon,
    Duration duration = const Duration(seconds: 3),
  }) {
    Get.closeAllSnackbars();
    Get.snackbar(
      title,
      message,
      snackPosition: SnackPosition.BOTTOM,
      backgroundColor: background,
      colorText: Colors.white,
      icon: Icon(icon, color: Colors.white),
      shouldIconPulse: false,
      borderRadius: 14,
      margin: const EdgeInsets.fromLTRB(16, 0, 16, 24),
      duration: duration,
      animationDuration: const Duration(milliseconds: 280),
      forwardAnimationCurve: Curves.easeOutCubic,
      reverseAnimationCurve: Curves.easeInCubic,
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
        background: AppColors.success,
        icon: Icons.check_circle_outline,
        duration: duration ?? const Duration(seconds: 3),
      );

  static void error(String message, {String title = 'Something went wrong'}) =>
      _show(title: title, message: message, background: AppColors.error, icon: Icons.error_outline);

  static void info(String message, {String title = 'Heads up'}) =>
      _show(title: title, message: message, background: AppColors.primary, icon: Icons.info_outline);

  static void warning(String message, {String title = 'Warning'}) =>
      _show(title: title, message: message, background: AppColors.warning, icon: Icons.warning_amber_outlined);
}

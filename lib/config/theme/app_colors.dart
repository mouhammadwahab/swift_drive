import 'package:flutter/material.dart';

/// Centralized brand colors aligned with the Figma design tokens.
/// Most components should pull from `Theme.of(context).colorScheme`.
class AppColors {
  AppColors._();

  // Brand
  static const Color primary = Color(0xFF2563EB);
  static const Color primaryDark = Color(0xFF1D4ED8);
  static const Color primaryLight = Color(0xFFEAF1FF);
  static const Color primaryTint = Color(0xFFEAF1FF);
  static const Color secondary = Color(0xFFFF8A3D);

  // Semantic
  static const Color success = Color(0xFF10B981);
  static const Color warning = Color(0xFFF59E0B);
  static const Color error = Color(0xFFEF4444);
  static const Color info = Color(0xFF2563EB);
  static const Color star = Color(0xFFF59E0B);
  static const Color danger = Color(0xFFEF4444);

  // Neutrals (light)
  static const Color background = Color(0xFFFFFFFF);
  static const Color scaffoldBg = Color(0xFFFFFFFF);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color surfaceVariant = Color(0xFFF4F6FA);
  static const Color outline = Color(0xFFE5E7EB);
  static const Color textPrimary = Color(0xFF0F172A);
  static const Color textSecondary = Color(0xFF6B7280);
  static const Color textHint = Color(0xFF9CA3AF);
  static const Color textMuted = Color(0xFF6B7280);

  // Neutrals (dark)
  static const Color backgroundDark = Color(0xFF0E1116);
  static const Color surfaceDark = Color(0xFF161B22);
  static const Color surfaceVariantDark = Color(0xFF1F2630);
  static const Color outlineDark = Color(0xFF2A323D);
  static const Color textPrimaryDark = Color(0xFFE6E8EB);
  static const Color textSecondaryDark = Color(0xFFA0A8B4);

  // Status colors for booking pills
  static const Color statusPending = Color(0xFFF59E0B);
  static const Color statusConfirmed = Color(0xFF2563EB);
  static const Color statusActive = Color(0xFF10B981);
  static const Color statusCompleted = Color(0xFF6B7280);
  static const Color statusCancelled = Color(0xFFEF4444);

  /// Standard top-banner gradient used throughout the Figma design.
  static const LinearGradient headerGradient = LinearGradient(
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
    colors: [Color(0xFF2563EB), Color(0xFF1D4ED8)],
  );
}

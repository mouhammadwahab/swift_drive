import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// Poppins-based typography ramp matching the Figma design.
class AppTypography {
  AppTypography._();

  static TextTheme textTheme(Brightness brightness) {
    final base = brightness == Brightness.dark
        ? Typography.whiteMountainView
        : Typography.blackMountainView;

    return GoogleFonts.poppinsTextTheme(base).copyWith(
      displayLarge: GoogleFonts.poppins(fontSize: 36, fontWeight: FontWeight.w700, letterSpacing: -0.5),
      displayMedium: GoogleFonts.poppins(fontSize: 28, fontWeight: FontWeight.w700, letterSpacing: -0.4),
      headlineLarge: GoogleFonts.poppins(fontSize: 24, fontWeight: FontWeight.w700, letterSpacing: -0.2),
      headlineMedium: GoogleFonts.poppins(fontSize: 20, fontWeight: FontWeight.w700),
      titleLarge: GoogleFonts.poppins(fontSize: 18, fontWeight: FontWeight.w600),
      titleMedium: GoogleFonts.poppins(fontSize: 16, fontWeight: FontWeight.w600),
      titleSmall: GoogleFonts.poppins(fontSize: 14, fontWeight: FontWeight.w600),
      bodyLarge: GoogleFonts.poppins(fontSize: 16, fontWeight: FontWeight.w400, height: 1.45),
      bodyMedium: GoogleFonts.poppins(fontSize: 14, fontWeight: FontWeight.w400, height: 1.4),
      bodySmall: GoogleFonts.poppins(fontSize: 12, fontWeight: FontWeight.w400, height: 1.4),
      labelLarge: GoogleFonts.poppins(fontSize: 14, fontWeight: FontWeight.w600, letterSpacing: 0.1),
      labelMedium: GoogleFonts.poppins(fontSize: 12, fontWeight: FontWeight.w600, letterSpacing: 0.1),
      labelSmall: GoogleFonts.poppins(fontSize: 11, fontWeight: FontWeight.w500, letterSpacing: 0.4),
    );
  }
}

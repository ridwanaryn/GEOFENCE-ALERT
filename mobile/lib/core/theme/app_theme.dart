import 'package:flutter/material.dart';

class HazardColors {
  static const Color normal = Color(0xFF10B981);
  static const Color advisory = Color(0xFFF59E0B);
  static const Color siaga = Color(0xFFF97316);
  static const Color critical = Color(0xFFDC2626);
  static const Color criticalDeep = Color(0xFF7F1D1D);
  static const Color landslide = Color(0xFFB45309);
  static const Color quake = Color(0xFF9333EA);
  static const Color sosBeacon = Color(0xFFFF1E42);
}

class AppTheme {
  static ThemeData light() {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      scaffoldBackgroundColor: const Color(0xFFF4F5F7),
      colorScheme: const ColorScheme.light(
        primary: HazardColors.critical,
        secondary: HazardColors.normal,
        surface: Colors.white,
      ),
      fontFamily: 'Plus Jakarta Sans',
    );
  }

  static ThemeData dark() {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      scaffoldBackgroundColor: const Color(0xFF0B111E),
      colorScheme: const ColorScheme.dark(
        primary: HazardColors.critical,
        secondary: HazardColors.normal,
        surface: Color(0xFF101727),
      ),
      fontFamily: 'Plus Jakarta Sans',
    );
  }
}

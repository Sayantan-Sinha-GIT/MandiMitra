import 'package:material_ui/material_ui.dart';

class MandiTheme {
  static const Color obsidian = Color(0xFF070D0A);
  static const Color surfaceDark = Color(0xFF0E1713);
  static const Color elevatedDark = Color(0xFF14211B);
  static const Color emerald = Color(0xFF10B981);
  static const Color emeraldBright = Color(0xFF34D399);
  static const Color emeraldDeep = Color(0xFF047857);
  static const Color saffron = Color(0xFFF59E0B);

  static ThemeData darkTheme = ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: obsidian,
    colorScheme: const ColorScheme.dark(
      primary: emerald,
      onPrimary: Color(0xFF042316),
      secondary: saffron,
      onSecondary: Color(0xFF2B1800),
      surface: surfaceDark,
      onSurface: Color(0xFFF3F7F4),
    ),
    cardTheme: CardThemeData(
      color: surfaceDark,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: Color(0x2EA7BDB1)),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(88, 48),
        shape: const StadiumBorder(),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
      ),
    ),
  );

  static ThemeData lightTheme = ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    scaffoldBackgroundColor: const Color(0xFFF4F7F5),
    colorScheme: const ColorScheme.light(
      primary: emeraldDeep,
      onPrimary: Colors.white,
      secondary: Color(0xFFB45309),
      onSecondary: Colors.white,
      surface: Colors.white,
      onSurface: Color(0xFF0B1A13),
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: Color(0x240B1A13)),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: const Size(88, 48),
        shape: const StadiumBorder(),
        textStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
      ),
    ),
  );
}

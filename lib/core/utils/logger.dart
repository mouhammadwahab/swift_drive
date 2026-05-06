import 'package:flutter/foundation.dart';

/// Tiny wrapper so we don't sprinkle `print` calls.
class AppLogger {
  AppLogger._();

  static void d(Object? message, [String tag = 'APP']) {
    if (kDebugMode) {
      debugPrint('[$tag] $message');
    }
  }

  static void w(Object? message, [String tag = 'APP']) {
    if (kDebugMode) {
      debugPrint('[$tag][WARN] $message');
    }
  }

  static void e(Object? message, [Object? error, StackTrace? stack]) {
    if (kDebugMode) {
      debugPrint('[APP][ERROR] $message');
      if (error != null) debugPrint('  cause: $error');
      if (stack != null) debugPrint(stack.toString());
    }
  }
}

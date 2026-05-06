class Validators {
  Validators._();

  static final _emailRegex = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');

  static String? required(String? value, {String field = 'This field'}) {
    if (value == null || value.trim().isEmpty) return '$field is required';
    return null;
  }

  static String? email(String? value) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return 'Email is required';
    if (v.contains(' ')) return 'Email must not contain spaces';
    if (v.length > 254) return 'Email is too long';
    if (!_emailRegex.hasMatch(v)) return 'Enter a valid email';
    final at = v.indexOf('@');
    if (at <= 0 || at != v.lastIndexOf('@')) return 'Enter a valid email';
    final local = v.substring(0, at);
    final domain = v.substring(at + 1);
    if (local.length > 64) return 'Enter a valid email';
    if (!domain.contains('.') ||
        domain.startsWith('.') ||
        domain.endsWith('.')) {
      return 'Enter a valid email';
    }
    final tld = domain.split('.').last;
    if (tld.length < 2 || !RegExp(r'^[a-zA-Z]+$').hasMatch(tld)) {
      return 'Enter a valid email';
    }
    return null;
  }

  /// Sign-in or current password — only non-empty (server validates correctness).
  static const int _loginPasswordMaxLen = 512;

  static String? passwordLogin(String? value) {
    final v = value ?? '';
    if (v.isEmpty) return 'Password is required';
    if (v.length > _loginPasswordMaxLen) return 'Password is too long';
    return null;
  }

  /// Sign-up / new password: min length + letter and digit (aligns with strong policies).
  static const int _signupPasswordMaxLen = 128;

  static String? passwordSignup(String? value, {int min = 8}) {
    final v = value ?? '';
    if (v.isEmpty) return 'Password is required';
    if (v.length < min) return 'Password must be at least $min characters';
    if (v.length > _signupPasswordMaxLen) {
      return 'Password must be $_signupPasswordMaxLen characters or less';
    }
    if (!RegExp(r'[A-Za-z]').hasMatch(v)) {
      return 'Password must include at least one letter';
    }
    if (!RegExp(r'[0-9]').hasMatch(v)) {
      return 'Password must include at least one number';
    }
    return null;
  }

  /// @deprecated Prefer [passwordLogin] or [passwordSignup].
  static String? password(String? value, {int min = 8}) =>
      passwordSignup(value, min: min);

  static String? confirmPassword(String? value, String original) {
    if (value != original) return 'Passwords do not match';
    return null;
  }

  static String? phone(String? value) {
    final v = value?.replaceAll(RegExp(r'\s+'), '') ?? '';
    if (v.isEmpty) return 'Phone is required';
    if (v.length < 7) return 'Enter a valid phone number';
    return null;
  }

  static String? personName(String? value, {required String field}) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return '$field is required';
    if (v.length < 2) return '$field must be at least 2 characters';
    if (v.length > 80) return '$field must be 80 characters or less';
    return null;
  }

  /// Optional ZIP/postal: if user typed something, require a minimal length.
  static String? optionalZip(String? value, {int minLen = 3, int maxLen = 16}) {
    final v = value?.trim() ?? '';
    if (v.isEmpty) return null;
    if (v.length < minLen) return 'ZIP/postal looks too short';
    if (v.length > maxLen) return 'ZIP/postal is too long';
    return null;
  }
}

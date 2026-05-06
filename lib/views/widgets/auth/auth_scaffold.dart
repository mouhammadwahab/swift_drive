import 'package:flutter/material.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_assets.dart';

/// Shared visual shell for the auth screens (Login / Signup / Forgot password).
/// Renders a tall blue gradient hero with the BMW image at the top, then a
/// rounded white card below holding the actual form content.
class AuthScaffold extends StatelessWidget {
  final Widget child;
  final String? heroTitle;
  final String? heroSubtitle;

  const AuthScaffold({
    super.key,
    required this.child,
    this.heroTitle,
    this.heroSubtitle,
  });

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    return Scaffold(
      backgroundColor: AppColors.primary,
      body: Stack(
        children: [
          Container(
            decoration: const BoxDecoration(gradient: AppColors.headerGradient),
            height: media.size.height * 0.42,
          ),
          SafeArea(
            child: SingleChildScrollView(
              physics: const ClampingScrollPhysics(),
              padding: EdgeInsets.zero,
              child: Column(
                children: [
                  SizedBox(
                    height: media.size.height * 0.32,
                    child: Stack(
                      children: [
                        Positioned(
                          left: 20,
                          right: 20,
                          top: 20,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Swift Drive',
                                style: TextStyle(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w700,
                                  fontSize: 18,
                                ),
                              ),
                              if (heroTitle != null) ...[
                                const SizedBox(height: 8),
                                Text(
                                  heroTitle!,
                                  style: const TextStyle(
                                    color: Colors.white,
                                    fontWeight: FontWeight.w700,
                                    fontSize: 24,
                                  ),
                                ),
                              ],
                              if (heroSubtitle != null) ...[
                                const SizedBox(height: 4),
                                Text(
                                  heroSubtitle!,
                                  style: TextStyle(
                                    color: Colors.white.withValues(alpha: 0.85),
                                    fontSize: 13,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                        Positioned.fill(
                          child: Padding(
                            padding: const EdgeInsets.fromLTRB(20, 70, 20, 12),
                            child: Image.asset(
                              AppAssets.authHero,
                              fit: BoxFit.contain,
                              errorBuilder: (_, __, ___) => const Center(
                                child: Icon(
                                  Icons.directions_car_filled,
                                  size: 96,
                                  color: Colors.white24,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    width: double.infinity,
                    decoration: const BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
                    ),
                    padding: const EdgeInsets.fromLTRB(20, 22, 20, 32),
                    child: child,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Login / Sign Up tabbed switcher used at the top of the auth card.
class AuthTabs extends StatelessWidget {
  final int selected; // 0 = login, 1 = signup
  final VoidCallback onLogin;
  final VoidCallback onSignup;

  const AuthTabs({
    super.key,
    required this.selected,
    required this.onLogin,
    required this.onSignup,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        _AuthTabButton(
          label: 'Login',
          selected: selected == 0,
          onTap: onLogin,
        ),
        const SizedBox(width: 28),
        _AuthTabButton(
          label: 'Sign Up',
          selected: selected == 1,
          onTap: onSignup,
        ),
      ],
    );
  }
}

class _AuthTabButton extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;
  const _AuthTabButton({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: selected ? AppColors.primary : AppColors.textMuted,
            ),
          ),
          const SizedBox(height: 6),
          Container(
            width: 28,
            height: 3,
            decoration: BoxDecoration(
              color: selected ? AppColors.primary : Colors.transparent,
              borderRadius: BorderRadius.circular(2),
            ),
          ),
        ],
      ),
    );
  }
}

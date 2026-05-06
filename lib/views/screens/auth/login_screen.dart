import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/config/runtime_config.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/auth_controller.dart';
import '../../widgets/auth/auth_scaffold.dart';
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/inputs/figma_text_field.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _authCtrl = Get.find<AuthController>();

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _login() async {
    if (!_formKey.currentState!.validate()) return;
    try {
      await _authCtrl.login(
        email: _emailCtrl.text.trim(),
        password: _passwordCtrl.text,
      );
      AppSnackBar.success('Welcome back!', duration: AppSnackBar.briefSuccess);
      Get.offAllNamed(AppRoutes.authWrapper);
    } on AppException catch (e) {
      AppSnackBar.error(e.message);
    } catch (e) {
      AppSnackBar.error(e.toString());
    }
  }

  Future<void> _loginWithGoogle() async {
    try {
      final ok = await _authCtrl.loginWithGoogle();
      if (ok) {
        AppSnackBar.success(
          'Welcome to Swift Drive!',
          duration: AppSnackBar.briefSuccess,
        );
        Get.offAllNamed(AppRoutes.authWrapper);
      }
    } on AppException catch (e) {
      AppSnackBar.error(e.message);
    } catch (e) {
      AppSnackBar.error(e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthScaffold(
      heroTitle: 'Welcome back',
      heroSubtitle: 'Login to keep driving in style.',
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            AuthTabs(
              selected: 0,
              onLogin: () {},
              onSignup: () => Get.offNamed(AppRoutes.signup),
            ),
            const SizedBox(height: 22),
            FigmaTextField(
              controller: _emailCtrl,
              hint: 'Email',
              prefixIcon: Icons.mail_outline,
              keyboardType: TextInputType.emailAddress,
              textInputAction: TextInputAction.next,
              validator: Validators.email,
            ),
            const SizedBox(height: 14),
            FigmaTextField(
              controller: _passwordCtrl,
              hint: 'Password',
              prefixIcon: Icons.lock_outline,
              obscureText: true,
              textInputAction: TextInputAction.done,
              validator: Validators.passwordLogin,
              onSubmitted: (_) => _login(),
            ),
            const SizedBox(height: 6),
            Align(
              alignment: Alignment.centerRight,
              child: TextButton(
                onPressed: () => Get.toNamed(AppRoutes.forgotPassword),
                child: const Text('Forget Password?'),
              ),
            ),
            const SizedBox(height: 4),
            Obx(
              () => PrimaryButton(
                label: 'Login',
                onPressed: _login,
                loading: _authCtrl.isBusy.value,
              ),
            ),
            const SizedBox(height: 22),
            const _OrDivider(label: 'Or login with'),
            const SizedBox(height: 18),
            _GoogleButton(onTap: _loginWithGoogle),
            if (RuntimeConfig
                .instance.isMisconfiguredEmulatorHostOnPhysicalDevice) ...[
              const SizedBox(height: 14),
              TextButton.icon(
                onPressed: () => Get.toNamed(AppRoutes.apiEndpoint),
                icon: const Icon(Icons.dns_outlined, size: 18),
                label: const Text('Backend URL / developer setup'),
              ),
            ],
            const SizedBox(height: 22),
            Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Text(
                  "Don't have an account? ",
                  style: TextStyle(
                    fontSize: 13,
                    color: AppColors.textMuted,
                  ),
                ),
                GestureDetector(
                  onTap: () => Get.offNamed(AppRoutes.signup),
                  child: const Text(
                    'Sign up',
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: AppColors.primary,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _OrDivider extends StatelessWidget {
  final String label;
  const _OrDivider({required this.label});
  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        const Expanded(child: Divider(color: Color(0xFFE5E7EB))),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Text(
            label,
            style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
          ),
        ),
        const Expanded(child: Divider(color: Color(0xFFE5E7EB))),
      ],
    );
  }
}

class _GoogleButton extends StatelessWidget {
  final VoidCallback onTap;
  const _GoogleButton({required this.onTap});

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: OutlinedButton(
        onPressed: onTap,
        style: OutlinedButton.styleFrom(
          backgroundColor: Colors.white,
          foregroundColor: AppColors.textPrimary,
          side: const BorderSide(color: Color(0xFFE5E7EB)),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: const [
            SizedBox(
              width: 22,
              height: 22,
              child: Center(
                child: Text(
                  'G',
                  style: TextStyle(
                    color: Color(0xFF4285F4),
                    fontWeight: FontWeight.w800,
                    fontSize: 16,
                  ),
                ),
              ),
            ),
            SizedBox(width: 10),
            Text('Continue with Google'),
          ],
        ),
      ),
    );
  }
}

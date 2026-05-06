import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/auth_controller.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/inputs/figma_text_field.dart';

class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  final _auth = Get.find<AuthController>();

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    try {
      await _auth.changePassword(_current.text, _next.text);
      AppSnackBar.success('Password updated.');
      Get.back();
    } on AppException catch (e) {
      AppSnackBar.error(e.message);
    } catch (e) {
      AppSnackBar.error(e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.scaffoldBg,
      body: Column(
        children: [
          const BlueHeader(title: 'Change Password'),
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(AppSizes.pagePadding),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    FigmaTextField(
                      controller: _current,
                      label: 'Current password',
                      prefixIcon: Icons.lock_outline,
                      obscureText: true,
                      validator: Validators.passwordLogin,
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _next,
                      label: 'New password',
                      prefixIcon: Icons.lock_open,
                      obscureText: true,
                      validator: Validators.passwordSignup,
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _confirm,
                      label: 'Confirm new password',
                      prefixIcon: Icons.lock_open,
                      obscureText: true,
                      validator: (v) =>
                          Validators.confirmPassword(v, _next.text),
                    ),
                    const SizedBox(height: AppSizes.xl),
                    Obx(() => FilledButton(
                          onPressed: _auth.isBusy.value ? null : _save,
                          style: FilledButton.styleFrom(
                            minimumSize: const Size.fromHeight(54),
                          ),
                          child: _auth.isBusy.value
                              ? const SizedBox(
                                  width: 22,
                                  height: 22,
                                  child: CircularProgressIndicator(
                                    color: Colors.white,
                                    strokeWidth: 2.4,
                                  ),
                                )
                              : const Text(
                                  'Save',
                                  style: TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                        )),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

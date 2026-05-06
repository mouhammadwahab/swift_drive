import 'package:country_picker/country_picker.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:intl/intl.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../controllers/auth_controller.dart';
import '../../../core/config/runtime_config.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../widgets/auth/auth_scaffold.dart';
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/inputs/figma_text_field.dart';

class SignupScreen extends StatefulWidget {
  const SignupScreen({super.key});

  @override
  State<SignupScreen> createState() => _SignupScreenState();
}

class _SignupScreenState extends State<SignupScreen> {
  final _formKey = GlobalKey<FormState>();
  final _firstName = TextEditingController();
  final _lastName = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _street = TextEditingController();
  final _city = TextEditingController();
  final _state = TextEditingController();
  final _zip = TextEditingController();

  Country _phoneCountry = CountryParser.parseCountryCode('PK');
  Country _addrCountry = CountryParser.parseCountryCode('PK');

  DateTime? _dob;

  final _authCtrl = Get.find<AuthController>();

  @override
  void dispose() {
    _firstName.dispose();
    _lastName.dispose();
    _email.dispose();
    _phone.dispose();
    _password.dispose();
    _street.dispose();
    _city.dispose();
    _state.dispose();
    _zip.dispose();
    super.dispose();
  }

  Future<void> _pickDob() async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: _dob ?? DateTime(now.year - 25),
      firstDate: DateTime(now.year - 100),
      lastDate: DateTime(now.year - 18),
    );
    if (d != null) setState(() => _dob = d);
  }

  Future<void> _signup() async {
    if (!_formKey.currentState!.validate()) return;
    if (_dob == null) {
      AppSnackBar.error('Please select your date of birth.');
      return;
    }
    final national = _phone.text.replaceAll(RegExp(r'\D'), '');
    final digits =
        '${_phoneCountry.phoneCode}$national'.replaceAll(RegExp(r'\D'), '');
    if (digits.length < 10 || digits.length > 15) {
      AppSnackBar.error('Enter a valid phone number for your country.');
      return;
    }
    try {
      final ok = await _authCtrl.signup(
        email: _email.text.trim(),
        password: _password.text,
        firstName: _firstName.text.trim(),
        lastName: _lastName.text.trim(),
        phoneDigits: digits,
        dateOfBirth: _dob!,
        addressStreet: _street.text.trim(),
        addressCity: _city.text.trim(),
        addressState: _state.text.trim().isEmpty ? null : _state.text.trim(),
        addressCountry: _addrCountry.name,
        addressZip: _zip.text.trim().isEmpty ? null : _zip.text.trim(),
      );
      if (!mounted) return;
      if (ok) {
        AppSnackBar.success(
          'Account created!',
          duration: AppSnackBar.briefSuccess,
        );
        Get.offAllNamed(AppRoutes.authWrapper);
      } else if (_authCtrl.backendRequiresProfileForm.value) {
        AppSnackBar.info('Please complete the remaining profile fields.');
        Get.offAllNamed(AppRoutes.authWrapper);
      } else {
        AppSnackBar.error('Sign up could not be completed.');
      }
    } on AppException catch (e) {
      AppSnackBar.error(e.message);
    } catch (e) {
      AppSnackBar.error(e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final df = DateFormat.yMMMd();
    return AuthScaffold(
      heroTitle: 'Create account',
      heroSubtitle: 'A few details are required for safe rentals.',
      child: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              AuthTabs(
                selected: 1,
                onLogin: () => Get.offNamed(AppRoutes.login),
                onSignup: () {},
              ),
              const SizedBox(height: 22),
              Row(
                children: [
                  Expanded(
                    child: FigmaTextField(
                      controller: _firstName,
                      hint: 'First name',
                      prefixIcon: Icons.person_outline,
                      validator: (v) =>
                          Validators.personName(v, field: 'First name'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FigmaTextField(
                      controller: _lastName,
                      hint: 'Last name',
                      prefixIcon: Icons.person_outline,
                      validator: (v) =>
                          Validators.personName(v, field: 'Last name'),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              FigmaTextField(
                controller: _email,
                hint: 'Email',
                prefixIcon: Icons.mail_outline,
                keyboardType: TextInputType.emailAddress,
                validator: Validators.email,
              ),
              const SizedBox(height: 14),
              _PhoneField(
                controller: _phone,
                country: _phoneCountry,
                onCountryChanged: (c) => setState(() => _phoneCountry = c),
              ),
              const SizedBox(height: 14),
              FigmaTextField(
                controller: _password,
                hint: 'Password',
                prefixIcon: Icons.lock_outline,
                obscureText: true,
                validator: Validators.passwordSignup,
              ),
              const SizedBox(height: 14),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  onPressed: _pickDob,
                  icon: const Icon(Icons.calendar_today_outlined, size: 18),
                  label: Text(
                    _dob == null ? 'Date of birth' : 'DOB: ${df.format(_dob!)}',
                  ),
                ),
              ),
              const SizedBox(height: 8),
              FigmaTextField(
                controller: _street,
                hint: 'Street address',
                prefixIcon: Icons.home_outlined,
                validator: (v) => Validators.required(v, field: 'Street'),
              ),
              const SizedBox(height: 14),
              Row(
                children: [
                  Expanded(
                    child: FigmaTextField(
                      controller: _city,
                      hint: 'City',
                      prefixIcon: Icons.location_city_outlined,
                      validator: (v) => Validators.required(v, field: 'City'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FigmaTextField(
                      controller: _state,
                      hint: 'State / province',
                      prefixIcon: Icons.map_outlined,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 14),
              _CountryTile(
                label: 'Country',
                country: _addrCountry,
                onTap: () => showCountryPicker(
                  context: context,
                  showPhoneCode: false,
                  onSelect: (c) => setState(() => _addrCountry = c),
                ),
              ),
              const SizedBox(height: 14),
              FigmaTextField(
                controller: _zip,
                hint: 'ZIP / postal (optional)',
                prefixIcon: Icons.local_post_office_outlined,
                validator: Validators.optionalZip,
              ),
              const SizedBox(height: 22),
              Obx(
                () => PrimaryButton(
                  label: 'Sign Up',
                  onPressed: _signup,
                  loading: _authCtrl.isBusy.value,
                ),
              ),
              if (RuntimeConfig
                  .instance.isMisconfiguredEmulatorHostOnPhysicalDevice) ...[
                const SizedBox(height: 12),
                TextButton.icon(
                  onPressed: () => Get.toNamed(AppRoutes.apiEndpoint),
                  icon: const Icon(Icons.dns_outlined, size: 18),
                  label: const Text('Backend URL / developer setup'),
                ),
              ],
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  const Text(
                    'Already have an account? ',
                    style: TextStyle(fontSize: 13, color: AppColors.textMuted),
                  ),
                  GestureDetector(
                    onTap: () => Get.offNamed(AppRoutes.login),
                    child: const Text(
                      'Log in',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                        color: AppColors.primary,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 24),
            ],
          ),
        ),
      ),
    );
  }
}

class _CountryTile extends StatelessWidget {
  final String label;
  final Country country;
  final VoidCallback onTap;

  const _CountryTile({
    required this.label,
    required this.country,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 16),
        decoration: BoxDecoration(
          color: const Color(0xFFF4F6FA),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          children: [
            Text(country.flagEmoji, style: const TextStyle(fontSize: 20)),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    label,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.textMuted,
                    ),
                  ),
                  Text(
                    country.name,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textPrimary,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(Icons.keyboard_arrow_down, color: AppColors.textMuted),
          ],
        ),
      ),
    );
  }
}

class _PhoneField extends StatelessWidget {
  final TextEditingController controller;
  final Country country;
  final ValueChanged<Country> onCountryChanged;

  const _PhoneField({
    required this.controller,
    required this.country,
    required this.onCountryChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFFF4F6FA),
        borderRadius: BorderRadius.circular(12),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 12),
      child: Row(
        children: [
          InkWell(
            onTap: () => showCountryPicker(
              context: context,
              showPhoneCode: true,
              onSelect: onCountryChanged,
            ),
            borderRadius: BorderRadius.circular(8),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 4),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    country.flagEmoji,
                    style: const TextStyle(fontSize: 18),
                  ),
                  const SizedBox(width: 6),
                  Text(
                    '+${country.phoneCode}',
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(width: 4),
                  const Icon(
                    Icons.keyboard_arrow_down,
                    size: 18,
                    color: AppColors.textMuted,
                  ),
                ],
              ),
            ),
          ),
          Container(
            height: 22,
            width: 1,
            margin: const EdgeInsets.symmetric(horizontal: 8),
            color: const Color(0xFFE5E7EB),
          ),
          Expanded(
            child: TextFormField(
              controller: controller,
              keyboardType: TextInputType.phone,
              textInputAction: TextInputAction.next,
              style:
                  const TextStyle(fontSize: 14, color: AppColors.textPrimary),
              decoration: const InputDecoration(
                hintText: 'Phone number',
                border: InputBorder.none,
                isDense: true,
                contentPadding: EdgeInsets.symmetric(vertical: 16),
                hintStyle: TextStyle(color: Color(0xFF9CA3AF)),
              ),
              validator: (v) {
                if (v == null || v.trim().isEmpty) {
                  return 'Phone is required';
                }
                return Validators.phone(v);
              },
            ),
          ),
        ],
      ),
    );
  }
}

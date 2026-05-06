import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:intl/intl.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../controllers/auth_controller.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../models/user_model.dart';
import '../../widgets/auth/auth_scaffold.dart';
import '../../widgets/buttons/primary_button.dart';
import '../../widgets/inputs/figma_text_field.dart';

/// First-time renter data required by backend before JWT / shell access.
class CompleteProfileScreen extends StatefulWidget {
  const CompleteProfileScreen({super.key});

  @override
  State<CompleteProfileScreen> createState() => _CompleteProfileScreenState();
}

class _CompleteProfileScreenState extends State<CompleteProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  final _first = TextEditingController();
  final _last = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _street = TextEditingController();
  final _city = TextEditingController();
  final _state = TextEditingController();
  final _country = TextEditingController();
  final _zip = TextEditingController();
  final _license = TextEditingController();
  final _licenseCountry = TextEditingController();
  final _cnic = TextEditingController();

  DateTime? _dob;
  DateTime? _licenseExpiry;

  final _auth = Get.find<AuthController>();

  @override
  void initState() {
    super.initState();
    final fb = FirebaseAuth.instance.currentUser;
    final p = _auth.profile.value;
    _email.text = p?.email ?? fb?.email ?? '';
    _first.text = p?.firstName ?? _auth.displayFirstName;
    _last.text = p?.lastName ?? '';
    if (_last.text.isEmpty && fb?.displayName != null) {
      final parts = fb!.displayName!.trim().split(RegExp(r'\s+'));
      if (parts.length > 1) {
        _last.text = parts.sublist(1).join(' ');
      }
    }
    _phone.text = p?.phone ?? fb?.phoneNumber ?? '';
    _street.text = p?.address ?? '';
    _city.text = p?.city ?? '';
    _state.text = p?.state ?? '';
    _country.text = p?.country ?? 'Pakistan';
    _zip.text = p?.zipCode ?? '';
    _license.text = p?.driverLicenseNumber ?? '';
    _licenseCountry.text = p?.driverLicenseIssuingCountry ?? _country.text;
    _cnic.text = p?.cnic ?? '';
    _dob = p?.dateOfBirth;
    _licenseExpiry = p?.driverLicenseExpiry;
  }

  @override
  void dispose() {
    _first.dispose();
    _last.dispose();
    _email.dispose();
    _phone.dispose();
    _street.dispose();
    _city.dispose();
    _state.dispose();
    _country.dispose();
    _zip.dispose();
    _license.dispose();
    _licenseCountry.dispose();
    _cnic.dispose();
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

  Future<void> _pickLicenseExpiry() async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: _licenseExpiry ?? now.add(const Duration(days: 365)),
      firstDate: now,
      lastDate: DateTime(now.year + 20),
    );
    if (d != null) setState(() => _licenseExpiry = d);
  }

  String? _req(String? v, String label) {
    if (v == null || v.trim().isEmpty) return '$label is required';
    return null;
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    if (_dob == null) {
      AppSnackBar.error('Please select your date of birth.');
      return;
    }
    final licenseNum = _license.text.trim();
    if (licenseNum.isNotEmpty) {
      if (_licenseExpiry == null) {
        AppSnackBar.error('License expiry is required when a license number is entered.');
        return;
      }
      if (_licenseCountry.text.trim().isEmpty) {
        AppSnackBar.error('Issuing country is required when a license number is entered.');
        return;
      }
    }
    final digits = _phone.text.replaceAll(RegExp(r'\D'), '');
    if (digits.length < 10 || digits.length > 15) {
      AppSnackBar.error('Enter a valid phone number (10–15 digits).');
      return;
    }
    try {
      await _auth.submitCompleteProfile(
        UserModel(
          id: '',
          email: _email.text.trim(),
          firstName: _first.text.trim(),
          lastName: _last.text.trim(),
          phone: digits,
          dateOfBirth: _dob,
          address: _street.text.trim(),
          city: _city.text.trim(),
          state: _state.text.trim().isEmpty ? null : _state.text.trim(),
          country: _country.text.trim(),
          zipCode: _zip.text.trim().isEmpty ? null : _zip.text.trim(),
          driverLicenseNumber:
              licenseNum.isEmpty ? null : _license.text.trim(),
          driverLicenseExpiry: licenseNum.isEmpty ? null : _licenseExpiry,
          driverLicenseIssuingCountry: licenseNum.isEmpty
              ? null
              : _licenseCountry.text.trim(),
          cnic: _cnic.text.trim().isEmpty ? null : _cnic.text.trim(),
          photoUrl: _auth.displayPhotoUrl,
        ),
      );
      final p = _auth.profile.value;
      if (p != null && p.isProfileComplete) {
        AppSnackBar.success('Profile complete!');
        Get.offAllNamed(AppRoutes.authWrapper);
      } else {
        AppSnackBar.error(
          'Some fields are still invalid. Check highlighted requirements.',
        );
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
      heroTitle: 'Complete your profile',
      heroSubtitle:
          'We need a few details for rentals and verification before you continue.',
      child: Form(
        key: _formKey,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Obx(
              () => Text(
                _auth.registerMissingFields.isEmpty
                    ? 'Required fields are marked; driver license is optional.'
                    : 'Missing: ${_auth.registerMissingFields.join(', ')}',
                style: const TextStyle(
                  fontSize: 13,
                  color: AppColors.textMuted,
                ),
              ),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                Expanded(
                  child: FigmaTextField(
                    controller: _first,
                    hint: 'First name',
                    prefixIcon: Icons.person_outline,
                    validator: (v) => Validators.required(v, field: 'First name'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: FigmaTextField(
                    controller: _last,
                    hint: 'Last name',
                    prefixIcon: Icons.person_outline,
                    validator: (v) => Validators.required(v, field: 'Last name'),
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
            FigmaTextField(
              controller: _phone,
              hint: 'Phone (digits)',
              prefixIcon: Icons.phone_outlined,
              keyboardType: TextInputType.phone,
              validator: (v) => _req(v, 'Phone'),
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
              validator: (v) => _req(v, 'Street'),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: FigmaTextField(
                    controller: _city,
                    hint: 'City',
                    prefixIcon: Icons.location_city_outlined,
                    validator: (v) => _req(v, 'City'),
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
            Row(
              children: [
                Expanded(
                  child: FigmaTextField(
                    controller: _country,
                    hint: 'Country',
                    prefixIcon: Icons.public_outlined,
                    validator: (v) => _req(v, 'Country'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: FigmaTextField(
                    controller: _zip,
                    hint: 'ZIP / postal (optional)',
                    prefixIcon: Icons.local_post_office_outlined,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 18),
            const Text(
              "Self-drive: licence & CNIC",
              style: TextStyle(
                fontWeight: FontWeight.w600,
                fontSize: 15,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              'Chauffeur-only trips do not need these. For self-drive, you must add a valid licence and CNIC on your profile before booking.',
              style: TextStyle(
                fontSize: 12,
                color: AppColors.textMuted.withValues(alpha: 0.95),
                height: 1.35,
              ),
            ),
            const SizedBox(height: 8),
            FigmaTextField(
              controller: _license,
              hint: 'License number (optional)',
              prefixIcon: Icons.badge_outlined,
            ),
            const SizedBox(height: 14),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: _pickLicenseExpiry,
                icon: const Icon(Icons.event_outlined, size: 18),
                label: Text(
                  _licenseExpiry == null
                      ? 'License expiry (if adding license)'
                      : 'Expires: ${df.format(_licenseExpiry!)}',
                ),
              ),
            ),
            const SizedBox(height: 8),
            FigmaTextField(
              controller: _licenseCountry,
              hint: 'Issuing country (if adding license)',
              prefixIcon: Icons.flag_outlined,
            ),
            const SizedBox(height: 14),
            FigmaTextField(
              controller: _cnic,
              hint: 'CNIC / National ID (for self-drive)',
              prefixIcon: Icons.credit_card_outlined,
            ),
            const SizedBox(height: 28),
            Obx(
              () => PrimaryButton(
                label: 'Save and continue',
                onPressed: _submit,
                loading: _auth.isBusy.value,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

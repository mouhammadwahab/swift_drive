import 'dart:io';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';
import 'package:image_picker/image_picker.dart' show ImageSource;
import 'package:intl/intl.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/utils/validators.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/auth_controller.dart';
import '../../../models/user_model.dart';
import '../../../repositories/user_repository.dart';
import '../../../services/image_service.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/inputs/figma_text_field.dart';

class EditProfileScreen extends StatefulWidget {
  const EditProfileScreen({super.key});

  @override
  State<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends State<EditProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  final _firstName = TextEditingController();
  final _lastName = TextEditingController();
  final _phone = TextEditingController();
  final _country = TextEditingController();
  final _address = TextEditingController();
  final _cnic = TextEditingController();
  final _license = TextEditingController();
  final _licenseCountry = TextEditingController();

  DateTime? _licenseExpiry;

  late final AuthController _auth;
  late final UserRepository _userRepo;
  bool _uploadingPhoto = false;

  @override
  void initState() {
    super.initState();
    _auth = Get.find<AuthController>();
    _userRepo = Get.find<UserRepository>();
    _seedFieldsFromAuth();
  }

  void _seedFieldsFromAuth() {
    final p = _auth.profile.value;
    final fb = _auth.firebaseUser.value;
    if (p != null) {
      _firstName.text = p.firstName;
      _lastName.text = p.lastName;
      _phone.text = p.phone ?? '';
      _country.text = p.country ?? '';
      _address.text = p.address ?? '';
      _cnic.text = p.cnic ?? '';
      _license.text = p.driverLicenseNumber ?? '';
      _licenseCountry.text =
          p.driverLicenseIssuingCountry ?? p.country ?? '';
      _licenseExpiry = p.driverLicenseExpiry;
    } else if (fb != null) {
      final parts =
          (fb.displayName ?? '').trim().split(RegExp(r'\s+')).where((s) => s.isNotEmpty).toList();
      _firstName.text = parts.isNotEmpty
          ? parts.first
          : (fb.email?.split('@').first ?? '');
      _lastName.text =
          parts.length > 1 ? parts.sublist(1).join(' ') : '';
      _phone.text = fb.phoneNumber ?? '';
    }
  }

  @override
  void dispose() {
    _firstName.dispose();
    _lastName.dispose();
    _phone.dispose();
    _country.dispose();
    _address.dispose();
    _cnic.dispose();
    _license.dispose();
    _licenseCountry.dispose();
    super.dispose();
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

  Future<void> _pickAndUploadPhoto() async {
    if (_uploadingPhoto) return;
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(
                leading: const Icon(Icons.photo_camera_outlined),
                title: const Text('Take a photo'),
                onTap: () => Navigator.of(ctx).pop(ImageSource.camera),
              ),
              ListTile(
                leading: const Icon(Icons.photo_library_outlined),
                title: const Text('Choose from gallery'),
                onTap: () => Navigator.of(ctx).pop(ImageSource.gallery),
              ),
            ],
          ),
        ),
      ),
    );
    if (source == null) return;

    File? picked;
    try {
      picked = source == ImageSource.camera
          ? await ImageService.instance.captureFromCamera()
          : await ImageService.instance.pickFromGallery();
    } on AppException catch (e) {
      AppSnackBar.error(e.message);
      return;
    }
    if (picked == null) return;

    setState(() => _uploadingPhoto = true);
    try {
      final updated = await _userRepo.uploadProfilePicture(picked);
      _auth.setProfile(updated);
      AppSnackBar.success('Profile photo updated.');
    } on AppException catch (e) {
      AppSnackBar.error(e.message);
    } catch (e) {
      AppSnackBar.error('Could not upload photo: $e');
    } finally {
      if (mounted) setState(() => _uploadingPhoto = false);
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final current = _auth.profile.value;
    final fb = _auth.firebaseUser.value;
    final uid = current?.id ?? fb?.uid;
    if (uid == null) return;

    final licenseNum = _license.text.trim();
    if (licenseNum.isNotEmpty) {
      if (_licenseExpiry == null) {
        AppSnackBar.error(
          'License expiry is required when a licence number is entered.',
        );
        return;
      }
      if (_licenseCountry.text.trim().isEmpty) {
        AppSnackBar.error(
          'Issuing country is required when a licence number is entered.',
        );
        return;
      }
    }

    try {
      await _auth.updateProfile(
        UserModel(
          id: uid,
          email: current?.email ?? _auth.displayEmail,
          firstName: _firstName.text.trim(),
          lastName: _lastName.text.trim(),
          phone: _phone.text.trim().isEmpty ? null : _phone.text.trim(),
          country: _country.text.trim().isEmpty ? null : _country.text.trim(),
          address: _address.text.trim().isEmpty ? null : _address.text.trim(),
          city: current?.city,
          state: current?.state,
          zipCode: current?.zipCode,
          photoUrl: current?.photoUrl,
          dateOfBirth: current?.dateOfBirth,
          driverLicenseNumber:
              licenseNum.isEmpty ? null : _license.text.trim(),
          driverLicenseExpiry: licenseNum.isEmpty ? null : _licenseExpiry,
          driverLicenseIssuingCountry: licenseNum.isEmpty
              ? null
              : _licenseCountry.text.trim(),
          cnic: _cnic.text.trim().isEmpty ? null : _cnic.text.trim(),
          isProfileComplete: current?.isProfileComplete ?? false,
        ),
      );
      AppSnackBar.success('Profile updated.');
      Get.back();
    } catch (e) {
      AppSnackBar.error('Could not update: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    final df = DateFormat.yMMMd();
    return Scaffold(
      backgroundColor: AppColors.scaffoldBg,
      body: Column(
        children: [
          const BlueHeader(title: 'Edit Profile'),
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(
                  AppSizes.pagePadding, 0, AppSizes.pagePadding, 24),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Transform.translate(
                      offset: const Offset(0, -36),
                      child: Center(
                        child: Stack(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(4),
                              decoration: BoxDecoration(
                                color: Colors.white,
                                shape: BoxShape.circle,
                                boxShadow: [
                                  BoxShadow(
                                    color:
                                        Colors.black.withValues(alpha: 0.12),
                                    blurRadius: 12,
                                    offset: const Offset(0, 4),
                                  ),
                                ],
                              ),
                              child: Obx(() {
                                final photo = _auth.displayPhotoUrl;
                                final initials = _auth.displayInitials;
                                final hasNetwork = photo != null &&
                                    (photo.startsWith('http://') ||
                                        photo.startsWith('https://'));
                                return CircleAvatar(
                                  radius: 50,
                                  backgroundColor: AppColors.primaryTint,
                                  backgroundImage: hasNetwork
                                      ? CachedNetworkImageProvider(photo)
                                      : null,
                                  child: hasNetwork
                                      ? null
                                      : Text(
                                          initials,
                                          style: const TextStyle(
                                            color: AppColors.primary,
                                            fontSize: 30,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                );
                              }),
                            ),
                            Positioned(
                              bottom: 4,
                              right: 4,
                              child: Material(
                                color: AppColors.primary,
                                shape: const CircleBorder(),
                                elevation: 2,
                                child: InkWell(
                                  customBorder: const CircleBorder(),
                                  onTap: _uploadingPhoto
                                      ? null
                                      : _pickAndUploadPhoto,
                                  child: SizedBox(
                                    width: 32,
                                    height: 32,
                                    child: _uploadingPhoto
                                        ? const Padding(
                                            padding: EdgeInsets.all(8),
                                            child: CircularProgressIndicator(
                                              color: Colors.white,
                                              strokeWidth: 2,
                                            ),
                                          )
                                        : const Icon(Icons.camera_alt,
                                            size: 16, color: Colors.white),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    FigmaTextField(
                      controller: _firstName,
                      label: 'First name',
                      prefixIcon: Icons.person_outline,
                      validator: (v) =>
                          Validators.required(v, field: 'First name'),
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _lastName,
                      label: 'Last name',
                      prefixIcon: Icons.person_outline,
                      validator: (v) =>
                          Validators.required(v, field: 'Last name'),
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _phone,
                      label: 'Phone',
                      prefixIcon: Icons.phone_outlined,
                      keyboardType: TextInputType.phone,
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _country,
                      label: 'Country',
                      prefixIcon: Icons.public_outlined,
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _address,
                      label: 'Address',
                      prefixIcon: Icons.location_on_outlined,
                      maxLines: 2,
                    ),
                    const SizedBox(height: AppSizes.md),
                    const SizedBox(height: AppSizes.sm),
                    Text(
                      'Self-drive: licence & CNIC',
                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      'Chauffeur trips do not need these. For self-drive, add a valid licence and CNIC before booking.',
                      style: TextStyle(
                        fontSize: 12,
                        color: AppColors.textMuted.withValues(alpha: 0.95),
                        height: 1.35,
                      ),
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _license,
                      label: 'Driving licence number',
                      prefixIcon: Icons.drive_eta_outlined,
                    ),
                    const SizedBox(height: AppSizes.sm),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: TextButton.icon(
                        onPressed: _pickLicenseExpiry,
                        icon: const Icon(Icons.event_outlined, size: 18),
                        label: Text(
                          _licenseExpiry == null
                              ? 'Licence expiry'
                              : 'Expires: ${df.format(_licenseExpiry!)}',
                        ),
                      ),
                    ),
                    const SizedBox(height: AppSizes.sm),
                    FigmaTextField(
                      controller: _licenseCountry,
                      label: 'Licence issuing country',
                      prefixIcon: Icons.flag_outlined,
                    ),
                    const SizedBox(height: AppSizes.md),
                    FigmaTextField(
                      controller: _cnic,
                      label: 'CNIC / National ID',
                      prefixIcon: Icons.badge_outlined,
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
                                  'Save changes',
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

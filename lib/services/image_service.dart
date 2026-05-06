import 'dart:io';

import 'package:image_picker/image_picker.dart';

import '../core/errors/app_exception.dart';

/// Camera-only picker used for damage inspection (per FYP requirement: user
/// must capture pictures, not upload from gallery).
class ImageService {
  ImageService._();
  static final ImageService instance = ImageService._();

  final ImagePicker _picker = ImagePicker();

  Future<File?> captureFromCamera({
    int imageQuality = 85,
    double maxWidth = 1600,
  }) async {
    try {
      final image = await _picker.pickImage(
        source: ImageSource.camera,
        imageQuality: imageQuality,
        maxWidth: maxWidth,
        preferredCameraDevice: CameraDevice.rear,
      );
      if (image == null) return null;
      return File(image.path);
    } catch (e) {
      throw AppException('Camera unavailable: $e', code: 'camera');
    }
  }

  Future<File?> pickFromGallery({int imageQuality = 85}) async {
    try {
      final image = await _picker.pickImage(
        source: ImageSource.gallery,
        imageQuality: imageQuality,
      );
      if (image == null) return null;
      return File(image.path);
    } catch (e) {
      throw AppException('Gallery unavailable: $e', code: 'gallery');
    }
  }
}

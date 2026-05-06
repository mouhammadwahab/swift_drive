import 'dart:io';

import 'package:dio/dio.dart';

import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/socket_client.dart';
import '../../../core/network/token_storage.dart';
import '../../../core/utils/logger.dart';
import '../../../models/user_model.dart';
import '../../user_repository.dart';

Map<String, dynamic> _registerPayloadFromUser(UserModel user) {
  final digits = (user.phone ?? '').replaceAll(RegExp(r'\D'), '');
  final dob = user.dateOfBirth;
  final exp = user.driverLicenseExpiry;
  final numStr = (user.driverLicenseNumber ?? '').trim();
  final countryStr = (user.driverLicenseIssuingCountry ?? '').trim();
  final body = <String, dynamic>{
    'firebaseUid': user.id,
    'email': user.email.trim(),
    'firstName': user.firstName.trim(),
    'lastName': user.lastName.trim(),
    'phone': digits,
    if (dob != null) 'dateOfBirth': dob.toIso8601String().split('T').first,
    'address': <String, dynamic>{
      if (user.address != null && user.address!.trim().isNotEmpty)
        'street': user.address!.trim(),
      if (user.city != null && user.city!.trim().isNotEmpty)
        'city': user.city!.trim(),
      if (user.state != null && user.state!.trim().isNotEmpty)
        'state': user.state!.trim(),
      'country': (user.country ?? '').trim(),
      if (user.zipCode != null && user.zipCode!.trim().isNotEmpty)
        'zipCode': user.zipCode!.trim(),
    },
    if (user.photoUrl != null && user.photoUrl!.trim().isNotEmpty)
      'profilePicture': user.photoUrl,
  };
  if (numStr.isNotEmpty || exp != null || countryStr.isNotEmpty) {
    body['driverLicense'] = <String, dynamic>{
      if (numStr.isNotEmpty) 'number': numStr,
      if (exp != null) 'expiryDate': exp.toIso8601String().split('T').first,
      if (countryStr.isNotEmpty) 'issuingCountry': countryStr,
    };
  }
  final cnicStr = (user.cnic ?? '').trim();
  if (cnicStr.isNotEmpty) body['cnic'] = cnicStr;
  return body;
}

RegisterIncompleteException? _tryParseRegisterIncomplete(DioException e) {
  if (e.response?.statusCode != 400) return null;
  final body = e.response?.data;
  if (body is! Map) return null;
  final err = body['error'];
  if (err is! Map) return null;
  if (err['code'] != 'REGISTER_INCOMPLETE') return null;
  final raw = err['missingProfileFields'];
  final list =
      raw is List ? raw.map((x) => x.toString()).toList() : <String>[];
  return RegisterIncompleteException(list);
}

/// Mongoose `ValidationError` responses use `error: [String, ...]` (see `sendError` in backend).
String? _messageFromRegister400Body(dynamic body) {
  if (body is! Map) return null;
  final err = body['error'];
  if (err is List) {
    final parts = err
        .map((x) => x?.toString().trim() ?? '')
        .where((s) => s.isNotEmpty)
        .toList();
    if (parts.isNotEmpty) return parts.join(' ');
  }
  final m = body['message']?.toString().trim();
  if (m != null && m.isNotEmpty) return m;
  return null;
}

class RemoteUserRepository implements UserRepository {
  final Dio _dio = ApiClient.instance.dio;

  @override
  Future<UserModel?> getById(String id) async {
    if (id.isEmpty) return null;
    try {
      final res = await _dio.get(ApiEndpoints.userByFirebase(id));
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final user = (data?['user'] as Map?) ?? data;
      if (user == null) return null;
      return UserModel.fromBackend(user.cast<String, dynamic>());
    } on DioException catch (e) {
      if (e.response?.statusCode == 404) return null;
      AppLogger.w('getById($id) failed: ${e.message}', 'USER_REPO');
      return null;
    }
  }

  @override
  Future<UserModel> upsert(UserModel user) async {
    var first = user.firstName.trim();
    var last = user.lastName.trim();
    if (first.isEmpty) {
      final email = user.email.trim();
      first = email.contains('@') ? email.split('@').first : 'User';
    }
    if (last.isEmpty) last = '-';
    final draft = user.copyWith(firstName: first, lastName: last);
    final body = _registerPayloadFromUser(draft);
    try {
      final res = await _dio.post(ApiEndpoints.userAuthRegister, data: body);
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final userJson = (data?['user'] as Map?)?.cast<String, dynamic>();
      final token = (data?['accessToken'] ?? data?['token']) as String?;
      if (userJson == null) {
        throw AppException('Backend did not return a user payload');
      }
      if (token != null && token.isNotEmpty) {
        await TokenStorage.instance.save(
          token: token,
          role: 'customer',
          expiresAt: DateTime.now().add(const Duration(days: 7)),
          firebaseUid: user.id,
        );
        SocketClient.instance.connect(token);
      }
      return UserModel.fromBackend(userJson);
    } on DioException catch (e) {
      final inc = _tryParseRegisterIncomplete(e);
      if (inc != null) throw inc;
      final detail = _messageFromRegister400Body(e.response?.data);
      throw AppException(
        detail ?? 'Failed to save profile',
        code: 'user_upsert',
        cause: e,
      );
    }
  }

  @override
  Future<UserModel> update(UserModel user) async {
    final digits =
        user.phone != null ? user.phone!.replaceAll(RegExp(r'\D'), '') : '';
    return updateBackendProfile({
      'firstName': user.firstName,
      'lastName': user.lastName,
      if (digits.isNotEmpty) 'phone': digits,
      if (user.photoUrl != null) 'profilePicture': user.photoUrl,
      if (user.dateOfBirth != null)
        'dateOfBirth': user.dateOfBirth!.toIso8601String().split('T').first,
      if (user.country != null ||
          user.address != null ||
          user.city != null ||
          user.state != null ||
          user.zipCode != null)
        'address': {
          if (user.country != null) 'country': user.country,
          if (user.address != null) 'street': user.address,
          if (user.city != null) 'city': user.city,
          if (user.state != null) 'state': user.state,
          if (user.zipCode != null) 'zipCode': user.zipCode,
        },
      if (user.driverLicenseNumber != null ||
          user.driverLicenseExpiry != null ||
          user.driverLicenseIssuingCountry != null)
        'driverLicense': {
          if (user.driverLicenseNumber != null)
            'number': user.driverLicenseNumber,
          if (user.driverLicenseExpiry != null)
            'expiryDate':
                user.driverLicenseExpiry!.toIso8601String().split('T').first,
          if (user.driverLicenseIssuingCountry != null)
            'issuingCountry': user.driverLicenseIssuingCountry,
        },
      if (user.cnic != null) 'cnic': user.cnic!.trim(),
    });
  }

  @override
  Future<UserModel?> getMe() async {
    try {
      final res = await _dio.get(ApiEndpoints.userMe);
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final user = (data?['user'] as Map?) ?? data;
      if (user == null) return null;
      return UserModel.fromBackend(user.cast<String, dynamic>());
    } on DioException catch (e) {
      if (e.response?.statusCode == 401 || e.response?.statusCode == 404) {
        return null;
      }
      AppLogger.w('getMe failed: ${e.message}', 'USER_REPO');
      return null;
    }
  }

  @override
  Future<UserModel> uploadProfilePicture(File file) async {
    try {
      final filename = file.path.split(RegExp(r'[\\/]')).last;
      final form = FormData.fromMap({
        'profilePicture': await MultipartFile.fromFile(
          file.path,
          filename: filename,
        ),
      });
      final res = await _dio.post(
        '/api/users/profile/picture',
        data: form,
      );
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final user = (data?['user'] as Map?) ?? data;
      if (user == null) {
        throw AppException('Backend did not return a user payload');
      }
      return UserModel.fromBackend(user.cast<String, dynamic>());
    } on DioException catch (e) {
      throw AppException(
        e.response?.data?['message']?.toString() ??
            'Failed to upload photo',
        code: 'photo_upload',
        cause: e,
      );
    }
  }

  @override
  Future<UserModel> updateBackendProfile(Map<String, dynamic> patch) async {
    try {
      final res = await _dio.put(ApiEndpoints.userProfile, data: patch);
      final data = (res.data is Map) ? (res.data['data'] as Map?) : null;
      final user = (data?['user'] as Map?) ?? data;
      if (user == null) {
        throw AppException('Backend did not return a user payload');
      }
      return UserModel.fromBackend(user.cast<String, dynamic>());
    } on DioException catch (e) {
      final detail = _messageFromRegister400Body(e.response?.data);
      throw AppException(
        detail ?? 'Failed to update profile',
        code: 'user_update',
        cause: e,
      );
    }
  }
}

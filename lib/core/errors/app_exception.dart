import 'dart:convert';

import 'package:dio/dio.dart';

/// Backend refused first-time registration until required renter fields are sent
/// (`POST /api/users/auth/register` → 400 `REGISTER_INCOMPLETE`).
class RegisterIncompleteException implements Exception {
  RegisterIncompleteException(this.missingProfileFields);

  final List<String> missingProfileFields;

  @override
  String toString() =>
      'RegisterIncompleteException(${missingProfileFields.join(', ')})';
}

/// Single exception type used across repositories/services so the UI handles
/// errors uniformly.
class AppException implements Exception {
  final String message;
  final String? code;
  final int? status;
  final Object? cause;

  const AppException(
    this.message, {
    this.code,
    this.status,
    this.cause,
  });

  factory AppException.network(String message) =>
      AppException(message, code: 'network');

  factory AppException.notFound(String message) =>
      AppException(message, code: 'not_found');

  factory AppException.unauthorized(String message) =>
      AppException(message, code: 'unauthorized');

  factory AppException.unknown(Object error) =>
      AppException(error.toString(), code: 'unknown', cause: error);

  /// Best-effort parse of `{ message }`, stringified JSON, or nested `error`.
  static String? tryParseErrorMessage(dynamic body) {
    if (body == null) return null;
    if (body is Map) {
      final msg = body['message'];
      if (msg != null && msg.toString().isNotEmpty) {
        return msg.toString();
      }
      final err = body['error'];
      if (err is String && err.isNotEmpty) return err;
      if (err is Map && err['message'] != null) {
        return err['message'].toString();
      }
      return null;
    }
    if (body is String) {
      final t = body.trim();
      if (t.isEmpty) return null;
      try {
        final decoded = jsonDecode(t);
        return tryParseErrorMessage(decoded);
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  /// Lifts a [DioException] into a uniform [AppException]. Tries to extract
  /// the backend's `{ success: false, message }` payload first, then falls
  /// back to a friendly summary based on the Dio error type.
  ///
  /// [overrideCode] replaces the inferred code (e.g. `booking_create`).
  factory AppException.fromDio(DioException e, {String? overrideCode}) {
    final status = e.response?.statusCode;
    final body = e.response?.data;
    final backendMessage = tryParseErrorMessage(body);
    late final String inferredCode;
    late final String message;
    switch (e.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.sendTimeout:
        inferredCode = 'timeout';
        message = backendMessage ??
            'Connection timed out. Check your internet.';
        break;
      case DioExceptionType.badCertificate:
        inferredCode = 'tls';
        message = backendMessage ?? 'TLS certificate error.';
        break;
      case DioExceptionType.connectionError:
        inferredCode = 'network';
        message = backendMessage ?? 'Cannot reach the server.';
        break;
      case DioExceptionType.cancel:
        inferredCode = 'cancel';
        message = backendMessage ?? 'Request cancelled.';
        break;
      case DioExceptionType.badResponse:
        if (status == 401) {
          inferredCode = 'unauthorized';
          message = backendMessage ?? 'You need to sign in again.';
        } else if (status == 404) {
          inferredCode = 'not_found';
          message = backendMessage ?? 'Not found.';
        } else if (status != null && status >= 500) {
          inferredCode = 'server';
          message = backendMessage ?? 'Server error. Please try again.';
        } else {
          inferredCode = 'http_$status';
          message = backendMessage ?? 'Request failed (HTTP $status).';
        }
        break;
      case DioExceptionType.unknown:
        inferredCode = 'unknown';
        message = backendMessage ?? (e.message ?? 'Unexpected error.');
        break;
    }
    return AppException(
      message,
      code: overrideCode ?? inferredCode,
      status: status,
      cause: e,
    );
  }

  @override
  String toString() => 'AppException($code, status:$status): $message';
}

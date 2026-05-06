import 'package:dio/dio.dart';

import '../config/runtime_config.dart';
import '../errors/app_exception.dart';
import '../utils/logger.dart';
import 'token_storage.dart';

/// Dio HTTP client used by every customer-scoped remote repository. Reads the
/// stored backend JWT from [TokenStorage] on each request and attaches it as
/// `Authorization: Bearer <token>`. On 401 the stored token is cleared so the
/// next auth attempt has a clean slate.
///
/// The base URL comes from [RuntimeConfig] so the user can swap it at runtime
/// from the in-app "Developer -> API Endpoint" screen.
class ApiClient {
  ApiClient._() {
    _dio = Dio(BaseOptions(
      baseUrl: RuntimeConfig.instance.apiBaseUrl,
      // Tight timeouts so a wrong host (e.g. emulator default on a real
      // device) fails fast instead of stalling every screen.
      connectTimeout: const Duration(seconds: 8),
      receiveTimeout: const Duration(seconds: 12),
      sendTimeout: const Duration(seconds: 12),
      headers: {'Content-Type': 'application/json'},
    ));

    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) {
        final token = TokenStorage.instance.token;
        if (token != null && token.isNotEmpty) {
          options.headers['Authorization'] = 'Bearer $token';
        }
        return handler.next(options);
      },
      onError: (e, handler) async {
        final body = e.response?.data;
        final detail = body != null ? ' body: $body' : '';
        final summary =
            AppException.tryParseErrorMessage(body) ?? e.message ?? '';
        final path = e.requestOptions.uri.path;
        final expectedCancelRule = e.response?.statusCode == 400 &&
            path.contains('/bookings/') &&
            path.contains('/cancel') &&
            summary.toLowerCase().contains('cannot cancel booking');
        final inspectionRejected = e.response?.statusCode == 422 &&
            path.contains('pre-inspection') &&
            body is Map &&
            body['error'] is Map &&
            body['error']['type']?.toString() == 'INSPECTION_IMAGES_REJECTED';
        if (expectedCancelRule || inspectionRejected) {
          AppLogger.d(
            inspectionRejected
                ? 'Inspection photos not accepted (expected): $path -> $summary'
                : 'Cancel not allowed (expected): ${e.requestOptions.method} $path -> $summary',
            'API',
          );
        } else {
          AppLogger.w(
            'API error ${e.response?.statusCode ?? '-'}: '
            '${e.requestOptions.method} ${e.requestOptions.uri} -> $summary$detail',
            'API',
          );
        }
        if (e.response?.statusCode == 401) {
          await TokenStorage.instance.clear();
        }
        return handler.next(e);
      },
    ));
  }

  static final ApiClient instance = ApiClient._();

  late final Dio _dio;

  Dio get dio => _dio;

  /// Re-points the Dio client at a new base URL after the user changes the
  /// API endpoint from the developer settings screen.
  void rebaseUrl(String newBaseUrl) {
    _dio.options.baseUrl = newBaseUrl;
  }
}

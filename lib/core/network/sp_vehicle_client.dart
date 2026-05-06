import 'dart:async';

import 'package:dio/dio.dart';

import '../config/env_config.dart';
import '../config/runtime_config.dart';
import '../errors/app_exception.dart';
import '../utils/logger.dart';

/// Special-purpose Dio client that authenticates against the backend as the
/// "marketplace" service provider so that the customer app can read vehicles
/// from `/api/service-providers/vehicles`. This is a bridge until the backend
/// exposes a public marketplace endpoint; see SECURITY NOTE in [EnvConfig]
/// (credentials still come from compile-time defines).
///
/// The first time [dio] is used we trigger a one-shot login that swaps the
/// embedded credentials for a JWT, and re-uses that token for every subsequent
/// request. On 401 the cached token is cleared and the next call re-logs in.
class SpVehicleClient {
  SpVehicleClient._() {
    _dio = Dio(BaseOptions(
      baseUrl: _baseUrl,
      connectTimeout: const Duration(seconds: 8),
      receiveTimeout: const Duration(seconds: 12),
      sendTimeout: const Duration(seconds: 12),
      headers: {'Content-Type': 'application/json'},
    ));

    _dio.interceptors.add(InterceptorsWrapper(
      onRequest: (options, handler) async {
        // Skip auth for the login call itself.
        if (options.path.contains('/api/service-providers/auth/login')) {
          return handler.next(options);
        }
        try {
          final token = await _ensureToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
        } catch (e) {
          AppLogger.w('SP login failed: $e', 'SP_VEH');
        }
        return handler.next(options);
      },
      onError: (e, handler) async {
        final body = e.response?.data;
        final summary =
            AppException.tryParseErrorMessage(body) ?? e.message ?? '';
        AppLogger.w(
          'SP_API ${e.response?.statusCode ?? '-'}: '
          '${e.requestOptions.method} ${e.requestOptions.uri} -> $summary',
          'SP_VEH',
        );
        if (e.response?.statusCode == 401) {
          _token = null;
          _loginFuture = null;
        }
        return handler.next(e);
      },
    ));
  }

  static final SpVehicleClient instance = SpVehicleClient._();

  late final Dio _dio;
  String? _token;
  Future<String?>? _loginFuture;

  Dio get dio => _dio;

  String get _baseUrl => RuntimeConfig.instance.apiBaseUrl;

  Future<String?> _ensureToken() {
    if (_token != null && _token!.isNotEmpty) return Future.value(_token);
    return _loginFuture ??= _login();
  }

  Future<String?> _login() async {
    final email = EnvConfig.marketplaceSpEmail;
    final password = EnvConfig.marketplaceSpPassword;
    if (email.isEmpty || password.isEmpty) return null;
    try {
      // Use a separate Dio so the interceptor doesn't recurse.
      final loginDio = Dio(BaseOptions(
        baseUrl: _baseUrl,
        connectTimeout: const Duration(seconds: 6),
        receiveTimeout: const Duration(seconds: 8),
      ));
      final res = await loginDio.post(
        '/api/service-providers/auth/login',
        data: {'email': email, 'password': password},
      );
      final body = res.data;
      String? token;
      if (body is Map) {
        final inner = body['data'];
        if (inner is Map) {
          token = inner['accessToken'] as String? ?? inner['token'] as String?;
        }
        token ??= body['accessToken'] as String? ?? body['token'] as String?;
      }
      _token = token;
      return token;
    } catch (e) {
      AppLogger.w('marketplace SP login error: $e', 'SP_VEH');
      _token = null;
      return null;
    } finally {
      _loginFuture = null;
    }
  }

  /// Re-points the SP client at a new base URL after the user changes the
  /// API endpoint at runtime. Drops the cached token so the next call
  /// re-authenticates against the new host.
  void rebaseUrl(String newBaseUrl) {
    _dio.options.baseUrl = newBaseUrl;
    _token = null;
    _loginFuture = null;
  }
}

import 'dart:async';

import 'package:dio/dio.dart';

import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_result.dart';
import '../../../core/utils/logger.dart';
import '../../../models/notification_model.dart';
import '../../notification_repository.dart';

class RemoteNotificationRepository implements NotificationRepository {
  final Dio _dio = ApiClient.instance.dio;

  @override
  Future<List<AppNotification>> getAll(String userId) async {
    try {
      final res = await _dio.get(ApiEndpoints.notifications);
      final list = ApiResult.list(res.data, 'notifications');
      return list
          .whereType<Map>()
          .map((m) => AppNotification.fromBackend(m.cast<String, dynamic>()))
          .toList();
    } on DioException catch (e) {
      AppLogger.w('getAll notifications failed: ${e.message}', 'NOTIF_REPO');
      throw AppException.fromDio(e);
    }
  }

  @override
  Stream<List<AppNotification>> watch(String userId) async* {
    try {
      yield await getAll(userId);
    } on AppException {
      // Surface the first error so the UI can render an error state instead
      // of an infinite spinner.
      rethrow;
    }
    // ignore: literal_only_boolean_expressions
    while (true) {
      await Future.delayed(const Duration(seconds: 20));
      try {
        yield await getAll(userId);
      } on AppException catch (e) {
        AppLogger.w('notifications poll failed: ${e.message}', 'NOTIF_REPO');
        // Don't rethrow on subsequent polls — the previous list stays on screen.
      } catch (e) {
        AppLogger.w('notifications poll failed: $e', 'NOTIF_REPO');
      }
    }
  }

  @override
  Future<void> markAsRead(String id) async {
    try {
      await _dio.patch(ApiEndpoints.notificationRead(id));
    } on DioException catch (e) {
      throw AppException.fromDio(e);
    }
  }

  @override
  Future<void> markAllAsRead(String userId) async {
    try {
      await _dio.post(ApiEndpoints.notificationsReadAll);
    } on DioException catch (e) {
      throw AppException.fromDio(e);
    }
  }

  @override
  Future<void> delete(String id) async {
    try {
      await _dio.delete(ApiEndpoints.notificationById(id));
    } on DioException catch (e) {
      throw AppException.fromDio(e);
    }
  }

  @override
  Future<void> push(AppNotification notification) async {
    // Notifications are created by the backend in remote mode; nothing to do.
  }
}

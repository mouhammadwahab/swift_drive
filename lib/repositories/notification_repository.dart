import '../models/notification_model.dart';

abstract class NotificationRepository {
  Future<List<AppNotification>> getAll(String userId);
  Stream<List<AppNotification>> watch(String userId);
  Future<void> markAsRead(String id);
  Future<void> markAllAsRead(String userId);
  Future<void> delete(String id);
  Future<void> push(AppNotification notification);
}

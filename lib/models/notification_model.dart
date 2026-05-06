enum AppNotificationType { booking, payment, system, chat, promo }

class AppNotification {
  final String id;
  final AppNotificationType type;
  final String title;
  final String message;
  final DateTime createdAt;
  final bool isRead;

  const AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.message,
    required this.createdAt,
    this.isRead = false,
  });

  AppNotification copyWith({bool? isRead}) => AppNotification(
        id: id,
        type: type,
        title: title,
        message: message,
        createdAt: createdAt,
        isRead: isRead ?? this.isRead,
      );

  factory AppNotification.fromMap(Map<String, dynamic> map) => AppNotification(
        id: map['id'] as String? ?? '',
        type: AppNotificationType.values.firstWhere(
          (t) => t.name == (map['type'] as String?),
          orElse: () => AppNotificationType.system,
        ),
        title: map['title'] as String? ?? '',
        message: map['message'] as String? ?? '',
        createdAt: DateTime.tryParse(map['createdAt'] as String? ?? '') ?? DateTime.now(),
        isRead: map['isRead'] as bool? ?? false,
      );

  static AppNotificationType _mapBackendType(String? raw) {
    final s = raw ?? '';
    if (s.contains('booking') ||
        s.contains('rental') ||
        s.contains('return') ||
        s.contains('pickup')) {
      return AppNotificationType.booking;
    }
    if (s.contains('payment') || s.contains('refund')) {
      return AppNotificationType.payment;
    }
    if (s.contains('message')) {
      return AppNotificationType.chat;
    }
    if (s.contains('promo') || s.contains('offer')) {
      return AppNotificationType.promo;
    }
    return AppNotificationType.system;
  }

  /// Parses Mongo-backed notification documents from `/api/users/notifications`.
  factory AppNotification.fromBackend(Map<String, dynamic> map) => AppNotification(
        id: map['_id']?.toString() ?? map['id']?.toString() ?? '',
        type: _mapBackendType(map['type'] as String?),
        title: map['title'] as String? ?? '',
        message: map['message'] as String? ?? '',
        createdAt: DateTime.tryParse(map['createdAt'] as String? ?? '') ??
            DateTime.now(),
        isRead: map['isRead'] as bool? ?? false,
      );
}

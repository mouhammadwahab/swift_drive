import '../core/utils/json_numbers.dart';

class ConversationModel {
  final String id;
  final String otherUserId;
  final String otherUserName;
  final String? otherUserAvatar;
  /// Dealer/customer primary phone when API populated `participants.user.phone`.
  final String? otherPartyPhone;
  final String lastMessage;
  final DateTime lastMessageAt;
  final int unreadCount;
  final bool isOnline;

  const ConversationModel({
    required this.id,
    required this.otherUserId,
    required this.otherUserName,
    required this.lastMessage,
    required this.lastMessageAt,
    this.otherUserAvatar,
    this.otherPartyPhone,
    this.unreadCount = 0,
    this.isOnline = false,
  });

  ConversationModel copyWith({
    String? lastMessage,
    DateTime? lastMessageAt,
    int? unreadCount,
    bool? isOnline,
    String? otherPartyPhone,
  }) =>
      ConversationModel(
        id: id,
        otherUserId: otherUserId,
        otherUserName: otherUserName,
        otherUserAvatar: otherUserAvatar,
        otherPartyPhone: otherPartyPhone ?? this.otherPartyPhone,
        lastMessage: lastMessage ?? this.lastMessage,
        lastMessageAt: lastMessageAt ?? this.lastMessageAt,
        unreadCount: unreadCount ?? this.unreadCount,
        isOnline: isOnline ?? this.isOnline,
      );

  factory ConversationModel.fromMap(Map<String, dynamic> map) => ConversationModel(
        id: map['id'] as String? ?? '',
        otherUserId: map['otherUserId'] as String? ?? '',
        otherUserName: map['otherUserName'] as String? ?? '',
        otherUserAvatar: map['otherUserAvatar'] as String?,
        otherPartyPhone: map['otherPartyPhone'] as String?,
        lastMessage: map['lastMessage'] as String? ?? '',
        lastMessageAt: DateTime.tryParse(map['lastMessageAt'] as String? ?? '') ?? DateTime.now(),
        unreadCount: (map['unreadCount'] as num?)?.toInt() ?? 0,
        isOnline: map['isOnline'] as bool? ?? false,
      );

  /// Collapses the backend `Conversation.js` participant list into the
  /// "other user" the chat list cares about. [currentUserId] is the
  /// Mongo `_id` of the logged-in customer (NOT the firebase UID).
  factory ConversationModel.fromBackend(
    Map<String, dynamic> map,
    String currentUserId,
  ) {
    final id = parseIdLoose(map['_id'] ?? map['id']) ?? '';
    final me = parseIdLoose(currentUserId) ?? currentUserId.trim();
    final participants = (map['participants'] as List?) ?? const [];
    Map<String, dynamic>? other;
    for (final p in participants) {
      if (p is Map) {
        final user = p['user'];
        final uid = user is Map
            ? parseIdLoose(user['_id'] ?? user['id'])
            : parseIdLoose(user);
        if (uid != null && uid.isNotEmpty && uid != me) {
          other = p.cast<String, dynamic>();
          break;
        }
      }
    }
    String otherId = '';
    String otherName = 'Conversation';
    String? avatar;
    String? otherPhone;
    if (other != null) {
      final u = other['user'];
      if (u is Map) {
        otherId = parseIdLoose(u['_id'] ?? u['id']) ?? '';
        final companyName = u['companyName'] as String?;
        final firstName = u['firstName'] as String?;
        final lastName = u['lastName'] as String?;
        otherName = (companyName != null && companyName.isNotEmpty)
            ? companyName
            : '${firstName ?? ''} ${lastName ?? ''}'.trim();
        if (otherName.isEmpty) {
          final owner = u['ownerName'];
          if (owner is Map) {
            final ofn = owner['firstName'] as String? ?? '';
            final oln = owner['lastName'] as String? ?? '';
            otherName = '$ofn $oln'.trim();
          }
        }
        if (otherName.isEmpty) otherName = u['email'] as String? ?? 'User';
        final profile = u['profile'];
        final profileLogo =
            profile is Map ? profile['logo'] as String? : null;
        avatar = (u['profilePicture'] as String?) ??
            (u['logoUrl'] as String?) ??
            profileLogo;
        final ph = u['phone'];
        if (ph is Map) {
          otherPhone = ph['primary'] as String?;
        } else if (ph is String) {
          otherPhone = ph;
        }
      } else if (u is String) {
        otherId = u;
      }
    }

    final last = map['lastMessage'];
    String lastText = '';
    DateTime lastAt = DateTime.now();
    if (last is Map) {
      lastAt = DateTime.tryParse(last['timestamp'] as String? ??
              last['createdAt'] as String? ??
              '') ??
          DateTime.now();
      final content = last['content'];
      if (content is Map) {
        lastText = content['text'] as String? ?? '[attachment]';
      } else if (content is String) {
        lastText = content;
      }
    } else if (last is String) {
      lastText = last;
    }

    int unread = 0;
    final meForUnread = parseIdLoose(currentUserId) ?? currentUserId.trim();
    final counts = (map['unreadCounts'] as List?) ?? const [];
    for (final c in counts) {
      if (c is! Map) continue;
      final user = c['user'];
      final uid = user is Map
          ? (parseIdLoose(user['_id'] ?? user['id']) ?? '')
          : (parseIdLoose(user) ?? '');
      if (uid.isNotEmpty && uid == meForUnread) {
        unread = (c['count'] as num?)?.toInt() ?? 0;
        break;
      }
    }

    return ConversationModel(
      id: id,
      otherUserId: otherId,
      otherUserName: otherName,
      otherUserAvatar: avatar,
      otherPartyPhone: otherPhone,
      lastMessage: lastText,
      lastMessageAt: lastAt,
      unreadCount: unread,
    );
  }
}

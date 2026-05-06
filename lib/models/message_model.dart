class MessageModel {
  final String id;
  final String conversationId;
  final String senderId;
  final String text;
  final DateTime sentAt;
  final bool isRead;

  /// `text` | `image` | `file` | etc. Mirrors the backend `content.type` field.
  final String type;

  /// Public URL for an attached image / file.
  final String? attachmentUrl;

  /// Optional smaller preview URL for image attachments.
  final String? thumbnailUrl;

  const MessageModel({
    required this.id,
    required this.conversationId,
    required this.senderId,
    required this.text,
    required this.sentAt,
    this.isRead = false,
    this.type = 'text',
    this.attachmentUrl,
    this.thumbnailUrl,
  });

  bool get hasAttachment =>
      attachmentUrl != null && attachmentUrl!.isNotEmpty;

  MessageModel copyWith({
    bool? isRead,
    String? type,
    String? attachmentUrl,
    String? thumbnailUrl,
  }) =>
      MessageModel(
        id: id,
        conversationId: conversationId,
        senderId: senderId,
        text: text,
        sentAt: sentAt,
        isRead: isRead ?? this.isRead,
        type: type ?? this.type,
        attachmentUrl: attachmentUrl ?? this.attachmentUrl,
        thumbnailUrl: thumbnailUrl ?? this.thumbnailUrl,
      );

  factory MessageModel.fromMap(Map<String, dynamic> map) => MessageModel(
        id: map['id'] as String? ?? '',
        conversationId: map['conversationId'] as String? ?? '',
        senderId: map['senderId'] as String? ?? '',
        text: map['text'] as String? ?? '',
        sentAt: DateTime.tryParse(map['sentAt'] as String? ?? '') ?? DateTime.now(),
        isRead: map['isRead'] as bool? ?? false,
        type: map['type'] as String? ?? 'text',
        attachmentUrl: map['attachmentUrl'] as String?,
        thumbnailUrl: map['thumbnailUrl'] as String?,
      );

  Map<String, dynamic> toMap() => {
        'id': id,
        'conversationId': conversationId,
        'senderId': senderId,
        'text': text,
        'sentAt': sentAt.toIso8601String(),
        'isRead': isRead,
        'type': type,
        if (attachmentUrl != null) 'attachmentUrl': attachmentUrl,
        if (thumbnailUrl != null) 'thumbnailUrl': thumbnailUrl,
      };

  /// Adapts the backend `Message.js` shape. `currentUserId` is used to
  /// determine `isRead` from the `readBy[]` list when present.
  factory MessageModel.fromBackend(
    Map<String, dynamic> map, {
    String? currentUserId,
  }) {
    final id = (map['_id'] as String?) ?? (map['id'] as String?) ?? '';
    final convId = ((map['conversation'] is Map)
            ? (map['conversation'] as Map)['_id']
            : map['conversation']) as String? ??
        '';
    final sender = map['sender'];
    String senderId = '';
    if (sender is Map) {
      final user = sender['user'];
      if (user is Map) {
        senderId = user['_id'] as String? ?? '';
      } else if (user is String) {
        senderId = user;
      }
    } else if (sender is String) {
      senderId = sender;
    }
    final content = map['content'];
    String text = '';
    String type =
        (map['type'] as String?) ??
            (content is Map ? content['type'] as String? : null) ??
            'text';
    String? attachmentUrl;
    String? thumbnailUrl;
    if (content is Map) {
      text = content['text'] as String? ?? '';
      attachmentUrl = content['mediaUrl'] as String?;
      thumbnailUrl = content['thumbnailUrl'] as String?;
      final legacyMedia = content['media'];
      if (attachmentUrl == null && legacyMedia is Map) {
        attachmentUrl = legacyMedia['url'] as String?;
      }
      if (thumbnailUrl == null && legacyMedia is Map) {
        thumbnailUrl = legacyMedia['thumbnail'] as String?;
      }
    } else if (content is String) {
      text = content;
    }
    final readBy = (map['readBy'] as List?) ?? const [];
    bool isRead = false;
    if (currentUserId != null) {
      isRead = readBy.any((r) {
        if (r is Map) {
          final user = r['user'];
          final uid = user is Map ? user['_id'] as String? : user as String?;
          return uid == currentUserId;
        }
        return false;
      });
    } else if ((map['status'] as String?) == 'read') {
      isRead = true;
    }
    return MessageModel(
      id: id,
      conversationId: convId,
      senderId: senderId,
      text: text,
      sentAt: DateTime.tryParse(map['createdAt'] as String? ??
              map['timestamp'] as String? ??
              '') ??
          DateTime.now(),
      isRead: isRead,
      type: type,
      attachmentUrl: attachmentUrl,
      thumbnailUrl: thumbnailUrl,
    );
  }
}

import 'dart:async';

import 'package:dio/dio.dart';

import '../../../core/config/env_config.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_endpoints.dart';
import '../../../core/network/api_result.dart';
import '../../../core/network/socket_client.dart';
import '../../../core/network/token_storage.dart';
import '../../../core/utils/logger.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../models/conversation_model.dart';
import '../../../models/message_model.dart';
import '../../chat_repository.dart';

class RemoteChatRepository implements ChatRepository {
  RemoteChatRepository() {
    SocketClient.instance.newMessage.listen(_onNewMessage);
    SocketClient.instance.messageSent.listen(_onMessageSent);
    SocketClient.instance.newMessageNotification.listen(_onNewMessageNotification);
    SocketClient.instance.serverError.listen(_onServerSocketError);
  }

  final Dio _dio = ApiClient.instance.dio;

  final Map<String, StreamController<List<MessageModel>>> _msgCtrls = {};
  final Map<String, List<MessageModel>> _msgCache = {};

  /// Conversation list streams keyed by **Firebase UID** (stable for the UI
  /// across profile hydration). [ConversationModel.fromBackend] still uses
  /// the Mongo id from [_myBackendId].
  final Map<String, StreamController<List<ConversationModel>>> _convCtrls = {};
  final Map<String, List<ConversationModel>> _convCache = {};

  /// Mongo `_id` of the logged-in customer (from profile).
  String? _myBackendId;

  /// Last Firebase uid used with [getConversations] / [watchConversations].
  String? _activeFirebaseUid;

  String? get _mongoMe =>
      (_myBackendId != null && _myBackendId!.trim().isNotEmpty)
          ? _myBackendId!.trim()
          : null;

  void _disposeAllStreamsAndCaches() {
    for (final c in _msgCtrls.values) {
      unawaited(c.close());
    }
    _msgCtrls.clear();
    _msgCache.clear();
    for (final c in _convCtrls.values) {
      unawaited(c.close());
    }
    _convCtrls.clear();
    _convCache.clear();
    _activeFirebaseUid = null;
    SocketClient.instance.disconnect();
  }

  bool _hasAnyChatCaches() =>
      _msgCtrls.isNotEmpty ||
      _convCtrls.isNotEmpty ||
      _msgCache.isNotEmpty ||
      _convCache.isNotEmpty;

  @override
  void setBackendId(String? id) {
    final prev = _myBackendId;
    if (prev == id) {
      if (id != null) return;
      if (!_hasAnyChatCaches()) return;
    }

    final switchingMongoAccount =
        prev != null && id != null && prev.trim() != id.trim();
    final loggingOut = id == null;

    if (switchingMongoAccount || loggingOut) {
      _disposeAllStreamsAndCaches();
    }

    _myBackendId = id;

    if (id == null) {
      return;
    }

    if (TokenStorage.instance.hasToken) {
      _ensureSocket();
      if (_convCtrls.isNotEmpty) {
        for (final uid in _convCtrls.keys.toList()) {
          unawaited(getConversations(uid));
        }
      }
    }
  }

  @override
  void notifyBackendIdReady(String firebaseUid) {
    if (firebaseUid.isEmpty) return;
    if (_mongoMe == null || !TokenStorage.instance.hasToken) return;
    unawaited(getConversations(firebaseUid));
  }

  void _onServerSocketError(Map<String, dynamic> data) {
    final msg = data['message'] as String? ?? 'Chat connection issue';
    AppLogger.w(msg, 'CHAT_REPO');
    AppSnackBar.warning(msg, title: 'Messages');
  }

  // ---------------------------------------------------------------------
  // Conversations
  // ---------------------------------------------------------------------

  @override
  Future<List<ConversationModel>> getConversations(String userId) async {
    final cacheKey = userId;
    _activeFirebaseUid = userId;
    final me = _mongoMe;
    if (!TokenStorage.instance.hasToken) {
      return _convCache[cacheKey] ?? const [];
    }
    if (me == null) {
      AppLogger.d('getConversations: waiting for backend user id', 'CHAT_REPO');
      return _convCache[cacheKey] ?? const [];
    }
    try {
      _ensureSocket();
      final res = await _dio.get(ApiEndpoints.conversations);
      final list = ApiResult.list(res.data, 'conversations');
      final convs = list
          .whereType<Map>()
          .map((m) =>
              ConversationModel.fromBackend(m.cast<String, dynamic>(), me))
          .toList()
        ..sort((a, b) => b.lastMessageAt.compareTo(a.lastMessageAt));
      _convCache[cacheKey] = convs;
      _convCtrls[cacheKey]?.add(List.unmodifiable(convs));
      return convs;
    } on DioException catch (e) {
      AppLogger.w('getConversations failed: ${e.message}', 'CHAT_REPO');
      _convCtrls[cacheKey]?.addError(AppException.fromDio(e));
      return _convCache[cacheKey] ?? const [];
    }
  }

  @override
  Future<ConversationModel?> getConversationPeer(
    String firebaseUid,
    String conversationId,
  ) async {
    final me = _mongoMe;
    if (!TokenStorage.instance.hasToken) return null;
    if (me == null) return null;
    final cid = conversationId.trim();
    if (cid.isEmpty) return null;
    _activeFirebaseUid = firebaseUid;
    try {
      final res = await _dio.get(ApiEndpoints.conversationById(cid));
      final convJson = ApiResult.mapAt(res.data, 'conversation');
      if (convJson == null) return null;
      return ConversationModel.fromBackend(convJson, me);
    } on DioException catch (e) {
      AppLogger.w('getConversationPeer failed: ${e.message}', 'CHAT_REPO');
      return null;
    }
  }

  @override
  Stream<List<ConversationModel>> watchConversations(String userId) {
    final cacheKey = userId;
    final ctrl = _convCtrls.putIfAbsent(
      cacheKey,
      () => StreamController<List<ConversationModel>>.broadcast(
        onListen: () => getConversations(userId),
      ),
    );
    final cached = _convCache[cacheKey];
    if (cached != null) {
      Future.microtask(() => ctrl.add(List.unmodifiable(cached)));
    }
    return ctrl.stream;
  }

  @override
  Future<ConversationModel> getOrCreateConversation({
    required String userId,
    required String otherUserId,
    required String otherUserName,
    String? otherUserAvatar,
    String otherUserModel = 'ServiceProvider',
    String? relatedVehicleId,
  }) {
    return _createConversation(
      participantId: otherUserId,
      participantModel: otherUserModel,
      firebaseUid: userId,
      fallbackName: otherUserName,
      fallbackAvatar: otherUserAvatar,
      relatedVehicleId: relatedVehicleId,
    );
  }

  @override
  Future<ConversationModel> getOrCreateConversationWithSupport(
      String userId) async {
    final supportId = EnvConfig.supportProviderId;
    if (supportId.isEmpty) {
      throw AppException(
        'Support is not configured. Set SUPPORT_PROVIDER_ID via --dart-define.',
        code: 'support_unconfigured',
      );
    }
    return _createConversation(
      participantId: supportId,
      participantModel: 'ServiceProvider',
      firebaseUid: userId,
      fallbackName: 'Swift Drive Support',
    );
  }

  Future<ConversationModel> _createConversation({
    required String participantId,
    required String participantModel,
    required String firebaseUid,
    String fallbackName = 'Conversation',
    String? fallbackAvatar,
    String? relatedVehicleId,
  }) async {
    final me = _mongoMe;
    if (me == null) {
      throw const AppException(
        'Your account is still syncing. Open Messages again in a moment.',
        code: 'chat_no_backend_id',
      );
    }
    try {
      final res = await _dio.post(ApiEndpoints.conversations, data: {
        'participantId': participantId,
        'participantModel': participantModel,
        if (relatedVehicleId != null) 'relatedVehicle': relatedVehicleId,
      });
      final convJson = ApiResult.mapAt(res.data, 'conversation');
      if (convJson == null) {
        throw const AppException('Backend did not return a conversation',
            code: 'chat_create');
      }
      final conv = ConversationModel.fromBackend(convJson, me);
      await getConversations(firebaseUid);
      return conv;
    } on DioException catch (e) {
      throw AppException.fromDio(e);
    }
  }

  @override
  Future<void> markAsRead(String conversationId, String userId) async {
    final cacheKey = userId;
    try {
      await _dio.put(ApiEndpoints.conversationMarkRead(conversationId));
      final cached = _convCache[cacheKey];
      if (cached != null) {
        final updated = cached
            .map((c) => c.id == conversationId ? c.copyWith(unreadCount: 0) : c)
            .toList();
        _convCache[cacheKey] = updated;
        _convCtrls[cacheKey]?.add(List.unmodifiable(updated));
      }
    } on DioException catch (e) {
      AppLogger.w('markAsRead failed: ${e.message}', 'CHAT_REPO');
    }
  }

  @override
  Future<void> deleteConversation(String conversationId) async {
    for (final entry in _convCache.entries.toList()) {
      final updated =
          entry.value.where((c) => c.id != conversationId).toList();
      _convCache[entry.key] = updated;
      _convCtrls[entry.key]?.add(List.unmodifiable(updated));
    }
    _msgCache.remove(conversationId);
    final ctrl = _msgCtrls.remove(conversationId);
    await ctrl?.close();
  }

  // ---------------------------------------------------------------------
  // Messages
  // ---------------------------------------------------------------------

  @override
  Stream<List<MessageModel>> watchMessages(String conversationId) {
    final ctrl = _msgCtrls.putIfAbsent(
      conversationId,
      () => StreamController<List<MessageModel>>.broadcast(
        onListen: () {
          _ensureSocket();
          unawaited(_joinConversationWhenReady(conversationId));
          _loadHistory(conversationId);
        },
        onCancel: () {
          if (!(_msgCtrls[conversationId]?.hasListener ?? false)) {
            SocketClient.instance.leaveConversation(conversationId);
          }
        },
      ),
    );
    final cached = _msgCache[conversationId];
    if (cached != null) {
      Future.microtask(() => ctrl.add(List.unmodifiable(cached)));
    }
    return ctrl.stream;
  }

  /// Join room after socket auth completes (avoids "Not authorized" during reconnect).
  Future<void> _joinConversationWhenReady(String conversationId) async {
    final cid = conversationId.trim();
    if (cid.isEmpty) return;
    for (var i = 0; i < 30; i++) {
      if (SocketClient.instance.isConnected) {
        SocketClient.instance.joinConversation(cid);
        return;
      }
      await Future<void>.delayed(const Duration(milliseconds: 100));
    }
    SocketClient.instance.joinConversation(cid);
  }

  Future<void> _loadHistory(String conversationId) async {
    try {
      final res = await _dio.get(
        ApiEndpoints.conversationMessages(conversationId),
        queryParameters: {'limit': 100},
      );
      final list = ApiResult.list(res.data, 'messages');
      final messages = list
          .whereType<Map>()
          .map((m) => MessageModel.fromBackend(
                m.cast<String, dynamic>(),
                currentUserId: _mongoMe,
              ))
          .toList()
        ..sort((a, b) => a.sentAt.compareTo(b.sentAt));
      _msgCache[conversationId] = messages;
      _msgCtrls[conversationId]?.add(List.unmodifiable(messages));
    } on DioException catch (e) {
      AppLogger.w('messages history failed: ${e.message}', 'CHAT_REPO');
      _msgCtrls[conversationId]?.addError(AppException.fromDio(e));
    }
  }

  @override
  Future<MessageModel> sendMessage({
    required String conversationId,
    required String senderId,
    required String text,
  }) async {
    final mongo = _mongoMe;
    if (mongo == null) {
      throw const AppException(
        'Account still syncing. Try again in a moment.',
        code: 'chat_no_backend_id',
      );
    }
    _ensureSocket();
    final optimistic = MessageModel(
      id: 'local-${DateTime.now().millisecondsSinceEpoch}',
      conversationId: conversationId,
      senderId: mongo,
      text: text,
      sentAt: DateTime.now(),
    );
    _appendMessage(conversationId, optimistic);
    SocketClient.instance.sendMessage(
      conversationId: conversationId,
      content: text,
      type: 'text',
    );
    return optimistic;
  }

  @override
  Future<MessageModel> sendAttachment({
    required String conversationId,
    required String senderId,
    required String filePath,
    String type = 'image',
    String? caption,
  }) async {
    final mongo = _mongoMe;
    if (mongo == null) {
      throw const AppException(
        'Account still syncing. Try again in a moment.',
        code: 'chat_no_backend_id',
      );
    }
    _ensureSocket();
    try {
      final form = FormData.fromMap({
        'file': await MultipartFile.fromFile(filePath),
      });
      final res = await _dio.post(ApiEndpoints.chatUpload, data: form);
      final media = ApiResult.data(res.data) ?? const <String, dynamic>{};

      final url = (media['url'] as String?) ?? '';
      if (url.isEmpty) {
        throw const AppException('Media upload returned no URL',
            code: 'chat_upload');
      }

      final attachment = <String, dynamic>{
        'url': url,
        if (media['type'] != null) 'type': media['type'],
        if (media['fileName'] != null) 'fileName': media['fileName'],
        if (media['size'] != null) 'size': media['size'],
        if (media['thumbnail'] != null) 'thumbnail': media['thumbnail'],
      };

      final optimistic = MessageModel(
        id: 'local-${DateTime.now().millisecondsSinceEpoch}',
        conversationId: conversationId,
        senderId: mongo,
        text: caption ?? '',
        sentAt: DateTime.now(),
        type: type,
        attachmentUrl: url,
      );
      _appendMessage(conversationId, optimistic);

      SocketClient.instance.sendMessage(
        conversationId: conversationId,
        content: attachment,
        type: type,
      );
      return optimistic;
    } on DioException catch (e) {
      throw AppException.fromDio(e);
    }
  }

  void _onNewMessage(Map<String, dynamic> data) {
    final raw = (data['message'] as Map?) ?? data;
    final message = MessageModel.fromBackend(
      raw.cast<String, dynamic>(),
      currentUserId: _mongoMe,
    );
    if (_mongoMe != null && message.senderId == _mongoMe) {
      _replaceOptimistic(message);
    } else {
      _appendMessage(message.conversationId, message);
    }
    final uid = _activeFirebaseUid;
    if (uid != null) getConversations(uid);
  }

  void _onNewMessageNotification(Map<String, dynamic> data) {
    final raw = data['message'];
    if (raw is! Map) return;
    final message = MessageModel.fromBackend(
      raw.cast<String, dynamic>(),
      currentUserId: _mongoMe,
    );
    _appendMessage(message.conversationId, message);
    final uid = _activeFirebaseUid;
    if (uid != null) {
      unawaited(getConversations(uid));
    }
  }

  void _onMessageSent(Map<String, dynamic> data) {
    final raw = (data['message'] as Map?) ?? data;
    final message = MessageModel.fromBackend(
      raw.cast<String, dynamic>(),
      currentUserId: _mongoMe,
    );
    _replaceOptimistic(message);
  }

  void _appendMessage(String conversationId, MessageModel message) {
    final list = List<MessageModel>.from(_msgCache[conversationId] ?? const []);
    if (list.any((m) => m.id == message.id)) return;
    list.add(message);
    list.sort((a, b) => a.sentAt.compareTo(b.sentAt));
    _msgCache[conversationId] = list;
    _msgCtrls[conversationId]?.add(List.unmodifiable(list));
  }

  void _replaceOptimistic(MessageModel server) {
    final list = List<MessageModel>.from(_msgCache[server.conversationId] ?? const []);
    int idx = list.indexWhere(
      (m) => m.id.startsWith('local-') &&
          m.text == server.text &&
          m.senderId == server.senderId,
    );
    if (idx < 0 && server.attachmentUrl != null && server.attachmentUrl!.isNotEmpty) {
      idx = list.indexWhere(
        (m) =>
            m.id.startsWith('local-') &&
            m.senderId == server.senderId &&
            m.attachmentUrl == server.attachmentUrl,
      );
    }
    if (idx >= 0) {
      list[idx] = server;
    } else if (!list.any((m) => m.id == server.id)) {
      list.add(server);
    }
    list.sort((a, b) => a.sentAt.compareTo(b.sentAt));
    _msgCache[server.conversationId] = list;
    _msgCtrls[server.conversationId]?.add(List.unmodifiable(list));
  }

  void _ensureSocket() {
    final token = TokenStorage.instance.token;
    if (token == null || token.isEmpty) return;
    if (SocketClient.instance.isActiveWithToken(token)) return;
    SocketClient.instance.connect(token);
  }
}

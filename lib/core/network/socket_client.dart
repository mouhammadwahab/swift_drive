import 'dart:async';
import 'dart:convert';

import 'package:socket_io_client/socket_io_client.dart' as io;

import '../config/runtime_config.dart';
import '../utils/logger.dart';
import 'token_storage.dart';

/// Wraps `socket_io_client` with a single connection lifecycle and broadcast
/// streams for the chat events emitted by `swiftdrivebackend/backend/src/config/socket.js`.
class SocketClient {
  SocketClient._();
  static final SocketClient instance = SocketClient._();

  io.Socket? _socket;
  String? _currentToken;
  /// Last JWT identity from [connect] (see [_decodeJwtIdentityKey]); cleared when [disconnect](dropJoinedRooms: true).
  String? _lastJwtIdentityKey;
  final Set<String> _joinedConversationRooms = {};

  final StreamController<Map<String, dynamic>> _newMessage =
      StreamController.broadcast();
  final StreamController<Map<String, dynamic>> _userTyping =
      StreamController.broadcast();
  final StreamController<Map<String, dynamic>> _userStopTyping =
      StreamController.broadcast();
  final StreamController<Map<String, dynamic>> _messagesRead =
      StreamController.broadcast();
  final StreamController<Map<String, dynamic>> _messageSent =
      StreamController.broadcast();
  final StreamController<Map<String, dynamic>> _newMessageNotification =
      StreamController.broadcast();
  final StreamController<Map<String, dynamic>> _serverError =
      StreamController.broadcast();
  final StreamController<bool> _connectionState = StreamController.broadcast();

  Stream<Map<String, dynamic>> get newMessage => _newMessage.stream;
  Stream<Map<String, dynamic>> get userTyping => _userTyping.stream;
  Stream<Map<String, dynamic>> get userStopTyping => _userStopTyping.stream;
  Stream<Map<String, dynamic>> get messagesRead => _messagesRead.stream;
  Stream<Map<String, dynamic>> get messageSent => _messageSent.stream;
  Stream<Map<String, dynamic>> get newMessageNotification =>
      _newMessageNotification.stream;
  /// Server-side `socket.emit('error', …)` payloads (e.g. not a participant).
  Stream<Map<String, dynamic>> get serverError => _serverError.stream;
  Stream<bool> get connectionState => _connectionState.stream;

  bool get isConnected => _socket?.connected ?? false;

  /// True when the live socket was opened with exactly [token] (same string).
  /// Used to reconnect after account switch if storage JWT no longer matches.
  bool isActiveWithToken(String token) =>
      token.isNotEmpty &&
      isConnected &&
      _currentToken == token;

  /// Connects (or reconnects) the socket using the supplied JWT. If the same
  /// token is already connected this is a no-op.
  void connect(String token) {
    if (token.isEmpty) return;
    if (_socket != null && _socket!.connected && _currentToken == token) {
      return;
    }
    final newKey = _decodeJwtIdentityKey(token);
    final previousKey =
        _lastJwtIdentityKey ?? _decodeJwtIdentityKey(_currentToken ?? '');
    final bool dropJoinedRooms = newKey != null &&
        ((previousKey != null && newKey != previousKey) ||
            (previousKey == null && _joinedConversationRooms.isNotEmpty));
    disconnect(dropJoinedRooms: dropJoinedRooms);
    _currentToken = token;
    final socket = io.io(
      RuntimeConfig.instance.socketUrl,
      io.OptionBuilder()
          .setTransports(['websocket'])
          .disableAutoConnect()
          .setAuth({'token': token})
          .setExtraHeaders({'Authorization': 'Bearer $token'})
          .enableReconnection()
          .setReconnectionAttempts(8)
          .setReconnectionDelay(1500)
          .build(),
    );

    socket.onConnect((_) {
      AppLogger.d('Socket connected', 'SOCKET');
      _connectionState.add(true);
      final snapshot = List<String>.from(_joinedConversationRooms);
      for (final cid in snapshot) {
        socket.emit('join_conversation', cid);
      }
    });
    socket.onDisconnect((_) {
      AppLogger.d('Socket disconnected', 'SOCKET');
      _connectionState.add(false);
    });
    socket.onConnectError((e) {
      AppLogger.w('Socket connect error: $e', 'SOCKET');
      if (_isFatalAuthSocketError(e)) {
        unawaited(_invalidateSessionAfterSocketAuthFailure());
      }
    });
    socket.onError((e) {
      AppLogger.w('Socket error: $e', 'SOCKET');
      if (_isFatalAuthSocketError(e)) {
        unawaited(_invalidateSessionAfterSocketAuthFailure());
      }
    });

    socket.on('new_message', (data) => _emit(_newMessage, data));
    socket.on('message_sent', (data) => _emit(_messageSent, data));
    socket.on('new_message_notification',
        (data) => _emit(_newMessageNotification, data));
    socket.on('error', (data) {
      if (data is Map) {
        _emit(_serverError, data);
      } else {
        _serverError.add({'message': data?.toString() ?? 'Unknown error'});
      }
    });
    socket.on('user_typing', (data) => _emit(_userTyping, data));
    socket.on('user_stop_typing', (data) => _emit(_userStopTyping, data));
    socket.on('messages_read', (data) => _emit(_messagesRead, data));

    socket.connect();
    _socket = socket;
    if (newKey != null) {
      _lastJwtIdentityKey = newKey;
    }
  }

  /// When [dropJoinedRooms] is true (logout), forget thread rooms so the next login
  /// starts clean. Caller passes false when recycling the socket for the same login.
  void disconnect({bool dropJoinedRooms = true}) {
    final s = _socket;
    if (s != null) {
      try {
        s.dispose();
      } catch (_) {/* ignore */}
      _socket = null;
      _currentToken = null;
    }
    _connectionState.add(false);
    if (dropJoinedRooms) {
      _joinedConversationRooms.clear();
      _lastJwtIdentityKey = null;
    }
  }

  /// Server [`socket.js`] expects the conversation id as the first argument
  /// (string), not a map.
  void joinConversation(String conversationId) {
    final cid = conversationId.trim();
    if (cid.isEmpty) return;
    _joinedConversationRooms.add(cid);
    _socket?.emit('join_conversation', cid);
  }

  void leaveConversation(String conversationId) {
    final cid = conversationId.trim();
    if (cid.isEmpty) return;
    _joinedConversationRooms.remove(cid);
    _socket?.emit('leave_conversation', cid);
  }

  /// For `text`, [content] is the message string. For `image` / `file`,
  /// pass the media map (`url`, optional `type`, `fileName`, etc.) as expected
  /// by the backend `send_message` handler.
  void sendMessage({
    required String conversationId,
    required dynamic content,
    String type = 'text',
  }) {
    _socket?.emit('send_message', {
      'conversationId': conversationId,
      'content': content,
      'type': type,
    });
  }

  void typing(String conversationId) {
    _socket?.emit('typing', conversationId);
  }

  void stopTyping(String conversationId) {
    _socket?.emit('stop_typing', conversationId);
  }

  void _emit(StreamController<Map<String, dynamic>> ctrl, dynamic data) {
    if (data is Map) {
      ctrl.add(data.cast<String, dynamic>());
    }
  }
}

/// Returns a stable identity key from JWT payload (no signature verification).
/// Prefer `id`+`firebaseUid` for customers; `id`+`role` for providers.
String? _decodeJwtIdentityKey(String jwt) {
  try {
    final parts = jwt.split('.');
    if (parts.length < 2) return null;
    var payload = parts[1];
    final mod = payload.length % 4;
    if (mod > 0) {
      payload = payload.padRight(payload.length + (4 - mod), '=');
    }
    final jsonStr = utf8.decode(base64Url.decode(payload));
    final Object? decoded = json.decode(jsonStr);
    if (decoded is! Map) return null;
    final id = decoded['id'];
    if (id == null) return null;
    final role = decoded['role']?.toString() ?? '';
    final fb = decoded['firebaseUid']?.toString();
    if (fb != null && fb.isNotEmpty) {
      return '$role:${id.toString()}:$fb';
    }
    return '$role:${id.toString()}';
  } catch (_) {
    return null;
  }
}

bool _isFatalAuthSocketError(Object? e) {
  final s = e?.toString().toLowerCase() ?? '';
  return s.contains('user not found') ||
      s.contains('customer profile missing') ||
      s.contains('service provider profile missing') ||
      s.contains('unsupported role') ||
      s.contains('invalid token') ||
      s.contains('authentication required');
}

Future<void> _invalidateSessionAfterSocketAuthFailure() async {
  await TokenStorage.instance.clear();
  SocketClient.instance.disconnect(dropJoinedRooms: true);
}

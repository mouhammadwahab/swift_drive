import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../config/routes/app_routes.dart';
import '../../config/theme/app_colors.dart';
import '../../controllers/auth_controller.dart';
import '../../repositories/chat_repository.dart';

/// Foreground / tap / cold-start handling for chat pushes (`data.type == chat`).
class FcmChatSetup {
  FcmChatSetup._();
  static final FcmChatSetup instance = FcmChatSetup._();

  StreamSubscription<RemoteMessage>? _onMessageSub;
  StreamSubscription<RemoteMessage>? _openedSub;

  Future<void> configure() async {
    await FirebaseMessaging.instance.requestPermission(
      alert: true,
      badge: true,
      sound: true,
    );

    await _handleInitialMessage();

    _onMessageSub?.cancel();
    _onMessageSub = FirebaseMessaging.onMessage.listen(_onForeground);

    _openedSub?.cancel();
    _openedSub =
        FirebaseMessaging.onMessageOpenedApp.listen(_navigateFromMessage);
  }

  Future<void> _handleInitialMessage() async {
    final msg = await FirebaseMessaging.instance.getInitialMessage();
    if (msg != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _navigateFromMessage(msg);
      });
    }
  }

  bool _isViewingSameChat(String conversationId) {
    if (Get.currentRoute != AppRoutes.chatConversation) return false;
    final args = Get.arguments;
    return args is Map && args['conversationId'] == conversationId;
  }

  void _refreshConversationsIfPossible() {
    if (!Get.isRegistered<AuthController>() || !Get.isRegistered<ChatRepository>()) {
      return;
    }
    final auth = Get.find<AuthController>();
    if (auth.needsCompleteProfile) return;
    final uid = auth.firebaseUser.value?.uid;
    if (uid == null || uid.isEmpty) return;
    unawaited(Get.find<ChatRepository>().getConversations(uid));
  }

  void _onForeground(RemoteMessage message) {
    if (!Get.isRegistered<AuthController>()) return;
    final auth = Get.find<AuthController>();
    if (auth.firebaseUser.value == null || auth.needsCompleteProfile) {
      return;
    }
    final data = message.data;
    if (data['type'] != 'chat') return;
    final cid = data['conversationId'];
    if (cid == null || cid.isEmpty) return;

    _refreshConversationsIfPossible();

    if (_isViewingSameChat(cid)) return;

    final title = message.notification?.title ?? 'New message';
    final body = message.notification?.body ?? 'Open to read.';
    final senderName = data['senderName'];
    final nameForRoute =
        (senderName != null && senderName.isNotEmpty) ? senderName : title;

    Get.closeAllSnackbars();
    Get.snackbar(
      title,
      body,
      snackPosition: SnackPosition.BOTTOM,
      backgroundColor: AppColors.primary,
      colorText: Get.theme.colorScheme.onPrimary,
      icon: Icon(Icons.chat_bubble_outline, color: Get.theme.colorScheme.onPrimary),
      shouldIconPulse: false,
      borderRadius: 14,
      margin: const EdgeInsets.fromLTRB(16, 0, 16, 24),
      duration: const Duration(seconds: 5),
      mainButton: TextButton(
        onPressed: () {
          Get.closeAllSnackbars();
          Get.toNamed(
            AppRoutes.chatConversation,
            arguments: {
              'conversationId': cid,
              'name': nameForRoute,
            },
          );
        },
        child: Text('Open', style: TextStyle(color: Get.theme.colorScheme.onPrimary)),
      ),
    );
  }

  void _navigateFromMessage(RemoteMessage message) {
    final data = message.data;
    if (data['type'] != 'chat') return;
    final cid = data['conversationId'];
    if (cid == null || cid.isEmpty) return;

    if (!Get.isRegistered<AuthController>()) return;
    final auth = Get.find<AuthController>();
    if (auth.firebaseUser.value == null || auth.needsCompleteProfile) {
      return;
    }

    final senderName = data['senderName'];
    final title = message.notification?.title ?? 'Chat';
    final nameForRoute =
        (senderName != null && senderName.isNotEmpty) ? senderName : title;

    if (_isViewingSameChat(cid)) {
      _refreshConversationsIfPossible();
      return;
    }

    Get.toNamed(
      AppRoutes.chatConversation,
      arguments: {
        'conversationId': cid,
        'name': nameForRoute,
      },
    );
  }
}

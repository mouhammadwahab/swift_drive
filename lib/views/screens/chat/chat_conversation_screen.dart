import 'dart:async';

import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/theme/app_colors.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/widgets/contact_phone_sheet.dart';
import '../../../controllers/auth_controller.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/network/socket_client.dart';
import '../../../core/network/token_storage.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../models/message_model.dart';
import '../../../repositories/chat_repository.dart';
import '../../widgets/chat/chat_bubble.dart';

class ChatConversationScreen extends StatefulWidget {
  final String conversationId;
  final String name;
  final String? initialMessage;
  final String? contactPhone;

  const ChatConversationScreen({
    super.key,
    required this.conversationId,
    required this.name,
    this.initialMessage,
    this.contactPhone,
  });

  @override
  State<ChatConversationScreen> createState() => _ChatConversationScreenState();
}

class _ChatConversationScreenState extends State<ChatConversationScreen> {
  final ChatRepository _repo = Get.find<ChatRepository>();
  final TextEditingController _input = TextEditingController();
  final ScrollController _scroll = ScrollController();
  bool _typing = false;
  Timer? _typingTimer;

  late String _displayName;
  String? _resolvedPhone;

  @override
  void initState() {
    super.initState();
    _displayName = widget.name;
    _resolvedPhone = widget.contactPhone;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final auth = Get.find<AuthController>();
      if (auth.needsCompleteProfile) {
        Get.back<void>();
        AppSnackBar.warning('Complete your profile to use messages.');
        return;
      }
      unawaited(_hydratePeerFromApi());
    });
    if (widget.initialMessage != null && widget.initialMessage!.isNotEmpty) {
      _input.text = widget.initialMessage!;
    }
  }

  @override
  void dispose() {
    _input.dispose();
    _scroll.dispose();
    _typingTimer?.cancel();
    super.dispose();
  }

  Future<void> _send() async {
    final text = _input.text.trim();
    if (text.isEmpty) return;
    _input.clear();
    try {
      await _repo.sendMessage(
        conversationId: widget.conversationId,
        senderId: '',
        text: text,
      );
      setState(() => _typing = true);
      _typingTimer?.cancel();
      _typingTimer = Timer(const Duration(seconds: 3), () {
        if (mounted) setState(() => _typing = false);
      });
      Future.delayed(const Duration(milliseconds: 100), _scrollToBottom);
    } on AppException catch (e) {
      _input.text = text;
      AppSnackBar.warning(e.message);
    } catch (e) {
      _input.text = text;
      AppSnackBar.error('Could not send: $e');
    }
  }

  Future<void> _hydratePeerFromApi() async {
    try {
      final auth = Get.find<AuthController>();
      final uid = auth.firebaseUser.value?.uid;
      if (uid == null || uid.isEmpty || !mounted) return;
      final peer = await _repo.getConversationPeer(uid, widget.conversationId);
      if (!mounted || peer == null) return;
      setState(() {
        final n = peer.otherUserName.trim();
        if (n.isNotEmpty) {
          _displayName = n;
        }
        final p = peer.otherPartyPhone?.trim();
        if (p != null && p.isNotEmpty) {
          _resolvedPhone = p;
        }
      });
    } catch (_) {
      /* best-effort; header stays on route arguments */
    }
  }

  void _scrollToBottom() {
    if (_scroll.hasClients) {
      _scroll.animateTo(
        _scroll.position.maxScrollExtent + 80,
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOut,
      );
    }
  }

  void _onCallTap() {
    showContactPhoneSheet(
      context,
      contactName: _displayName,
      rawPhone: _resolvedPhone ?? widget.contactPhone,
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = Get.find<AuthController>();
    return Scaffold(
      backgroundColor: Colors.white,
      body: Column(
        children: [
          _ChatHeader(
            name: _displayName,
            contactPhone: _resolvedPhone,
            typing: _typing,
            onCall: _onCallTap,
          ),
          StreamBuilder<bool>(
            stream: SocketClient.instance.connectionState,
            initialData: SocketClient.instance.isConnected,
            builder: (context, snap) {
              final online = snap.data ?? false;
              final hasJwt = TokenStorage.instance.hasToken;
              if (hasJwt && online) return const SizedBox.shrink();
              return Material(
                color: hasJwt ? AppColors.warning.withValues(alpha: 0.12) : AppColors.surfaceVariant,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  child: Row(
                    children: [
                      Icon(
                        hasJwt ? Icons.wifi_off_rounded : Icons.lock_outline,
                        size: 18,
                        color: hasJwt ? AppColors.warning : AppColors.textMuted,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          hasJwt
                              ? 'Reconnecting to chat servers\u2026'
                              : 'Sign in again to send messages.',
                          style: TextStyle(
                            fontSize: 12,
                            color: hasJwt ? AppColors.textPrimary : AppColors.textMuted,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                      if (hasJwt)
                        TextButton(
                          onPressed: () {
                            final t = TokenStorage.instance.token;
                            if (t != null && t.isNotEmpty) {
                              SocketClient.instance.disconnect(dropJoinedRooms: false);
                              SocketClient.instance.connect(t);
                            }
                          },
                          child: const Text('Retry'),
                        ),
                    ],
                  ),
                ),
              );
            },
          ),
          Expanded(
            child: Obx(() {
              final selfId = auth.profile.value?.backendId?.trim();
              auth.firebaseUser.value;
              return StreamBuilder<List<MessageModel>>(
                stream: _repo.watchMessages(widget.conversationId),
                builder: (context, snap) {
                  if (!snap.hasData) {
                    return const Center(child: CircularProgressIndicator());
                  }
                  final messages = snap.data!;
                  WidgetsBinding.instance.addPostFrameCallback((_) {
                    if (_scroll.hasClients) {
                      _scroll.jumpTo(_scroll.position.maxScrollExtent);
                    }
                  });
                  if (messages.isEmpty) {
                    return Center(
                      child: Padding(
                        padding: const EdgeInsets.all(32),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              width: 80,
                              height: 80,
                              decoration: const BoxDecoration(
                                color: AppColors.primaryTint,
                                shape: BoxShape.circle,
                              ),
                              alignment: Alignment.center,
                              child: const Icon(
                                Icons.chat_bubble_outline,
                                color: AppColors.primary,
                                size: 36,
                              ),
                            ),
                            const SizedBox(height: 16),
                            Text(
                              'Say hi to ${widget.name}',
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontSize: 14,
                                color: AppColors.textMuted,
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  }
                  return ListView.builder(
                    controller: _scroll,
                    padding: const EdgeInsets.fromLTRB(
                        AppSizes.pagePadding, 16, AppSizes.pagePadding, 8),
                    itemCount: messages.length,
                    itemBuilder: (context, i) {
                      final msg = messages[i];
                      final isMe = selfId != null &&
                          selfId.isNotEmpty &&
                          msg.senderId == selfId;
                      return ChatBubble(
                        text: msg.text,
                        timestamp: msg.sentAt,
                        fromMe: isMe,
                      );
                    },
                  );
                },
              );
            }),
          ),
          if (_typing) const _TypingDots(),
          _Composer(
            controller: _input,
            onSend: _send,
          ),
        ],
      ),
    );
  }
}

class _ChatHeader extends StatelessWidget {
  final String name;
  final String? contactPhone;
  final bool typing;
  final VoidCallback onCall;

  const _ChatHeader({
    required this.name,
    required this.contactPhone,
    required this.typing,
    required this.onCall,
  });

  @override
  Widget build(BuildContext context) {
    final topPadding = MediaQuery.of(context).padding.top;
    return Container(
      width: double.infinity,
      padding: EdgeInsets.fromLTRB(12, topPadding + 8, 12, 14),
      decoration: const BoxDecoration(
        gradient: AppColors.headerGradient,
        borderRadius:
            BorderRadius.vertical(bottom: Radius.circular(AppSizes.headerCurve)),
      ),
      child: Row(
        children: [
          IconButton(
            icon: const Icon(Icons.arrow_back, color: Colors.white),
            onPressed: () => Get.back(),
          ),
          Container(
            width: 40,
            height: 40,
            decoration: const BoxDecoration(
              color: Colors.white,
              shape: BoxShape.circle,
            ),
            alignment: Alignment.center,
            child: Text(
              name.isNotEmpty ? name[0].toUpperCase() : '?',
              style: const TextStyle(
                color: AppColors.primary,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  name,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Text(
                  typing
                      ? 'Typing\u2026'
                      : ((contactPhone != null && contactPhone!.trim().isNotEmpty)
                          ? contactPhone!.trim()
                          : 'Messaging'),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.85),
                    fontSize: 11,
                  ),
                ),
              ],
            ),
          ),
          IconButton(
            icon: const Icon(Icons.call_outlined, color: Colors.white),
            onPressed: onCall,
          ),
        ],
      ),
    );
  }
}

class _TypingDots extends StatefulWidget {
  const _TypingDots();
  @override
  State<_TypingDots> createState() => _TypingDotsState();
}

class _TypingDotsState extends State<_TypingDots>
    with SingleTickerProviderStateMixin {
  late final AnimationController _ac =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 900))
        ..repeat();

  @override
  void dispose() {
    _ac.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(AppSizes.pagePadding, 0, 0, 8),
      child: Align(
        alignment: Alignment.centerLeft,
        child: AnimatedBuilder(
          animation: _ac,
          builder: (context, _) {
            return Row(
              mainAxisSize: MainAxisSize.min,
              children: List.generate(3, (i) {
                final t = (_ac.value + i * 0.2) % 1;
                final scale = 0.6 + (t < 0.5 ? t : 1 - t) * 0.8;
                return Padding(
                  padding: const EdgeInsets.only(right: 4),
                  child: Transform.scale(
                    scale: scale,
                    child: Container(
                      width: 8,
                      height: 8,
                      decoration: const BoxDecoration(
                        color: AppColors.primary,
                        shape: BoxShape.circle,
                      ),
                    ),
                  ),
                );
              }),
            );
          },
        ),
      ),
    );
  }
}

class _Composer extends StatelessWidget {
  final TextEditingController controller;
  final VoidCallback onSend;

  const _Composer({
    required this.controller,
    required this.onSend,
  });

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
        child: Row(
          children: [
            Expanded(
              child: Container(
                decoration: BoxDecoration(
                  color: AppColors.surfaceVariant,
                  borderRadius: BorderRadius.circular(AppSizes.radiusPill),
                ),
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: TextField(
                  controller: controller,
                  minLines: 1,
                  maxLines: 4,
                  textInputAction: TextInputAction.send,
                  onSubmitted: (_) => onSend(),
                  decoration: const InputDecoration(
                    hintText: 'Type a message',
                    border: InputBorder.none,
                    isCollapsed: true,
                    contentPadding: EdgeInsets.symmetric(vertical: 12),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 8),
            Material(
              color: AppColors.primary,
              shape: const CircleBorder(),
              child: InkWell(
                customBorder: const CircleBorder(),
                onTap: onSend,
                child: const Padding(
                  padding: EdgeInsets.all(14),
                  child: Icon(Icons.send, color: Colors.white, size: 20),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

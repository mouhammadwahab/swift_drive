import 'package:flutter/material.dart';
import 'package:get/get.dart';

import '../../../config/routes/app_routes.dart';
import '../../../config/theme/app_colors.dart';
import '../../../core/config/env_config.dart';
import '../../../core/constants/app_sizes.dart';
import '../../../core/network/socket_client.dart';
import '../../../core/network/token_storage.dart';
import '../../../core/utils/formatters.dart';
import '../../../core/widgets/app_snackbar.dart';
import '../../../controllers/auth_controller.dart';
import '../../../models/conversation_model.dart';
import '../../../repositories/chat_repository.dart';
import '../../widgets/headers/blue_header.dart';
import '../../widgets/inputs/figma_search_field.dart';
import '../../widgets/states/empty_view.dart';
import '../../widgets/states/loading_view.dart';

class ChatsScreen extends StatefulWidget {
  const ChatsScreen({super.key});

  @override
  State<ChatsScreen> createState() => _ChatsScreenState();
}

class _ChatsScreenState extends State<ChatsScreen> {
  final TextEditingController _search = TextEditingController();
  /// Raw search box text (supports name substring + numeric phone substring).
  String _searchRaw = '';

  static String _digitsOnly(String s) => s.replaceAll(RegExp(r'\D'), '');

  bool _conversationMatchesSearch(ConversationModel c) {
    final raw = _searchRaw.trim();
    if (raw.isEmpty) return true;
    final nameHit = c.otherUserName.toLowerCase().contains(raw.toLowerCase());
    final qDigits = _digitsOnly(raw);
    final phoneHits = qDigits.length >= 3 &&
        _digitsOnly(c.otherPartyPhone ?? '').contains(qDigits);
    return nameHit || phoneHits;
  }

  /// Support threads with no messages yet are omitted so new users see an empty inbox.
  bool _isPlaceholderSupportThread(ConversationModel c) {
    if (c.lastMessage.trim().isNotEmpty) return false;
    final sid = EnvConfig.supportProviderId.trim();
    if (sid.isNotEmpty && c.otherUserId.trim() == sid) return true;
    // Same thread when SUPPORT_PROVIDER_ID is not set in this build (matches create fallback).
    if (c.otherUserName.trim().toLowerCase() == 'swift drive support') return true;
    return false;
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<bool> _confirmDelete(ConversationModel c) async {
    final ok = await Get.defaultDialog<bool>(
      title: 'Delete chat?',
      middleText:
          'This will remove your conversation with ${c.otherUserName}. You can start a new chat any time.',
      textCancel: 'Keep',
      textConfirm: 'Delete',
      confirmTextColor: Colors.white,
      buttonColor: AppColors.danger,
      onConfirm: () => Get.back(result: true),
      onCancel: () {},
    );
    return ok ?? false;
  }

  @override
  Widget build(BuildContext context) {
    final auth = Get.find<AuthController>();
    final chatRepo = Get.find<ChatRepository>();
    return Scaffold(
      backgroundColor: Colors.white,
      body: Column(
        children: [
          BlueHeader(
            title: 'Messages',
            showBack: false,
            bottom: FigmaSearchField(
              controller: _search,
              hint: 'Search by name or phone',
              onChanged: (v) => setState(() => _searchRaw = v),
              showFilter: false,
            ),
          ),
          StreamBuilder<bool>(
            stream: SocketClient.instance.connectionState,
            initialData: SocketClient.instance.isConnected,
            builder: (context, snap) {
              final online = snap.data ?? false;
              final hasJwt = TokenStorage.instance.hasToken;
              if (hasJwt && online) return const SizedBox.shrink();
              return Material(
                color: hasJwt
                    ? AppColors.warning.withValues(alpha: 0.12)
                    : AppColors.surfaceVariant,
                child: Padding(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                  child: Row(
                    children: [
                      Icon(
                        hasJwt
                            ? Icons.wifi_off_rounded
                            : Icons.lock_outline,
                        size: 18,
                        color: hasJwt ? AppColors.warning : AppColors.textMuted,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          hasJwt
                              ? 'Reconnecting to chat servers\u2026'
                              : 'Sign in again to see live messages.',
                          style: TextStyle(
                            fontSize: 12,
                            color: hasJwt
                                ? AppColors.textPrimary
                                : AppColors.textMuted,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                      if (hasJwt)
                        TextButton(
                          onPressed: () {
                            final t = TokenStorage.instance.token;
                            if (t != null && t.isNotEmpty) {
                              SocketClient.instance
                                  .disconnect(dropJoinedRooms: false);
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
            child: SafeArea(
              top: false,
              child: Obx(() {
                final user = auth.firebaseUser.value;
                // Re-bind chat stream when Mongo profile id hydrates (fixes stale
                // inbox after switching accounts or cold resume).
                auth.profile.value?.backendId;
                if (user == null) {
                  return const EmptyView(
                    icon: Icons.chat_bubble_outline,
                    title: 'Log in to use chat',
                  );
                }
                if (auth.needsCompleteProfile) {
                  return const EmptyView(
                    icon: Icons.person_outline,
                    title: 'Complete your profile',
                    message:
                        'Finish your renter profile before using messages.',
                  );
                }
                return StreamBuilder<List<ConversationModel>>(
                  stream: chatRepo.watchConversations(user.uid),
                  builder: (context, snap) {
                    if (!snap.hasData) {
                      return const LoadingView();
                    }
                    Future<void> reloadConversations() async {
                      await chatRepo.getConversations(user.uid);
                    }

                    final list = snap.data!
                        .where(_conversationMatchesSearch)
                        .where((c) => !_isPlaceholderSupportThread(c))
                        .toList();
                    return RefreshIndicator(
                      color: AppColors.primary,
                      onRefresh: reloadConversations,
                      child: list.isEmpty
                          ? LayoutBuilder(
                              builder: (context, constraints) {
                                return SingleChildScrollView(
                                  physics:
                                      const AlwaysScrollableScrollPhysics(),
                                  child: ConstrainedBox(
                                    constraints: BoxConstraints(
                                      minHeight: constraints.maxHeight,
                                    ),
                                    child: EmptyView(
                                      icon: Icons.chat_bubble_outline,
                                      title: _searchRaw.trim().isEmpty
                                          ? 'No conversations yet'
                                          : 'No matches',
                                      message: _searchRaw.trim().isEmpty
                                          ? 'When you message a dealer about a vehicle, your chats will appear here.'
                                          : null,
                                    ),
                                  ),
                                );
                              },
                            )
                          : ListView.separated(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.fromLTRB(0, 16, 0, 24),
                      itemCount: list.length,
                      separatorBuilder: (_, __) =>
                          const SizedBox(height: 4),
                      itemBuilder: (context, i) {
                        final c = list[i];
                        return Dismissible(
                          key: ValueKey('chat_${c.id}'),
                          direction: DismissDirection.endToStart,
                          background: Container(
                            color: AppColors.danger.withValues(alpha: 0.1),
                            alignment: Alignment.centerRight,
                            padding: const EdgeInsets.only(right: 24),
                            child: const Icon(Icons.delete_outline,
                                color: AppColors.danger),
                          ),
                          confirmDismiss: (_) => _confirmDelete(c),
                          onDismissed: (_) {
                            chatRepo.deleteConversation(c.id);
                            AppSnackBar.success('Chat deleted');
                          },
                          child: _ConversationRow(
                            convo: c,
                            onTap: () {
                              chatRepo.markAsRead(c.id, user.uid);
                              Get.toNamed(AppRoutes.chatConversation,
                                  arguments: {
                                    'conversationId': c.id,
                                    'name': c.otherUserName,
                                    'contactPhone': c.otherPartyPhone,
                                  });
                            },
                          ),
                        );
                      },
                    ),
                    );
                  },
                );
              }),
            ),
          ),
        ],
      ),
    );
  }
}

class _ConversationRow extends StatelessWidget {
  final ConversationModel convo;
  final VoidCallback onTap;

  const _ConversationRow({required this.convo, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(
            horizontal: AppSizes.pagePadding, vertical: 12),
        child: Row(
          children: [
            Stack(
              children: [
                Container(
                  width: 52,
                  height: 52,
                  decoration: const BoxDecoration(
                    color: AppColors.primaryTint,
                    shape: BoxShape.circle,
                  ),
                  alignment: Alignment.center,
                  child: Text(
                    convo.otherUserName.isNotEmpty
                        ? convo.otherUserName[0].toUpperCase()
                        : '?',
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primary,
                    ),
                  ),
                ),
                if (convo.isOnline)
                  Positioned(
                    right: 0,
                    bottom: 0,
                    child: Container(
                      width: 14,
                      height: 14,
                      decoration: BoxDecoration(
                        color: AppColors.success,
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white, width: 2),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          convo.otherUserName,
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      Text(
                        AppFormat.relativeTime(convo.lastMessageAt),
                        style: TextStyle(
                          fontSize: 11,
                          color: convo.unreadCount > 0
                              ? AppColors.primary
                              : AppColors.textMuted,
                          fontWeight: convo.unreadCount > 0
                              ? FontWeight.w600
                              : FontWeight.w400,
                        ),
                      ),
                    ],
                  ),
                  if ((convo.otherPartyPhone ?? '').trim().isNotEmpty) ...[
                    const SizedBox(height: 2),
                    Row(
                      children: [
                        const Icon(Icons.phone_android_outlined,
                            size: 12, color: AppColors.textMuted),
                        const SizedBox(width: 4),
                        Expanded(
                          child: Text(
                            convo.otherPartyPhone!.trim(),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 11,
                              color: AppColors.textMuted,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          convo.lastMessage.isEmpty
                              ? 'Tap to start chatting'
                              : convo.lastMessage,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12,
                            color: convo.unreadCount > 0
                                ? AppColors.textPrimary
                                : AppColors.textMuted,
                            fontWeight: convo.unreadCount > 0
                                ? FontWeight.w600
                                : FontWeight.w400,
                          ),
                        ),
                      ),
                      if (convo.unreadCount > 0) ...[
                        const SizedBox(width: 8),
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 7, vertical: 2),
                          decoration: const BoxDecoration(
                            color: AppColors.primary,
                            shape: BoxShape.circle,
                          ),
                          constraints:
                              const BoxConstraints(minWidth: 20, minHeight: 20),
                          alignment: Alignment.center,
                          child: Text(
                            '${convo.unreadCount}',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

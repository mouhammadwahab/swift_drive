import '../models/conversation_model.dart';
import '../models/message_model.dart';

abstract class ChatRepository {
  Stream<List<ConversationModel>> watchConversations(String userId);
  Future<List<ConversationModel>> getConversations(String userId);

  /// Resolves participant name + phone for a thread header (deeplinks, notifications).
  Future<ConversationModel?> getConversationPeer(
    String firebaseUid,
    String conversationId,
  );

  Future<ConversationModel> getOrCreateConversationWithSupport(String userId);
  Future<ConversationModel> getOrCreateConversation({
    required String userId,
    required String otherUserId,
    required String otherUserName,
    String? otherUserAvatar,
    String otherUserModel = 'ServiceProvider',
    String? relatedVehicleId,
  });

  Stream<List<MessageModel>> watchMessages(String conversationId);
  Future<MessageModel> sendMessage({
    required String conversationId,
    required String senderId,
    required String text,
  });
  Future<MessageModel> sendAttachment({
    required String conversationId,
    required String senderId,
    required String filePath,
    String type,
    String? caption,
  });
  Future<void> markAsRead(String conversationId, String userId);

  /// Removes a conversation from the user's list. The remote implementation
  /// hides it locally until the backend exposes a delete endpoint.
  Future<void> deleteConversation(String conversationId);

  /// Lets the chat layer know what backend (Mongo) id corresponds to the
  /// signed-in user. Remote impl uses this to bucket socket events.
  void setBackendId(String? id);

  /// After [setBackendId], refreshes the inbox if [firebaseUid] already has
  /// an active [watchConversations] subscription (e.g. user on Chats tab).
  void notifyBackendIdReady(String firebaseUid);
}

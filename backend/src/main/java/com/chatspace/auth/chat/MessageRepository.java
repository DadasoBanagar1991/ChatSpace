package com.chatspace.auth.chat;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
public interface MessageRepository extends JpaRepository<ChatMessage,Long> {
 List<ChatMessage> findByConversation_IdOrderBySentAtAsc(Long conversationId);
}

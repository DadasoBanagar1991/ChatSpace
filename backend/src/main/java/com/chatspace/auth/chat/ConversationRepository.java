package com.chatspace.auth.chat;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
public interface ConversationRepository extends JpaRepository<ChatConversation,Long> {
 List<ChatConversation> findByUserOneIgnoreCaseOrUserTwoIgnoreCaseOrderByCreatedAtDesc(String a,String b);
}

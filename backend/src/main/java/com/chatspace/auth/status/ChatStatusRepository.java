package com.chatspace.auth.status;
import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
public interface ChatStatusRepository extends JpaRepository<ChatStatus,Long> {
  List<ChatStatus> findByOwnerEmailInAndExpiresAtAfterOrderByCreatedAtDesc(List<String> emails, Instant now);
  List<ChatStatus> findByOwnerEmailIgnoreCaseAndExpiresAtAfterOrderByCreatedAtDesc(String email, Instant now);
}

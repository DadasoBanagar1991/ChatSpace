package com.chatspace.auth.presence;

import com.chatspace.auth.chat.ChatConversation;
import com.chatspace.auth.chat.ConversationRepository;
import java.security.Principal;
import java.time.Instant;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@Service
public class PresenceService {
  public record PresenceDto(String email, boolean online, Instant lastSeenAt) {}

  private final UserPresenceRepository repository;
  private final ConversationRepository conversations;
  private final SimpMessagingTemplate messaging;
  private final ConcurrentHashMap<String, Set<String>> sessionsByEmail = new ConcurrentHashMap<>();

  public PresenceService(UserPresenceRepository repository, ConversationRepository conversations, SimpMessagingTemplate messaging) {
    this.repository = repository;
    this.conversations = conversations;
    this.messaging = messaging;
  }

  @EventListener
  public void onConnected(SessionConnectedEvent event) {
    StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
    Principal principal = accessor.getUser();
    String sessionId = accessor.getSessionId();
    if (principal == null || sessionId == null) return;
    String email = normalize(principal.getName());
    sessionsByEmail.computeIfAbsent(email, ignored -> ConcurrentHashMap.newKeySet()).add(sessionId);
    UserPresence saved = repository.findById(email).orElse(null);
    publish(new PresenceDto(email, true, saved == null ? null : saved.getLastSeenAt()));
  }

  @EventListener
  @Transactional
  public void onDisconnected(SessionDisconnectEvent event) {
    StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
    Principal principal = accessor.getUser();
    String sessionId = accessor.getSessionId();
    if (principal == null || sessionId == null) return;
    String email = normalize(principal.getName());
    Set<String> sessions = sessionsByEmail.get(email);
    if (sessions == null) return;
    sessions.remove(sessionId);
    if (!sessions.isEmpty() || !sessionsByEmail.remove(email, sessions)) return;
    Instant lastSeen = Instant.now();
    UserPresence presence = repository.findById(email).orElseGet(() -> new UserPresence(email, lastSeen));
    presence.setLastSeenAt(lastSeen);
    repository.save(presence);
    publish(new PresenceDto(email, false, lastSeen));
  }

  @Transactional(readOnly = true)
  public PresenceDto status(String email) {
    String normalized = normalize(email);
    boolean online = sessionsByEmail.containsKey(normalized) && !sessionsByEmail.get(normalized).isEmpty();
    Instant lastSeen = repository.findById(normalized).map(UserPresence::getLastSeenAt).orElse(null);
    return new PresenceDto(normalized, online, lastSeen);
  }

  private void publish(PresenceDto event) {
    for (ChatConversation conversation : conversations.findByUserOneIgnoreCaseOrUserTwoIgnoreCaseOrderByCreatedAtDesc(event.email(), event.email())) {
      messaging.convertAndSendToUser(conversation.other(event.email()), "/queue/presence", event);
    }
  }

  private String normalize(String email) { return email.trim().toLowerCase(); }
}

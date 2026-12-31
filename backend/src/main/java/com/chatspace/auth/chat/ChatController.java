package com.chatspace.auth.chat;

import com.chatspace.auth.user.UserRepository;
import com.chatspace.auth.presence.PresenceService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController @RequestMapping("/api")
public class ChatController {
  private final ConversationRepository conversations; private final MessageRepository messages; private final UserRepository users; private final SimpMessagingTemplate messaging; private final PresenceService presence;
  public ChatController(ConversationRepository c,MessageRepository m,UserRepository u,SimpMessagingTemplate messaging,PresenceService presence){this.conversations=c;this.messages=m;this.users=u;this.messaging=messaging;this.presence=presence;}
  public record CreateConversation(@NotBlank @Email String recipientEmail) {}
  public record ConversationDto(Long id,String name,String email) {}
  public record SendMessage(@NotBlank @Size(max=5000) String text) {}
  public record MessageDto(Long id,String senderEmail,String text,Instant at) {}
  public record RealtimeMessage(Long conversationId,Long id,String senderEmail,String text,Instant at) {}
  @GetMapping("/users/search") public List<ConversationDto> search(@RequestParam String q,Authentication auth){
    String term=q.trim().toLowerCase(); if(term.length()<2)return List.of();
    return users.findAll().stream().filter(u->!u.getEmail().equalsIgnoreCase(auth.getName()))
      .filter(u->u.getName().toLowerCase().contains(term)||u.getEmail().toLowerCase().contains(term))
      .limit(20).map(u->new ConversationDto(null,u.getName(),u.getEmail())).toList();
  }
  @PostMapping("/conversations/direct") @Transactional public ConversationDto create(@Valid @RequestBody CreateConversation req,Authentication auth){
    String me=auth.getName(), other=req.recipientEmail().trim().toLowerCase();
    if(me.equalsIgnoreCase(other))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"You cannot start a chat with yourself");
    var recipient=users.findByEmailIgnoreCase(other).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"No ChatSpace account found for that email"));
    var found=conversations.findByUserOneIgnoreCaseOrUserTwoIgnoreCaseOrderByCreatedAtDesc(me,me).stream().filter(c->c.other(me).equalsIgnoreCase(other)).findFirst();
    ChatConversation c=found.orElseGet(()->conversations.save(new ChatConversation(me,other)));
    return new ConversationDto(c.getId(),recipient.getName(),recipient.getEmail());
  }
  @GetMapping("/conversations") public List<ConversationDto> list(Authentication auth){
    return conversations.findByUserOneIgnoreCaseOrUserTwoIgnoreCaseOrderByCreatedAtDesc(auth.getName(),auth.getName()).stream().map(c->{var other=c.other(auth.getName());var u=users.findByEmailIgnoreCase(other).orElse(null);return new ConversationDto(c.getId(),u==null?other:u.getName(),other);}).toList();
  }
  @GetMapping("/presence") public List<PresenceService.PresenceDto> presence(@RequestParam List<String> emails,Authentication auth){
    var allowed=conversations.findByUserOneIgnoreCaseOrUserTwoIgnoreCaseOrderByCreatedAtDesc(auth.getName(),auth.getName()).stream().map(c->c.other(auth.getName()).toLowerCase()).collect(java.util.stream.Collectors.toSet());
    return emails.stream().map(String::trim).filter(e->allowed.contains(e.toLowerCase())).distinct().map(presence::status).toList();
  }
  @GetMapping("/conversations/{id}/messages") public List<MessageDto> history(@PathVariable Long id,Authentication auth){
    ChatConversation c=conversations.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
    if(!c.contains(auth.getName()))throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    return messages.findByConversation_IdOrderBySentAtAsc(id).stream().map(m->new MessageDto(m.getId(),m.getSenderEmail(),m.getBody(),m.getSentAt())).toList();
  }
  @PostMapping("/conversations/{id}/messages") @Transactional public MessageDto send(@PathVariable Long id,@Valid @RequestBody SendMessage req,Authentication auth){
    ChatConversation c=conversations.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
    if(!c.contains(auth.getName()))throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    ChatMessage m=messages.save(new ChatMessage(c,auth.getName(),req.text().trim()));
    RealtimeMessage event=new RealtimeMessage(c.getId(),m.getId(),m.getSenderEmail(),m.getBody(),m.getSentAt());
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override public void afterCommit() {
        messaging.convertAndSendToUser(c.getUserOne(), "/queue/messages", event);
        messaging.convertAndSendToUser(c.getUserTwo(), "/queue/messages", event);
      }
    });
    return new MessageDto(m.getId(),m.getSenderEmail(),m.getBody(),m.getSentAt());
  }
}

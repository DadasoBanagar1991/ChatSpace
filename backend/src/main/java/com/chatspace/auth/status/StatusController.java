package com.chatspace.auth.status;

import com.chatspace.auth.chat.ConversationRepository;
import com.chatspace.auth.user.UserRepository;
import java.io.IOException;
import java.time.Instant;
import java.util.*;
import org.springframework.http.*;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@RestController @RequestMapping("/api/statuses")
public class StatusController {
  private final ChatStatusRepository statuses; private final ConversationRepository conversations; private final UserRepository users; private final SimpMessagingTemplate messaging;
  public StatusController(ChatStatusRepository statuses, ConversationRepository conversations, UserRepository users, SimpMessagingTemplate messaging){this.statuses=statuses;this.conversations=conversations;this.users=users;this.messaging=messaging;}
  public record StatusDto(Long id,String ownerEmail,String ownerName,String kind,String text,String mimeType,Instant at,Instant expiresAt,boolean mine){}
  private StatusDto dto(ChatStatus s,String me){String name=users.findByEmailIgnoreCase(s.getOwnerEmail()).map(u->u.getName()).orElse(s.getOwnerEmail());return new StatusDto(s.getId(),s.getOwnerEmail(),name,s.getKind(),s.getText(),s.getMimeType(),s.getCreatedAt(),s.getExpiresAt(),s.getOwnerEmail().equalsIgnoreCase(me));}
  @GetMapping public List<StatusDto> list(Authentication auth){String me=auth.getName();Set<String> peers=new HashSet<>();peers.add(me.toLowerCase());conversations.findByUserOneIgnoreCaseOrUserTwoIgnoreCaseOrderByCreatedAtDesc(me,me).forEach(c->peers.add(c.other(me).toLowerCase()));return statuses.findByOwnerEmailInAndExpiresAtAfterOrderByCreatedAtDesc(new ArrayList<>(peers),Instant.now()).stream().map(s->dto(s,me)).toList();}
  @PostMapping(consumes=MediaType.MULTIPART_FORM_DATA_VALUE) @Transactional public StatusDto create(@RequestParam(required=false) String text,@RequestParam(required=false) String kind,@RequestParam(required=false) MultipartFile media,Authentication auth)throws IOException{
    if((text==null||text.isBlank())&&(media==null||media.isEmpty()))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Add text or media to your status");
    if(media!=null&&!media.isEmpty()&&media.getSize()>100L*1024*1024)throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE,"Status media must be 100 MB or smaller");
    String resolved=media==null||media.isEmpty()?"text":(kind==null?kindFor(media.getContentType()):kind);
    if(!Set.of("text","image","video","audio").contains(resolved))throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Unsupported status type");
    Instant now=Instant.now();ChatStatus saved=statuses.save(new ChatStatus(auth.getName().toLowerCase(),resolved,text==null?"":text.trim(),media==null?null:media.getContentType(),media==null||media.isEmpty()?null:media.getBytes(),now));
    StatusDto event=dto(saved,"");
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override public void afterCommit() {
        for(var c:conversations.findByUserOneIgnoreCaseOrUserTwoIgnoreCaseOrderByCreatedAtDesc(auth.getName(),auth.getName()))
          messaging.convertAndSendToUser(c.other(auth.getName()),"/queue/statuses",event);
      }
    });
    return dto(saved,auth.getName());
  }
  @GetMapping("/{id}/media") public ResponseEntity<byte[]> media(@PathVariable Long id,Authentication auth){
    ChatStatus s=statuses.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND,"Status not found"));
    if(s.getExpiresAt().isBefore(Instant.now()))throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Status has expired");
    if(!canSee(s.getOwnerEmail(),auth.getName()))throw new ResponseStatusException(HttpStatus.FORBIDDEN,"You cannot view this status");
    byte[] bytes=s.getMedia();
    if(bytes==null||bytes.length==0)throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Status media is empty or unavailable");
    MediaType type;
    try { type=MediaType.parseMediaType(s.getMimeType()==null?fallbackMime(s.getKind()):s.getMimeType()); }
    catch (InvalidMediaTypeException ex) { type=MediaType.APPLICATION_OCTET_STREAM; }
    return ResponseEntity.ok().contentType(type).contentLength(bytes.length).cacheControl(CacheControl.noStore()).body(bytes);
  }
  private String fallbackMime(String kind){return switch(kind){case "video"->"video/webm";case "audio"->"audio/webm";case "image"->"image/jpeg";default->"application/octet-stream";};}
  @DeleteMapping("/{id}") @Transactional public ResponseEntity<Void> delete(@PathVariable Long id,Authentication auth){ChatStatus s=statuses.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));if(!s.getOwnerEmail().equalsIgnoreCase(auth.getName()))throw new ResponseStatusException(HttpStatus.FORBIDDEN);statuses.delete(s);return ResponseEntity.noContent().build();}
  private boolean canSee(String owner,String me){if(owner.equalsIgnoreCase(me))return true;return conversations.findByUserOneIgnoreCaseOrUserTwoIgnoreCaseOrderByCreatedAtDesc(me,me).stream().anyMatch(c->c.other(me).equalsIgnoreCase(owner));}
  private String kindFor(String type){if(type==null)return "";if(type.startsWith("image/"))return "image";if(type.startsWith("video/"))return "video";if(type.startsWith("audio/"))return "audio";return "";}
}

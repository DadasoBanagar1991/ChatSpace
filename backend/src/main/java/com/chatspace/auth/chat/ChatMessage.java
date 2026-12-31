package com.chatspace.auth.chat;

import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name="chat_messages")
public class ChatMessage {
  @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
  @ManyToOne(optional=false,fetch=FetchType.LAZY) private ChatConversation conversation;
  @Column(nullable=false) private String senderEmail;
  @Column(nullable=false,length=5000) private String body;
  @Column(nullable=false) private Instant sentAt=Instant.now();
  protected ChatMessage() {}
  public ChatMessage(ChatConversation c,String sender,String body){this.conversation=c;this.senderEmail=sender;this.body=body;}
  public Long getId(){return id;} public ChatConversation getConversation(){return conversation;} public String getSenderEmail(){return senderEmail;} public String getBody(){return body;} public Instant getSentAt(){return sentAt;}
}

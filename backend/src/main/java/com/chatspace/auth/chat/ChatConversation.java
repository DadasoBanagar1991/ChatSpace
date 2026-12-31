package com.chatspace.auth.chat;

import jakarta.persistence.*;
import java.time.Instant;

@Entity @Table(name="chat_conversations")
public class ChatConversation {
  @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
  @Column(nullable=false) private String userOne;
  @Column(nullable=false) private String userTwo;
  @Column(nullable=false) private Instant createdAt=Instant.now();
  protected ChatConversation() {}
  public ChatConversation(String a,String b){this.userOne=a;this.userTwo=b;}
  public Long getId(){return id;} public String getUserOne(){return userOne;} public String getUserTwo(){return userTwo;} public Instant getCreatedAt(){return createdAt;}
  public boolean contains(String email){return userOne.equalsIgnoreCase(email)||userTwo.equalsIgnoreCase(email);}
  public String other(String email){return userOne.equalsIgnoreCase(email)?userTwo:userOne;}
}

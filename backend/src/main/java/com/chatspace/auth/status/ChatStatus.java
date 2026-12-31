package com.chatspace.auth.status;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "chat_statuses")
public class ChatStatus {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
  @Column(nullable=false, length=190) private String ownerEmail;
  @Column(nullable=false, length=20) private String kind;
  @Column(length=250) private String text;
  @Column(length=150) private String mimeType;
  @Lob private byte[] media;
  @Column(nullable=false) private Instant createdAt;
  @Column(nullable=false) private Instant expiresAt;
  protected ChatStatus() {}
  public ChatStatus(String ownerEmail, String kind, String text, String mimeType, byte[] media, Instant now) {
    this.ownerEmail=ownerEmail; this.kind=kind; this.text=text; this.mimeType=mimeType; this.media=media; this.createdAt=now; this.expiresAt=now.plusSeconds(86400);
  }
  public Long getId(){return id;} public String getOwnerEmail(){return ownerEmail;} public String getKind(){return kind;} public String getText(){return text;} public String getMimeType(){return mimeType;} public byte[] getMedia(){return media;} public Instant getCreatedAt(){return createdAt;} public Instant getExpiresAt(){return expiresAt;}
}

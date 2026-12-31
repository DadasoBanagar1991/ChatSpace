package com.chatspace.auth.presence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "user_presence")
public class UserPresence {
  @Id
  @Column(nullable = false, length = 190)
  private String email;

  @Column(name = "last_seen_at")
  private Instant lastSeenAt;

  protected UserPresence() {}

  public UserPresence(String email, Instant lastSeenAt) {
    this.email = email;
    this.lastSeenAt = lastSeenAt;
  }

  public String getEmail() { return email; }
  public Instant getLastSeenAt() { return lastSeenAt; }
  public void setLastSeenAt(Instant lastSeenAt) { this.lastSeenAt = lastSeenAt; }
}

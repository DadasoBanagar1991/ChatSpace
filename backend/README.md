# ChatSpace backend

Java 21 / Spring Boot 3.4.1 / Spring Security JWT / Spring Data JPA / H2.

Run with `mvn spring-boot:run`.

The service supports password registration/login and authenticated direct text conversations. Messages are persisted in H2 and delivered through authenticated WebSocket/STOMP. Presence and last-seen timestamps are tracked by the backend.

Configure `CHATSPACE_JWT_SECRET` to a unique secret of at least 32 bytes before deployment. The default secret is development-only.


### Real-time chat

Spring WebSocket/STOMP is enabled at `/ws`. The STOMP CONNECT frame requires the same JWT bearer token used by REST endpoints. Clients subscribe to `/user/queue/messages`; the server sends committed messages to both participants. The REST history and send endpoints remain available.


### Presence

The authenticated STOMP connection is used to track online sessions. `SessionConnectedEvent` marks the account online; `SessionDisconnectEvent` marks it offline only after its final active session closes. Last-seen timestamps are persisted in the `user_presence` table. `GET /api/presence?emails=user@example.com` returns presence only for users who share a conversation with the authenticated caller. Presence changes are pushed to conversation partners at `/user/queue/presence`.

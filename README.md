# ChatSpace – real one-to-one messaging starter

This project keeps the existing React UI and connects one-to-one text conversations to the Spring Boot + H2 backend.

## Requirements
- Java 21
- Maven 3.9+
- Node.js 20+

## Start the backend
```bash
cd backend/chatspace-auth-service
mvn spring-boot:run
```
Backend: http://localhost:8080  
H2 console: http://localhost:8080/h2-console (JDBC URL: `jdbc:h2:file:./data/chatspace`, user `sa`, blank password)

## Start the frontend
In a second terminal:
```bash
cd frontend/chat-ui
npm install
npm run dev
```
Open http://localhost:5173.

## Test real messaging
1. Register two different ChatSpace accounts using different email addresses and passwords.
2. Open ChatSpace in two separate browser profiles (or one normal and one incognito window).
3. Sign in as account A in one browser and account B in the other.
4. In the first browser click **+** to start a conversation. Enter the exact email address registered by account B in the field and click **Start chat**.
5. Send a text message. Account B can start the same conversation by entering account A's registered email, or it will appear after creating/opening that direct conversation.
6. Messages are stored in H2 and delivered to both participants over the authenticated WebSocket connection, without polling or a page refresh.

## Implemented APIs
- `POST /api/auth/register` and `POST /api/auth/login`
- `POST /api/conversations/direct` – create or retrieve a direct conversation by recipient email
- `GET /api/conversations` – list the signed-in user's direct conversations
- `GET /api/conversations/{id}/messages` – retrieve persisted messages
- `POST /api/conversations/{id}/messages` – send a persisted text message
- `GET /api/users/search?q=...` – search registered users by name/email

All conversation endpoints require the JWT returned by login/registration. A user can only read or send messages in conversations they belong to.

## Current scope / limitations
- Real persisted one-to-one text messaging is implemented.
- Message updates and online/offline presence are delivered using authenticated WebSocket/STOMP. The REST APIs remain responsible for login, conversation history, and saving messages.
- Group messaging, attachments stored on the server, typing indicators, delivered/read receipts, push notifications, and production deployment hardening are not included in this milestone.
- H2 file storage is for local development. Use PostgreSQL or another managed database for production and configure a strong `CHATSPACE_JWT_SECRET`.

## Registered-user search and direct messaging

The **New conversation** dialog now searches registered ChatSpace accounts through `GET /api/users/search?q=...` while you type (minimum two characters). Select a returned account and choose **Start chat**. The conversation is created through `POST /api/conversations/direct`; messages are persisted through the conversation message endpoints and delivered over WebSocket.

For local testing, use valid email addresses for accounts because the direct-conversation request validates the recipient email. If an account was created with an incomplete address such as `test@gmail`, correct that account's email in the H2 `APP_USERS` table (or register it again with a valid address) before starting a conversation. Use the corrected address when logging in.

Frontend build verification was not completed in this environment because the Vite dependency was unavailable; run `npm ci` and `npm run build` in `frontend/chat-ui` before deployment.


## Real-time messaging (WebSocket)

The chat now uses an authenticated STOMP connection over native WebSocket (`/ws`) for live message delivery. Messages are still saved through the existing REST endpoint and H2 database; after the database transaction commits, the backend pushes the saved message to both participants at `/user/queue/messages`. The React app loads conversation history when a chat is opened and does not poll for new messages.

### Run locally

1. Backend: open `backend/chatspace-auth-service` and run `mvn spring-boot:run` (Java 21 and Maven required).
2. Frontend: open `frontend/chat-ui`, run `npm install`, then `npm run dev`.
3. Open the Vite URL in two separate browser sessions, sign in as two different registered users, and open the same conversation. Send a message from one session; it should appear in the other session without refreshing.

Optional frontend environment variables: `VITE_API_BASE_URL` (defaults to `http://localhost:8080/api`) and `VITE_WS_URL` (defaults to `ws://localhost:8080/ws`). For deployment, configure HTTPS/WSS, allowed WebSocket origins, and a strong `CHATSPACE_JWT_SECRET`.

### WebSocket security

The HTTP WebSocket handshake is permitted by the stateless HTTP security chain, but the STOMP `CONNECT` frame must include `Authorization: Bearer <JWT>`. The backend validates the same JWT used by REST APIs and permits only the authenticated user's `/user/queue/messages` subscription. Client-originated STOMP `SEND` frames are rejected; messages must use the existing authorized REST endpoint.


## Real-time online status and last seen

ChatSpace tracks authenticated WebSocket sessions on the server. A user is shown as **Online** while at least one authenticated ChatSpace WebSocket session is connected. When the last session disconnects, the backend stores the last-seen timestamp in the H2 `user_presence` table and pushes the status change to that user's conversation partners. The frontend displays relative last-seen text for recent activity and a local date/time for older activity.

Presence updates use authenticated user destinations and are limited to existing conversation partners. The frontend also loads a conversation partner's current presence when conversations are loaded or a new direct conversation is created.

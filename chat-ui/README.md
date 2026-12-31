# ChatSpace: React WhatsApp-style UI demo

Frontend only. React + Vite + lucide-react. No backend or H2 connection yet.

## Run locally

1. Install Node.js (current LTS recommended).
2. In this folder run `npm install`.
3. Run `npm run dev` and open the URL printed by Vite (normally http://localhost:5173).
4. Run `npm run build` to create the production build.

## Demo functionality

- Demo sign-in with name and email (not authenticated)
- Conversation list, search, start new chat, create group
- Send/edit/delete messages, forward messages to another direct chat or group, clear chats, remove conversations
- Emoji panel and small local file attachments (2 MB limit)
- Light/dark themes, mobile responsive layout
- Browser localStorage persistence (data stays in this browser only)
- Message forwarding: use the forward arrow on any message, then choose a destination chat or group

## Limitations

No live users, WebSockets, real login, authorization, message delivery, server persistence, media upload or encryption. Attachments are stored as data URLs in localStorage, so browser quota may be reached quickly. Do not use for sensitive messages. Later integrate API Gateway, Auth, User and Chat services with H2 and WebSocket; replace localStorage with API calls and authenticated sessions.

## Posted status player controls

Posted audio/video statuses use a custom bottom control bar with play/pause, seek, mute, and a three-dot menu. The menu contains Download and Playback speed (0.5x, 1x, 1.5x, 2x). Images and text statuses have a bottom three-dot menu with Download only. The old top-right status menu and separate posted-status Download / Playback speed controls have been removed. Browser-native media controls cannot be customized directly, so this uses a React player UI.
\n- HD-only video recording: requests at least 1280×720, prefers 1920×1080, and records with a 5 Mbps video bitrate where supported. SD fallback is disabled.\n\n- Selectable video quality before posting: Original, HD 720p, or Full HD 1080p. Selecting 720p/1080p re-encodes the selected video in-browser; output resolution is capped at the source dimensions and is never upscaled.\n\n- Chat attachment bytes are stored in IndexedDB rather than localStorage. Chat history stores only attachment IDs and metadata, preventing repeated forwards from quickly exhausting the localStorage quota. Forwarded attachments reuse the same stored media blob.\n
- Hardcoded sample conversations and suggested contacts removed.
- Runtime device contacts: uses the browser Contact Picker API where supported and permission is granted; users can also add a phone number or email manually. Imported contacts are stored locally in this browser.
- Important: this frontend demo does not yet provide a server-side user directory or real cross-device message delivery. That requires authentication, a backend contacts endpoint, and real-time messaging.

## Device contacts

- On browsers that implement the Contact Picker API (for example, supported Chrome on Android builds), **Import device contacts** opens the native contact picker after the user taps the button and grants access.
- On desktop browsers without the Contact Picker API, the same button opens a `.vcf` / `.vCard` file picker. Export contacts from the device address book as a vCard file, then choose that file. ChatSpace parses names, phone numbers, and email addresses locally in the browser.
- Contact access is user-initiated. Browsers do not allow a website to silently read the device address book or keep a live background sync with it. Imported contacts are stored in this browser's local storage and are not uploaded to a server.

- Android native contacts: uses the Contact Picker API with runtime checks for secure HTTPS context and supported contact fields. For direct phone contact selection, open ChatSpace in an up-to-date Google Chrome on Android over HTTPS. Access via an HTTP LAN IP is not a secure context and cannot invoke the native picker.

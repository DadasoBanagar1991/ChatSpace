ChatSpace shared status update
==============================

This version changes Status updates from browser-local IndexedDB storage to
shared backend storage. Users who have an existing ChatSpace conversation can
see one another's active statuses. Text, image, audio and video statuses are
supported and expire after 24 hours. Status media is stored in the H2 database.

Run backend:
  cd backend/chatspace-auth-service
  mvn spring-boot:run

Run frontend in another terminal:
  cd frontend/chat-ui
  npm install
  npm run dev

Test:
  1. Sign in as Dadaso in one browser and Swapnali in another.
  2. Ensure they have a ChatSpace conversation.
  3. Dadaso opens Status updates and posts a text or media status.
  4. Swapnali opens Status updates; Dadaso's status should appear under
     My status and Recent updates. If her Status panel is already open,
     the WebSocket event triggers a refresh automatically.
  5. Post a status from Swapnali to verify the reverse direction.

Status uploads accept up to 100 MB. Existing messages and user records are
preserved when using the same H2 database. Keep the backend data directory.

Note: This archive was not built with Maven/Vite in this environment because
Maven is not installed and npm dependency installation timed out. Run the
commands above locally and report any compiler/build error if one appears.

# ViralLens Take-Home — Document Chat Backend (TypeScript + Express + MySQL + Qdrant)

## Architecture & Flow
1. **Authentication (`/api/v1/auth`)**: Users register/login with `bcryptjs` password hashing and stateless JWTs delivered in an **httpOnly, Secure, SameSite cookie** (`vl_session`). The token is never returned in the response body or readable by JavaScript.
2. **Document Upload & Versioning (`/api/v1/documents/upload`)**:
   - Multer validates and stores uploaded PDFs (up to 25 MB).
   - Text is extracted page-by-page (preserving page numbers and table rows) and split with overlapping chunks.
   - If a user uploads a document with the same filename as an existing active document, the previous version is marked `isActive = false` in MySQL and its vectors are deleted from Qdrant so stale answers never appear.
3. **Strict Tenant Isolation & Deletion (`/api/v1/documents/:id`)**:
   - Every Qdrant vector point stores `{ userId, documentId, fileName, version, page, chunkIndex, isActive, text }`.
   - Deleting a document removes its Qdrant vectors, deletes the local file, and deletes the MySQL record (cascading chat/document relations).
4. **Grounded RAG Chat (`/api/v1/chat`)**:
   - Queries Qdrant with mandatory `userId` and `isActive: true` payload filters.
   - Applies a cosine similarity floor (`0.35`) so the assistant declines to guess when evidence is missing, and returns structured citations (`fileName`, `version`, `page`, `excerpt`, `score`).

## Quick Start (Docker)
```bash
cp .env.example .env
# Fill in JWT_SECRET (32+ chars), DB_PASSWORD, DB_ROOT_PASSWORD, GEMINI_API_KEY
docker compose up --build -d
```
The API is served at `http://localhost:5000/api/v1`.

## Operations
- **Logging**: structured JSON logs on stdout (Winston), one `request completed` line per request with a `requestId`
  (also returned as the `X-Request-Id` header and in every error body). Sensitive fields (passwords, tokens, API keys)
  are redacted. Control with `LOG_LEVEL`; set `LOG_TO_FILE=true` to also write rotating files under `logs/`.
- **Health**: `GET /api/v1/health` (liveness) and `GET /api/v1/ready` (checks MySQL + Qdrant; returns 503 if either is down).
- **Graceful shutdown**: SIGTERM/SIGINT stops accepting requests, drains in-flight ones, then closes the DB pool.
- **Cookie auth & CSRF**: browsers must call the API with credentials (`fetch(..., { credentials: 'include' })`).
  State-changing requests that carry the session cookie must send `X-Requested-With: fetch` and come from an origin listed in
  `CORS_ORIGIN`. Use `POST /api/v1/auth/logout` to clear the session. Cookie options: `COOKIE_SECURE`, `COOKIE_SAMESITE`, `COOKIE_DOMAIN`.
  For API tools such as Postman, log in through `/auth/login` and let the cookie jar send the cookie and the header.
- **Rate limits**: global, plus stricter limits on login/register, chat and upload.
- **Schema**: `DB_AUTO_SYNC=true` creates tables on boot. For real production set it to `false` and manage the schema with migrations.
- **Behind a proxy**: set `TRUST_PROXY=1` so rate limiting and logs see the real client IP.

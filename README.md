# ViralLens — Document Chat Backend

A grounded Retrieval-Augmented Generation (RAG) backend built with **TypeScript, Express, MySQL (Sequelize), Qdrant, and Gemini**. Users can register, upload PDFs, and ask questions answered strictly from their own active documents with page-level citations.

---

## 1. How to Run It

### Option A: One-Command Docker Start (Recommended)
```bash
cp .env.example .env
# Fill in JWT_SECRET (32+ chars), DB_PASSWORD, DB_ROOT_PASSWORD, GEMINI_API_KEY
docker compose up --build -d
```
The API starts at `http://localhost:5000/api/v1` (with MySQL and Qdrant wired via Docker Compose).

### Option B: Local Node.js Development
1. Ensure MySQL 8+ and Qdrant are running locally (or configure Qdrant Cloud / cloud MySQL in `.env`).
2. Install dependencies and start the dev server:
   ```bash
   cp .env.example .env
   npm install
   npm run dev
   ```

---

## 2. How It Works

1. **Authentication & Session Security**: Passwords are hashed with `bcryptjs`. Login/signup issues a stateless JWT stored inside an **`httpOnly`, `Secure`, `SameSite` cookie (`vl_session`)**—never exposed to `localStorage` or JavaScript. State-changing cookie requests also require an `X-Requested-With: fetch` header and a whitelisted `CORS_ORIGIN`.
2. **PDF Ingestion & Versioning**: Uploaded PDFs (up to 25 MB) are validated, parsed page-by-page to preserve page numbers and table rows, and split into overlapping chunks. Re-uploading a file with the same filename marks the older version `isActive = false` in MySQL and deletes its vectors from Qdrant so stale facts never leak into answers.
3. **Strict Tenant Isolation**: Every Qdrant vector stores `{ userId, documentId, fileName, version, page, chunkIndex, isActive, text }`. Queries always filter by `userId` and `isActive: true`.
4. **Grounded RAG & Citations**: User questions are embedded with `gemini-embedding-001` (768 dimensions) and searched in Qdrant. A cosine similarity floor (`0.35`) ensures the model (`gemini-3.5-flash-lite`) declines to guess when evidence is missing, returning structured citations (`fileName`, `version`, `page`, `excerpt`, `score`).

---

## 3. API Routes

Base URL: `/api/v1`

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Public | Liveness check (`200 OK`). |
| `GET` | `/ready` | Public | Readiness check verifying MySQL and Qdrant connections (`503` if degraded). |
| `POST` | `/auth/register` | Public | Create a new user account and set the `vl_session` cookie. |
| `POST` | `/auth/login` | Public | Authenticate user and set the `vl_session` cookie. |
| `POST` | `/auth/logout` | Cookie | Clear the `vl_session` cookie. |
| `GET` | `/auth/me` | Cookie | Return the currently authenticated user's profile. |
| `POST` | `/documents/upload` | Cookie | Upload a strict PDF (`multipart/form-data`, field: `file`), chunk, embed, and index it. |
| `GET` | `/documents` | Cookie | List the authenticated user's active uploaded documents. |
| `DELETE` | `/documents/:id` | Cookie | Delete a document from Qdrant, disk storage, and MySQL. |
| `POST` | `/chat` | Cookie | Ask a question across all active user PDFs or scoped to a `documentId`, returning an answer + citations. |
| `GET` | `/chat/history` | Cookie | Retrieve persisted user and assistant chat messages (supports `?documentId=` filtering). |

*(Note: Browser clients must send `credentials: 'include'` and include `X-Requested-With: fetch` on `POST`/`DELETE` routes.)*

---

## 4. Architecture Decisions & Trade-offs

* **`httpOnly` Cookie Auth + Custom Header CSRF Check vs. Bearer Tokens in `localStorage`**: Chosen to protect JWTs from XSS attacks while keeping the backend stateless. The trade-off is slightly stricter CORS (`CORS_ORIGIN`) and client fetch configuration (`credentials: 'include'` + `X-Requested-With: fetch`).
* **Hard Replace on Re-upload vs. Multi-Version Search**: Marking old versions `isActive = false` and purging their Qdrant vectors prevents contradictory answers from outdated policies. The trade-off is that users cannot query historical versions of the same file.
* **Cosine Similarity Floor (`0.35`) + Strict Grounding Prompt**: Prioritizes precision over recall so the assistant admits *"I don't know"* rather than hallucinating. The trade-off is that heavily paraphrased questions may occasionally miss relevant chunks if similarity drops below `0.35`.
* **MySQL + Qdrant Split**: Keeps relational integrity (users, document metadata, chat history) in MySQL while offloading fast filtered vector search to Qdrant, at the cost of maintaining dual-write consistency during upload and deletion.

---

## 5. What I Chose Not to Build (and Why)

* **OCR for Scanned/Image-Only PDFs**: Adds heavy native dependencies (Tesseract/Poppler) and slow latency; scoped ingestion to selectable-text PDFs to keep Docker builds fast and deterministic.
* **Streaming Responses (SSE)**: Standard JSON responses keep citation parsing, error handling, and chat history persistence atomic and predictable within the take-home scope.
* **Background Job Queue (BullMQ / Redis)**: Synchronous ingestion is sufficient for single-user PDFs up to 25 MB and avoids adding Redis infrastructure overhead.
* **Multi-Format Ingestion (DOCX, CSV, HTML)**: Enforced strict PDF-only validation to guarantee reliable page-number attribution in citations.

---

## 6. Biggest Risks in This Product

1. **Dual-Write Drift Between MySQL and Qdrant**: If Qdrant deletion or indexing fails mid-request after a MySQL write (or vice versa), orphaned vectors or incomplete documents could occur without a reconciliation worker or outbox pattern.
2. **Synchronous Upload Latency on Large PDFs**: Parsing, chunking, and batch-embedding a dense 25 MB PDF inside an HTTP request risks gateway timeouts under concurrent traffic.
3. **Chunk Boundary & Table Fragmentation**: Complex multi-column PDFs or large tables split across chunk boundaries can lose row/header context, reducing retrieval accuracy.
4. **Prompt Injection Inside Uploaded PDFs**: Malicious text embedded inside a user-uploaded PDF could attempt to override system instructions if strict system/user role separation isn't maintained.

---

## 7. AI Setup & Reflection

* **Setup & Rules**: Built using AI coding assistance guided by strict architectural constraints: TypeScript strict mode, layered separation (`routes` → `controllers` → `services` → `models`), mandatory tenant filtering (`userId` + `isActive`) on every vector query, and explicit schema/API contracts.
* **Where the AI Was Wrong & How I Caught It**:
  * **The Bug**: During Qdrant integration and Gemini embedding setup, the AI initially generated calls using legacy Qdrant `search()` signatures and mismatched embedding dimensions (`1536` / default `3072` instead of `768`), and used a non-existent Gemini model string.
  * **How I Caught It**: Running end-to-end integration tests against a live Qdrant collection immediately threw vector dimension mismatch errors and `404` model errors on the API call. I inspected the Qdrant collection config (`size: 768`), pinned `gemini-embedding-001` with `outputDimensionality: 768` alongside `gemini-3.5-flash-lite`, updated the client call to `qdrant.query()`, and verified grounded abstention using a negative test case (*"Who is Northstar's CEO?"* against a test handbook that intentionally omits the CEO).

---

## 8. Operations Notes

* **Logging**: Structured JSON logs via Winston with `X-Request-Id` correlation headers and automatic redaction of secrets/tokens.
* **Graceful Shutdown**: Handles `SIGTERM`/`SIGINT` by draining in-flight HTTP requests before closing the MySQL connection pool.
* **Production Schema**: Set `DB_AUTO_SYNC=false` in production and manage schema changes via explicit migrations.

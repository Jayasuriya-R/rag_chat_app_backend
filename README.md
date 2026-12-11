# ViralLens Take-Home — Document Chat Backend (TypeScript + Express + MySQL + Qdrant)

## Architecture & Flow
1. **Authentication (`/api/v1/auth`)**: Users register/login with `bcryptjs` password hashing and stateless JWTs (`Authorization: Bearer <token>`).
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

## Quick Start (One Command)
```bash
cp .env.example .env
# Add your GEMINI_API_KEY to .env
docker compose up --build
```
The API will be live at `http://localhost:5000`.

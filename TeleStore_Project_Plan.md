# TeleStore: Full Project Plan
### A Cost-Optimized Cloud Storage System Using Telegram Infrastructure with AI-Based File Retrieval

---

## Table of Contents
1. [Project Overview & Academic Framing](#1-project-overview--academic-framing)
2. [System Architecture](#2-system-architecture)
3. [Module Breakdown](#3-module-breakdown)
4. [Database Design](#4-database-design)
5. [API Specification](#5-api-specification)
6. [Key Algorithms](#6-key-algorithms)
7. [AI-Powered Search Layer](#7-ai-powered-search-layer)
8. [Frontend Design](#8-frontend-design)
9. [Implementation Timeline (24 Weeks)](#9-implementation-timeline-24-weeks)
10. [Research & Benchmarking Component](#10-research--benchmarking-component)
11. [Deployment Architecture](#11-deployment-architecture)
12. [Risk Register & Mitigations](#12-risk-register--mitigations)
13. [Academic Deliverables Checklist](#13-academic-deliverables-checklist)

---

## 1. Project Overview & Academic Framing

### Title
**TeleStore: A Cost-Optimized Cloud Storage Architecture Leveraging Messaging Platform Infrastructure with AI-Enhanced Semantic Retrieval**

### Problem Statement
Commercial cloud storage solutions (AWS S3, Google Drive, Dropbox) impose significant cost barriers for individual developers and small-scale deployments. Meanwhile, messaging platforms like Telegram maintain large-scale file infrastructure with generous storage APIs. This project investigates whether a messaging platform's file-hosting infrastructure can serve as a viable, low-cost backend for a cloud storage system — and what engineering work is required to close the gap between a messaging API and a proper storage service.

### Research Questions
1. Can Telegram's MTProto API serve as a performant object storage backend?
2. What deduplication, chunking, and encryption strategies are necessary to make it production-worthy?
3. How does TeleStore compare against AWS S3 and Google Drive API on latency, throughput, and effective cost?
4. How effective is hybrid semantic + keyword search for personal file retrieval compared to conventional filename search?

### Key Contributions
- Novel application of messaging infrastructure as an object storage layer
- A deduplication-aware, client-side-encrypted chunked upload pipeline
- Hybrid BM25 + vector embedding search over unstructured personal files
- Empirical benchmarking study comparing unconventional vs. conventional cloud storage

### Scope Boundaries
**In scope:**
- File upload, download, rename, delete
- Folder hierarchy
- Chunked upload for large files (>20 MB)
- SHA-256 deduplication
- AES-256-GCM client-side encryption
- Text extraction and AI-powered semantic search
- Benchmarking vs. S3 and Google Drive API

**Out of scope (future work):**
- Real-time collaboration
- File sharing between users
- Mobile native apps
- Video streaming

---

## 2. System Architecture

### High-Level Layer Diagram

```
┌─────────────────────────────────────────────┐
│                  CLIENT LAYER               │
│    React SPA  ·  Drag-drop UI  ·  Search    │
└────────────────────┬────────────────────────┘
                     │ HTTPS REST
┌────────────────────▼────────────────────────┐
│               API GATEWAY LAYER             │
│       Spring Boot  ·  JWT Auth Filter       │
│       Rate Limiting  ·  Request Validation  │
└──┬──────────┬─────────────┬────────────────-┘
   │          │             │
┌──▼──┐  ┌───▼────┐  ┌─────▼──────┐
│Auth │  │ File   │  │  Search    │
│Svc  │  │ Engine │  │  Service   │
└──┬──┘  └───┬────┘  └─────┬──────┘
   │         │             │
   │    ┌────▼──────────────▼───────────────┐
   │    │         CORE ENGINE LAYER         │
   │    │  Chunker · Deduplicator ·         │
   │    │  Encryptor · Telegram Bridge      │
   │    └────┬──────────────┬───────────────┘
   │         │              │
┌──▼─────────▼──┐    ┌──────▼──────┐
│  STORAGE LAYER│    │  AI LAYER   │
│  MongoDB       │    │  Embeddings │
│  Redis (cache) │    │  Vector DB  │
│  Telegram Ch.  │    │  LLM Search │
└───────────────┘    └─────────────┘
```

### Component Interactions

| Component | Responsibility | Technology |
|---|---|---|
| React SPA | User interface, upload progress, search | React 18, TailwindCSS |
| API Gateway | Request routing, auth, rate limiting | Spring Boot 3, Spring Security |
| Auth Service | JWT issuance, refresh, user registration | Spring Security, BCrypt |
| File Engine | Orchestrates upload/download pipeline | Java 21 |
| Chunking Module | Splits large files into 50 MB chunks | Custom Java |
| Deduplication Module | SHA-256 hash lookup before upload | Java, MongoDB |
| Encryption Module | AES-256-GCM per-file encryption | Java Cryptography API |
| Telegram Bridge | MTProto session management, send/receive | Telegram4J / Telethon |
| Search Service | Hybrid semantic + keyword search | Spring, Qdrant/Atlas |
| MongoDB | File metadata, user data, chunk manifests | MongoDB Atlas |
| Redis | Session cache, upload state, rate limiting | Upstash Redis |
| Telegram Channel | Actual file blob storage | Telegram MTProto |
| Vector Store | Embedding storage for semantic search | Qdrant or MongoDB Atlas Vector |

---

## 3. Module Breakdown

### 3.1 Authentication Module

**Responsibilities:**
- User registration with email + password
- Password hashing with BCrypt (cost factor 12)
- JWT access token (15-minute expiry) + refresh token (7-day expiry)
- Refresh token rotation (invalidate old on use)
- Telegram session string storage (encrypted at rest)

**Flow:**
```
POST /auth/register
  → Validate email uniqueness
  → Hash password (BCrypt 12)
  → Create user document in MongoDB
  → Return JWT pair

POST /auth/login
  → Lookup user by email
  → BCrypt.verify(inputPassword, storedHash)
  → Issue JWT access + refresh token
  → Store refresh token hash in Redis (TTL 7d)

GET /auth/me (Bearer token required)
  → Validate JWT signature + expiry
  → Return user profile
```

**JWT Payload:**
```json
{
  "sub": "userId",
  "email": "user@example.com",
  "iat": 1700000000,
  "exp": 1700000900
}
```

---

### 3.2 File Engine

The heart of the system. Orchestrates the upload pipeline from receipt to Telegram storage.

**Upload Pipeline:**
```
Client → multipart/form-data POST
  ↓
1. Receive file in chunks (streaming, no full-file buffering)
  ↓
2. Compute SHA-256 hash on the fly as bytes stream in
  ↓
3. Check hash against MongoDB deduplication index
  → If match found: create new file record pointing to existing chunks → DONE
  ↓
4. If no match: buffer to temp disk (Redis or /tmp)
  ↓
5. Split into 50 MB chunks
  ↓
6. Encrypt each chunk: AES-256-GCM with random IV per chunk
  ↓
7. Upload chunks to Telegram sequentially (or parallel with rate-limit guard)
  ↓
8. Collect Telegram message IDs per chunk
  ↓
9. Write chunk manifest + file metadata to MongoDB
  ↓
10. Delete temp files, return fileId to client
```

**Download Pipeline:**
```
GET /files/{fileId}/download
  ↓
1. Load chunk manifest from MongoDB
  ↓
2. For each chunk: fetch message from Telegram by message ID
  ↓
3. Decrypt each chunk: AES-256-GCM with stored IV + key
  ↓
4. Stream reassembled bytes to client (chunked HTTP response)
  → No full-file buffering in memory
```

---

### 3.3 Telegram Bridge

This is the lowest layer that talks to Telegram's MTProto API.

**Session Strategy:**
Use a single Telegram user account (operator-owned) for the initial build. Each user's files go into a dedicated private channel created programmatically. The app controls access — Telegram never knows who uploaded what.

```
TelegramBridge
  ├── createChannel(userId) → channelId
  ├── uploadFileToChannel(channelId, bytes, fileName) → messageId
  ├── downloadFileFromChannel(channelId, messageId) → bytes
  └── deleteMessage(channelId, messageId) → void
```

**Why Telethon first, Telegram4J for production:**
Telethon (Python) has better documentation and faster iteration for prototyping. Once the upload/download flow is proven, migrate to Telegram4J for the Java service. Both speak MTProto.

**Rate Limit Guards:**
Telegram's FloodWait errors are common during bulk uploads. The bridge must:
- Catch `FloodWaitError` and back off for `flood.seconds + 2`
- Implement token bucket rate limiting on the Java side before calls reach the bridge
- Never retry more than 5 times per operation

**Chunk Size Selection:**
- Telegram's MTProto upload part size: 512 KB per MTProto part
- Application-level chunk size: 50 MB (100 × 512 KB MTProto parts)
- This is well below Telegram's file size limits and keeps memory usage predictable

---

### 3.4 Deduplication Module

**Algorithm: Content-Addressed Storage (CAS)**

Before any upload, compute SHA-256 of the plaintext (pre-encryption) file:

```java
public String computeSHA256(InputStream stream) throws Exception {
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    byte[] buffer = new byte[8192];
    int bytesRead;
    while ((bytesRead = stream.read(buffer)) != -1) {
        digest.update(buffer, 0, bytesRead);
    }
    return HexFormat.of().formatHex(digest.digest());
}
```

Lookup in MongoDB:
```javascript
db.files.findOne({
  "sha256Hash": "<computed-hash>",
  "isDeleted": false
})
```

If found: create a new `FileRecord` document pointing to the **same** `chunks` array (Telegram message IDs) from the existing record. No re-upload needed.

**Copy-on-Write:** If the user later "modifies" a deduplicated file, clone the chunks into new Telegram messages before writing changes. This prevents one user's modifications affecting another user who shares the same hash.

**Storage Savings Metric:** Track `bytesStoredActual` vs `bytesStoredLogical` per user. Report savings in the dashboard and in your benchmarking paper.

---

### 3.5 Encryption Module

**Scheme: AES-256-GCM (Authenticated Encryption)**

Why GCM over CBC:
- GCM provides both confidentiality AND integrity (no need for separate HMAC)
- Detects tampered ciphertext before decryption
- Standard recommendation for modern symmetric encryption

**Key Hierarchy:**
```
User Master Key (MK)
  └── Derived from password via PBKDF2-HMAC-SHA256
       └── Per-File Encryption Key (FK) [randomly generated]
            └── Encrypted FK stored in MongoDB (encrypted with MK)
                 └── File chunks encrypted with FK
```

This is zero-knowledge architecture: the server stores only the encrypted file key. It cannot decrypt files without the user's password.

**Encryption code sketch:**
```java
public EncryptedResult encrypt(byte[] plaintext, byte[] fileKey) throws Exception {
    byte[] iv = new byte[12]; // 96-bit IV for GCM
    SecureRandom.getInstanceStrong().nextBytes(iv);

    Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
    GCMParameterSpec spec = new GCMParameterSpec(128, iv); // 128-bit auth tag
    SecretKeySpec keySpec = new SecretKeySpec(fileKey, "AES");
    cipher.init(Cipher.ENCRYPT_MODE, keySpec, spec);

    byte[] ciphertext = cipher.doFinal(plaintext);
    return new EncryptedResult(ciphertext, iv);
}
```

**Key derivation for master key:**
```java
// Run once at registration or login
PBEKeySpec spec = new PBEKeySpec(
    password.toCharArray(),
    userSalt,           // stored in MongoDB
    310_000,            // OWASP 2023 recommended iterations
    256                 // key length in bits
);
SecretKeyFactory factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");
byte[] masterKey = factory.generateSecret(spec).getEncoded();
```

---

## 4. Database Design

### Collections Overview

**users**
```json
{
  "_id": "ObjectId",
  "email": "string (unique, indexed)",
  "passwordHash": "string (BCrypt)",
  "salt": "string (PBKDF2 salt for master key derivation)",
  "channelId": "long (Telegram channel ID)",
  "storageUsedBytes": "long",
  "storageLogicalBytes": "long",
  "createdAt": "Date",
  "lastLoginAt": "Date",
  "settings": {
    "encryptionEnabled": "boolean (default true)",
    "deduplicationEnabled": "boolean (default true)"
  }
}
```

**files**
```json
{
  "_id": "ObjectId",
  "userId": "ObjectId (ref: users, indexed)",
  "originalName": "string (indexed for text search)",
  "mimeType": "string",
  "sizeBytes": "long",
  "sha256Hash": "string (indexed, for dedup lookup)",
  "encryptedFileKey": "string (base64, AES-256-GCM encrypted with master key)",
  "folderId": "ObjectId (ref: folders, nullable)",
  "isChunked": "boolean",
  "chunks": [
    {
      "chunkIndex": "int",
      "telegramMessageId": "long",
      "sizeBytes": "int",
      "iv": "string (base64, GCM IV for this chunk)"
    }
  ],
  "tags": ["string"],
  "extractedText": "string (full text from doc/pdf, for search)",
  "embeddingId": "string (ref in vector store)",
  "thumbnailUrl": "string (nullable, for images)",
  "isDeleted": "boolean (soft delete)",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

**folders**
```json
{
  "_id": "ObjectId",
  "userId": "ObjectId (ref: users, indexed)",
  "name": "string",
  "parentId": "ObjectId (ref: folders, nullable = root)",
  "path": "string (e.g. /documents/university/year3)",
  "createdAt": "Date"
}
```

**upload_sessions** (temporary, TTL index 24h)
```json
{
  "_id": "string (uploadId, UUID)",
  "userId": "ObjectId",
  "fileName": "string",
  "totalSizeBytes": "long",
  "totalChunks": "int",
  "receivedChunks": ["int"],
  "tempPaths": ["string"],
  "status": "string (pending | assembling | uploading_telegram | complete | failed)",
  "createdAt": "Date (TTL index)"
}
```

### Key Indexes

```javascript
// Deduplication lookup (most performance-critical)
db.files.createIndex({ "sha256Hash": 1, "isDeleted": 1 })

// User's file listing
db.files.createIndex({ "userId": 1, "folderId": 1, "isDeleted": 1, "createdAt": -1 })

// Full-text search on file names and extracted text
db.files.createIndex({ "originalName": "text", "extractedText": "text" })

// Tag search
db.files.createIndex({ "userId": 1, "tags": 1 })

// Upload session TTL
db.upload_sessions.createIndex({ "createdAt": 1 }, { expireAfterSeconds: 86400 })

// Folder path lookup
db.folders.createIndex({ "userId": 1, "path": 1 })
```

---

## 5. API Specification

### Base URL: `/api/v1`
All endpoints (except `/auth/*`) require `Authorization: Bearer <jwt>` header.

---

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/auth/register` | Register new user |
| POST | `/auth/login` | Login, receive JWT pair |
| POST | `/auth/refresh` | Exchange refresh token for new access token |
| POST | `/auth/logout` | Revoke refresh token |
| GET | `/auth/me` | Get current user profile |

**POST /auth/register — Request:**
```json
{
  "email": "user@example.com",
  "password": "securepassword123"
}
```
**Response 201:**
```json
{
  "userId": "abc123",
  "email": "user@example.com",
  "accessToken": "eyJhbGci...",
  "refreshToken": "dGhpcyBp..."
}
```

---

### Files

| Method | Endpoint | Description |
|---|---|---|
| POST | `/files/upload/initiate` | Start a chunked upload session |
| PUT | `/files/upload/{uploadId}/chunk/{chunkIndex}` | Upload a single chunk |
| POST | `/files/upload/{uploadId}/complete` | Finalize and trigger Telegram upload |
| GET | `/files` | List files (with filtering, pagination) |
| GET | `/files/{fileId}` | Get file metadata |
| GET | `/files/{fileId}/download` | Stream file download |
| PUT | `/files/{fileId}` | Rename or move file |
| DELETE | `/files/{fileId}` | Soft delete file |
| DELETE | `/files/{fileId}/permanent` | Permanent delete (frees Telegram storage) |
| GET | `/files/{fileId}/thumbnail` | Get image thumbnail |

**POST /files/upload/initiate — Request:**
```json
{
  "fileName": "lecture-notes.pdf",
  "mimeType": "application/pdf",
  "totalSizeBytes": 157286400,
  "sha256Hash": "a3f5b2c1..."
}
```
**Response 200 — dedup hit:**
```json
{
  "status": "duplicate",
  "fileId": "existingFileId123",
  "message": "File already exists. New record created."
}
```
**Response 200 — new upload:**
```json
{
  "uploadId": "upload-uuid-here",
  "chunkSizeBytes": 52428800,
  "totalChunks": 3,
  "presignedChunkUrls": null
}
```

**GET /files — Query Parameters:**
```
?folderId=<id>        Filter by folder (omit for root)
&page=0               Zero-indexed page
&size=50              Items per page
&sortBy=createdAt     createdAt | name | size
&order=desc           asc | desc
&mimeType=application/pdf   Filter by MIME type
&tags=university,notes      Filter by tags (comma-separated)
```

---

### Folders

| Method | Endpoint | Description |
|---|---|---|
| POST | `/folders` | Create folder |
| GET | `/folders` | List all folders (tree) |
| GET | `/folders/{folderId}` | Get folder contents |
| PUT | `/folders/{folderId}` | Rename folder |
| DELETE | `/folders/{folderId}` | Delete folder (and move files to root) |

---

### Search

| Method | Endpoint | Description |
|---|---|---|
| GET | `/search?q=<query>` | Keyword search on file names and extracted text |
| POST | `/search/semantic` | Vector similarity search using natural language |
| POST | `/search/hybrid` | Combined BM25 + semantic search (recommended) |

**POST /search/hybrid — Request:**
```json
{
  "query": "algorithms lecture from last semester",
  "topK": 10,
  "filters": {
    "mimeType": "application/pdf",
    "dateFrom": "2024-01-01"
  }
}
```
**Response 200:**
```json
{
  "results": [
    {
      "fileId": "abc123",
      "fileName": "DSA-lecture-5.pdf",
      "relevanceScore": 0.92,
      "snippet": "...binary search trees and their time complexity...",
      "matchType": "semantic"
    }
  ],
  "totalResults": 3,
  "searchTimeMs": 87
}
```

---

### Storage Stats

| Method | Endpoint | Description |
|---|---|---|
| GET | `/stats` | Storage used, file count, dedup savings |
| GET | `/stats/breakdown` | Usage by file type |

---

## 6. Key Algorithms

### 6.1 Chunked Upload Algorithm

```
function initiateUpload(file):
    hash = sha256(file)
    check dedup → if hit: create reference record, return
    uploadId = UUID.random()
    chunkCount = ceil(file.size / CHUNK_SIZE_50MB)
    save UploadSession(uploadId, chunkCount, status=PENDING) → Redis (TTL 24h)
    return { uploadId, chunkCount }

function receiveChunk(uploadId, chunkIndex, chunkBytes):
    validate chunkIndex not already received
    validate chunk size ≤ CHUNK_SIZE_50MB + 1
    write chunk to /tmp/{uploadId}/chunk_{chunkIndex}
    mark chunkIndex received in UploadSession
    if all chunks received:
        trigger completeUpload(uploadId) async

function completeUpload(uploadId):
    session = load UploadSession from Redis
    reassemble = concat chunks in order from /tmp
    for each chunk in [0..totalChunks):
        chunkBytes = read /tmp/{uploadId}/chunk_{i}
        (ciphertext, iv) = encrypt(chunkBytes, fileKey)
        messageId = telegramBridge.upload(userId, ciphertext, "chunk_i")
        chunkManifest.add({ index: i, messageId, iv })
    save FileRecord(userId, fileName, chunkManifest) → MongoDB
    cleanup /tmp/{uploadId}/
    return fileId
```

**Parallel chunk upload optimization:**
For large files (>5 chunks), upload up to 3 chunks in parallel using ExecutorService. Guard with a semaphore to prevent Telegram FloodWait:

```java
Semaphore telegramSemaphore = new Semaphore(3); // max 3 concurrent uploads

ExecutorService pool = Executors.newFixedThreadPool(3);
List<Future<ChunkResult>> futures = new ArrayList<>();

for (int i = 0; i < totalChunks; i++) {
    final int chunkIndex = i;
    futures.add(pool.submit(() -> {
        telegramSemaphore.acquire();
        try {
            return uploadSingleChunk(uploadId, chunkIndex);
        } finally {
            telegramSemaphore.release();
        }
    }));
}
// Collect results, maintaining order
```

---

### 6.2 Chunked Download & Reassembly

```java
public void streamFileToClient(String fileId, HttpServletResponse response) {
    FileRecord record = fileRepo.findById(fileId);
    response.setContentType(record.getMimeType());
    response.setHeader("Content-Disposition",
        "attachment; filename=\"" + record.getOriginalName() + "\"");

    try (OutputStream out = response.getOutputStream()) {
        for (ChunkInfo chunk : record.getChunks()) {
            // Download from Telegram
            byte[] encryptedBytes = telegramBridge.downloadMessage(
                record.getUserChannelId(),
                chunk.getTelegramMessageId()
            );
            // Decrypt in-place
            byte[] plainBytes = encryptionModule.decrypt(
                encryptedBytes,
                chunk.getIv(),
                loadFileKey(record)  // derive from user session
            );
            // Stream directly to client, never accumulate full file
            out.write(plainBytes);
            out.flush();
        }
    }
}
```

---

### 6.3 Deduplication Hash Pipeline

The key is computing the SHA-256 hash **while streaming** the upload, so no second pass is needed:

```java
public class HashingInputStream extends FilterInputStream {
    private final MessageDigest digest;

    public HashingInputStream(InputStream in) throws NoSuchAlgorithmException {
        super(in);
        this.digest = MessageDigest.getInstance("SHA-256");
    }

    @Override
    public int read(byte[] b, int off, int len) throws IOException {
        int result = super.read(b, off, len);
        if (result != -1) {
            digest.update(b, off, result);
        }
        return result;
    }

    public String getHashHex() {
        return HexFormat.of().formatHex(digest.digest());
    }
}
```

Usage in upload controller:
```java
HashingInputStream hashStream = new HashingInputStream(uploadedFileStream);
// ... process hashStream (write to temp file) ...
String fileHash = hashStream.getHashHex(); // computed for free during write
Optional<FileRecord> existing = fileRepo.findByHash(fileHash);
if (existing.isPresent()) {
    // Create reference record, skip Telegram upload entirely
    return createDedupRecord(userId, fileName, existing.get());
}
```

---

## 7. AI-Powered Search Layer

### 7.1 Text Extraction Pipeline

When a file is uploaded, a background job extracts readable text for search indexing.

**Supported extraction:**
| MIME type | Tool |
|---|---|
| application/pdf | Apache PDFBox |
| application/vnd.openxmlformats-officedocument.wordprocessingml.document (.docx) | Apache POI |
| text/plain, text/markdown | Direct read |
| image/png, image/jpeg | Tesseract OCR (optional) |
| Other | Filename + tags only |

```java
@Component
public class TextExtractionService {
    public String extractText(String filePath, String mimeType) {
        return switch (mimeType) {
            case "application/pdf" -> extractFromPdf(filePath);
            case "application/vnd.openxmlformats..." -> extractFromDocx(filePath);
            case "text/plain", "text/markdown" -> readTextFile(filePath);
            default -> "";
        };
    }

    private String extractFromPdf(String path) {
        try (PDDocument doc = PDDocument.load(new File(path))) {
            PDFTextStripper stripper = new PDFTextStripper();
            return stripper.getText(doc);
        }
    }
}
```

### 7.2 Embedding Generation

After text extraction, generate a vector embedding and store it in the vector database.

**Model choice:**
- Option A (free, local): `sentence-transformers/all-MiniLM-L6-v2` via ONNX Runtime in Java (384-dim vectors)
- Option B (easy, paid): OpenAI `text-embedding-ada-002` API (1536-dim vectors, ~$0.10 per million tokens)

Recommended for the project: **Option A** (zero cost, runs locally, academically defensible as a contribution).

```java
// Using Djl (Deep Java Library) with ONNX backend
public float[] generateEmbedding(String text) {
    // Truncate to 512 tokens (model limit)
    String truncated = truncateToTokens(text, 512);
    try (Predictor<String, float[]> predictor = model.newPredictor()) {
        return predictor.predict(truncated);
    }
}
```

### 7.3 Vector Storage

Use **Qdrant** (open source, runs in Docker) or **MongoDB Atlas Vector Search** (simpler if already on Atlas).

**Qdrant collection setup:**
```python
client.recreate_collection(
    collection_name="file_embeddings",
    vectors_config=VectorParams(size=384, distance=Distance.COSINE),
)
```

**Upsert embedding after upload:**
```python
client.upsert(
    collection_name="file_embeddings",
    points=[PointStruct(
        id=file_id,
        vector=embedding,
        payload={"userId": user_id, "fileName": file_name}
    )]
)
```

### 7.4 Hybrid Search Pipeline (BM25 + Vector)

The search service executes both search types and merges results using **Reciprocal Rank Fusion (RRF)**:

```
function hybridSearch(userId, query, topK):
    // Stage 1: Keyword search (MongoDB text index)
    keywordResults = mongo.files.find({
        $text: { $search: query },
        userId: userId
    }).sort({ score: { $meta: "textScore" } }).limit(topK * 2)

    // Stage 2: Semantic search (vector similarity)
    queryEmbedding = embeddingService.embed(query)
    semanticResults = qdrant.search(
        collection="file_embeddings",
        queryVector=queryEmbedding,
        filter={"userId": userId},
        limit=topK * 2
    )

    // Stage 3: Reciprocal Rank Fusion
    return RRF(keywordResults, semanticResults, topK)

function RRF(listA, listB, topK, k=60):
    scores = {}
    for rank, doc in enumerate(listA):
        scores[doc.id] = scores.get(doc.id, 0) + 1/(k + rank + 1)
    for rank, doc in enumerate(listB):
        scores[doc.id] = scores.get(doc.id, 0) + 1/(k + rank + 1)
    return sorted(scores.items(), by=score, desc=True)[:topK]
```

---

## 8. Frontend Design

### 8.1 Pages & Routes

```
/login              Login page
/register           Registration page
/dashboard          Storage stats, recent files, quick upload
/files              File manager (main view)
/files/:folderId    Folder contents
/search             Search results page
/settings           Account & security settings
```

### 8.2 Key Components

```
<App>
  ├── <Navbar>               Upload button, search bar, user menu
  ├── <Sidebar>              Folder tree navigation
  └── <MainContent>
        ├── <FileGrid>       Grid/list toggle, file cards
        ├── <UploadZone>     Drag-drop overlay (react-dropzone)
        ├── <UploadProgress> Per-file progress bars during chunked upload
        ├── <FileCard>       Thumbnail, name, size, actions menu
        ├── <SearchResults>  Ranked search results with snippets
        └── <StorageBar>     Used / logical / saved by dedup
```

### 8.3 Chunked Upload Client Logic

```javascript
async function uploadFile(file) {
  const CHUNK_SIZE = 50 * 1024 * 1024; // 50 MB

  // Step 1: Compute hash
  const hash = await computeSHA256(file);

  // Step 2: Initiate upload session
  const { uploadId, totalChunks } = await api.initiateUpload({
    fileName: file.name,
    mimeType: file.type,
    totalSizeBytes: file.size,
    sha256Hash: hash
  });

  // Step 3: Upload chunks
  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE;
    const chunk = file.slice(start, start + CHUNK_SIZE);

    await api.uploadChunk(uploadId, i, chunk);
    updateProgress((i + 1) / totalChunks * 100);
  }

  // Step 4: Finalize
  const { fileId } = await api.completeUpload(uploadId);
  return fileId;
}

async function computeSHA256(file) {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}
```

### 8.4 State Management

Use **Zustand** (lightweight) or **Redux Toolkit** (if familiar). Key stores:

```
fileStore:      { files, folders, selectedFiles, currentFolderId }
uploadStore:    { activeUploads: Map<uploadId, { progress, status, fileName }> }
searchStore:    { query, results, isLoading }
authStore:      { user, accessToken, isAuthenticated }
```

---

## 9. Implementation Timeline (24 Weeks)

### Phase 1 — Foundation (Weeks 1–4)
**Goal:** Running skeleton app with auth and tiny file uploads

| Week | Tasks |
|---|---|
| 1 | Spring Boot project setup, MongoDB Atlas connection, JWT auth (register/login) |
| 2 | Telegram account setup, Telegram4J/Telethon integration, upload/download 1 small file |
| 3 | File metadata model in MongoDB, basic REST API (upload/list/download) |
| 4 | React frontend skeleton: login, basic file list, upload button |

**Milestone:** Can upload a small file via the API and retrieve it.

---

### Phase 2 — Core Engine (Weeks 5–10)
**Goal:** Full production-worthy upload pipeline

| Week | Tasks |
|---|---|
| 5 | Chunking module: split large files into 50 MB pieces, upload each separately |
| 6 | Download: reassemble chunks, stream to client |
| 7 | Deduplication: SHA-256 streaming hash, MongoDB lookup, reference records |
| 8 | Encryption: AES-256-GCM per chunk, key hierarchy (PBKDF2 master key) |
| 9 | Redis integration: upload session state, chunk progress tracking |
| 10 | Folder hierarchy: create/rename/delete folders, move files |

**Milestone:** Chunked, deduplicated, encrypted upload and download working end-to-end.

---

### Phase 3 — AI Search (Weeks 11–16)
**Goal:** Semantic + keyword search working

| Week | Tasks |
|---|---|
| 11 | Apache PDFBox + POI text extraction pipeline |
| 12 | ONNX Runtime integration: all-MiniLM-L6-v2 embedding generation |
| 13 | Qdrant setup + upsert embeddings on file upload |
| 14 | MongoDB text index for keyword search |
| 15 | Hybrid search endpoint: RRF fusion of keyword + semantic results |
| 16 | Search UI in React: search bar, results with snippets, relevance scores |

**Milestone:** Natural language query returns relevant files ranked by hybrid score.

---

### Phase 4 — Frontend Polish (Weeks 17–20)
**Goal:** Usable, polished UI

| Week | Tasks |
|---|---|
| 17 | Drag-and-drop upload zone, per-file progress bars |
| 18 | File grid/list toggle, thumbnails for images, file preview modal |
| 19 | Storage stats dashboard: used / logical / dedup savings |
| 20 | Settings page, tag management, sort/filter UI |

**Milestone:** Full user flow works smoothly in browser.

---

### Phase 5 — Benchmarking (Weeks 21–22)
**Goal:** Empirical results for research component

| Week | Tasks |
|---|---|
| 21 | Build benchmark harness: JMeter or custom Java test runner. Test TeleStore upload/download with file sizes: 1 MB, 10 MB, 100 MB, 500 MB. Measure: throughput, latency, P95 |
| 22 | Repeat tests against AWS S3 (free tier) and Google Drive API. Measure cost per GB. Write findings in a table. |

**Milestone:** Results table ready with p-values for statistical comparison.

---

### Phase 6 — Finalization (Weeks 23–24)
**Goal:** Project report and submission-ready

| Week | Tasks |
|---|---|
| 23 | Docker Compose for local dev, deploy to Railway/Render, write README |
| 24 | Final testing, bug fixes, write project report (see checklist below) |

---

## 10. Research & Benchmarking Component

### 10.1 Hypothesis
> Telegram-backed storage achieves at least 60% of the throughput of S3 at less than 10% of the cost for storage workloads under 10 GB.

### 10.2 Benchmarking Metrics

| Metric | Description | Tool |
|---|---|---|
| Upload throughput | MB/s from client to storage backend | JMeter / custom Java |
| Download throughput | MB/s from storage backend to client | JMeter / custom Java |
| First-byte latency | ms until first byte of response | Apache HttpClient |
| P95 latency | 95th percentile of upload/download time | JMeter |
| Cost per GB/month | Effective storage cost | Manual calculation |
| Dedup savings % | Logical vs. actual bytes stored | Internal telemetry |
| Search recall@10 | Fraction of relevant files in top-10 results | Manual evaluation set |

### 10.3 Test Matrix

| File Size | Count | Expected behavior |
|---|---|---|
| 1 MB | 100 uploads | Single-chunk, fast |
| 10 MB | 50 uploads | Single-chunk, medium |
| 100 MB | 20 uploads | 2-chunk, tests reassembly |
| 500 MB | 5 uploads | 10-chunk, tests parallelism |
| Duplicate files | 50 | Tests dedup hit rate |

### 10.4 Comparison Targets

| System | Measurement | Cost model |
|---|---|---|
| AWS S3 (us-east-1) | via AWS SDK | $0.023/GB/month + request fees |
| Google Drive API | via google-api-java-client | Free up to 15 GB |
| TeleStore | via your own API | ~$0 (operator Telegram Premium ~$5/month) |

### 10.5 Search Quality Evaluation

Build a test set of 50 files with known content. Write 100 natural language queries where the expected results are known. Measure:
- **Recall@K** = (relevant docs in top-K) / (total relevant docs)
- **MRR** (Mean Reciprocal Rank) = mean of (1/rank of first correct result)
- Compare: keyword-only vs. semantic-only vs. hybrid (RRF)

---

## 11. Deployment Architecture

### Development (Local)

```yaml
# docker-compose.yml
services:
  backend:
    build: ./backend
    ports: ["8080:8080"]
    environment:
      - MONGODB_URI=mongodb://mongo:27017/telestore
      - REDIS_URL=redis://redis:6379
      - JWT_SECRET=${JWT_SECRET}
      - TELEGRAM_SESSION=${TELEGRAM_SESSION}

  frontend:
    build: ./frontend
    ports: ["3000:3000"]

  mongo:
    image: mongo:7
    volumes: ["mongo_data:/data/db"]

  redis:
    image: redis:7-alpine

  qdrant:
    image: qdrant/qdrant
    ports: ["6333:6333"]
    volumes: ["qdrant_data:/qdrant/storage"]
```

### Production (Free/Low-Cost)

| Service | Platform | Cost |
|---|---|---|
| Backend (Spring Boot) | Railway | Free tier / $5/month |
| Frontend (React) | Vercel | Free |
| MongoDB | MongoDB Atlas | Free tier (512 MB) |
| Redis | Upstash | Free tier (10K req/day) |
| Vector DB | Qdrant Cloud | Free (1 GB) |
| File Storage | Telegram | ~$0 |

### Environment Variables Required

```
MONGODB_URI          MongoDB Atlas connection string
REDIS_URL            Upstash Redis URL
JWT_SECRET           Strong random string (256 bits)
JWT_EXPIRY_MINUTES   15
JWT_REFRESH_DAYS     7
TELEGRAM_API_ID      From my.telegram.org
TELEGRAM_API_HASH    From my.telegram.org
TELEGRAM_SESSION     MTProto session string
QDRANT_URL           Qdrant cloud URL
QDRANT_API_KEY       Qdrant API key
ENCRYPTION_ENABLED   true
```

---

## 12. Risk Register & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Telegram bans operator account | Medium | High | Use secondary account for dev; document as known limitation in report; rate-limit all API calls |
| Telegram FloodWait on bulk upload | High | Medium | Exponential backoff, token bucket rate limiter, async queue |
| MTProto session expiry | Medium | Medium | Persist session string encrypted in DB; auto-reconnect logic |
| Telegram ToS violation | Medium | High | Clearly document this is a research prototype, not commercial product |
| Large file upload OOM | Low | High | Stream chunks, never buffer full file in memory; test with 1 GB files early |
| AES key loss = permanent file loss | Low | Critical | Key derivation is deterministic from password; document that password loss = data loss |
| MongoDB storage full (free tier 512 MB) | Medium | Medium | Extracted text truncated to 5000 chars; embeddings stored in Qdrant not Mongo |
| Qdrant index drift | Low | Low | Rebuild embeddings endpoint; nightly consistency check job |
| Chunked upload partial failure | Medium | Medium | Upload session TTL cleans up partial uploads; client retries from last received chunk |

---

## 13. Academic Deliverables Checklist

### Report Structure (suggested)
```
Chapter 1: Introduction
  1.1 Motivation
  1.2 Problem Statement
  1.3 Research Questions
  1.4 Contributions
  1.5 Report Structure

Chapter 2: Literature Review
  2.1 Cloud Storage Systems (S3, GCS, Azure Blob)
  2.2 Content-Addressed Storage & Deduplication
  2.3 Client-Side Encryption in Cloud Storage
  2.4 Semantic Search in Personal File Systems
  2.5 Unconventional Storage Backends (related work)

Chapter 3: System Design
  3.1 Architecture Overview
  3.2 Chunking & Deduplication Pipeline
  3.3 Encryption Architecture
  3.4 Telegram Integration Layer
  3.5 AI Search Pipeline

Chapter 4: Implementation
  4.1 Technology Choices & Justification
  4.2 Key Implementation Challenges
  4.3 System Walkthrough

Chapter 5: Evaluation
  5.1 Experimental Setup
  5.2 Storage Performance Results
  5.3 Cost Analysis
  5.4 Search Quality Results
  5.5 Threats to Validity

Chapter 6: Conclusion
  6.1 Answers to Research Questions
  6.2 Limitations
  6.3 Future Work
```

### Code Deliverables
- [ ] Spring Boot backend (GitHub, documented)
- [ ] React frontend (GitHub)
- [ ] Docker Compose for local deployment
- [ ] Benchmark test harness
- [ ] README with setup instructions
- [ ] Postman/Bruno collection for API testing

### Demo Requirements
- [ ] Live demo: upload a 100 MB file end-to-end
- [ ] Live demo: semantic search returning correct result
- [ ] Deduplication demo: upload same file twice, show zero extra Telegram messages
- [ ] Benchmark results table printed in report

---

*Plan version 1.0 — TeleStore Final Year Project*

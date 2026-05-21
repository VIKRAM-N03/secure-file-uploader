# 🛡️ Secure File Uploader

> A cybersecurity-focused file upload service with antivirus scanning, MIME validation, size enforcement, and quarantine logging — built as a security engineering project.

![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)
![ClamAV](https://img.shields.io/badge/ClamAV-scanning-red)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## What It Does

Every file uploaded through this service goes through a security pipeline:

```
FILE RECEIVED → MIME CHECK → SIZE CHECK → CLAMAV SCAN → ACCEPT or QUARANTINE
```

- **MIME validation** — declared type is cross-checked against the file extension
- **Size enforcement** — files over 10MB are rejected before hitting the disk
- **ClamAV antivirus** — every file is scanned for malware before being saved
- **Quarantine** — infected files are moved to an isolated directory and never served
- **Audit log** — every upload event is recorded as a JSONL entry (ACCEPTED / INFECTED / REJECTED)
- **Rate limiting** — protects the API from abuse (50 requests per 15 min per IP)
- **UUID filenames** — original filenames are never written to disk

---

## UI

The drag-and-drop interface runs at `http://localhost:3000`.

**On clean file:**
```
✓ SCAN PASSED — FILE ACCEPTED
STATUS       CLEAN
ORIGINAL     report.pdf
SAVED AS     3f2a1b4c-508e082120fc.pdf
MIME TYPE    application/pdf
SIZE         200.0 KB
TIMESTAMP    2026-05-21T02:26:25.883Z
```

**On infected file:**
```
⚠ THREAT DETECTED — FILE QUARANTINED
STATUS       INFECTED
ACTION       QUARANTINED — NOT SAVED
THREATS      Win.Test.EICAR_HDB-1
```

**On invalid file type or size:**
```
✗ INVALID FILE TYPE
"malware.exe" — type application/x-msdownload is not permitted.
```

---

## Quick Start

### Without Docker

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Set CLAMAV_ENABLED=false if ClamAV is not installed locally

# 3. Start
npm run dev        # development (nodemon)
npm start          # production
```

### With Docker Compose (includes ClamAV)

```bash
docker compose up --build
```

> ClamAV takes ~60–90 seconds on first start to download virus definitions. This is normal.

Open `http://localhost:3000`.

---

## API Reference

### `POST /api/upload`
Upload a single file using field name `file`.

**201 — File accepted and clean**
```json
{
  "message": "File uploaded and scanned successfully.",
  "file": {
    "originalName": "report.pdf",
    "savedAs": "3f2a1b4c-508e082120fc.pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 204800,
    "uploadedAt": "2026-05-21T02:26:25.883Z"
  }
}
```

**422 — Malware detected, file quarantined**
```json
{
  "error": "File rejected: malware detected.",
  "viruses": ["Win.Test.EICAR_HDB-1"]
}
```

**415 — Invalid MIME type**
```json
{ "error": "MIME type \"application/x-msdownload\" is not allowed." }
```

**413 — File too large**
```json
{ "error": "File too large. Max 10MB per file." }
```

---

### `POST /api/upload/multiple`
Upload up to 5 files using field name `files`. Returns per-file results.

**201/207**
```json
{
  "results": [
    { "originalName": "a.png", "savedAs": "uuid.png", "status": "accepted", "mimeType": "image/png", "sizeBytes": 12400 },
    { "originalName": "bad.zip", "status": "rejected", "reason": "malware detected", "viruses": ["..."] }
  ]
}
```

---

### `GET /api/upload/config`
Returns server upload constraints.

### `GET /api/health`
Liveness check — returns `{ "status": "ok" }`.

---

## Configuration

Copy `.env.example` to `.env` and adjust:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP port |
| `MAX_FILE_SIZE_MB` | `10` | Max file size per file |
| `ALLOWED_MIME_TYPES` | see `.env.example` | Comma-separated allowed MIME types |
| `CLAMAV_ENABLED` | `true` | Set `false` to skip scanning (dev only) |
| `CLAMAV_HOST` | `localhost` | ClamAV daemon host |
| `CLAMAV_PORT` | `3310` | ClamAV daemon port |
| `UPLOAD_DIR` | `uploads` | Directory for accepted files |
| `QUARANTINE_DIR` | `quarantine` | Directory for infected files |
| `LOG_DIR` | `logs` | Log directory |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate limit window (15 min) |
| `RATE_LIMIT_MAX_REQUESTS` | `50` | Max requests per window per IP |

---

## Project Structure

```
secure-file-uploader/
├── src/
│   ├── server.js              # Entry point
│   ├── app.js                 # Express app, middleware, rate limiting
│   ├── config/
│   │   └── multer.js          # Storage engine, MIME filter, size limits
│   ├── routes/
│   │   └── upload.js          # /api/upload endpoints
│   ├── services/
│   │   └── scanner.js         # ClamAV integration + quarantine logic
│   └── utils/
│       ├── logger.js          # Winston logger
│       └── auditLog.js        # JSONL audit trail
├── public/
│   └── index.html             # Drag-and-drop UI
├── tests/
│   └── upload.test.js
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── package.json
```

---

## Running Tests

```bash
npm test
```

Tests run with `CLAMAV_ENABLED=false` — no external services required.

---

## Security Notes

- Uploaded files are stored with UUID filenames — original names never touch the disk
- Infected files are moved to `quarantine/` and never served
- The `uploads/` directory is not exposed via static file serving
- Helmet.js sets security headers on all responses
- For production: run behind a reverse proxy (nginx/Caddy) with TLS

---

## License

MIT
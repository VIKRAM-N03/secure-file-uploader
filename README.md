# 🔒 Secure File Uploader

> Upload service with ClamAV scanning, MIME validation, size enforcement, and quarantine logging.

![Node.js](https://img.shields.io/badge/Node.js-20+-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)
![Multer](https://img.shields.io/badge/Multer-1.x-ff69b4)
![ClamAV](https://img.shields.io/badge/ClamAV-scanning-red)
![License](https://img.shields.io/badge/license-MIT-blue)

---

## Features

- **ClamAV antivirus scanning** — every uploaded file is scanned before being accepted
- **MIME type validation** — declared MIME type is cross-checked against the file extension
- **File size enforcement** — configurable per-file and per-request limits
- **Quarantine** — infected files are moved to an isolated directory, never served
- **Structured audit log** — JSONL log of every upload event (ACCEPTED / INFECTED / REJECTED)
- **Rate limiting** — protects the API from abuse
- **Multi-file upload** — up to 5 files per request
- **Demo UI** — drag-and-drop interface served at `/`
- **Docker Compose** — one command to start the app + ClamAV daemon

---

## Quick Start

### Without Docker (ClamAV must be installed locally)

```bash
# 1. Clone and install
git clone https://github.com/YOUR_USERNAME/secure-file-uploader
cd secure-file-uploader
npm install

# 2. Configure
cp .env.example .env
# Edit .env as needed

# 3. Start
npm run dev        # development (nodemon)
npm start          # production
```

### With Docker Compose (recommended)

```bash
docker-compose up --build
```

> ClamAV takes ~60–90 seconds on first start to download virus definitions.

Open `http://localhost:3000` for the demo UI.

---

## API Reference

### `POST /api/upload`

Upload a **single** file.

| Field | Type | Description |
|-------|------|-------------|
| `file` | `multipart/form-data` | The file to upload |

**Response 201 — success**
```json
{
  "message": "File uploaded and scanned successfully.",
  "file": {
    "originalName": "report.pdf",
    "savedAs": "3f2a1b4c-....pdf",
    "mimeType": "application/pdf",
    "sizeBytes": 204800,
    "uploadedAt": "2024-01-15T10:30:00.000Z"
  }
}
```

**Response 422 — infected**
```json
{
  "error": "File rejected: malware detected.",
  "viruses": ["Win.Test.EICAR_HDB-1"]
}
```

---

### `POST /api/upload/multiple`

Upload **up to 5 files** at once using field name `files`.

**Response 201/207**
```json
{
  "results": [
    { "originalName": "a.png", "savedAs": "uuid.png", "status": "accepted", ... },
    { "originalName": "bad.zip", "status": "rejected", "reason": "malware detected", "viruses": [...] }
  ]
}
```

---

### `GET /api/upload/config`

Returns the server's upload constraints.

---

### `GET /api/health`

Liveness check. Returns `{ status: "ok" }`.

---

## Configuration

Copy `.env.example` to `.env` and adjust:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3000` | HTTP port |
| `MAX_FILE_SIZE_MB` | `10` | Max file size per file |
| `ALLOWED_MIME_TYPES` | see `.env.example` | Comma-separated allowed MIME types |
| `CLAMAV_ENABLED` | `true` | Set `false` to skip scanning (dev only!) |
| `CLAMAV_HOST` | `localhost` | ClamAV daemon host |
| `CLAMAV_PORT` | `3310` | ClamAV daemon port |
| `UPLOAD_DIR` | `uploads` | Directory for accepted files |
| `QUARANTINE_DIR` | `quarantine` | Directory for infected files |
| `LOG_DIR` | `logs` | Log directory |
| `RATE_LIMIT_WINDOW_MS` | `900000` | Rate limit window (15min) |
| `RATE_LIMIT_MAX_REQUESTS` | `50` | Max requests per window per IP |

---

## Running Tests

```bash
npm test
```

Tests use `supertest` against the Express app with ClamAV disabled. No external services required.

---

## Project Structure

```
secure-file-uploader/
├── src/
│   ├── server.js          # Entry point
│   ├── app.js             # Express app, middleware
│   ├── config/
│   │   └── multer.js      # Storage engine, MIME filter, size limits
│   ├── routes/
│   │   └── upload.js      # /api/upload endpoints
│   ├── services/
│   │   └── scanner.js     # ClamAV integration + quarantine logic
│   └── utils/
│       ├── logger.js      # Winston logger
│       └── auditLog.js    # JSONL audit trail
├── public/
│   └── index.html         # Drag-and-drop demo UI
├── tests/
│   └── upload.test.js
├── Dockerfile
├── docker-compose.yml
├── .env.example
└── package.json
```

---

## Security Notes

- Uploaded files are stored with UUID filenames — original names are never used on disk.
- Infected files are moved to `quarantine/` and **never served**.
- The `uploads/` directory is not exposed via static file serving — add a separate authenticated endpoint if you need file retrieval.
- For production, put the service behind a reverse proxy (nginx/Caddy) with TLS.

---

## License

MIT

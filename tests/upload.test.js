const request = require('supertest');
const path = require('path');
const fs = require('fs');

// Set env before requiring app
process.env.CLAMAV_ENABLED = 'false';
process.env.UPLOAD_DIR = path.join(__dirname, 'tmp_uploads');
process.env.QUARANTINE_DIR = path.join(__dirname, 'tmp_quarantine');
process.env.LOG_DIR = path.join(__dirname, 'tmp_logs');
process.env.MAX_FILE_SIZE_MB = '1';

const app = require('../src/app');

const TMP_DIRS = [
  process.env.UPLOAD_DIR,
  process.env.QUARANTINE_DIR,
  process.env.LOG_DIR,
];

beforeAll(() => {
  TMP_DIRS.forEach((d) => fs.mkdirSync(d, { recursive: true }));
});

afterAll(() => {
  TMP_DIRS.forEach((d) => fs.rmSync(d, { recursive: true, force: true }));
});

// ─── Health Check ─────────────────────────────────────────────────────────────
describe('GET /api/health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

// ─── Upload Config ────────────────────────────────────────────────────────────
describe('GET /api/upload/config', () => {
  it('returns upload configuration', async () => {
    const res = await request(app).get('/api/upload/config');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('maxFileSizeMB');
    expect(res.body).toHaveProperty('allowedMimeTypes');
    expect(Array.isArray(res.body.allowedMimeTypes)).toBe(true);
  });
});

// ─── Single Upload ────────────────────────────────────────────────────────────
describe('POST /api/upload', () => {
  it('accepts a valid PNG file', async () => {
    // 1x1 pixel white PNG (base64 decoded to Buffer)
    const pngBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );

    const res = await request(app)
      .post('/api/upload')
      .attach('file', pngBuffer, { filename: 'test.png', contentType: 'image/png' });

    expect(res.status).toBe(201);
    expect(res.body.file.mimeType).toBe('image/png');
    expect(res.body.message).toMatch(/successfully/i);
  });

  it('rejects request with no file', async () => {
    const res = await request(app).post('/api/upload');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/no file/i);
  });

  it('rejects a file with disallowed MIME type', async () => {
    const res = await request(app)
      .post('/api/upload')
      .attach('file', Buffer.from('<script>alert(1)</script>'), {
        filename: 'evil.html',
        contentType: 'text/html',
      });
    expect(res.status).toBe(415);
  });

  it('rejects a file that exceeds size limit', async () => {
    const bigBuffer = Buffer.alloc(2 * 1024 * 1024); // 2MB > 1MB limit
    const res = await request(app)
      .post('/api/upload')
      .attach('file', bigBuffer, { filename: 'big.bin', contentType: 'application/octet-stream' });
    // 413 or 415 depending on MIME check order
    expect([413, 415]).toContain(res.status);
  });
});

// ─── Multiple Upload ──────────────────────────────────────────────────────────
describe('POST /api/upload/multiple', () => {
  it('accepts multiple valid files', async () => {
    const pngBuffer = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );

    const res = await request(app)
      .post('/api/upload/multiple')
      .attach('files', pngBuffer, { filename: 'a.png', contentType: 'image/png' })
      .attach('files', pngBuffer, { filename: 'b.png', contentType: 'image/png' });

    expect([201, 207]).toContain(res.status);
    expect(Array.isArray(res.body.results)).toBe(true);
    expect(res.body.results.length).toBe(2);
  });

  it('returns 400 if no files sent', async () => {
    const res = await request(app).post('/api/upload/multiple');
    expect(res.status).toBe(400);
  });
});

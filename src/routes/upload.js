const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const multer = require('multer');

const { upload, MAX_FILE_SIZE_MB, ALLOWED_MIME_TYPES } = require('../config/multer');
const { scanFile } = require('../services/scanner');
const logger = require('../utils/logger');
const { logUploadEvent } = require('../utils/auditLog');

// ─── POST /api/upload (single file) ───────────────────────────────────────────
router.post('/', (req, res) => {
  upload.single('file')(req, res, async (err) => {
    // Handle multer errors here so we always return JSON
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `File too large. Max size is ${MAX_FILE_SIZE_MB}MB.` });
      }
      if (err.status === 415 || err.message.includes('type') || err.message.includes('MIME')) {
        return res.status(415).json({ error: err.message });
      }
      return res.status(400).json({ error: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file provided. Use field name "file".' });
    }

    const { originalname, mimetype, size, filename, path: filePath } = req.file;
    const ip = req.ip || req.connection.remoteAddress;

    logger.info(`Upload received: ${originalname} (${mimetype}, ${size} bytes) from ${ip}`);

    try {
      const { isInfected, viruses } = await scanFile(filePath);

      if (isInfected) {
        await logUploadEvent({ event: 'INFECTED', originalName: originalname, savedAs: filename, mimeType: mimetype, sizeBytes: size, viruses, ip });
        return res.status(422).json({ error: 'File rejected: malware detected.', viruses });
      }

      await logUploadEvent({ event: 'ACCEPTED', originalName: originalname, savedAs: filename, mimeType: mimetype, sizeBytes: size, viruses: [], ip });

      return res.status(201).json({
        message: 'File uploaded and scanned successfully.',
        file: {
          originalName: originalname,
          savedAs: filename,
          mimeType: mimetype,
          sizeBytes: size,
          uploadedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      try { fs.unlinkSync(filePath); } catch (_) {}
      logger.error(`Upload processing error: ${err.message}`);
      return res.status(err.status || 500).json({ error: err.message });
    }
  });
});

// ─── POST /api/upload/multiple (up to 5 files) ────────────────────────────────
router.post('/multiple', (req, res) => {
  upload.array('files', 5)(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `File too large. Max size is ${MAX_FILE_SIZE_MB}MB.` });
      }
      if (err.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({ error: 'Too many files. Max 5 per request.' });
      }
      return res.status(400).json({ error: err.message });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No files provided. Use field name "files".' });
    }

    const ip = req.ip || req.connection.remoteAddress;
    const results = [];

    for (const file of req.files) {
      const { originalname, mimetype, size, filename, path: filePath } = file;
      try {
        const { isInfected, viruses } = await scanFile(filePath);
        if (isInfected) {
          await logUploadEvent({ event: 'INFECTED', originalName: originalname, savedAs: filename, mimeType: mimetype, sizeBytes: size, viruses, ip });
          results.push({ originalName: originalname, status: 'rejected', reason: 'malware detected', viruses });
        } else {
          await logUploadEvent({ event: 'ACCEPTED', originalName: originalname, savedAs: filename, mimeType: mimetype, sizeBytes: size, viruses: [], ip });
          results.push({ originalName: originalname, savedAs: filename, status: 'accepted', mimeType: mimetype, sizeBytes: size });
        }
      } catch (e) {
        try { fs.unlinkSync(filePath); } catch (_) {}
        results.push({ originalName: originalname, status: 'error', reason: e.message });
      }
    }

    const allAccepted = results.every((r) => r.status === 'accepted');
    return res.status(allAccepted ? 201 : 207).json({ results });
  });
});

// ─── GET /api/upload/config ────────────────────────────────────────────────────
router.get('/config', (req, res) => {
  res.json({
    maxFileSizeMB: MAX_FILE_SIZE_MB,
    allowedMimeTypes: ALLOWED_MIME_TYPES,
    maxFilesPerRequest: 5,
    clamavEnabled: process.env.CLAMAV_ENABLED === 'true',
  });
});

module.exports = router;
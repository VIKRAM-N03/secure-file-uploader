const fs = require('fs');
const path = require('path');
const logger = require('./logger');

const LOG_DIR = path.resolve(process.env.LOG_DIR || 'logs');
const AUDIT_LOG_PATH = path.join(LOG_DIR, 'audit.log');

/**
 * Append a structured JSON entry to the audit log.
 *
 * @param {{
 *   event: 'ACCEPTED' | 'INFECTED' | 'REJECTED',
 *   originalName: string,
 *   savedAs: string,
 *   mimeType: string,
 *   sizeBytes: number,
 *   viruses: string[],
 *   ip: string
 * }} entry
 */
async function logUploadEvent(entry) {
  const record = {
    timestamp: new Date().toISOString(),
    ...entry,
  };

  const line = JSON.stringify(record) + '\n';

  try {
    await fs.promises.appendFile(AUDIT_LOG_PATH, line, 'utf8');
    logger.debug(`Audit log updated: ${record.event} — ${record.originalName}`);
  } catch (err) {
    // Non-fatal: log the failure but don't crash the upload flow
    logger.error(`Failed to write audit log: ${err.message}`);
  }
}

/**
 * Read and parse recent audit log entries.
 * @param {number} limit - Max number of entries to return (newest first)
 * @returns {Promise<object[]>}
 */
async function getRecentEvents(limit = 50) {
  try {
    const content = await fs.promises.readFile(AUDIT_LOG_PATH, 'utf8');
    const lines = content.trim().split('\n').filter(Boolean);
    return lines
      .map((line) => {
        try { return JSON.parse(line); } catch { return null; }
      })
      .filter(Boolean)
      .reverse()
      .slice(0, limit);
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

module.exports = { logUploadEvent, getRecentEvents };

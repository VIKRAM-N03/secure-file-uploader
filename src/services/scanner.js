const NodeClam = require('clamscan');
const path = require('path');
const fs = require('fs');
const logger = require('../utils/logger');

const QUARANTINE_DIR = path.resolve(process.env.QUARANTINE_DIR || 'quarantine');

// Ensure quarantine directory exists
if (!fs.existsSync(QUARANTINE_DIR)) {
  fs.mkdirSync(QUARANTINE_DIR, { recursive: true });
  logger.info(`Created quarantine directory: ${QUARANTINE_DIR}`);
}

let clamInstance = null;

/**
 * Initialize ClamAV connection (called once at startup or lazily).
 */
async function getClamAV() {
  if (clamInstance) return clamInstance;

  try {
    clamInstance = await new NodeClam().init({
      removeInfected: false,    // We handle quarantine ourselves
      quarantineInfected: false,
      scanLog: null,
      debugMode: false,
      fileList: null,
      clamscan: {
        path: '/usr/bin/clamscan',
        db: null,
        scanArchives: true,
        active: true,
      },
      clamdscan: {
        socket: false,
        host: process.env.CLAMAV_HOST || 'localhost',
        port: parseInt(process.env.CLAMAV_PORT) || 3310,
        timeout: 60000,
        localFallback: true,
        path: '/usr/bin/clamdscan',
        multiscan: true,
        reloadDb: false,
        active: true,
        bypassRest: false,
      },
      preference: 'clamdscan',
    });
    logger.info('ClamAV initialized successfully');
    return clamInstance;
  } catch (err) {
    logger.error(`ClamAV initialization failed: ${err.message}`);
    throw err;
  }
}

/**
 * Scan a file with ClamAV.
 * @param {string} filePath - Absolute path to file to scan
 * @returns {{ isInfected: boolean, viruses: string[] }}
 */
async function scanFile(filePath) {
  if (process.env.CLAMAV_ENABLED !== 'true') {
    logger.warn('ClamAV scanning is DISABLED. Skipping scan.');
    return { isInfected: false, viruses: [] };
  }

  try {
    const clam = await getClamAV();
    const { isInfected, viruses } = await clam.scanFile(filePath);

    if (isInfected) {
      logger.warn(`🚨 Infected file detected: ${filePath} | Viruses: ${viruses.join(', ')}`);
      await quarantineFile(filePath, viruses);
    } else {
      logger.info(`✅ File clean: ${path.basename(filePath)}`);
    }

    return { isInfected, viruses: viruses || [] };
  } catch (err) {
    logger.error(`ClamAV scan error for ${filePath}: ${err.message}`);
    // If ClamAV fails, treat as potentially unsafe — re-throw so caller can decide
    throw Object.assign(new Error(`Virus scan failed: ${err.message}`), { status: 503 });
  }
}

/**
 * Move an infected file to the quarantine directory.
 * @param {string} filePath
 * @param {string[]} viruses
 */
async function quarantineFile(filePath, viruses) {
  const filename = path.basename(filePath);
  const quarantinePath = path.join(QUARANTINE_DIR, `${Date.now()}_${filename}`);

  try {
    fs.renameSync(filePath, quarantinePath);
    logger.warn(`🔒 Quarantined: ${filename} → ${quarantinePath} | Viruses: ${viruses.join(', ')}`);
  } catch (err) {
    logger.error(`Failed to quarantine file ${filename}: ${err.message}`);
    // Attempt deletion as last resort
    try {
      fs.unlinkSync(filePath);
      logger.warn(`🗑️  Deleted infected file (quarantine failed): ${filename}`);
    } catch (delErr) {
      logger.error(`Could not delete infected file ${filename}: ${delErr.message}`);
    }
  }
}

module.exports = { scanFile, quarantineFile, QUARANTINE_DIR };

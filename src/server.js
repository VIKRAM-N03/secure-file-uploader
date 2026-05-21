require('dotenv').config();
const app = require('./app');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  logger.info(`🚀 Secure File Uploader running on port ${PORT}`);
  logger.info(`📁 Upload directory: ${process.env.UPLOAD_DIR || 'uploads'}`);
  logger.info(`🔒 ClamAV scanning: ${process.env.CLAMAV_ENABLED === 'true' ? 'ENABLED' : 'DISABLED'}`);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception:', err);
  process.exit(1);
});

const express  = require('express');
const mongoose = require('mongoose');
const router   = express.Router();

/**
 * @swagger
 * /healthz:
 *   get:
 *     summary: Health check (200 while MongoDB is connected, 503 otherwise)
 *     responses:
 *       200:
 *         description: Healthy
 *       503:
 *         description: MongoDB is not connected
 */
router.get('/healthz', (req, res) => {
  const up = mongoose.connection.readyState === 1;
  res.status(up ? 200 : 503).json({ status: up ? 'ok' : 'mongodb unavailable' });
});

module.exports = router;

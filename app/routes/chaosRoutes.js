const express = require('express');
const chaos   = require('../observability/chaos');
const router  = express.Router();

/**
 * @swagger
 * /chaos:
 *   get:
 *     summary: Current fault injection settings
 *     responses:
 *       200:
 *         description: "{ errorRate, delayMs }"
 *   put:
 *     summary: Change fault injection for /items (errors and extra latency)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               errorRate:
 *                 type: number
 *                 description: Share of /items requests that fail with 500, from 0 to 1
 *               delayMs:
 *                 type: number
 *                 description: Average extra latency in milliseconds
 *     responses:
 *       200:
 *         description: The new settings
 *       400:
 *         description: Invalid value
 */
router.get('/chaos', (req, res) => res.json(chaos.get()));

router.put('/chaos', (req, res) => {
  try {
    res.json(chaos.set(req.body || {}));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;

// Fault injection for the alerting and SLO labs (Labs 6 and 10).
// Change it at runtime: curl -X PUT localhost:8000/chaos -H 'Content-Type: application/json' -d '{"errorRate":0.2,"delayMs":300}'
const logger = require('./logger');

const state = {
  errorRate: Number(process.env.CHAOS_ERROR_RATE || 0),   // 0..1: share of /items requests that fail with 500
  delayMs:   Number(process.env.CHAOS_DELAY_MS || 0)      // average extra latency added to /items requests
};

function set({ errorRate, delayMs }) {
  if (errorRate !== undefined) {
    const v = Number(errorRate);
    if (!(v >= 0 && v <= 1)) throw new Error('errorRate must be a number from 0 to 1');
    state.errorRate = v;
  }
  if (delayMs !== undefined) {
    const v = Number(delayMs);
    if (!(v >= 0 && v <= 30000)) throw new Error('delayMs must be a number from 0 to 30000');
    state.delayMs = v;
  }
  logger.warn('chaos settings changed', { ...state });
  return { ...state };
}

// Route middleware: runs before the /items handlers.
function chaos(req, res, next) {
  const go = () => {
    if (Math.random() < state.errorRate) {
      return res.status(500).json({ error: 'chaos: injected error' });
    }
    next();
  };
  if (state.delayMs > 0) {
    setTimeout(go, state.delayMs * (0.5 + Math.random()));   // 50%..150% of delayMs
  } else {
    go();
  }
}

module.exports = { chaos, get: () => ({ ...state }), set };

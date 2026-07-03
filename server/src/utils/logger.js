/**
 * Minimal logger. In a real production system you'd use pino or winston,
 * but for an interview project a thin timestamped wrapper keeps the
 * dependency list small and readable. Swap-in point is intentionally clear.
 */
function ts() {
  return new Date().toISOString();
}

export const logger = {
  info: (...args) => console.log(`[${ts()}] [INFO]`, ...args),
  warn: (...args) => console.warn(`[${ts()}] [WARN]`, ...args),
  error: (...args) => console.error(`[${ts()}] [ERROR]`, ...args),
  debug: (...args) => {
    if (process.env.NODE_ENV !== 'production') {
      console.log(`[${ts()}] [DEBUG]`, ...args);
    }
  },
};

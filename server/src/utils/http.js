/**
 * Wraps an async route handler so thrown errors are forwarded to Express's
 * error middleware instead of crashing the process or hanging the request.
 */
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve().then(() => fn(req, res, next)).catch(next);
}

/**
 * Typed error that carries an HTTP status code. Throw this anywhere in a
 * controller and the central error middleware turns it into a clean JSON
 * response.
 */
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

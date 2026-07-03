import { verifyToken } from '../utils/jwt.js';
import { ApiError } from '../utils/http.js';

/**
 * Express middleware that authenticates a request via a Bearer token.
 * On success it attaches { id, email } to req.user.
 */
export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return next(new ApiError(401, 'Missing or malformed Authorization header'));
  }

  try {
    const payload = verifyToken(token);
    req.user = { id: payload.sub, email: payload.email };
    return next();
  } catch {
    return next(new ApiError(401, 'Invalid or expired token'));
  }
}

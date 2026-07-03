import { ApiError } from '../utils/http.js';

/**
 * Middleware factory: validates req.body against a Zod schema.
 * Keeps controllers clean — by the time they run, input is guaranteed valid.
 */
export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const msg = result.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; ');
      return next(new ApiError(400, msg));
    }
    req.body = result.data;
    return next();
  };
}

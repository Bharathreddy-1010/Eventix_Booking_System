import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../utils/errors.js';

export function createAuthMiddleware(config) {
  return function authenticate(req, _res, next) {
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
    const parts = authHeader.split(/\s+/);

    if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
      return next(new UnauthorizedError('Missing or malformed authorization header'));
    }

    const token = parts[1];

    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const userId =
        payload && payload.sub !== undefined && payload.sub !== null && payload.sub !== '' && typeof payload.sub !== 'boolean'
          ? Number(payload.sub)
          : NaN;
      const role = payload && typeof payload.role === 'string' ? payload.role : '';

      if (!Number.isInteger(userId) || userId <= 0 || (role !== 'user' && role !== 'admin')) {
        return next(new UnauthorizedError('Invalid or expired authentication token'));
      }

      req.user = {
        id: userId,
        email: payload.email,
        role,
      };
      return next();
    } catch {
      return next(new UnauthorizedError('Invalid or expired authentication token'));
    }
  };
}

import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../utils/errors.js';

export function createAuthMiddleware(config) {
  return function authenticate(req, _res, next) {
    const authHeader = req.headers.authorization || '';
    const [scheme, token] = authHeader.split(' ');

    if (scheme !== 'Bearer' || !token) {
      return next(new UnauthorizedError('Missing or malformed authorization header'));
    }

    try {
      const payload = jwt.verify(token, config.jwtSecret);
      req.user = {
        id: Number(payload.sub),
        email: payload.email,
        role: payload.role,
      };
      return next();
    } catch {
      return next(new UnauthorizedError('Invalid or expired authentication token'));
    }
  };
}

import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../utils/errors.js';

const ALLOWED_ROLES = new Set(['user', 'admin']);

/** Extract a raw Bearer token from an Authorization header, or return null if malformed. */
function extractBearerToken(authorizationHeader) {
  if (typeof authorizationHeader !== 'string') {
    return null;
  }

  const parts = authorizationHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
    return null;
  }

  return parts[1];
}

/** Validate decoded JWT claims and normalize the authenticated user object, or return null. */
function parseAuthenticatedUser(payload) {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  const rawSub = payload.sub;
  const hasValidSubType =
    typeof rawSub === 'number' || (typeof rawSub === 'string' && rawSub.trim() !== '');
  const userId = hasValidSubType ? Number(rawSub) : NaN;
  const role = typeof payload.role === 'string' ? payload.role : '';

  if (!Number.isInteger(userId) || userId <= 0 || !ALLOWED_ROLES.has(role)) {
    return null;
  }

  return {
    id: userId,
    email: payload.email,
    role,
  };
}

export function createAuthMiddleware(config) {
  return function authenticate(req, _res, next) {
    const token = extractBearerToken(req.headers.authorization);
    if (!token) {
      return next(new UnauthorizedError('Missing or malformed authorization header'));
    }

    try {
      const payload = jwt.verify(token, config.jwtSecret);
      const user = parseAuthenticatedUser(payload);
      if (!user) {
        return next(new UnauthorizedError('Invalid or expired authentication token'));
      }

      req.user = user;
      return next();
    } catch {
      return next(new UnauthorizedError('Invalid or expired authentication token'));
    }
  };
}

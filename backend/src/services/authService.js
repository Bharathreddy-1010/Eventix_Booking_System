import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  BadRequestError,
  ConflictError,
  UnauthorizedError,
} from '../utils/errors.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SALT_ROUNDS = 10;

export function createAuthService({ userRepository, config }) {
  function signToken(user) {
    return jwt.sign(
      {
        sub: user.id,
        email: user.email,
        role: user.role,
      },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );
  }

  function sanitizeUser(user) {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      created_at: user.created_at,
    };
  }

  return {
    register({ name, email, password }) {
      const cleanName = typeof name === 'string' ? name.trim() : '';
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const rawPassword = typeof password === 'string' ? password : '';

      if (!cleanName || cleanName.length < 2) {
        throw new BadRequestError('Name must be at least 2 characters long');
      }
      if (!EMAIL_REGEX.test(cleanEmail) || cleanEmail.includes('..')) {
        throw new BadRequestError('Please provide a valid email address');
      }
      if (!rawPassword.trim() || rawPassword.length < 6) {
        throw new BadRequestError('Password must be at least 6 characters long');
      }

      const existing = userRepository.findByEmail(cleanEmail);
      if (existing) {
        throw new ConflictError('An account with this email already exists');
      }

      const passwordHash = bcrypt.hashSync(rawPassword, SALT_ROUNDS);
      // Public signup always assigns 'user' role to prevent privilege escalation
      const user = userRepository.create({
        name: cleanName,
        email: cleanEmail,
        passwordHash,
        role: 'user',
      });

      const token = signToken(user);
      return { user: sanitizeUser(user), token };
    },

    login({ email, password }) {
      const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
      const rawPassword = typeof password === 'string' ? password : '';

      if (!cleanEmail || !rawPassword) {
        throw new BadRequestError('Email and password are required');
      }

      const userRecord = userRepository.findByEmail(cleanEmail);
      if (!userRecord || !bcrypt.compareSync(rawPassword, userRecord.password_hash)) {
        throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
      }

      const user = sanitizeUser(userRecord);
      const token = signToken(user);
      return { user, token };
    },

    getProfile(userId) {
      const user = userRepository.findPublicById(userId);
      if (!user) {
        throw new UnauthorizedError('User account no longer exists');
      }
      return sanitizeUser(user);
    },
  };
}

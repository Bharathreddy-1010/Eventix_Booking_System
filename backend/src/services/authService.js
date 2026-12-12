import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  BadRequestError,
  ConflictError,
  UnauthorizedError,
} from '../utils/errors.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SALT_ROUNDS = 10;
const MIN_NAME_LENGTH = 2;
const MIN_PASSWORD_LENGTH = 6;

function normalizeEmail(rawEmail) {
  return typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
}

function isValidEmail(email) {
  return EMAIL_REGEX.test(email) && !email.includes('..');
}

function validateRegistrationInput({ name, email, password }) {
  const cleanName = typeof name === 'string' ? name.trim() : '';
  const cleanEmail = normalizeEmail(email);
  const rawPassword = typeof password === 'string' ? password : '';

  if (cleanName.length < MIN_NAME_LENGTH) {
    throw new BadRequestError(`Name must be at least ${MIN_NAME_LENGTH} characters long`);
  }
  if (!isValidEmail(cleanEmail)) {
    throw new BadRequestError('Please provide a valid email address');
  }
  if (!rawPassword.trim() || rawPassword.length < MIN_PASSWORD_LENGTH) {
    throw new BadRequestError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }

  return { cleanName, cleanEmail, rawPassword };
}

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
    register(payload = {}) {
      const { cleanName, cleanEmail, rawPassword } = validateRegistrationInput(payload);

      let role = 'user';
      if (payload.role !== undefined) {
        if (typeof payload.role !== 'string') {
          throw new BadRequestError("Role must be either 'user' or 'admin'");
        }
        const normalizedRole = payload.role.trim().toLowerCase();
        if (normalizedRole) {
          if (normalizedRole !== 'user' && normalizedRole !== 'admin') {
            throw new BadRequestError("Role must be either 'user' or 'admin'");
          }
          role = normalizedRole;
        }
      }

      const existing = userRepository.findByEmail(cleanEmail);
      if (existing) {
        throw new ConflictError('An account with this email already exists');
      }

      const passwordHash = bcrypt.hashSync(rawPassword, SALT_ROUNDS);
      const user = userRepository.create({
        name: cleanName,
        email: cleanEmail,
        passwordHash,
        role,
      });

      const token = signToken(user);
      return { user: sanitizeUser(user), token };
    },

    login({ email, password } = {}) {
      const cleanEmail = normalizeEmail(email);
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

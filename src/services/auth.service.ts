import bcrypt from 'bcryptjs';
import { UserRepository } from '../repositories/user.repository';
import { signAuthToken } from '../middleware/auth.middleware';
import { AppError } from '../utils/app-error';
import { isEmail } from '../utils/validators';
import { childLogger } from '../config/logger';

const log = childLogger('AuthService');

// bcrypt only uses the first 72 bytes of a password.
const MAX_PASSWORD_BYTES = 72;
const BCRYPT_ROUNDS = 12;
// Compared against when the email is unknown so response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', BCRYPT_ROUNDS);

export class AuthService {
  private userRepo = new UserRepository();

  async register(name: string, email: string, password: string) {
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!cleanName || cleanName.length > 120 || !isEmail(cleanEmail)) {
      throw new AppError('A valid name and email are required', 400);
    }
    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES
    ) {
      throw new AppError(`Password must be 8 to ${MAX_PASSWORD_BYTES} characters`, 400);
    }

    const existing = await this.userRepo.findByEmail(cleanEmail);
    if (existing) {
      throw new AppError('An account with this email already exists', 409);
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    // A concurrent duplicate is caught by the unique index and mapped to 409 by the error handler.
    const user = await this.userRepo.create({
      name: cleanName,
      email: cleanEmail,
      passwordHash,
    });

    log.info('User registered', { userId: user.id });

    return {
      token: signAuthToken({ userId: user.id, email: user.email }),
      user: { id: user.id, name: user.name, email: user.email },
    };
  }

  async login(email: string, password: string) {
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      throw new AppError('Email and password are required', 400);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userRepo.findByEmail(normalizedEmail);

    const isMatch = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
    if (!user || !isMatch) {
      log.warn('Failed login attempt', { userId: user?.id });
      throw new AppError('Invalid email or password', 401);
    }

    log.info('User logged in', { userId: user.id });

    return {
      token: signAuthToken({ userId: user.id, email: user.email }),
      user: { id: user.id, name: user.name, email: user.email },
    };
  }

  async getProfile(userId: number) {
    const user = await this.userRepo.findById(userId);
    if (!user) {
      throw new AppError('User not found', 404);
    }
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
    };
  }
}

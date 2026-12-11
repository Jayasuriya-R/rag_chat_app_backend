import bcrypt from 'bcryptjs';
import { UserRepository } from '../repositories/user.repository';
import { signAuthToken } from '../middleware/auth.middleware';
import { AppError } from '../utils/app-error';

export class AuthService {
  private userRepo = new UserRepository();

  async register(name: string, email: string, password: string) {
    if (!name?.trim() || !email?.trim() || !password || password.length < 8) {
      throw new AppError('Name, valid email, and password (min 8 chars) are required', 400);
    }

    const existing = await this.userRepo.findByEmail(email);
    if (existing) {
      throw new AppError('An account with this email already exists', 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await this.userRepo.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
    });

    const token = signAuthToken({ userId: user.id, email: user.email });
    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    };
  }

  async login(email: string, password: string) {
    if (!email?.trim() || !password) {
      throw new AppError('Email and password are required', 400);
    }

   const normalizedEmail = email.trim().toLowerCase();
    const user = await this.userRepo.findByEmail(normalizedEmail);
    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      throw new AppError('Invalid email or password', 401);
    }


    const token = signAuthToken({ userId: user.id, email: user.email });
    return {
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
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

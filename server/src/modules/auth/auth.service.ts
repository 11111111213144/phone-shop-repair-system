import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../../lib/config';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/error.middleware';
import type { LoginInput, RegisterInput } from './auth.schema';

interface PublicUserFields {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  isActive: boolean;
  createdAt: Date;
}

function toPublicUser(user: PublicUserFields): PublicUserFields {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

function signToken(user: { id: number; email: string; role: Role }): string {
  return jwt.sign(
    { userId: user.id, email: user.email, role: user.role },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] },
  );
}

export async function login(input: LoginInput) {
  const email = input.email.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    throw new AppError('อีเมลหรือรหัสผ่านไม่ถูกต้อง', 401);
  }

  if (!user.isActive) {
    throw new AppError('บัญชีนี้ถูกระงับการใช้งาน', 403);
  }

  const isValidPassword = await bcrypt.compare(input.password, user.passwordHash);
  if (!isValidPassword) {
    throw new AppError('อีเมลหรือรหัสผ่านไม่ถูกต้อง', 401);
  }

  const token = signToken(user);
  return { token, user: toPublicUser(user) };
}

export async function registerCustomer(input: RegisterInput) {
  const email = input.email.toLowerCase();

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    throw new AppError('อีเมลนี้ถูกใช้งานแล้ว', 409);
  }

  const existingPhone = await prisma.customer.findUnique({
    where: { phone: input.phone },
  });
  if (existingPhone) {
    throw new AppError('เบอร์โทรศัพท์นี้ถูกใช้งานแล้ว', 409);
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  const createdUser = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        passwordHash,
        fullName: input.fullName,
        role: Role.customer,
        isActive: true,
      },
    });

    await tx.customer.create({
      data: {
        userId: user.id,
        name: input.fullName,
        phone: input.phone,
        email,
      },
    });

    return user;
  });

  const token = signToken(createdUser);
  return { token, user: toPublicUser(createdUser) };
}

export async function getCurrentUser(userId: number) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      isActive: true,
      createdAt: true,
      technician: { select: { id: true, specialty: true } },
      customer: { select: { id: true, name: true, phone: true } },
    },
  });

  if (!user || !user.isActive) {
    throw new AppError('Unauthorized', 401);
  }

  return user;
}

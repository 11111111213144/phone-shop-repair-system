import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/error.middleware';
import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateUserInput,
} from './users.schema';

const PUBLIC_USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  isActive: true,
  createdAt: true,
  technician: {
    select: { id: true, specialty: true },
  },
  customer: {
    select: { id: true, name: true, phone: true },
  },
};

export async function listUsers(query: ListUsersQuery) {
  const keyword = query.search?.trim();

  return prisma.user.findMany({
    where: {
      ...(query.role ? { role: query.role } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(keyword
        ? {
            OR: [
              { fullName: { contains: keyword, mode: 'insensitive' } },
              { email: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    select: PUBLIC_USER_SELECT,
    orderBy: { id: 'asc' },
  });
}

export async function createUser(input: CreateUserInput) {
  const email = input.email.toLowerCase();
  const phone = input.phone?.trim() || undefined;

  return prisma.$transaction(async (tx) => {
    const existingEmail = await tx.user.findUnique({ where: { email } });
    if (existingEmail) {
      throw new AppError('อีเมลนี้ถูกใช้งานแล้ว', 409);
    }

    if (input.role === Role.customer && phone) {
      const existingPhone = await tx.customer.findUnique({
        where: { phone },
      });
      if (existingPhone) {
        throw new AppError('เบอร์โทรศัพท์นี้ถูกใช้งานแล้ว', 409);
      }
    }

    const passwordHash = await bcrypt.hash(input.password, 10);

    const createdUser = await tx.user.create({
      data: {
        email,
        passwordHash,
        fullName: input.fullName,
        role: input.role,
        isActive: true,
      },
    });

    if (input.role === Role.technician) {
      await tx.technician.create({
        data: {
          userId: createdUser.id,
          specialty: input.specialty?.trim() || null,
        },
      });
    } else if (input.role === Role.customer && phone) {
      await tx.customer.create({
        data: {
          userId: createdUser.id,
          name: input.fullName,
          phone,
          email,
        },
      });
    }

    return tx.user.findUniqueOrThrow({
      where: { id: createdUser.id },
      select: PUBLIC_USER_SELECT,
    });
  });
}

export async function updateUser(
  id: number,
  input: UpdateUserInput,
  actorUserId: number,
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.user.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('ไม่พบผู้ใช้งานที่ระบุ', 404);
    }

    if (id === actorUserId && input.isActive === false) {
      throw new AppError('ไม่สามารถระงับบัญชีของตัวเองได้', 400);
    }

    if (
      id === actorUserId &&
      input.role !== undefined &&
      input.role !== Role.manager
    ) {
      throw new AppError('ไม่สามารถเปลี่ยนสิทธิ์ของตัวเองได้', 400);
    }

    const updateData: {
      fullName?: string;
      role?: Role;
      isActive?: boolean;
      passwordHash?: string;
    } = {};

    if (input.fullName !== undefined) {
      updateData.fullName = input.fullName;
    }
    if (input.role !== undefined) {
      updateData.role = input.role;
    }
    if (input.isActive !== undefined) {
      updateData.isActive = input.isActive;
    }
    if (input.password && input.password.trim() !== '') {
      updateData.passwordHash = await bcrypt.hash(input.password, 10);
    }

    if (Object.keys(updateData).length > 0) {
      await tx.user.update({
        where: { id },
        data: updateData,
      });
    }

    const effectiveRole = input.role ?? existing.role;
    if (effectiveRole === Role.technician) {
      const specialtyValue =
        input.specialty !== undefined ? input.specialty.trim() || null : undefined;
      await tx.technician.upsert({
        where: { userId: id },
        update:
          specialtyValue !== undefined ? { specialty: specialtyValue } : {},
        create: {
          userId: id,
          specialty: specialtyValue ?? null,
        },
      });
    }

    return tx.user.findUniqueOrThrow({
      where: { id },
      select: PUBLIC_USER_SELECT,
    });
  });
}

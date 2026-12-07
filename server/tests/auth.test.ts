import { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPrisma = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    findMany: vi.fn().mockResolvedValue([]),
    create: vi.fn(),
  },
  customer: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  sale: {
    findMany: vi.fn().mockResolvedValue([]),
  },
  part: {
    findMany: vi.fn().mockResolvedValue([]),
  },
  repairJob: {
    findUnique: vi.fn(),
    findMany: vi.fn().mockResolvedValue([]),
  },
  $transaction: vi.fn(),
}));

vi.mock('../src/lib/prisma', () => ({
  prisma: mockPrisma,
}));

import app from '../src/app';
import { config } from '../src/lib/config';

function makeToken(role: Role, userId = 1): string {
  return jwt.sign(
    { userId, email: `${role}@phoneshop.local`, role },
    config.jwtSecret,
    { expiresIn: '1h' },
  );
}

describe('Auth & RBAC API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.sale.findMany.mockResolvedValue([]);
    mockPrisma.part.findMany.mockResolvedValue([]);
  });

  describe('POST /api/auth/login', () => {
    it('returns token and user without passwordHash on valid credentials', async () => {
      const passwordHash = await bcrypt.hash('password1234', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 1,
        email: 'manager@phoneshop.local',
        passwordHash,
        fullName: 'ผู้จัดการร้าน (Manager)',
        role: Role.manager,
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
      });

      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'manager@phoneshop.local', password: 'password1234' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.token).toEqual(expect.any(String));
      expect(response.body.data.user).toMatchObject({
        id: 1,
        email: 'manager@phoneshop.local',
        role: Role.manager,
      });
      expect(response.body.data.user.passwordHash).toBeUndefined();
    });

    it('returns 401 when password is incorrect', async () => {
      const passwordHash = await bcrypt.hash('password1234', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 1,
        email: 'manager@phoneshop.local',
        passwordHash,
        fullName: 'Manager',
        role: Role.manager,
        isActive: true,
        createdAt: new Date(),
      });

      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'manager@phoneshop.local', password: 'wrong-password' });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it('returns 403 when account is inactive', async () => {
      const passwordHash = await bcrypt.hash('password1234', 10);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 2,
        email: 'sales@phoneshop.local',
        passwordHash,
        fullName: 'Sales',
        role: Role.sales,
        isActive: false,
        createdAt: new Date(),
      });

      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'sales@phoneshop.local', password: 'password1234' });

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });

    it('returns 400 when email format is invalid', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({ email: 'not-an-email', password: 'password1234' });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns 401 when token is missing', async () => {
      const response = await request(app).get('/api/auth/me');

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it('returns current user profile with valid token', async () => {
      const token = makeToken(Role.technician, 3);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 3,
        email: 'tech@phoneshop.local',
        fullName: 'ช่างซ่อมมือถือ',
        role: Role.technician,
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00Z'),
        technician: { id: 1, specialty: 'จอและเมนบอร์ด' },
        customer: null,
      });

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        id: 3,
        email: 'tech@phoneshop.local',
        role: Role.technician,
      });
    });
  });

  describe('RBAC route protection', () => {
    it('protects GET /api/users for manager only', async () => {
      const unauth = await request(app).get('/api/users');
      expect(unauth.status).toBe(401);

      for (const role of [Role.sales, Role.technician, Role.customer]) {
        const res = await request(app)
          .get('/api/users')
          .set('Authorization', `Bearer ${makeToken(role)}`);
        expect(res.status).toBe(403);
      }

      const ok = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${makeToken(Role.manager)}`);
      expect(ok.status).toBe(200);
    });

    it('protects GET /api/sales for manager and sales', async () => {
      for (const role of [Role.manager, Role.sales]) {
        const ok = await request(app)
          .get('/api/sales')
          .set('Authorization', `Bearer ${makeToken(role)}`);
        expect(ok.status).toBe(200);
      }

      for (const role of [Role.technician, Role.customer]) {
        const forbidden = await request(app)
          .get('/api/sales')
          .set('Authorization', `Bearer ${makeToken(role)}`);
        expect(forbidden.status).toBe(403);
      }
    });

    it('protects GET /api/parts for manager and technician', async () => {
      for (const role of [Role.manager, Role.technician]) {
        const ok = await request(app)
          .get('/api/parts')
          .set('Authorization', `Bearer ${makeToken(role)}`);
        expect(ok.status).toBe(200);
      }

      for (const role of [Role.sales, Role.customer]) {
        const forbidden = await request(app)
          .get('/api/parts')
          .set('Authorization', `Bearer ${makeToken(role)}`);
        expect(forbidden.status).toBe(403);
      }
    });

    it('protects GET /api/reports for manager only', async () => {
      const ok = await request(app)
        .get('/api/reports')
        .set('Authorization', `Bearer ${makeToken(Role.manager)}`);
      expect(ok.status).toBe(200);

      const forbidden = await request(app)
        .get('/api/reports')
        .set('Authorization', `Bearer ${makeToken(Role.sales)}`);
      expect(forbidden.status).toBe(403);
    });

    it('allows public GET /api/repairs/track/:token without token', async () => {
      mockPrisma.repairJob.findUnique.mockResolvedValue({
        jobNo: 'RP-20261207-0001',
        trackingToken: 'sample-token',
        status: 'received',
        symptom: 'หน้าจอแตก',
        diagnosis: null,
        receivedAt: new Date('2026-12-07T00:00:00Z'),
        notifiedAt: null,
        deliveredAt: null,
        device: { modelName: 'iPhone 15', product: null },
        quotes: [],
        statusLogs: [],
        warranty: null,
      });

      const res = await request(app).get('/api/repairs/track/sample-token');
      expect(res.status).toBe(200);
      expect(res.body.data.trackingToken).toBe('sample-token');
    });
  });
});

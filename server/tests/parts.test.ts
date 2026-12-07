import { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPrisma = vi.hoisted(() => ({
  part: {
    fields: { minQty: { _ref: 'minQty' } },
    findMany: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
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

describe('Parts API', () => {
  const managerToken = makeToken(Role.manager, 1);
  const techToken = makeToken(Role.technician, 3);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('RBAC', () => {
    it('allows manager and technician, blocks unauthenticated, sales, and customer', async () => {
      const unauth = await request(app).get('/api/parts');
      expect(unauth.status).toBe(401);

      for (const role of [Role.sales, Role.customer]) {
        const forbidden = await request(app)
          .get('/api/parts')
          .set('Authorization', `Bearer ${makeToken(role)}`);
        expect(forbidden.status).toBe(403);
      }

      mockPrisma.part.findMany.mockResolvedValue([]);
      for (const token of [managerToken, techToken]) {
        const ok = await request(app)
          .get('/api/parts')
          .set('Authorization', `Bearer ${token}`);
        expect(ok.status).toBe(200);
        expect(ok.body.success).toBe(true);
      }
    });
  });

  describe('GET /api/parts', () => {
    it('lists parts with computed isLowStock flag', async () => {
      mockPrisma.part.findMany.mockResolvedValue([
        {
          id: 1,
          partNo: 'BAT-IP15',
          name: 'แบตเตอรี่ iPhone 15',
          stockQty: 2,
          minQty: 5,
          unitPrice: '1200.00',
        },
        {
          id: 2,
          partNo: 'SCR-S24',
          name: 'จอ Samsung S24',
          stockQty: 8,
          minQty: 3,
          unitPrice: '4500.00',
        },
      ]);

      const res = await request(app)
        .get('/api/parts')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.data[0].isLowStock).toBe(true);
      expect(res.body.data[1].isLowStock).toBe(false);
    });

    it('filters lowStock=true using prisma.part.fields.minQty', async () => {
      mockPrisma.part.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/parts?lowStock=true')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.status).toBe(200);
      expect(mockPrisma.part.findMany).toHaveBeenCalledWith({
        where: {
          stockQty: { lte: mockPrisma.part.fields.minQty },
        },
        orderBy: { id: 'asc' },
      });
    });

    it('does not apply stockQty filter when lowStock=false', async () => {
      mockPrisma.part.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/parts?lowStock=false')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.status).toBe(200);
      expect(mockPrisma.part.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { id: 'asc' },
      });
    });

    it('filters by search query case-insensitively on partNo and name', async () => {
      mockPrisma.part.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/parts?search=BAT')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.status).toBe(200);
      expect(mockPrisma.part.findMany).toHaveBeenCalledWith({
        where: {
          OR: [
            { partNo: { contains: 'BAT', mode: 'insensitive' } },
            { name: { contains: 'BAT', mode: 'insensitive' } },
          ],
        },
        orderBy: { id: 'asc' },
      });
    });
  });

  describe('POST /api/parts', () => {
    it('creates a new part (201)', async () => {
      const payload = {
        partNo: 'BAT-IP15',
        name: 'แบตเตอรี่ iPhone 15',
        stockQty: 10,
        minQty: 3,
        unitPrice: 1200,
      };
      mockPrisma.part.findUnique.mockResolvedValue(null);
      mockPrisma.part.create.mockResolvedValue({
        id: 1,
        ...payload,
        unitPrice: '1200.00',
      });

      const res = await request(app)
        .post('/api/parts')
        .set('Authorization', `Bearer ${managerToken}`)
        .send(payload);

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.partNo).toBe('BAT-IP15');
      expect(mockPrisma.part.create).toHaveBeenCalledWith({ data: payload });
    });

    it('returns 409 when partNo already exists', async () => {
      mockPrisma.part.findUnique.mockResolvedValue({ id: 1, partNo: 'BAT-IP15' });

      const res = await request(app)
        .post('/api/parts')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          partNo: 'BAT-IP15',
          name: 'แบตเตอรี่ iPhone 15',
          stockQty: 5,
          minQty: 2,
          unitPrice: 1200,
        });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });

    it('returns 400 on invalid input', async () => {
      const res = await request(app)
        .post('/api/parts')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          partNo: 'BAT-IP15',
          name: 'แบตเตอรี่ iPhone 15',
          stockQty: -1,
          minQty: 2,
          unitPrice: 0,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('PATCH /api/parts/:id', () => {
    const existingPart = {
      id: 1,
      partNo: 'BAT-IP15',
      name: 'แบตเตอรี่ iPhone 15',
      stockQty: 5,
      minQty: 3,
      unitPrice: '1200.00',
    };

    it('returns 400 for invalid id param', async () => {
      for (const badId of ['abc', '0']) {
        const res = await request(app)
          .patch(`/api/parts/${badId}`)
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ name: 'แบตเตอรี่ใหม่' });
        expect(res.status).toBe(400);
      }
    });

    it('returns 400 when body is empty or sends both stockQty and adjustQty', async () => {
      const emptyRes = await request(app)
        .patch('/api/parts/1')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({});
      expect(emptyRes.status).toBe(400);

      const bothRes = await request(app)
        .patch('/api/parts/1')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ stockQty: 10, adjustQty: 5 });
      expect(bothRes.status).toBe(400);
    });

    it('returns 404 when part is not found', async () => {
      mockPrisma.part.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .patch('/api/parts/999')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ adjustQty: 5 });

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });

    it('restocks atomically when adjustQty > 0', async () => {
      mockPrisma.part.findUnique.mockResolvedValue(existingPart);
      mockPrisma.part.update.mockResolvedValue({
        ...existingPart,
        stockQty: 15,
      });

      const res = await request(app)
        .patch('/api/parts/1')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ adjustQty: 10 });

      expect(res.status).toBe(200);
      expect(res.body.data.stockQty).toBe(15);
      expect(mockPrisma.part.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { stockQty: { increment: 10 } },
      });
    });

    it('decrements stock atomically when adjustQty < 0 and stock is sufficient', async () => {
      mockPrisma.part.findUnique.mockResolvedValue(existingPart);
      mockPrisma.part.updateMany.mockResolvedValue({ count: 1 });
      mockPrisma.part.findUniqueOrThrow.mockResolvedValue({
        ...existingPart,
        stockQty: 2,
      });

      const res = await request(app)
        .patch('/api/parts/1')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ adjustQty: -3 });

      expect(res.status).toBe(200);
      expect(res.body.data.stockQty).toBe(2);
      expect(mockPrisma.part.updateMany).toHaveBeenCalledWith({
        where: { id: 1, stockQty: { gte: 3 } },
        data: { stockQty: { decrement: 3 } },
      });
    });

    it('returns 409 when adjustQty < 0 exceeds available stock', async () => {
      mockPrisma.part.findUnique.mockResolvedValue(existingPart);
      mockPrisma.part.updateMany.mockResolvedValue({ count: 0 });

      const res = await request(app)
        .patch('/api/parts/1')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ adjustQty: -99 });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });

    it('updates standard fields when adjustQty is omitted', async () => {
      mockPrisma.part.findUnique.mockResolvedValue(existingPart);
      mockPrisma.part.update.mockResolvedValue({
        ...existingPart,
        name: 'แบตเตอรี่ iPhone 15 แท้',
        minQty: 4,
        unitPrice: '1350.00',
      });

      const res = await request(app)
        .patch('/api/parts/1')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          name: 'แบตเตอรี่ iPhone 15 แท้',
          minQty: 4,
          unitPrice: 1350,
        });

      expect(res.status).toBe(200);
      expect(mockPrisma.part.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          name: 'แบตเตอรี่ iPhone 15 แท้',
          minQty: 4,
          unitPrice: 1350,
        },
      });
    });

    it('returns existing part without calling update when only adjustQty=0 is sent', async () => {
      mockPrisma.part.findUnique.mockResolvedValue(existingPart);

      const res = await request(app)
        .patch('/api/parts/1')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ adjustQty: 0 });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual(existingPart);
      expect(mockPrisma.part.update).not.toHaveBeenCalled();
    });
  });
});

import { DeviceStatus, QuoteStatus, RepairStatus, Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockTx = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  technician: {
    create: vi.fn(),
    upsert: vi.fn(),
  },
  customer: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
}));

const mockPrisma = vi.hoisted(() => ({
  user: {
    findMany: vi.fn(),
  },
  sale: {
    findMany: vi.fn(),
  },
  device: {
    findMany: vi.fn(),
  },
  repairJob: {
    findMany: vi.fn(),
  },
  part: {
    findMany: vi.fn(),
  },
  $transaction: vi.fn((cb: (tx: typeof mockTx) => unknown) => cb(mockTx)),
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

describe('Admin API (Users, Dashboard, Reports)', () => {
  const managerToken = makeToken(Role.manager, 1);
  const salesToken = makeToken(Role.sales, 2);
  const techToken = makeToken(Role.technician, 3);
  const customerToken = makeToken(Role.customer, 4);

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation((cb: (tx: typeof mockTx) => unknown) =>
      cb(mockTx),
    );
  });

  describe('Users Management (/api/users)', () => {
    it('allows manager only and blocks non-manager roles', async () => {
      for (const token of [salesToken, techToken, customerToken]) {
        const res = await request(app)
          .get('/api/users')
          .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(403);
      }

      mockPrisma.user.findMany.mockResolvedValue([
        {
          id: 1,
          email: 'manager@phoneshop.local',
          fullName: 'Manager',
          role: Role.manager,
          isActive: true,
        },
      ]);

      const ok = await request(app)
        .get('/api/users?role=manager&isActive=true&search=man')
        .set('Authorization', `Bearer ${managerToken}`);
      expect(ok.status).toBe(200);
      expect(ok.body.data).toHaveLength(1);
    });

    it('POST /api/users creates technician user + technician profile (201)', async () => {
      mockTx.user.findUnique.mockResolvedValue(null);
      mockTx.user.create.mockResolvedValue({
        id: 10,
        email: 'tech2@phoneshop.local',
        fullName: 'ช่างบี',
        role: Role.technician,
      });
      mockTx.technician.create.mockResolvedValue({ id: 5, userId: 10 });
      mockTx.user.findUniqueOrThrow.mockResolvedValue({
        id: 10,
        email: 'tech2@phoneshop.local',
        fullName: 'ช่างบี',
        role: Role.technician,
        isActive: true,
        technician: { id: 5, specialty: 'จอและแบต' },
      });

      const res = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          email: 'tech2@phoneshop.local',
          password: 'password1234',
          fullName: 'ช่างบี',
          role: Role.technician,
          specialty: 'จอและแบต',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.technician.specialty).toBe('จอและแบต');
      expect(mockTx.technician.create).toHaveBeenCalledWith({
        data: { userId: 10, specialty: 'จอและแบต' },
      });
    });

    it('POST /api/users returns 409 on duplicate email', async () => {
      mockTx.user.findUnique.mockResolvedValue({ id: 2 });

      const res = await request(app)
        .post('/api/users')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          email: 'sales@phoneshop.local',
          password: 'password1234',
          fullName: 'Sales',
          role: Role.sales,
        });

      expect(res.status).toBe(409);
    });

    it('PATCH /api/users/:id prevents manager from deactivating or demoting self (400)', async () => {
      mockTx.user.findUnique.mockResolvedValue({
        id: 1,
        role: Role.manager,
        isActive: true,
      });

      const deactivateSelf = await request(app)
        .patch('/api/users/1')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ isActive: false });
      expect(deactivateSelf.status).toBe(400);

      const demoteSelf = await request(app)
        .patch('/api/users/1')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ role: Role.sales });
      expect(demoteSelf.status).toBe(400);
    });

    it('PATCH /api/users/:id updates user fields and returns 404 if missing', async () => {
      mockTx.user.findUnique.mockResolvedValueOnce(null);
      const notFound = await request(app)
        .patch('/api/users/999')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ isActive: false });
      expect(notFound.status).toBe(404);

      mockTx.user.findUnique.mockResolvedValueOnce({
        id: 2,
        role: Role.sales,
        isActive: true,
      });
      mockTx.user.update.mockResolvedValue({ id: 2, isActive: false });
      mockTx.user.findUniqueOrThrow.mockResolvedValue({
        id: 2,
        email: 'sales@phoneshop.local',
        fullName: 'พนักงานขายอัปเดต',
        role: Role.sales,
        isActive: false,
      });

      const ok = await request(app)
        .patch('/api/users/2')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ fullName: 'พนักงานขายอัปเดต', isActive: false });

      expect(ok.status).toBe(200);
      expect(ok.body.data.isActive).toBe(false);
    });
  });

  describe('Dashboard Summary (GET /api/reports/dashboard)', () => {
    it('allows manager, sales, and technician; blocks customer (403)', async () => {
      const forbidden = await request(app)
        .get('/api/reports/dashboard')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(forbidden.status).toBe(403);

      const now = new Date();
      mockPrisma.sale.findMany.mockResolvedValue([
        {
          id: 1,
          saleNo: 'SL-20261207-0001',
          total: '40000.00',
          paymentMethod: 'transfer',
          soldAt: now,
          customer: { name: 'สมชาย' },
          device: {
            imei: '356789123456789',
            modelName: null,
            product: { brand: 'Apple', model: 'iPhone 15' },
          },
        },
      ]);
      mockPrisma.device.findMany.mockResolvedValue([
        { status: DeviceStatus.in_stock },
        { status: DeviceStatus.sold },
      ]);
      mockPrisma.repairJob.findMany.mockResolvedValue([
        {
          id: 1,
          jobNo: 'RP-20261207-0001',
          status: RepairStatus.repairing,
          symptom: 'จอแตก',
          receivedAt: now,
          customer: { name: 'สมหญิง' },
          device: { modelName: 'iPhone 14', product: null },
          technician: { user: { fullName: 'ช่างเอ' } },
        },
      ]);
      mockPrisma.part.findMany.mockResolvedValue([
        {
          id: 1,
          partNo: 'BAT-IP15',
          name: 'แบต iPhone 15',
          stockQty: 1,
          minQty: 3,
          unitPrice: '1200.00',
        },
      ]);

      const res = await request(app)
        .get('/api/reports/dashboard')
        .set('Authorization', `Bearer ${salesToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.sales.todayRevenue).toBe(40000);
      expect(res.body.data.devices.inStock).toBe(1);
      expect(res.body.data.repairs.activeCount).toBe(1);
      expect(res.body.data.parts.lowStockCount).toBe(1);
    });
  });

  describe('Revenue Report (GET /api/reports/revenue)', () => {
    it('blocks non-manager roles (403) and rejects invalid date format (400)', async () => {
      const forbidden = await request(app)
        .get('/api/reports/revenue')
        .set('Authorization', `Bearer ${techToken}`);
      expect(forbidden.status).toBe(403);

      const badDate = await request(app)
        .get('/api/reports/revenue?from=07-12-2026')
        .set('Authorization', `Bearer ${managerToken}`);
      expect(badDate.status).toBe(400);
    });

    it('computes sales + repair revenue, daily breakdown, and technician summary (200)', async () => {
      mockPrisma.sale.findMany.mockResolvedValue([
        {
          id: 1,
          saleNo: 'SL-20261207-0001',
          soldAt: new Date('2026-12-07T08:00:00Z'),
          paymentMethod: 'transfer',
          total: '41900.00',
          customer: { id: 1, name: 'สมชาย', phone: '0891112222' },
          soldBy: { id: 2, fullName: 'พนักงานขาย' },
          device: {
            imei: '356789123456789',
            modelName: null,
            product: { brand: 'Apple', model: 'iPhone 15 Pro' },
          },
        },
      ]);

      mockPrisma.repairJob.findMany.mockResolvedValue([
        {
          id: 5,
          jobNo: 'RP-20261207-0001',
          receivedAt: new Date('2026-12-06T08:00:00Z'),
          deliveredAt: new Date('2026-12-07T10:00:00Z'),
          customer: { id: 2, name: 'สมหญิง', phone: '0893334444' },
          device: { imei: '356789000011112', modelName: 'iPhone 14', product: null },
          technician: {
            id: 1,
            user: { id: 3, fullName: 'ช่างเอ' },
          },
          quotes: [
            {
              id: 1,
              laborFee: '500.00',
              partsEstimate: '2000.00',
              status: QuoteStatus.approved,
            },
          ],
          partUsages: [{ id: 1, qty: 1, unitPrice: '1800.00' }],
        },
      ]);

      const res = await request(app)
        .get('/api/reports/revenue?from=2026-12-01&to=2026-12-31')
        .set('Authorization', `Bearer ${managerToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.summary).toMatchObject({
        salesRevenue: 41900,
        salesCount: 1,
        repairLaborRevenue: 500,
        repairPartsRevenue: 1800,
        repairRevenue: 2300,
        issuedPartsTotal: 1800,
        repairCompletedCount: 1,
        grandTotalRevenue: 44200,
      });
      expect(res.body.data.technicianSummary).toEqual([
        {
          technicianId: 1,
          technicianName: 'ช่างเอ',
          completedJobs: 1,
          totalRevenue: 2300,
        },
      ]);
      expect(res.body.data.dailyBreakdown).toHaveLength(1);
    });
  });
});

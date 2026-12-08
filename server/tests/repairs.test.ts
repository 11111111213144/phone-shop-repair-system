import { QuoteStatus, RepairStatus, Role, WarrantyType } from '@prisma/client';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockTx = vi.hoisted(() => ({
  customer: {
    findUnique: vi.fn(),
  },
  device: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  technician: {
    findUnique: vi.fn(),
  },
  repairJob: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  repairStatusLog: {
    create: vi.fn(),
  },
  repairQuote: {
    create: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(),
  },
  part: {
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
  partUsage: {
    create: vi.fn(),
  },
  warranty: {
    create: vi.fn(),
  },
}));

const mockPrisma = vi.hoisted(() => ({
  customer: {
    findUnique: vi.fn(),
  },
  technician: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  repairJob: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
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

describe('Repairs API', () => {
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

  describe('RBAC', () => {
    it('allows manager, sales, and technician on GET /api/repairs; blocks unauthenticated and customer', async () => {
      const unauth = await request(app).get('/api/repairs');
      expect(unauth.status).toBe(401);

      const forbidden = await request(app)
        .get('/api/repairs')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(forbidden.status).toBe(403);

      mockPrisma.repairJob.findMany.mockResolvedValue([]);
      for (const token of [managerToken, salesToken, techToken]) {
        const ok = await request(app)
          .get('/api/repairs')
          .set('Authorization', `Bearer ${token}`);
        expect(ok.status).toBe(200);
        expect(ok.body.success).toBe(true);
      }
    });

    it('blocks technician and customer from POST /api/repairs and PATCH /api/repairs/:id/assign', async () => {
      for (const token of [techToken, customerToken]) {
        const createRes = await request(app)
          .post('/api/repairs')
          .set('Authorization', `Bearer ${token}`)
          .send({ customerId: 1, deviceId: 1, symptom: 'หน้าจอแตก' });
        expect(createRes.status).toBe(403);

        const assignRes = await request(app)
          .patch('/api/repairs/1/assign')
          .set('Authorization', `Bearer ${token}`)
          .send({ technicianId: 1 });
        expect(assignRes.status).toBe(403);
      }
    });
  });

  describe('GET /api/repairs/technicians', () => {
    it('returns active technicians ordered by id', async () => {
      const technicians = [
        {
          id: 1,
          userId: 3,
          specialty: 'จอและเมนบอร์ด',
          user: {
            id: 3,
            fullName: 'ช่างซ่อมมือถือ',
            email: 'tech@phoneshop.local',
            isActive: true,
          },
        },
      ];
      mockPrisma.technician.findMany.mockResolvedValue(technicians);

      const res = await request(app)
        .get('/api/repairs/technicians')
        .set('Authorization', `Bearer ${salesToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual(technicians);
      expect(mockPrisma.technician.findMany).toHaveBeenCalledWith({
        where: { user: { isActive: true } },
        include: {
          user: {
            select: { id: true, fullName: true, email: true, isActive: true },
          },
        },
        orderBy: { id: 'asc' },
      });
    });
  });

  describe('POST /api/repairs', () => {
    it('creates repair job for existing sold deviceId, generates jobNo & trackingToken, and writes initial status log', async () => {
      mockTx.customer.findUnique.mockResolvedValue({ id: 1, name: 'สมชาย' });
      mockTx.device.findUnique.mockResolvedValue({
        id: 10,
        imei: '356789123456789',
        status: 'sold',
      });
      mockTx.repairJob.findFirst.mockResolvedValue(null);
      mockTx.repairJob.create.mockResolvedValue({ id: 55 });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 1 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 55,
        jobNo: 'RP-20261207-0001',
        status: RepairStatus.received,
        trackingToken: 'a'.repeat(32),
      });

      const res = await request(app)
        .post('/api/repairs')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({
          customerId: 1,
          deviceId: 10,
          symptom: 'แบตเสื่อม ชาร์จไม่เข้า',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(mockTx.repairJob.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          jobNo: expect.stringMatching(/^RP-\d{8}-0001$/),
          deviceId: 10,
          customerId: 1,
          receivedById: 2,
          technicianId: null,
          symptom: 'แบตเสื่อม ชาร์จไม่เข้า',
          status: RepairStatus.received,
          trackingToken: expect.stringMatching(/^[a-f0-9]{32}$/),
        }),
      });
      expect(mockTx.repairStatusLog.create).toHaveBeenCalledWith({
        data: {
          repairJobId: 55,
          fromStatus: null,
          toStatus: RepairStatus.received,
          changedById: 2,
          note: 'รับเครื่องเข้าระบบ',
        },
      });
    });

    it('creates external device and repair job when imei is unknown and modelName is provided', async () => {
      mockTx.customer.findUnique.mockResolvedValue({ id: 1 });
      mockTx.device.findUnique.mockResolvedValue(null);
      mockTx.device.create.mockResolvedValue({ id: 20, status: 'external' });
      mockTx.technician.findUnique.mockResolvedValue({
        id: 1,
        user: { isActive: true },
      });
      mockTx.repairJob.findFirst.mockResolvedValue({
        jobNo: 'RP-20261207-0004',
      });
      mockTx.repairJob.create.mockResolvedValue({ id: 56 });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 2 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 56,
        jobNo: 'RP-20261207-0005',
      });

      const res = await request(app)
        .post('/api/repairs')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({
          customerId: 1,
          imei: '356789000011112',
          modelName: 'iPhone 14 Pro',
          symptom: 'ลำโพงไม่ดัง',
          technicianId: 1,
        });

      expect(res.status).toBe(201);
      expect(mockTx.device.create).toHaveBeenCalledWith({
        data: {
          imei: '356789000011112',
          customerId: 1,
          modelName: 'iPhone 14 Pro',
          status: 'external',
        },
      });
      expect(mockTx.repairJob.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          jobNo: expect.stringMatching(/^RP-\d{8}-0005$/),
          deviceId: 20,
          technicianId: 1,
        }),
      });
    });

    it('returns 400 when imei is unknown and modelName is missing', async () => {
      mockTx.customer.findUnique.mockResolvedValue({ id: 1 });
      mockTx.device.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/repairs')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({
          customerId: 1,
          imei: '356789000011112',
          symptom: 'ลำโพงไม่ดัง',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('returns 400 when neither deviceId nor imei is provided', async () => {
      const res = await request(app)
        .post('/api/repairs')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({
          customerId: 1,
          symptom: 'เปิดไม่ติด',
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });

    it('returns 404 when customer, device, or technician does not exist', async () => {
      mockTx.customer.findUnique.mockResolvedValue(null);
      const noCustomer = await request(app)
        .post('/api/repairs')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ customerId: 99, deviceId: 1, symptom: 'เปิดไม่ติด' });
      expect(noCustomer.status).toBe(404);

      mockTx.customer.findUnique.mockResolvedValue({ id: 1 });
      mockTx.device.findUnique.mockResolvedValue(null);
      const noDevice = await request(app)
        .post('/api/repairs')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ customerId: 1, deviceId: 99, symptom: 'เปิดไม่ติด' });
      expect(noDevice.status).toBe(404);

      mockTx.device.findUnique.mockResolvedValue({ id: 1, status: 'sold' });
      mockTx.technician.findUnique.mockResolvedValue(null);
      const noTech = await request(app)
        .post('/api/repairs')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({
          customerId: 1,
          deviceId: 1,
          symptom: 'เปิดไม่ติด',
          technicianId: 99,
        });
      expect(noTech.status).toBe(404);
    });

    it('returns 409 when device status is in_stock', async () => {
      mockTx.customer.findUnique.mockResolvedValue({ id: 1 });
      mockTx.device.findUnique.mockResolvedValue({ id: 1, status: 'in_stock' });

      const res = await request(app)
        .post('/api/repairs')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ customerId: 1, deviceId: 1, symptom: 'หน้าจอลาย' });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });

    it('returns 400 when selected technician account is inactive', async () => {
      mockTx.customer.findUnique.mockResolvedValue({ id: 1 });
      mockTx.device.findUnique.mockResolvedValue({ id: 1, status: 'sold' });
      mockTx.technician.findUnique.mockResolvedValue({
        id: 2,
        user: { isActive: false },
      });

      const res = await request(app)
        .post('/api/repairs')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({
          customerId: 1,
          deviceId: 1,
          symptom: 'หน้าจอลาย',
          technicianId: 2,
        });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/repairs', () => {
    it('filters by status, technicianId, and search keyword', async () => {
      mockPrisma.repairJob.findMany.mockResolvedValue([]);

      const res = await request(app)
        .get('/api/repairs?status=received&technicianId=2&search=RP-2026')
        .set('Authorization', `Bearer ${managerToken}`);

      expect(res.status).toBe(200);
      expect(mockPrisma.repairJob.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: RepairStatus.received,
            technicianId: 2,
            OR: [
              { jobNo: { contains: 'RP-2026', mode: 'insensitive' } },
              { device: { imei: { contains: 'RP-2026', mode: 'insensitive' } } },
              { customer: { name: { contains: 'RP-2026', mode: 'insensitive' } } },
              { customer: { phone: { contains: 'RP-2026', mode: 'insensitive' } } },
            ],
          },
          orderBy: { receivedAt: 'desc' },
        }),
      );
    });

    it('resolves technician by userId when mine=true for technician role', async () => {
      mockPrisma.technician.findUnique.mockResolvedValue({ id: 7, userId: 3 });
      mockPrisma.repairJob.findMany.mockResolvedValue([{ id: 1 }]);

      const res = await request(app)
        .get('/api/repairs?mine=true')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([{ id: 1 }]);
      expect(mockPrisma.technician.findUnique).toHaveBeenCalledWith({
        where: { userId: 3 },
      });
      expect(mockPrisma.repairJob.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { technicianId: 7 },
        }),
      );
    });

    it('returns empty array when mine=true and technician profile is missing', async () => {
      mockPrisma.technician.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/repairs?mine=true')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(mockPrisma.repairJob.findMany).not.toHaveBeenCalled();
    });
  });

  describe('GET /api/repairs/:id', () => {
    it('returns 400 on invalid id', async () => {
      for (const badId of ['abc', '0']) {
        const res = await request(app)
          .get(`/api/repairs/${badId}`)
          .set('Authorization', `Bearer ${salesToken}`);
        expect(res.status).toBe(400);
      }
    });

    it('returns 404 when repair job does not exist', async () => {
      mockPrisma.repairJob.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/repairs/999')
        .set('Authorization', `Bearer ${salesToken}`);

      expect(res.status).toBe(404);
    });

    it('returns repair job detail when found', async () => {
      mockPrisma.repairJob.findUnique.mockResolvedValue({
        id: 1,
        jobNo: 'RP-20261207-0001',
        status: RepairStatus.received,
      });

      const res = await request(app)
        .get('/api/repairs/1')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.jobNo).toBe('RP-20261207-0001');
    });
  });

  describe('PATCH /api/repairs/:id/assign', () => {
    it('returns 400 on invalid id or body', async () => {
      const badId = await request(app)
        .patch('/api/repairs/abc/assign')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ technicianId: 1 });
      expect(badId.status).toBe(400);

      const badBody = await request(app)
        .patch('/api/repairs/1/assign')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({});
      expect(badBody.status).toBe(400);
    });

    it('returns 404 when job or technician is not found', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue(null);
      const noJob = await request(app)
        .patch('/api/repairs/999/assign')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ technicianId: 1 });
      expect(noJob.status).toBe(404);

      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.received,
      });
      mockTx.technician.findUnique.mockResolvedValue(null);
      const noTech = await request(app)
        .patch('/api/repairs/1/assign')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ technicianId: 999 });
      expect(noTech.status).toBe(404);
    });

    it('returns 409 when repair job is already delivered', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.delivered,
      });

      const res = await request(app)
        .patch('/api/repairs/1/assign')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ technicianId: 1 });

      expect(res.status).toBe(409);
    });

    it('returns 400 when technician is inactive', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.received,
      });
      mockTx.technician.findUnique.mockResolvedValue({
        id: 2,
        user: { id: 4, fullName: 'ช่างหยุดงาน', isActive: false },
      });

      const res = await request(app)
        .patch('/api/repairs/1/assign')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ technicianId: 2 });

      expect(res.status).toBe(400);
    });

    it('updates technicianId and writes status log on success', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.received,
      });
      mockTx.technician.findUnique.mockResolvedValue({
        id: 3,
        user: { id: 5, fullName: 'ช่างเอ', isActive: true },
      });
      mockTx.repairJob.update.mockResolvedValue({ id: 1, technicianId: 3 });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 10 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 1,
        technicianId: 3,
        status: RepairStatus.received,
      });

      const res = await request(app)
        .patch('/api/repairs/1/assign')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ technicianId: 3 });

      expect(res.status).toBe(200);
      expect(res.body.data.technicianId).toBe(3);
      expect(mockTx.repairJob.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { technicianId: 3 },
      });
      expect(mockTx.repairStatusLog.create).toHaveBeenCalledWith({
        data: {
          repairJobId: 1,
          fromStatus: RepairStatus.received,
          toStatus: RepairStatus.received,
          changedById: 1,
          note: 'มอบหมายช่าง: ช่างเอ',
        },
      });
    });
  });

  describe('POST /api/repairs/:id/quotes', () => {
    it('blocks sales and customer roles (403)', async () => {
      for (const token of [salesToken, customerToken]) {
        const res = await request(app)
          .post('/api/repairs/1/quotes')
          .set('Authorization', `Bearer ${token}`)
          .send({ laborFee: 500, partsEstimate: 2500 });
        expect(res.status).toBe(403);
      }
    });

    it('creates quote and transitions diagnosed -> awaiting_approval (201)', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.diagnosed,
      });
      mockTx.repairQuote.create.mockResolvedValue({
        id: 10,
        repairJobId: 1,
        laborFee: '500.00',
        partsEstimate: '2500.00',
        status: QuoteStatus.pending,
      });
      mockTx.repairJob.update.mockResolvedValue({
        id: 1,
        status: RepairStatus.awaiting_approval,
      });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 20 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 1,
        status: RepairStatus.awaiting_approval,
      });

      const res = await request(app)
        .post('/api/repairs/1/quotes')
        .set('Authorization', `Bearer ${techToken}`)
        .send({
          laborFee: 500,
          partsEstimate: 2500,
          diagnosis: 'จอ OLED แตก',
        });

      expect(res.status).toBe(201);
      expect(res.body.data.quote.id).toBe(10);
      expect(res.body.data.job.status).toBe(RepairStatus.awaiting_approval);
      expect(mockTx.repairJob.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: {
          status: RepairStatus.awaiting_approval,
          diagnosis: 'จอ OLED แตก',
        },
      });
      expect(mockTx.repairStatusLog.create).toHaveBeenCalledWith({
        data: {
          repairJobId: 1,
          fromStatus: RepairStatus.diagnosed,
          toStatus: RepairStatus.awaiting_approval,
          changedById: 3,
          note: 'ส่งใบเสนอราคาให้ลูกค้า',
        },
      });
    });

    it('allows creating revised quote when job is already awaiting_approval (201)', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.awaiting_approval,
      });
      mockTx.repairQuote.create.mockResolvedValue({
        id: 11,
        status: QuoteStatus.pending,
      });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 21 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 1,
        status: RepairStatus.awaiting_approval,
      });

      const res = await request(app)
        .post('/api/repairs/1/quotes')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ laborFee: 400, partsEstimate: 2000 });

      expect(res.status).toBe(201);
      expect(mockTx.repairJob.update).not.toHaveBeenCalled();
      expect(mockTx.repairStatusLog.create).toHaveBeenCalledWith({
        data: {
          repairJobId: 1,
          fromStatus: RepairStatus.awaiting_approval,
          toStatus: RepairStatus.awaiting_approval,
          changedById: 1,
          note: 'ออกใบเสนอราคาฉบับแก้ไข',
        },
      });
    });

    it('returns 409 when job status is received or delivered, and 404 when missing', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue(null);
      const notFound = await request(app)
        .post('/api/repairs/999/quotes')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ laborFee: 500, partsEstimate: 1000 });
      expect(notFound.status).toBe(404);

      for (const status of [RepairStatus.received, RepairStatus.delivered]) {
        mockTx.repairJob.findUnique.mockResolvedValue({ id: 1, status });
        const conflict = await request(app)
          .post('/api/repairs/1/quotes')
          .set('Authorization', `Bearer ${techToken}`)
          .send({ laborFee: 500, partsEstimate: 1000 });
        expect(conflict.status).toBe(409);
      }
    });
  });

  describe('PATCH /api/repairs/:id/quotes/:quoteId/decide', () => {
    it('blocks technician and customer roles (403)', async () => {
      for (const token of [techToken, customerToken]) {
        const res = await request(app)
          .patch('/api/repairs/1/quotes/10/decide')
          .set('Authorization', `Bearer ${token}`)
          .send({ decision: 'approved' });
        expect(res.status).toBe(403);
      }
    });

    it('approves pending quote and transitions job to approved (200)', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.awaiting_approval,
      });
      mockTx.repairQuote.findFirst.mockResolvedValue({
        id: 10,
        repairJobId: 1,
        status: QuoteStatus.pending,
      });
      mockTx.repairQuote.update.mockResolvedValue({
        id: 10,
        status: QuoteStatus.approved,
      });
      mockTx.repairJob.update.mockResolvedValue({
        id: 1,
        status: RepairStatus.approved,
      });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 30 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 1,
        status: RepairStatus.approved,
      });

      const res = await request(app)
        .patch('/api/repairs/1/quotes/10/decide')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ decision: 'approved' });

      expect(res.status).toBe(200);
      expect(res.body.data.quote.status).toBe(QuoteStatus.approved);
      expect(res.body.data.job.status).toBe(RepairStatus.approved);
      expect(mockTx.repairStatusLog.create).toHaveBeenCalledWith({
        data: {
          repairJobId: 1,
          fromStatus: RepairStatus.awaiting_approval,
          toStatus: RepairStatus.approved,
          changedById: 2,
          note: 'ลูกค้าอนุมัติใบเสนอราคา',
        },
      });
    });

    it('rejects pending quote and transitions job to rejected (200)', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.awaiting_approval,
      });
      mockTx.repairQuote.findFirst.mockResolvedValue({
        id: 10,
        repairJobId: 1,
        status: QuoteStatus.pending,
      });
      mockTx.repairQuote.update.mockResolvedValue({
        id: 10,
        status: QuoteStatus.rejected,
      });
      mockTx.repairJob.update.mockResolvedValue({
        id: 1,
        status: RepairStatus.rejected,
      });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 31 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 1,
        status: RepairStatus.rejected,
      });

      const res = await request(app)
        .patch('/api/repairs/1/quotes/10/decide')
        .set('Authorization', `Bearer ${managerToken}`)
        .send({ decision: 'rejected', note: 'ลูกค้าขอรับเครื่องคืน' });

      expect(res.status).toBe(200);
      expect(res.body.data.quote.status).toBe(QuoteStatus.rejected);
      expect(res.body.data.job.status).toBe(RepairStatus.rejected);
    });

    it('returns 404 when quote is missing, and 409 when job/quote state is invalid', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.diagnosed,
      });
      const wrongJobStatus = await request(app)
        .patch('/api/repairs/1/quotes/10/decide')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ decision: 'approved' });
      expect(wrongJobStatus.status).toBe(409);

      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.awaiting_approval,
      });
      mockTx.repairQuote.findFirst.mockResolvedValue(null);
      const missingQuote = await request(app)
        .patch('/api/repairs/1/quotes/999/decide')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ decision: 'approved' });
      expect(missingQuote.status).toBe(404);

      mockTx.repairQuote.findFirst.mockResolvedValue({
        id: 10,
        repairJobId: 1,
        status: QuoteStatus.approved,
      });
      const alreadyDecided = await request(app)
        .patch('/api/repairs/1/quotes/10/decide')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ decision: 'rejected' });
      expect(alreadyDecided.status).toBe(409);
    });
  });

  describe('PATCH /api/repairs/:id/status', () => {
    it('requires diagnosis when transitioning received -> diagnosed (400 / 200)', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        deviceId: 10,
        status: RepairStatus.received,
        diagnosis: null,
        statusLogs: [{ toStatus: RepairStatus.received }],
        warranty: null,
      });

      const missingDiag = await request(app)
        .patch('/api/repairs/1/status')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ status: RepairStatus.diagnosed });
      expect(missingDiag.status).toBe(400);

      mockTx.repairJob.update.mockResolvedValue({
        id: 1,
        status: RepairStatus.diagnosed,
      });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 40 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 1,
        status: RepairStatus.diagnosed,
        diagnosis: 'เมนบอร์ดช็อต',
      });

      const ok = await request(app)
        .patch('/api/repairs/1/status')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ status: RepairStatus.diagnosed, diagnosis: 'เมนบอร์ดช็อต' });
      expect(ok.status).toBe(200);
      expect(ok.body.data.status).toBe(RepairStatus.diagnosed);
    });

    it('sets notifiedAt when transitioning repairing -> ready', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        deviceId: 10,
        status: RepairStatus.repairing,
        diagnosis: 'เปลี่ยนจอ',
        statusLogs: [
          { toStatus: RepairStatus.received },
          { toStatus: RepairStatus.repairing },
        ],
        warranty: null,
      });
      mockTx.repairJob.update.mockResolvedValue({
        id: 1,
        status: RepairStatus.ready,
      });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 41 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 1,
        status: RepairStatus.ready,
      });

      const res = await request(app)
        .patch('/api/repairs/1/status')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ status: RepairStatus.ready, note: 'ซ่อมเสร็จพร้อมรับ' });

      expect(res.status).toBe(200);
      expect(mockTx.repairJob.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: expect.objectContaining({
          status: RepairStatus.ready,
          notifiedAt: expect.any(Date),
        }),
      });
    });

    it('creates 90-day repair warranty when delivered after repairing', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        deviceId: 10,
        status: RepairStatus.ready,
        diagnosis: 'เปลี่ยนจอ',
        statusLogs: [
          { toStatus: RepairStatus.received },
          { toStatus: RepairStatus.repairing },
          { toStatus: RepairStatus.ready },
        ],
        warranty: null,
      });
      mockTx.repairJob.update.mockResolvedValue({
        id: 1,
        status: RepairStatus.delivered,
      });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 42 });
      mockTx.warranty.create.mockResolvedValue({ id: 5 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 1,
        status: RepairStatus.delivered,
        warranty: { id: 5, type: WarrantyType.repair },
      });

      const res = await request(app)
        .patch('/api/repairs/1/status')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ status: RepairStatus.delivered });

      expect(res.status).toBe(200);
      expect(mockTx.warranty.create).toHaveBeenCalledWith({
        data: {
          deviceId: 10,
          type: WarrantyType.repair,
          repairJobId: 1,
          startDate: expect.any(Date),
          endDate: expect.any(Date),
        },
      });
    });

    it('does NOT create repair warranty when delivered after rejected quote (no repairing)', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 2,
        deviceId: 11,
        status: RepairStatus.ready,
        diagnosis: 'ลูกค้าไม่ซ่อม',
        statusLogs: [
          { toStatus: RepairStatus.received },
          { toStatus: RepairStatus.rejected },
          { toStatus: RepairStatus.ready },
        ],
        warranty: null,
      });
      mockTx.repairJob.update.mockResolvedValue({
        id: 2,
        status: RepairStatus.delivered,
      });
      mockTx.repairStatusLog.create.mockResolvedValue({ id: 43 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValue({
        id: 2,
        status: RepairStatus.delivered,
        warranty: null,
      });

      const res = await request(app)
        .patch('/api/repairs/2/status')
        .set('Authorization', `Bearer ${salesToken}`)
        .send({ status: RepairStatus.delivered });

      expect(res.status).toBe(200);
      expect(mockTx.warranty.create).not.toHaveBeenCalled();
    });

    it('returns 409 on illegal state transitions', async () => {
      const illegalPairs: Array<[RepairStatus, RepairStatus]> = [
        [RepairStatus.received, RepairStatus.delivered],
        [RepairStatus.received, RepairStatus.repairing],
        [RepairStatus.delivered, RepairStatus.ready],
      ];

      for (const [from, to] of illegalPairs) {
        mockTx.repairJob.findUnique.mockResolvedValue({
          id: 1,
          deviceId: 10,
          status: from,
          diagnosis: 'ตรวจแล้ว',
          statusLogs: [],
          warranty: null,
        });

        const res = await request(app)
          .patch('/api/repairs/1/status')
          .set('Authorization', `Bearer ${managerToken}`)
          .send({ status: to });

        expect(res.status).toBe(409);
      }
    });
  });

  describe('POST /api/repairs/:id/parts', () => {
    it('blocks sales and customer roles (403)', async () => {
      for (const token of [salesToken, customerToken]) {
        const res = await request(app)
          .post('/api/repairs/1/parts')
          .set('Authorization', `Bearer ${token}`)
          .send({ partId: 1, qty: 1 });
        expect(res.status).toBe(403);
      }
    });

    it('atomically decrements part stock and records PartUsage with locked unitPrice (201)', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.repairing,
      });
      mockTx.part.findUnique.mockResolvedValue({
        id: 5,
        partNo: 'BAT-IP15',
        stockQty: 10,
        unitPrice: '1200.00',
      });
      mockTx.part.updateMany.mockResolvedValue({ count: 1 });
      mockTx.partUsage.create.mockResolvedValue({
        id: 100,
        repairJobId: 1,
        partId: 5,
        qty: 2,
        unitPrice: '1200.00',
      });

      const res = await request(app)
        .post('/api/repairs/1/parts')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ partId: 5, qty: 2 });

      expect(res.status).toBe(201);
      expect(mockTx.part.updateMany).toHaveBeenCalledWith({
        where: { id: 5, stockQty: { gte: 2 } },
        data: { stockQty: { decrement: 2 } },
      });
      expect(mockTx.partUsage.create).toHaveBeenCalledWith({
        data: {
          repairJobId: 1,
          partId: 5,
          qty: 2,
          unitPrice: '1200.00',
          issuedById: 3,
        },
        include: {
          part: true,
          issuedBy: { select: { id: true, fullName: true } },
        },
      });
    });

    it('returns 409 when stock is insufficient (updateMany count is 0)', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.approved,
      });
      mockTx.part.findUnique.mockResolvedValue({
        id: 5,
        stockQty: 1,
        unitPrice: '1200.00',
      });
      mockTx.part.updateMany.mockResolvedValue({ count: 0 });

      const res = await request(app)
        .post('/api/repairs/1/parts')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ partId: 5, qty: 3 });

      expect(res.status).toBe(409);
      expect(mockTx.partUsage.create).not.toHaveBeenCalled();
    });

    it('returns 409 when job status is not approved or repairing', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.received,
      });

      const res = await request(app)
        .post('/api/repairs/1/parts')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ partId: 5, qty: 1 });

      expect(res.status).toBe(409);
    });

    it('returns 404 when job or part does not exist', async () => {
      mockTx.repairJob.findUnique.mockResolvedValue(null);
      const noJob = await request(app)
        .post('/api/repairs/999/parts')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ partId: 5, qty: 1 });
      expect(noJob.status).toBe(404);

      mockTx.repairJob.findUnique.mockResolvedValue({
        id: 1,
        status: RepairStatus.repairing,
      });
      mockTx.part.findUnique.mockResolvedValue(null);
      const noPart = await request(app)
        .post('/api/repairs/1/parts')
        .set('Authorization', `Bearer ${techToken}`)
        .send({ partId: 999, qty: 1 });
      expect(noPart.status).toBe(404);
    });
  });

  describe('GET /api/repairs/track/:token', () => {
    it('returns public repair tracking details without authentication (200)', async () => {
      mockPrisma.repairJob.findUnique.mockResolvedValue({
        jobNo: 'RP-20261207-0001',
        trackingToken: 'abc123token',
        status: RepairStatus.repairing,
        symptom: 'หน้าจอแตก',
        diagnosis: 'เปลี่ยนจอ OLED',
        receivedAt: new Date('2026-12-07T00:00:00Z'),
        notifiedAt: null,
        deliveredAt: null,
        device: { modelName: 'iPhone 15', product: null },
        quotes: [],
        statusLogs: [],
        warranty: null,
      });

      const res = await request(app).get('/api/repairs/track/abc123token');

      expect(res.status).toBe(200);
      expect(res.body.data.jobNo).toBe('RP-20261207-0001');
      expect(res.body.data.trackingToken).toBe('abc123token');
    });

    it('returns 404 when tracking token does not exist', async () => {
      mockPrisma.repairJob.findUnique.mockResolvedValue(null);

      const res = await request(app).get('/api/repairs/track/nonexistent-token');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Customer Self-Service Repair Endpoints', () => {
    it('GET /api/repairs/my-customer-jobs blocks non-customer roles (403) and returns own jobs or [] for customer', async () => {
      const salesForbidden = await request(app)
        .get('/api/repairs/my-customer-jobs')
        .set('Authorization', `Bearer ${salesToken}`);
      expect(salesForbidden.status).toBe(403);

      const managerForbidden = await request(app)
        .get('/api/repairs/my-customer-jobs')
        .set('Authorization', `Bearer ${managerToken}`);
      expect(managerForbidden.status).toBe(403);

      mockPrisma.customer.findUnique.mockResolvedValueOnce(null);
      const noProfileRes = await request(app)
        .get('/api/repairs/my-customer-jobs')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(noProfileRes.status).toBe(200);
      expect(noProfileRes.body.data).toEqual([]);

      mockPrisma.customer.findUnique.mockResolvedValueOnce({ id: 50, userId: 4 });
      mockPrisma.repairJob.findMany.mockResolvedValueOnce([
        { id: 1, jobNo: 'RP-20261207-0002', status: RepairStatus.awaiting_approval },
      ]);

      const ownRes = await request(app)
        .get('/api/repairs/my-customer-jobs')
        .set('Authorization', `Bearer ${customerToken}`);
      expect(ownRes.status).toBe(200);
      expect(ownRes.body.data).toHaveLength(1);
      expect(ownRes.body.data[0].jobNo).toBe('RP-20261207-0002');
    });

    it('PATCH /api/repairs/my-customer-jobs/:id/quotes/:quoteId/decide enforces ownership (403) and approves own quote (200)', async () => {
      mockPrisma.repairJob.findUnique.mockResolvedValueOnce({
        id: 2,
        customer: { id: 99, userId: 999 },
      });

      const forbiddenRes = await request(app)
        .patch('/api/repairs/my-customer-jobs/2/quotes/10/decide')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ decision: 'approved' });
      expect(forbiddenRes.status).toBe(403);

      mockPrisma.repairJob.findUnique.mockResolvedValueOnce({
        id: 1,
        customer: { id: 50, userId: 4 },
      });
      mockTx.repairJob.findUnique.mockResolvedValueOnce({
        id: 1,
        status: RepairStatus.awaiting_approval,
      });
      mockTx.repairQuote.findFirst.mockResolvedValueOnce({
        id: 10,
        repairJobId: 1,
        status: QuoteStatus.pending,
      });
      mockTx.repairQuote.update.mockResolvedValueOnce({
        id: 10,
        status: QuoteStatus.approved,
      });
      mockTx.repairJob.update.mockResolvedValueOnce({
        id: 1,
        status: RepairStatus.approved,
      });
      mockTx.repairStatusLog.create.mockResolvedValueOnce({ id: 1 });
      mockTx.repairJob.findUniqueOrThrow.mockResolvedValueOnce({
        id: 1,
        status: RepairStatus.approved,
        quotes: [{ id: 10, status: QuoteStatus.approved }],
      });

      const okRes = await request(app)
        .patch('/api/repairs/my-customer-jobs/1/quotes/10/decide')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ decision: 'approved' });
      expect(okRes.status).toBe(200);
      expect(okRes.body.data.quote.status).toBe(QuoteStatus.approved);
    });
  });
});

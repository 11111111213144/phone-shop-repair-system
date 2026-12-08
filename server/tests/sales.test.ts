import { Role } from '@prisma/client';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockTx = vi.hoisted(() => ({
  customer: {
    findUnique: vi.fn(),
  },
  device: {
    findUnique: vi.fn(),
    updateMany: vi.fn(),
  },
  sale: {
    findFirst: vi.fn(),
    create: vi.fn(),
    findUniqueOrThrow: vi.fn(),
  },
  warranty: {
    create: vi.fn(),
  },
}));

const mockPrisma = vi.hoisted(() => ({
  product: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  device: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  customer: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  sale: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
  },
  $transaction: vi.fn(),
}));

vi.mock('../src/lib/prisma', () => ({
  prisma: mockPrisma,
}));

import app from '../src/app';
import { config } from '../src/lib/config';

function salesToken(userId = 2): string {
  return jwt.sign(
    { userId, email: 'sales@phoneshop.local', role: Role.sales },
    config.jwtSecret,
    { expiresIn: '1h' },
  );
}

function customerToken(userId = 4): string {
  return jwt.sign(
    { userId, email: 'customer@phoneshop.local', role: Role.customer },
    config.jwtSecret,
    { expiresIn: '1h' },
  );
}

describe('Sales API', () => {
  const token = salesToken();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.$transaction.mockImplementation(
      async (callback: (tx: typeof mockTx) => Promise<unknown>) => callback(mockTx),
    );
  });

  describe('Products', () => {
    it('POST /api/sales/products creates a product (201)', async () => {
      mockPrisma.product.findUnique.mockResolvedValue(null);
      mockPrisma.product.create.mockResolvedValue({
        id: 1,
        sku: 'IP15P-256-BLK',
        brand: 'Apple',
        model: 'iPhone 15 Pro 256GB',
        price: '41900',
        warrantyMonths: 12,
      });

      const res = await request(app)
        .post('/api/sales/products')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sku: 'IP15P-256-BLK',
          brand: 'Apple',
          model: 'iPhone 15 Pro 256GB',
          price: 41900,
          warrantyMonths: 12,
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.sku).toBe('IP15P-256-BLK');
    });

    it('POST /api/sales/products returns 409 on duplicate SKU', async () => {
      mockPrisma.product.findUnique.mockResolvedValue({ id: 1, sku: 'IP15P-256-BLK' });

      const res = await request(app)
        .post('/api/sales/products')
        .set('Authorization', `Bearer ${token}`)
        .send({
          sku: 'IP15P-256-BLK',
          brand: 'Apple',
          model: 'iPhone 15 Pro 256GB',
          price: 41900,
          warrantyMonths: 12,
        });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
    });
  });

  describe('Devices (IMEI)', () => {
    it('POST /api/sales/devices receives device as in_stock (201)', async () => {
      mockPrisma.product.findUnique.mockResolvedValue({ id: 1, sku: 'IP15P-256-BLK' });
      mockPrisma.device.findUnique.mockResolvedValue(null);
      mockPrisma.device.create.mockResolvedValue({
        id: 10,
        imei: '356789123456789',
        productId: 1,
        status: 'in_stock',
      });

      const res = await request(app)
        .post('/api/sales/devices')
        .set('Authorization', `Bearer ${token}`)
        .send({ imei: '356789123456789', productId: 1, cost: 35000 });

      expect(res.status).toBe(201);
      expect(res.body.data.status).toBe('in_stock');
    });

    it('POST /api/sales/devices returns 404 when product does not exist', async () => {
      mockPrisma.product.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .post('/api/sales/devices')
        .set('Authorization', `Bearer ${token}`)
        .send({ imei: '356789123456789', productId: 999 });

      expect(res.status).toBe(404);
    });

    it('POST /api/sales/devices returns 409 on duplicate IMEI', async () => {
      mockPrisma.product.findUnique.mockResolvedValue({ id: 1 });
      mockPrisma.device.findUnique.mockResolvedValue({ id: 10, imei: '356789123456789' });

      const res = await request(app)
        .post('/api/sales/devices')
        .set('Authorization', `Bearer ${token}`)
        .send({ imei: '356789123456789', productId: 1 });

      expect(res.status).toBe(409);
    });
  });

  describe('Customers', () => {
    it('POST /api/sales/customers creates walk-in customer (201)', async () => {
      mockPrisma.customer.findUnique.mockResolvedValue(null);
      mockPrisma.customer.create.mockResolvedValue({
        id: 5,
        userId: null,
        name: 'สมชาย ใจดี',
        phone: '0891234567',
        email: null,
      });

      const res = await request(app)
        .post('/api/sales/customers')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'สมชาย ใจดี', phone: '0891234567', email: '' });

      expect(res.status).toBe(201);
      expect(res.body.data.userId).toBeNull();
    });

    it('POST /api/sales/customers returns 409 on duplicate phone', async () => {
      mockPrisma.customer.findUnique.mockResolvedValue({ id: 5, phone: '0891234567' });

      const res = await request(app)
        .post('/api/sales/customers')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'สมชาย ใจดี', phone: '0891234567' });

      expect(res.status).toBe(409);
    });
  });

  describe('Sales & Warranties (Transaction)', () => {
    it('POST /api/sales creates sale + warranty and marks device sold (201)', async () => {
      mockTx.customer.findUnique.mockResolvedValue({ id: 5, name: 'สมชาย ใจดี' });
      mockTx.device.findUnique.mockResolvedValue({
        id: 10,
        imei: '356789123456789',
        status: 'in_stock',
        product: { id: 1, price: '41900', warrantyMonths: 12 },
      });
      mockTx.device.updateMany.mockResolvedValue({ count: 1 });
      mockTx.sale.findFirst.mockResolvedValue(null);
      mockTx.sale.create.mockResolvedValue({ id: 100, saleNo: 'SL-20261206-0001' });
      mockTx.warranty.create.mockResolvedValue({ id: 50, type: 'sale' });
      mockTx.sale.findUniqueOrThrow.mockResolvedValue({
        id: 100,
        saleNo: 'SL-20261206-0001',
        total: '41900',
        paymentMethod: 'transfer',
        device: { id: 10, status: 'sold' },
        customer: { id: 5, name: 'สมชาย ใจดี' },
        warranty: { id: 50, type: 'sale' },
      });

      const res = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${token}`)
        .send({ deviceId: 10, customerId: 5, paymentMethod: 'transfer' });

      expect(res.status).toBe(201);
      expect(mockTx.device.updateMany).toHaveBeenCalledWith({
        where: { id: 10, status: 'in_stock' },
        data: { status: 'sold', customerId: 5 },
      });
      expect(mockTx.warranty.create).toHaveBeenCalledTimes(1);
      expect(res.body.data.saleNo).toMatch(/^SL-\d{8}-0001$/);
    });

    it('POST /api/sales returns 409 when device is already sold', async () => {
      mockTx.customer.findUnique.mockResolvedValue({ id: 5 });
      mockTx.device.findUnique.mockResolvedValue({
        id: 10,
        status: 'sold',
        product: { price: '41900', warrantyMonths: 12 },
      });

      const res = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${token}`)
        .send({ deviceId: 10, customerId: 5, paymentMethod: 'cash' });

      expect(res.status).toBe(409);
      expect(mockTx.sale.create).not.toHaveBeenCalled();
    });

    it('POST /api/sales returns 409 when concurrent updateMany count is 0', async () => {
      mockTx.customer.findUnique.mockResolvedValue({ id: 5 });
      mockTx.device.findUnique.mockResolvedValue({
        id: 10,
        status: 'in_stock',
        product: { price: '41900', warrantyMonths: 12 },
      });
      mockTx.device.updateMany.mockResolvedValue({ count: 0 });

      const res = await request(app)
        .post('/api/sales')
        .set('Authorization', `Bearer ${token}`)
        .send({ deviceId: 10, customerId: 5, paymentMethod: 'card' });

      expect(res.status).toBe(409);
      expect(mockTx.sale.create).not.toHaveBeenCalled();
    });

    it('GET /api/sales/warranties/check returns active and expired flags', async () => {
      const future = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
      const past = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

      mockPrisma.device.findUnique.mockResolvedValue({
        id: 10,
        imei: '356789123456789',
        status: 'sold',
        modelName: null,
        product: { brand: 'Apple', model: 'iPhone 15 Pro' },
        customer: { id: 5, name: 'สมชาย ใจดี', phone: '0891234567' },
        warranties: [
          {
            id: 1,
            type: 'sale',
            startDate: past,
            endDate: future,
            sale: { id: 100, saleNo: 'SL-20261206-0001', soldAt: past },
            repairJob: null,
          },
          {
            id: 2,
            type: 'repair',
            startDate: past,
            endDate: past,
            sale: null,
            repairJob: { id: 3, jobNo: 'RP-20261101-0001', deliveredAt: past },
          },
        ],
      });

      const res = await request(app)
        .get('/api/sales/warranties/check?imei=356789123456789')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.warranties).toHaveLength(2);
      expect(res.body.data.warranties[0].isActive).toBe(true);
      expect(res.body.data.warranties[0].daysRemaining).toBeGreaterThan(0);
      expect(res.body.data.warranties[1].isActive).toBe(false);
      expect(res.body.data.warranties[1].daysRemaining).toBe(0);
    });

    it('GET /api/sales/warranties/check returns 404 for unknown IMEI', async () => {
      mockPrisma.device.findUnique.mockResolvedValue(null);

      const res = await request(app)
        .get('/api/sales/warranties/check?imei=000000000000000')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(404);
    });

    it('allows customer role on GET /api/sales/warranties/check while blocking GET /api/sales/products (403)', async () => {
      const custToken = customerToken();

      const blockedProducts = await request(app)
        .get('/api/sales/products')
        .set('Authorization', `Bearer ${custToken}`);
      expect(blockedProducts.status).toBe(403);

      mockPrisma.device.findUnique.mockResolvedValueOnce({
        id: 10,
        imei: '358901234567804',
        status: 'sold',
        modelName: null,
        product: { brand: 'Apple', model: 'iPhone 15 Pro' },
        customer: { id: 1, name: 'คุณสมชาย ใจดี', phone: '0812345678' },
        warranties: [],
      });

      const allowedWarranty = await request(app)
        .get('/api/sales/warranties/check?imei=358901234567804')
        .set('Authorization', `Bearer ${custToken}`);
      expect(allowedWarranty.status).toBe(200);
      expect(allowedWarranty.body.data.device.imei).toBe('358901234567804');
    });
  });
});

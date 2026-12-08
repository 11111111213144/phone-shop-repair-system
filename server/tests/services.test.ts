import { RepairStatus, Role } from '@prisma/client';
import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockPrisma = vi.hoisted(() => ({
  sale: {
    findUnique: vi.fn(),
  },
  repairJob: {
    findUnique: vi.fn(),
  },
}));

vi.mock('../src/lib/prisma', () => ({
  prisma: mockPrisma,
}));

import app from '../src/app';
import { config } from '../src/lib/config';
import {
  sendEmail,
  sendRepairQuoteEmail,
  sendRepairReadyEmail,
} from '../src/services/email.service';
import {
  generateRepairReceiptPdf,
  generateSaleReceiptPdf,
  resolveThaiCapableFontPath,
} from '../src/services/pdf.service';
import {
  buildRepairTrackingUrl,
  generateQrBuffer,
  generateQrDataUrl,
} from '../src/services/qr.service';

function makeToken(role: Role, userId = 1): string {
  return jwt.sign(
    { userId, email: `${role}@phoneshop.local`, role },
    config.jwtSecret,
    { expiresIn: '1h' },
  );
}

describe('Services (PDF, QR, Email)', () => {
  const salesToken = makeToken(Role.sales, 2);
  const techToken = makeToken(Role.technician, 3);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('QR Service', () => {
    it('builds public tracking URL and generates QR Data URL + PNG buffer', async () => {
      const url = buildRepairTrackingUrl('token123');
      expect(url).toMatch(/\/track\/token123$/);

      const dataUrl = await generateQrDataUrl(url);
      expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);

      const pngBuffer = await generateQrBuffer(url);
      expect(Buffer.isBuffer(pngBuffer)).toBe(true);
      expect(pngBuffer.subarray(0, 4).toString('hex')).toBe('89504e47');
    });
  });

  describe('PDF Service', () => {
    it('generates a valid PDF buffer for sale receipt', async () => {
      const pdf = await generateSaleReceiptPdf({
        saleNo: 'SL-20261207-0001',
        soldAt: new Date('2026-12-07T09:00:00Z'),
        total: '41900.00',
        paymentMethod: 'transfer',
        customer: { name: 'สมชาย ใจดี', phone: '0891234567', email: null },
        soldBy: { fullName: 'พนักงานขาย' },
        device: {
          imei: '356789123456789',
          product: { brand: 'Apple', model: 'iPhone 15 Pro' },
        },
        warranty: {
          startDate: new Date('2026-12-07'),
          endDate: new Date('2027-12-07'),
        },
      });

      expect(Buffer.isBuffer(pdf)).toBe(true);
      expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(pdf.length).toBeGreaterThan(500);
    });

    it('generates a valid PDF buffer for repair receipt with embedded QR buffer', async () => {
      const qrBuffer = await generateQrBuffer('http://localhost:5173/track/tok');
      const pdf = await generateRepairReceiptPdf(
        {
          jobNo: 'RP-20261207-0001',
          trackingToken: 'tok',
          trackingUrl: 'http://localhost:5173/track/tok',
          status: RepairStatus.received,
          symptom: 'หน้าจอแตก',
          diagnosis: null,
          receivedAt: new Date('2026-12-07T09:00:00Z'),
          customer: { name: 'สมหญิง', phone: '0811112222' },
          device: { imei: '356789000011112', modelName: 'iPhone 14 Pro' },
          technician: { user: { fullName: 'ช่างเอ' } },
          quotes: [],
          partUsages: [],
          warranty: null,
        },
        qrBuffer,
      );

      expect(Buffer.isBuffer(pdf)).toBe(true);
      expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
      expect(pdf.length).toBeGreaterThan(1000);
    });

    it('bundles Sarabun-Regular.ttf and embeds Thai font instead of Helvetica fallback', async () => {
      const bundledFont = path.resolve(
        __dirname,
        '../assets/fonts/Sarabun-Regular.ttf',
      );
      expect(fs.existsSync(bundledFont)).toBe(true);

      const resolved = resolveThaiCapableFontPath();
      expect(resolved).toBe(bundledFont);

      const pdf = await generateRepairReceiptPdf({
        jobNo: 'RP-20261208-0001',
        trackingToken: 'tok-thai-1',
        status: RepairStatus.repairing,
        symptom: 'หน้าจอแตกเป็นเส้นเขียวหลังทำตก',
        diagnosis: 'จอ OLED เสียหาย',
        receivedAt: new Date('2026-12-08T09:00:00Z'),
        customer: { name: 'คุณสมชาย ใจดี', phone: '0812345678' },
        device: { imei: '359100000000001', modelName: 'iPhone 14 Pro 128GB' },
        technician: { user: { fullName: 'ช่างวิชัย' } },
        quotes: [],
        partUsages: [],
        warranty: null,
      });

      const pdfAscii = pdf.toString('latin1');
      expect(pdfAscii).toContain('Sarabun');
    });
  });

  describe('Email Service (Console Preview Mode)', () => {
    it('logs console preview when SMTP_HOST is not configured', async () => {
      const spy = vi.spyOn(console, 'info').mockImplementation(() => {});

      const res1 = await sendEmail({
        to: 'customer@example.com',
        subject: 'Test',
        html: '<p>Hello</p>',
      });
      expect(res1).toEqual({
        delivered: false,
        mode: 'console',
        messageId: 'console-preview',
      });

      const res2 = await sendRepairQuoteEmail({
        to: 'customer@example.com',
        customerName: 'สมชาย',
        jobNo: 'RP-20261207-0001',
        laborFee: 500,
        partsEstimate: 2500,
        trackingUrl: 'http://localhost:5173/track/abc',
      });
      expect(res2.mode).toBe('console');

      const res3 = await sendRepairReadyEmail({
        to: 'customer@example.com',
        customerName: 'สมชาย',
        jobNo: 'RP-20261207-0001',
        trackingUrl: 'http://localhost:5173/track/abc',
      });
      expect(res3.mode).toBe('console');

      spy.mockRestore();
    });
  });

  describe('Service API Endpoints', () => {
    it('GET /api/sales/:id/receipt.pdf returns application/pdf buffer', async () => {
      mockPrisma.sale.findUnique.mockResolvedValue({
        id: 1,
        saleNo: 'SL-20261207-0001',
        soldAt: new Date('2026-12-07T09:00:00Z'),
        total: '39900.00',
        paymentMethod: 'cash',
        customer: { name: 'สมชาย', phone: '0891234567', email: null },
        soldBy: { id: 2, fullName: 'พนักงานขาย', email: 'sales@phoneshop.local' },
        device: {
          imei: '356789123456789',
          product: { brand: 'Apple', model: 'iPhone 15' },
        },
        warranty: null,
      });

      const res = await request(app)
        .get('/api/sales/1/receipt.pdf')
        .set('Authorization', `Bearer ${salesToken}`);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(Buffer.from(res.body).subarray(0, 5).toString('ascii')).toBe(
        '%PDF-',
      );
    });

    it('GET /api/repairs/:id/qr returns QR data URL and trackingUrl', async () => {
      mockPrisma.repairJob.findUnique.mockResolvedValue({
        id: 1,
        jobNo: 'RP-20261207-0001',
        trackingToken: 'tok-qr-1',
        status: RepairStatus.received,
        symptom: 'หน้าจอแตก',
        diagnosis: null,
        receivedAt: new Date(),
        customer: { id: 1, name: 'สมชาย', phone: '0891234567', email: null },
        device: { id: 1, imei: '356789123456789', product: null, modelName: 'iPhone 14' },
        receivedBy: { id: 2, fullName: 'Sales', email: 'sales@phoneshop.local' },
        technician: null,
        quotes: [],
        statusLogs: [],
        partUsages: [],
        warranty: null,
      });

      const res = await request(app)
        .get('/api/repairs/1/qr')
        .set('Authorization', `Bearer ${techToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.jobNo).toBe('RP-20261207-0001');
      expect(res.body.data.trackingUrl).toMatch(/\/track\/tok-qr-1$/);
      expect(res.body.data.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    });

    it('GET /api/repairs/:id/receipt.pdf returns application/pdf buffer', async () => {
      mockPrisma.repairJob.findUnique.mockResolvedValue({
        id: 1,
        jobNo: 'RP-20261207-0001',
        trackingToken: 'tok-pdf-1',
        status: RepairStatus.diagnosed,
        symptom: 'แบตเสื่อม',
        diagnosis: 'แบตเตอรี่บวม',
        receivedAt: new Date('2026-12-07T09:00:00Z'),
        customer: { id: 1, name: 'สมชาย', phone: '0891234567', email: null },
        device: { id: 1, imei: '356789123456789', product: null, modelName: 'iPhone 14' },
        receivedBy: { id: 2, fullName: 'Sales', email: 'sales@phoneshop.local' },
        technician: null,
        quotes: [],
        statusLogs: [],
        partUsages: [],
        warranty: null,
      });

      const res = await request(app)
        .get('/api/repairs/1/receipt.pdf')
        .set('Authorization', `Bearer ${salesToken}`);

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/pdf');
      expect(Buffer.from(res.body).subarray(0, 5).toString('ascii')).toBe(
        '%PDF-',
      );
    });

    it('POST /api/repairs/:id/notify returns 400 when customer has no email and 200 when email exists', async () => {
      mockPrisma.repairJob.findUnique.mockResolvedValueOnce({
        id: 1,
        jobNo: 'RP-20261207-0001',
        trackingToken: 'tok-1',
        status: RepairStatus.ready,
        customer: { id: 1, name: 'สมชาย', phone: '0891234567', email: null },
        device: { id: 1, imei: '356789123456789', product: null },
        quotes: [],
        statusLogs: [],
        partUsages: [],
        warranty: null,
      });

      const noEmailRes = await request(app)
        .post('/api/repairs/1/notify')
        .set('Authorization', `Bearer ${salesToken}`);
      expect(noEmailRes.status).toBe(400);

      const spy = vi.spyOn(console, 'info').mockImplementation(() => {});
      mockPrisma.repairJob.findUnique.mockResolvedValueOnce({
        id: 1,
        jobNo: 'RP-20261207-0001',
        trackingToken: 'tok-1',
        status: RepairStatus.ready,
        customer: {
          id: 1,
          name: 'สมชาย',
          phone: '0891234567',
          email: 'customer@example.com',
        },
        device: { id: 1, imei: '356789123456789', product: null },
        quotes: [],
        statusLogs: [],
        partUsages: [],
        warranty: null,
      });

      const okRes = await request(app)
        .post('/api/repairs/1/notify')
        .set('Authorization', `Bearer ${salesToken}`);
      expect(okRes.status).toBe(200);
      expect(okRes.body.data.to).toBe('customer@example.com');
      expect(okRes.body.data.mode).toBe('console');
      spy.mockRestore();
    });
  });
});

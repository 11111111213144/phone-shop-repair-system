import fs from 'node:fs';
import path from 'node:path';
import PDFDocument from 'pdfkit';

export interface SaleReceiptPdfData {
  saleNo: string;
  soldAt: Date | string;
  total: string | number | { toString(): string };
  paymentMethod: string;
  customer: {
    name: string;
    phone: string;
    email?: string | null;
  };
  soldBy?: {
    fullName: string;
  } | null;
  device: {
    imei: string;
    modelName?: string | null;
    product?: {
      brand: string;
      model: string;
      sku?: string;
    } | null;
  };
  warranty?: {
    startDate: Date | string;
    endDate: Date | string;
  } | null;
}

export interface RepairReceiptPdfData {
  jobNo: string;
  trackingToken: string;
  trackingUrl?: string;
  status: string;
  symptom: string;
  diagnosis?: string | null;
  receivedAt: Date | string;
  customer: {
    name: string;
    phone: string;
    email?: string | null;
  };
  device: {
    imei: string;
    modelName?: string | null;
    product?: {
      brand: string;
      model: string;
    } | null;
  };
  technician?: {
    user: {
      fullName: string;
    };
  } | null;
  quotes?: Array<{
    id: number;
    laborFee: string | number | { toString(): string };
    partsEstimate: string | number | { toString(): string };
    status: string;
  }>;
  partUsages?: Array<{
    qty: number;
    unitPrice: string | number | { toString(): string };
    part: {
      partNo: string;
      name: string;
    };
  }>;
  warranty?: {
    startDate: Date | string;
    endDate: Date | string;
  } | null;
}

export function resolveThaiCapableFontPath(): string | null {
  const candidates = [
    process.env.PDF_FONT_PATH,
    path.resolve(__dirname, '../../assets/fonts/Sarabun-Regular.ttf'),
    path.resolve(process.cwd(), 'assets/fonts/Sarabun-Regular.ttf'),
    path.resolve(process.cwd(), 'server/assets/fonts/Sarabun-Regular.ttf'),
    'C:/Windows/Fonts/tahoma.ttf',
    '/usr/share/fonts/truetype/noto/NotoSansThai-Regular.ttf',
    '/usr/share/fonts/truetype/tlwg/Sarabun-Regular.ttf',
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function formatMoney(value: string | number | { toString(): string }): string {
  const num = Number(value.toString());
  if (Number.isNaN(num)) return '0.00 THB';
  return `${num.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} THB`;
}

function formatPdfDate(value: Date | string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toISOString().slice(0, 16).replace('T', ' ');
}

function formatShortDate(value: Date | string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toISOString().slice(0, 10);
}

function createConfiguredDocument(): Promise<{
  doc: PDFKit.PDFDocument;
  bufferPromise: Promise<Buffer>;
}> {
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  const chunks: Buffer[] = [];

  const bufferPromise = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const fontPath = resolveThaiCapableFontPath();
  if (fontPath) {
    doc.registerFont('PrimaryFont', fontPath);
    doc.font('PrimaryFont');
  } else {
    doc.font('Helvetica');
  }

  return Promise.resolve({ doc, bufferPromise });
}

export async function generateSaleReceiptPdf(
  sale: SaleReceiptPdfData,
): Promise<Buffer> {
  const { doc, bufferPromise } = await createConfiguredDocument();

  const deviceName = sale.device.product
    ? `${sale.device.product.brand} ${sale.device.product.model}`
    : sale.device.modelName || 'Mobile Device';

  doc.fontSize(20).text('Phone Shop & Repair Center', { align: 'left' });
  doc
    .fontSize(11)
    .fillColor('#475569')
    .text('Sales Receipt & Warranty Certificate')
    .fillColor('#0f172a');

  doc.moveDown(1);
  doc
    .moveTo(48, doc.y)
    .lineTo(547, doc.y)
    .strokeColor('#cbd5e1')
    .stroke();
  doc.moveDown(0.8);

  doc.fontSize(11);
  doc.text(`Receipt No: ${sale.saleNo}`);
  doc.text(`Date: ${formatPdfDate(sale.soldAt)}`);
  if (sale.soldBy?.fullName) {
    doc.text(`Sold By: ${sale.soldBy.fullName}`);
  }

  doc.moveDown(0.8);
  doc.fontSize(12).text('Customer Information', { underline: true });
  doc.fontSize(11);
  doc.text(`Name: ${sale.customer.name}`);
  doc.text(`Phone: ${sale.customer.phone}`);
  if (sale.customer.email) {
    doc.text(`Email: ${sale.customer.email}`);
  }

  doc.moveDown(0.8);
  doc.fontSize(12).text('Device & Payment', { underline: true });
  doc.fontSize(11);
  doc.text(`Model: ${deviceName}`);
  doc.text(`IMEI: ${sale.device.imei}`);
  doc.text(`Payment Method: ${sale.paymentMethod.toUpperCase()}`);
  doc.moveDown(0.4);
  doc.fontSize(14).text(`Total Paid: ${formatMoney(sale.total)}`);

  doc.moveDown(1);
  doc.fontSize(12).text('Warranty Coverage', { underline: true });
  doc.fontSize(11);
  if (sale.warranty) {
    doc.text(
      `Valid From: ${formatShortDate(sale.warranty.startDate)} to ${formatShortDate(sale.warranty.endDate)}`,
    );
  } else {
    doc.text('No store warranty included for this product.');
  }

  doc.moveDown(2);
  doc
    .fontSize(9)
    .fillColor('#64748b')
    .text('Thank you for your business. Please keep this receipt for warranty service.');

  doc.end();
  return bufferPromise;
}

export async function generateRepairReceiptPdf(
  job: RepairReceiptPdfData,
  qrBuffer?: Buffer,
): Promise<Buffer> {
  const { doc, bufferPromise } = await createConfiguredDocument();

  const deviceName = job.device.product
    ? `${job.device.product.brand} ${job.device.product.model}`
    : job.device.modelName || 'Mobile Device';

  const headerTop = doc.y;
  doc.fontSize(20).text('Phone Shop & Repair Center', 48, headerTop);
  doc
    .fontSize(11)
    .fillColor('#475569')
    .text('Repair Service Ticket & Status Slip')
    .fillColor('#0f172a');

  if (qrBuffer) {
    doc.image(qrBuffer, 445, headerTop, { width: 100 });
  }

  doc.y = Math.max(doc.y, headerTop + 108);
  doc
    .moveTo(48, doc.y)
    .lineTo(547, doc.y)
    .strokeColor('#cbd5e1')
    .stroke();
  doc.moveDown(0.8);

  doc.fontSize(11);
  doc.text(`Job No: ${job.jobNo}`);
  doc.text(`Status: ${job.status}`);
  doc.text(`Received At: ${formatPdfDate(job.receivedAt)}`);
  doc.text(
    `Technician: ${job.technician ? job.technician.user.fullName : 'Unassigned'}`,
  );

  doc.moveDown(0.8);
  doc.fontSize(12).text('Customer & Device', { underline: true });
  doc.fontSize(11);
  doc.text(`Customer: ${job.customer.name} (${job.customer.phone})`);
  doc.text(`Device: ${deviceName}`);
  doc.text(`IMEI: ${job.device.imei}`);

  doc.moveDown(0.8);
  doc.fontSize(12).text('Symptom & Diagnosis', { underline: true });
  doc.fontSize(11);
  doc.text(`Symptom: ${job.symptom}`);
  doc.text(`Diagnosis: ${job.diagnosis || 'Pending inspection'}`);

  const latestQuote = job.quotes?.[0];
  if (latestQuote) {
    const total =
      Number(latestQuote.laborFee.toString()) +
      Number(latestQuote.partsEstimate.toString());
    doc.moveDown(0.8);
    doc.fontSize(12).text('Latest Quote', { underline: true });
    doc.fontSize(11);
    doc.text(
      `Labor: ${formatMoney(latestQuote.laborFee)} | Parts Est: ${formatMoney(latestQuote.partsEstimate)} | Total: ${formatMoney(total)} (${latestQuote.status})`,
    );
  }

  if (job.partUsages && job.partUsages.length > 0) {
    doc.moveDown(0.8);
    doc.fontSize(12).text('Issued Parts', { underline: true });
    doc.fontSize(10);
    for (const usage of job.partUsages) {
      doc.text(
        `- [${usage.part.partNo}] ${usage.part.name} x${usage.qty} @ ${formatMoney(usage.unitPrice)}`,
      );
    }
  }

  if (job.warranty) {
    doc.moveDown(0.8);
    doc.fontSize(12).text('Repair Warranty', { underline: true });
    doc.fontSize(11);
    doc.text(
      `Valid From: ${formatShortDate(job.warranty.startDate)} to ${formatShortDate(job.warranty.endDate)}`,
    );
  }

  doc.moveDown(1);
  doc.fontSize(10).fillColor('#475569');
  doc.text(`Tracking Token: ${job.trackingToken}`);
  if (job.trackingUrl) {
    doc.text(`Track Online: ${job.trackingUrl}`);
  }

  doc.end();
  return bufferPromise;
}

export async function generateDocumentPdf(
  template: 'sale-receipt' | 'repair-receipt',
  data: SaleReceiptPdfData | RepairReceiptPdfData,
  qrBuffer?: Buffer,
): Promise<Buffer> {
  if (template === 'sale-receipt') {
    return generateSaleReceiptPdf(data as SaleReceiptPdfData);
  }
  return generateRepairReceiptPdf(data as RepairReceiptPdfData, qrBuffer);
}

import nodemailer from 'nodemailer';
import { config } from '../lib/config';

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface EmailResult {
  delivered: boolean;
  mode: 'smtp' | 'console';
  messageId: string;
}

export async function sendEmail(options: EmailOptions): Promise<EmailResult> {
  if (!config.smtp.host) {
    console.info('[Email Service - Console Preview]', {
      from: config.smtp.from,
      to: options.to,
      subject: options.subject,
    });
    return {
      delivered: false,
      mode: 'console',
      messageId: 'console-preview',
    };
  }

  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    ...(config.smtp.user
      ? { auth: { user: config.smtp.user, pass: config.smtp.pass } }
      : {}),
  });

  const info = await transporter.sendMail({
    from: config.smtp.from,
    to: options.to,
    subject: options.subject,
    html: options.html,
    ...(options.text ? { text: options.text } : {}),
  });

  return {
    delivered: true,
    mode: 'smtp',
    messageId: info.messageId,
  };
}

export async function sendSaleReceiptEmail(params: {
  to: string;
  customerName: string;
  saleNo: string;
  deviceLabel: string;
  imei: string;
  total: string | number | { toString(): string };
}): Promise<EmailResult> {
  const totalFormatted = Number(params.total.toString()).toLocaleString('th-TH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return sendEmail({
    to: params.to,
    subject: `[Phone Shop] ใบเสร็จรับเงิน ${params.saleNo}`,
    html: `
      <h2>ขอบคุณที่ใช้บริการ Phone Shop &amp; Repair</h2>
      <p>เรียนคุณ ${params.customerName}</p>
      <p>รายการสั่งซื้อของคุณ <strong>${params.saleNo}</strong> บันทึกเรียบร้อยแล้ว</p>
      <ul>
        <li>เครื่อง: ${params.deviceLabel}</li>
        <li>IMEI: ${params.imei}</li>
        <li>ยอดชำระสุทธิ: ฿${totalFormatted}</li>
      </ul>
    `,
  });
}

export async function sendRepairQuoteEmail(params: {
  to: string;
  customerName: string;
  jobNo: string;
  laborFee: string | number | { toString(): string };
  partsEstimate: string | number | { toString(): string };
  trackingUrl: string;
}): Promise<EmailResult> {
  const total =
    Number(params.laborFee.toString()) +
    Number(params.partsEstimate.toString());

  return sendEmail({
    to: params.to,
    subject: `[Phone Shop] ใบเสนอราคาซ่อม ${params.jobNo}`,
    html: `
      <h2>แจ้งใบเสนอราคาซ่อม ${params.jobNo}</h2>
      <p>เรียนคุณ ${params.customerName}</p>
      <p>ช่างได้ตรวจเช็กอาการเครื่องเรียบร้อยแล้ว ยอดประเมินซ่อมรวม <strong>฿${total.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></p>
      <p>ติดตามรายละเอียดได้ที่: <a href="${params.trackingUrl}">${params.trackingUrl}</a></p>
    `,
  });
}

export async function sendRepairReadyEmail(params: {
  to: string;
  customerName: string;
  jobNo: string;
  trackingUrl: string;
}): Promise<EmailResult> {
  return sendEmail({
    to: params.to,
    subject: `[Phone Shop] แจ้งเตือนเครื่องซ่อมพร้อมรับ ${params.jobNo}`,
    html: `
      <h2>งานซ่อม ${params.jobNo} พร้อมรับเครื่องแล้ว</h2>
      <p>เรียนคุณ ${params.customerName}</p>
      <p>เครื่องของคุณดำเนินการเรียบร้อยและพร้อมรับคืนที่ร้านแล้ว</p>
      <p>ตรวจสอบสถานะได้ที่: <a href="${params.trackingUrl}">${params.trackingUrl}</a></p>
    `,
  });
}

export async function sendRepairStatusNotificationEmail(params: {
  to: string;
  customerName: string;
  jobNo: string;
  status: string;
  trackingUrl: string;
}): Promise<EmailResult> {
  return sendEmail({
    to: params.to,
    subject: `[Phone Shop] อัปเดตสถานะงานซ่อม ${params.jobNo}`,
    html: `
      <h2>อัปเดตสถานะงานซ่อม ${params.jobNo}</h2>
      <p>เรียนคุณ ${params.customerName}</p>
      <p>สถานะปัจจุบันของงานซ่อม: <strong>${params.status}</strong></p>
      <p>ติดตามความคืบหน้าได้ที่: <a href="${params.trackingUrl}">${params.trackingUrl}</a></p>
    `,
  });
}

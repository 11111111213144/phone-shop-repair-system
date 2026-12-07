import QRCode from 'qrcode';
import { config } from '../lib/config';

export function buildRepairTrackingUrl(trackingToken: string): string {
  const baseUrl = config.publicAppUrl.replace(/\/$/, '');
  return `${baseUrl}/track/${encodeURIComponent(trackingToken)}`;
}

export async function generateQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
  });
}

export async function generateQrBuffer(payload: string): Promise<Buffer> {
  return QRCode.toBuffer(payload, {
    width: 200,
    margin: 1,
    errorCorrectionLevel: 'M',
  });
}

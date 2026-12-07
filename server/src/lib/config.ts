import dotenv from 'dotenv';

dotenv.config();

const clientUrlRaw = process.env.CLIENT_URL || 'http://localhost:5173';
const firstClientUrl =
  clientUrlRaw
    .split(',')
    .map((origin) => origin.trim())
    .find(Boolean) || 'http://localhost:5173';

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: clientUrlRaw,
  publicAppUrl: (process.env.PUBLIC_APP_URL || firstClientUrl).replace(
    /\/$/,
    '',
  ),
  jwtSecret: process.env.JWT_SECRET || 'dev-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from:
      process.env.SMTP_FROM ||
      'Phone Shop & Repair <noreply@phoneshop.local>',
  },
};

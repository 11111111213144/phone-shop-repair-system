// Placeholder email notification service (e.g., repair quotes, status updates)
export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail(_options: EmailOptions): Promise<void> {
  throw new Error('Email service not implemented yet');
}

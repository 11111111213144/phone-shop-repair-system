import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('password1234', 10);

  const accounts = [
    {
      email: 'manager@phoneshop.local',
      fullName: 'ผู้จัดการร้าน (Manager)',
      role: Role.manager,
    },
    {
      email: 'sales@phoneshop.local',
      fullName: 'พนักงานขาย (Sales)',
      role: Role.sales,
    },
    {
      email: 'tech@phoneshop.local',
      fullName: 'ช่างซ่อมมือถือ (Technician)',
      role: Role.technician,
    },
    {
      email: 'customer@phoneshop.local',
      fullName: 'ลูกค้าตัวอย่าง (Customer)',
      role: Role.customer,
    },
  ];

  const usersByEmail = new Map<string, number>();

  for (const account of accounts) {
    const user = await prisma.user.upsert({
      where: { email: account.email },
      update: {
        fullName: account.fullName,
        role: account.role,
        isActive: true,
      },
      create: {
        email: account.email,
        passwordHash,
        fullName: account.fullName,
        role: account.role,
        isActive: true,
      },
    });
    usersByEmail.set(account.email, user.id);
  }

  const techUserId = usersByEmail.get('tech@phoneshop.local')!;
  await prisma.technician.upsert({
    where: { userId: techUserId },
    update: { specialty: 'จอและเมนบอร์ด' },
    create: {
      userId: techUserId,
      specialty: 'จอและเมนบอร์ด',
    },
  });

  const customerUserId = usersByEmail.get('customer@phoneshop.local')!;
  await prisma.customer.upsert({
    where: { userId: customerUserId },
    update: {
      name: 'ลูกค้าตัวอย่าง',
      phone: '0812345678',
      email: 'customer@phoneshop.local',
    },
    create: {
      userId: customerUserId,
      name: 'ลูกค้าตัวอย่าง',
      phone: '0812345678',
      email: 'customer@phoneshop.local',
    },
  });

  console.log('Seed completed. Demo accounts (password: password1234):');
  for (const account of accounts) {
    console.log(`- [${account.role}] ${account.email}`);
  }
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

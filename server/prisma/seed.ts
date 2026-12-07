import 'dotenv/config';
import bcrypt from 'bcryptjs';
import {
  DeviceStatus,
  PrismaClient,
  QuoteStatus,
  RepairStatus,
  Role,
  WarrantyType,
} from '@prisma/client';

const prisma = new PrismaClient();

function addHours(base: Date, hours: number): Date {
  return new Date(base.getTime() + hours * 60 * 60 * 1000);
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

function addMonths(base: Date, months: number): Date {
  const result = new Date(base);
  result.setMonth(result.getMonth() + months);
  return result;
}

async function main() {
  const now = new Date();
  const passwordHash = await bcrypt.hash('password1234', 10);

  // 1. Users (5 accounts across all roles)
  const accountSeeds = [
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
      fullName: 'ช่างวิชัย (Technician)',
      role: Role.technician,
    },
    {
      email: 'tech2@phoneshop.local',
      fullName: 'ช่างนพพร (Technician 2)',
      role: Role.technician,
    },
    {
      email: 'customer@phoneshop.local',
      fullName: 'คุณสมชาย ใจดี (Customer)',
      role: Role.customer,
    },
  ];

  const usersByEmail = new Map<string, number>();
  for (const account of accountSeeds) {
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

  const managerUserId = usersByEmail.get('manager@phoneshop.local')!;
  const salesUserId = usersByEmail.get('sales@phoneshop.local')!;
  const tech1UserId = usersByEmail.get('tech@phoneshop.local')!;
  const tech2UserId = usersByEmail.get('tech2@phoneshop.local')!;
  const customerUserId = usersByEmail.get('customer@phoneshop.local')!;

  // 2. Technicians (2)
  const tech1 = await prisma.technician.upsert({
    where: { userId: tech1UserId },
    update: { specialty: 'จอและเมนบอร์ด' },
    create: {
      userId: tech1UserId,
      specialty: 'จอและเมนบอร์ด',
    },
  });

  const tech2 = await prisma.technician.upsert({
    where: { userId: tech2UserId },
    update: { specialty: 'แบตเตอรี่และระบบชาร์จ' },
    create: {
      userId: tech2UserId,
      specialty: 'แบตเตอรี่และระบบชาร์จ',
    },
  });

  // 3. Customers (3: 1 linked portal user + 2 walk-in customers)
  const customer1 = await prisma.customer.upsert({
    where: { phone: '0812345678' },
    update: {
      userId: customerUserId,
      name: 'คุณสมชาย ใจดี',
      email: 'customer@phoneshop.local',
    },
    create: {
      userId: customerUserId,
      name: 'คุณสมชาย ใจดี',
      phone: '0812345678',
      email: 'customer@phoneshop.local',
    },
  });

  const customer2 = await prisma.customer.upsert({
    where: { phone: '0898765432' },
    update: {
      name: 'คุณกมลวรรณ ศรีสุข',
      email: 'kamonwan@example.com',
    },
    create: {
      name: 'คุณกมลวรรณ ศรีสุข',
      phone: '0898765432',
      email: 'kamonwan@example.com',
    },
  });

  const customer3 = await prisma.customer.upsert({
    where: { phone: '0865551234' },
    update: {
      name: 'คุณธนากร รัตนชัย',
      email: 'tanakorn@example.com',
    },
    create: {
      name: 'คุณธนากร รัตนชัย',
      phone: '0865551234',
      email: 'tanakorn@example.com',
    },
  });

  // 4. Products (4 catalog SKUs)
  const productSeeds = [
    {
      sku: 'IP15P-256-BLK',
      brand: 'Apple',
      model: 'iPhone 15 Pro 256GB Black Titanium',
      price: 41900,
      warrantyMonths: 12,
    },
    {
      sku: 'S24U-512-GRY',
      brand: 'Samsung',
      model: 'Galaxy S24 Ultra 512GB Titanium Gray',
      price: 46900,
      warrantyMonths: 12,
    },
    {
      sku: 'XM14T-256-BLU',
      brand: 'Xiaomi',
      model: 'Xiaomi 14T 256GB Titan Blue',
      price: 15990,
      warrantyMonths: 12,
    },
    {
      sku: 'IP16-128-WHT',
      brand: 'Apple',
      model: 'iPhone 16 128GB White',
      price: 29900,
      warrantyMonths: 12,
    },
  ];

  const productsBySku = new Map<string, { id: number; warrantyMonths: number; price: number }>();
  for (const item of productSeeds) {
    const product = await prisma.product.upsert({
      where: { sku: item.sku },
      update: {
        brand: item.brand,
        model: item.model,
        price: item.price,
        warrantyMonths: item.warrantyMonths,
      },
      create: item,
    });
    productsBySku.set(item.sku, {
      id: product.id,
      warrantyMonths: product.warrantyMonths,
      price: Number(product.price),
    });
  }

  // 5. Devices (7 IMEIs: 3 in_stock, 2 sold, 2 external)
  const deviceSeeds = [
    {
      imei: '358901234567801',
      productId: productsBySku.get('IP15P-256-BLK')!.id,
      customerId: null,
      modelName: null,
      status: DeviceStatus.in_stock,
      cost: 37500,
    },
    {
      imei: '358901234567802',
      productId: productsBySku.get('S24U-512-GRY')!.id,
      customerId: null,
      modelName: null,
      status: DeviceStatus.in_stock,
      cost: 41500,
    },
    {
      imei: '358901234567803',
      productId: productsBySku.get('XM14T-256-BLU')!.id,
      customerId: null,
      modelName: null,
      status: DeviceStatus.in_stock,
      cost: 13200,
    },
    {
      imei: '358901234567804',
      productId: productsBySku.get('IP15P-256-BLK')!.id,
      customerId: customer1.id,
      modelName: null,
      status: DeviceStatus.sold,
      cost: 37500,
    },
    {
      imei: '358901234567805',
      productId: productsBySku.get('IP16-128-WHT')!.id,
      customerId: customer2.id,
      modelName: null,
      status: DeviceStatus.sold,
      cost: 26800,
    },
    {
      imei: '359100000000001',
      productId: null,
      customerId: customer1.id,
      modelName: 'iPhone 14 Pro 128GB Deep Purple',
      status: DeviceStatus.external,
      cost: null,
    },
    {
      imei: '359100000000002',
      productId: null,
      customerId: customer3.id,
      modelName: 'Samsung Galaxy S22 Ultra 256GB',
      status: DeviceStatus.external,
      cost: null,
    },
  ];

  const devicesByImei = new Map<string, number>();
  for (const d of deviceSeeds) {
    const device = await prisma.device.upsert({
      where: { imei: d.imei },
      update: {
        productId: d.productId,
        customerId: d.customerId,
        modelName: d.modelName,
        status: d.status,
        cost: d.cost,
      },
      create: d,
    });
    devicesByImei.set(d.imei, device.id);
  }

  // 6. Sales (2 completed sales) + Sale Warranties
  const saleSeeds = [
    {
      saleNo: 'SL-20261205-0001',
      imei: '358901234567804',
      customerId: customer1.id,
      soldById: salesUserId,
      total: 41900,
      paymentMethod: 'transfer',
      soldAt: addDays(now, -2),
      warrantyMonths: productsBySku.get('IP15P-256-BLK')!.warrantyMonths,
    },
    {
      saleNo: 'SL-20261207-0001',
      imei: '358901234567805',
      customerId: customer2.id,
      soldById: salesUserId,
      total: 29900,
      paymentMethod: 'card',
      soldAt: addHours(now, -3),
      warrantyMonths: productsBySku.get('IP16-128-WHT')!.warrantyMonths,
    },
  ];

  for (const s of saleSeeds) {
    const deviceId = devicesByImei.get(s.imei)!;
    const sale = await prisma.sale.upsert({
      where: { saleNo: s.saleNo },
      update: {
        deviceId,
        customerId: s.customerId,
        soldById: s.soldById,
        total: s.total,
        paymentMethod: s.paymentMethod,
        soldAt: s.soldAt,
      },
      create: {
        saleNo: s.saleNo,
        deviceId,
        customerId: s.customerId,
        soldById: s.soldById,
        total: s.total,
        paymentMethod: s.paymentMethod,
        soldAt: s.soldAt,
      },
    });

    await prisma.warranty.upsert({
      where: { saleId: sale.id },
      update: {
        deviceId,
        type: WarrantyType.sale,
        startDate: s.soldAt,
        endDate: addMonths(s.soldAt, s.warrantyMonths),
      },
      create: {
        deviceId,
        type: WarrantyType.sale,
        saleId: sale.id,
        startDate: s.soldAt,
        endDate: addMonths(s.soldAt, s.warrantyMonths),
      },
    });
  }

  // 7. Parts inventory (5 parts, including 2 low-stock items)
  const partSeeds = [
    {
      partNo: 'BAT-IP15P',
      name: 'แบตเตอรี่ iPhone 15 Pro (Original OEM)',
      stockQty: 12,
      minQty: 4,
      unitPrice: 1850,
    },
    {
      partNo: 'CHG-USB-C',
      name: 'ชุดพอร์ตชาร์จ USB-C Flex Module',
      stockQty: 8,
      minQty: 3,
      unitPrice: 750,
    },
    {
      partNo: 'CAM-S24U',
      name: 'โมดูลกล้องหลัง Galaxy S24 Ultra',
      stockQty: 5,
      minQty: 2,
      unitPrice: 4200,
    },
    {
      partNo: 'SCR-IP14P',
      name: 'หน้าจอ OLED iPhone 14 Pro (120Hz)',
      stockQty: 2,
      minQty: 3,
      unitPrice: 5400,
    },
    {
      partNo: 'SCR-S22',
      name: 'หน้าจอ AMOLED Galaxy S22 Ultra',
      stockQty: 1,
      minQty: 2,
      unitPrice: 4800,
    },
  ];

  const partsByNo = new Map<string, { id: number; unitPrice: number }>();
  for (const p of partSeeds) {
    const part = await prisma.part.upsert({
      where: { partNo: p.partNo },
      update: {
        name: p.name,
        stockQty: p.stockQty,
        minQty: p.minQty,
        unitPrice: p.unitPrice,
      },
      create: p,
    });
    partsByNo.set(p.partNo, { id: part.id, unitPrice: Number(part.unitPrice) });
  }

  // 8. Repair Jobs (6 jobs across key lifecycle stages), Quotes, Status Logs, Part Usages, & Repair Warranty
  interface JobSeed {
    jobNo: string;
    trackingToken: string;
    deviceId: number;
    customerId: number;
    receivedById: number;
    technicianId: number | null;
    symptom: string;
    diagnosis: string | null;
    status: RepairStatus;
    receivedAt: Date;
    notifiedAt: Date | null;
    deliveredAt: Date | null;
    quote?: {
      laborFee: number;
      partsEstimate: number;
      status: QuoteStatus;
      createdAt: Date;
      decidedAt: Date | null;
    };
    logs: Array<{
      fromStatus: RepairStatus | null;
      toStatus: RepairStatus;
      changedById: number;
      note: string;
      changedAt: Date;
    }>;
    usages: Array<{
      partNo: string;
      qty: number;
      issuedById: number;
      issuedAt: Date;
    }>;
    hasRepairWarranty?: boolean;
  }

  const j1Base = addDays(now, -2);
  const j2Base = addDays(now, -1);
  const j3Base = addHours(now, -10);
  const j4Base = addHours(now, -6);
  const j5Base = addHours(now, -4);
  const j6Base = addHours(now, -1);

  const jobSeeds: JobSeed[] = [
    {
      jobNo: 'RP-20261205-0001',
      trackingToken: 'demo-track-delivered',
      deviceId: devicesByImei.get('359100000000001')!,
      customerId: customer1.id,
      receivedById: salesUserId,
      technicianId: tech1.id,
      symptom: 'หน้าจอแตกเป็นเส้นเขียวหลังทำตก ทัชสกรีนไม่ติดบางจุด',
      diagnosis: 'จอ OLED เสียหายจากแรงกระแทก บอร์ดและ Face ID ปกติ',
      status: RepairStatus.delivered,
      receivedAt: j1Base,
      notifiedAt: addHours(j1Base, 18),
      deliveredAt: addHours(j1Base, 22),
      quote: {
        laborFee: 800,
        partsEstimate: 5400,
        status: QuoteStatus.approved,
        createdAt: addHours(j1Base, 2),
        decidedAt: addHours(j1Base, 3),
      },
      logs: [
        {
          fromStatus: null,
          toStatus: RepairStatus.received,
          changedById: salesUserId,
          note: 'รับเครื่องเข้าระบบ ตรวจสอบสภาพภายนอกเบื้องต้น',
          changedAt: j1Base,
        },
        {
          fromStatus: RepairStatus.received,
          toStatus: RepairStatus.diagnosed,
          changedById: tech1UserId,
          note: 'ตรวจพบชุดจอ OLED เสีย บอร์ดหลักทำงานปกติ',
          changedAt: addHours(j1Base, 1),
        },
        {
          fromStatus: RepairStatus.diagnosed,
          toStatus: RepairStatus.awaiting_approval,
          changedById: salesUserId,
          note: 'ส่งใบเสนอราคาแจ้งลูกค้าแล้ว (6,200 บาท)',
          changedAt: addHours(j1Base, 2),
        },
        {
          fromStatus: RepairStatus.awaiting_approval,
          toStatus: RepairStatus.approved,
          changedById: customerUserId,
          note: 'ลูกค้าอนุมัติใบเสนอราคาผ่านหน้าติดตามงาน',
          changedAt: addHours(j1Base, 3),
        },
        {
          fromStatus: RepairStatus.approved,
          toStatus: RepairStatus.repairing,
          changedById: tech1UserId,
          note: 'เบิกอะไหล่หน้าจอ OLED iPhone 14 Pro และดำเนินการเปลี่ยน',
          changedAt: addHours(j1Base, 5),
        },
        {
          fromStatus: RepairStatus.repairing,
          toStatus: RepairStatus.ready,
          changedById: tech1UserId,
          note: 'เปลี่ยนจอและ QC True Tone / ทัชสกรีนผ่านเรียบร้อย',
          changedAt: addHours(j1Base, 18),
        },
        {
          fromStatus: RepairStatus.ready,
          toStatus: RepairStatus.delivered,
          changedById: salesUserId,
          note: 'ส่งมอบเครื่องให้ลูกค้า พร้อมออกประกันงานซ่อม 90 วัน',
          changedAt: addHours(j1Base, 22),
        },
      ],
      usages: [
        {
          partNo: 'SCR-IP14P',
          qty: 1,
          issuedById: tech1UserId,
          issuedAt: addHours(j1Base, 5),
        },
      ],
      hasRepairWarranty: true,
    },
    {
      jobNo: 'RP-20261206-0001',
      trackingToken: 'demo-track-repairing',
      deviceId: devicesByImei.get('359100000000002')!,
      customerId: customer3.id,
      receivedById: salesUserId,
      technicianId: tech1.id,
      symptom: 'จอกระพริบและดับเป็นช่วง ๆ โดยเฉพาะตอนปรับความสว่างต่ำ',
      diagnosis: 'แพจอ AMOLED เสื่อมจากความชื้น แนะนำเปลี่ยนชุดจอใหม่',
      status: RepairStatus.repairing,
      receivedAt: j2Base,
      notifiedAt: null,
      deliveredAt: null,
      quote: {
        laborFee: 900,
        partsEstimate: 4800,
        status: QuoteStatus.approved,
        createdAt: addHours(j2Base, 2),
        decidedAt: addHours(j2Base, 4),
      },
      logs: [
        {
          fromStatus: null,
          toStatus: RepairStatus.received,
          changedById: salesUserId,
          note: 'รับเครื่อง Samsung S22 Ultra เข้าตรวจเช็กอาการหน้าจอ',
          changedAt: j2Base,
        },
        {
          fromStatus: RepairStatus.received,
          toStatus: RepairStatus.diagnosed,
          changedById: tech1UserId,
          note: 'ตรวจพบขั้วจอและแผง AMOLED มีคราบออกไซด์',
          changedAt: addHours(j2Base, 1),
        },
        {
          fromStatus: RepairStatus.diagnosed,
          toStatus: RepairStatus.awaiting_approval,
          changedById: salesUserId,
          note: 'ส่งใบเสนอราคา 5,700 บาท ให้ลูกค้าพิจารณา',
          changedAt: addHours(j2Base, 2),
        },
        {
          fromStatus: RepairStatus.awaiting_approval,
          toStatus: RepairStatus.approved,
          changedById: salesUserId,
          note: 'ลูกค้ายืนยันอนุมัติซ่อมทางโทรศัพท์',
          changedAt: addHours(j2Base, 4),
        },
        {
          fromStatus: RepairStatus.approved,
          toStatus: RepairStatus.repairing,
          changedById: tech1UserId,
          note: 'เบิกอะไหล่หน้าจอ AMOLED Galaxy S22 Ultra กำลังประกอบและซีลกันฝุ่น',
          changedAt: addHours(j2Base, 6),
        },
      ],
      usages: [
        {
          partNo: 'SCR-S22',
          qty: 1,
          issuedById: tech1UserId,
          issuedAt: addHours(j2Base, 6),
        },
      ],
    },
    {
      jobNo: 'RP-20261207-0001',
      trackingToken: 'demo-track-ready',
      deviceId: devicesByImei.get('358901234567804')!,
      customerId: customer1.id,
      receivedById: managerUserId,
      technicianId: tech2.id,
      symptom: 'ชาร์จเข้าช้าและพอร์ต USB-C หลวม ต้องขยับสายถึงจะติด',
      diagnosis: 'ขั้วพอร์ตชาร์จ USB-C สึกหรอ และแบตเตอรี่เสื่อมตามรอบชาร์จ',
      status: RepairStatus.ready,
      receivedAt: j3Base,
      notifiedAt: addHours(j3Base, 9),
      deliveredAt: null,
      quote: {
        laborFee: 600,
        partsEstimate: 2600,
        status: QuoteStatus.approved,
        createdAt: addHours(j3Base, 2),
        decidedAt: addHours(j3Base, 3),
      },
      logs: [
        {
          fromStatus: null,
          toStatus: RepairStatus.received,
          changedById: managerUserId,
          note: 'ลูกค้าถือเครื่องมาตรวจเช็กปัญหาชาร์จไฟไม่เข้า',
          changedAt: j3Base,
        },
        {
          fromStatus: RepairStatus.received,
          toStatus: RepairStatus.diagnosed,
          changedById: tech2UserId,
          note: 'ตรวจพบพอร์ต USB-C หลวมและสุขภาพแบตเหลือ 74%',
          changedAt: addHours(j3Base, 1),
        },
        {
          fromStatus: RepairStatus.diagnosed,
          toStatus: RepairStatus.awaiting_approval,
          changedById: salesUserId,
          note: 'เสนอเปลี่ยนพอร์ตชาร์จ + แบตเตอรี่ รวม 3,200 บาท',
          changedAt: addHours(j3Base, 2),
        },
        {
          fromStatus: RepairStatus.awaiting_approval,
          toStatus: RepairStatus.approved,
          changedById: customerUserId,
          note: 'ลูกค้าอนุมัติเปลี่ยนทั้งสองรายการ',
          changedAt: addHours(j3Base, 3),
        },
        {
          fromStatus: RepairStatus.approved,
          toStatus: RepairStatus.repairing,
          changedById: tech2UserId,
          note: 'เบิกชุด USB-C Flex และแบตเตอรี่ iPhone 15 Pro ดำเนินการเปลี่ยน',
          changedAt: addHours(j3Base, 4),
        },
        {
          fromStatus: RepairStatus.repairing,
          toStatus: RepairStatus.ready,
          changedById: tech2UserId,
          note: 'ทดสอบชาร์จเร็ว PD และกระแสไฟปกติ พร้อมส่งมอบลูกค้า',
          changedAt: addHours(j3Base, 9),
        },
      ],
      usages: [
        {
          partNo: 'CHG-USB-C',
          qty: 1,
          issuedById: tech2UserId,
          issuedAt: addHours(j3Base, 4),
        },
        {
          partNo: 'BAT-IP15P',
          qty: 1,
          issuedById: tech2UserId,
          issuedAt: addHours(j3Base, 4),
        },
      ],
    },
    {
      jobNo: 'RP-20261207-0002',
      trackingToken: 'demo-track-quote',
      deviceId: devicesByImei.get('359100000000002')!,
      customerId: customer3.id,
      receivedById: salesUserId,
      technicianId: tech2.id,
      symptom: 'พอร์ตชาร์จเสียบแล้วขึ้นเตือนความชื้นและชาร์จเร็วไม่ทำงาน',
      diagnosis: 'แผงพอร์ตชาร์จ USB-C ลัดวงจร ต้องเปลี่ยน Flex พอร์ตชาร์จใหม่',
      status: RepairStatus.awaiting_approval,
      receivedAt: j4Base,
      notifiedAt: null,
      deliveredAt: null,
      quote: {
        laborFee: 500,
        partsEstimate: 750,
        status: QuoteStatus.pending,
        createdAt: addHours(j4Base, 2),
        decidedAt: null,
      },
      logs: [
        {
          fromStatus: null,
          toStatus: RepairStatus.received,
          changedById: salesUserId,
          note: 'รับเครื่องเข้าระบบเพื่อตรวจพอร์ตชาร์จ',
          changedAt: j4Base,
        },
        {
          fromStatus: RepairStatus.received,
          toStatus: RepairStatus.diagnosed,
          changedById: tech2UserId,
          note: 'พบคราบออกไซด์ที่ขั้ว USB-C Flex Module',
          changedAt: addHours(j4Base, 1),
        },
        {
          fromStatus: RepairStatus.diagnosed,
          toStatus: RepairStatus.awaiting_approval,
          changedById: tech2UserId,
          note: 'ส่งใบเสนอราคา 1,250 บาท รอลูกค้าอนุมัติ',
          changedAt: addHours(j4Base, 2),
        },
      ],
      usages: [],
    },
    {
      jobNo: 'RP-20261207-0003',
      trackingToken: 'demo-track-diagnosed',
      deviceId: devicesByImei.get('358901234567805')!,
      customerId: customer2.id,
      receivedById: salesUserId,
      technicianId: tech1.id,
      symptom: 'ลำโพงสนทนาเสียงแตกและไมโครโฟนเบาเวลาโทร',
      diagnosis: 'ตะแกรงลำโพงอุดตันและสายแพไมค์บนเสื่อมสภาพ รอออกใบเสนอราคา',
      status: RepairStatus.diagnosed,
      receivedAt: j5Base,
      notifiedAt: null,
      deliveredAt: null,
      logs: [
        {
          fromStatus: null,
          toStatus: RepairStatus.received,
          changedById: salesUserId,
          note: 'รับเครื่อง iPhone 16 ตรวจเช็กอาการเสียงเบา',
          changedAt: j5Base,
        },
        {
          fromStatus: RepairStatus.received,
          toStatus: RepairStatus.diagnosed,
          changedById: tech1UserId,
          note: 'บันทึกผลตรวจอาการเรียบร้อย เตรียมจัดทำใบเสนอราคา',
          changedAt: addHours(j5Base, 1),
        },
      ],
      usages: [],
    },
    {
      jobNo: 'RP-20261207-0004',
      trackingToken: 'demo-track-received',
      deviceId: devicesByImei.get('358901234567805')!,
      customerId: customer2.id,
      receivedById: salesUserId,
      technicianId: null,
      symptom: 'กล้องหลังโฟกัสช้าและมีเสียงสั่นเบา ๆ เมื่อเปิดโหมดถ่ายภาพ',
      diagnosis: null,
      status: RepairStatus.received,
      receivedAt: j6Base,
      notifiedAt: null,
      deliveredAt: null,
      logs: [
        {
          fromStatus: null,
          toStatus: RepairStatus.received,
          changedById: salesUserId,
          note: 'รับเครื่องใหม่เข้าระบบ รอมอบหมายช่างตรวจอาการ',
          changedAt: j6Base,
        },
      ],
      usages: [],
    },
  ];

  for (const jobSeed of jobSeeds) {
    const job = await prisma.repairJob.upsert({
      where: { jobNo: jobSeed.jobNo },
      update: {
        deviceId: jobSeed.deviceId,
        customerId: jobSeed.customerId,
        receivedById: jobSeed.receivedById,
        technicianId: jobSeed.technicianId,
        symptom: jobSeed.symptom,
        diagnosis: jobSeed.diagnosis,
        status: jobSeed.status,
        trackingToken: jobSeed.trackingToken,
        receivedAt: jobSeed.receivedAt,
        notifiedAt: jobSeed.notifiedAt,
        deliveredAt: jobSeed.deliveredAt,
      },
      create: {
        jobNo: jobSeed.jobNo,
        deviceId: jobSeed.deviceId,
        customerId: jobSeed.customerId,
        receivedById: jobSeed.receivedById,
        technicianId: jobSeed.technicianId,
        symptom: jobSeed.symptom,
        diagnosis: jobSeed.diagnosis,
        status: jobSeed.status,
        trackingToken: jobSeed.trackingToken,
        receivedAt: jobSeed.receivedAt,
        notifiedAt: jobSeed.notifiedAt,
        deliveredAt: jobSeed.deliveredAt,
      },
    });

    if (jobSeed.quote) {
      const existingQuotes = await prisma.repairQuote.count({
        where: { repairJobId: job.id },
      });
      if (existingQuotes === 0) {
        await prisma.repairQuote.create({
          data: {
            repairJobId: job.id,
            laborFee: jobSeed.quote.laborFee,
            partsEstimate: jobSeed.quote.partsEstimate,
            status: jobSeed.quote.status,
            createdAt: jobSeed.quote.createdAt,
            decidedAt: jobSeed.quote.decidedAt,
          },
        });
      }
    }

    const existingLogs = await prisma.repairStatusLog.count({
      where: { repairJobId: job.id },
    });
    if (existingLogs === 0 && jobSeed.logs.length > 0) {
      await prisma.repairStatusLog.createMany({
        data: jobSeed.logs.map((log) => ({
          repairJobId: job.id,
          fromStatus: log.fromStatus,
          toStatus: log.toStatus,
          changedById: log.changedById,
          note: log.note,
          changedAt: log.changedAt,
        })),
      });
    }

    const existingUsages = await prisma.partUsage.count({
      where: { repairJobId: job.id },
    });
    if (existingUsages === 0 && jobSeed.usages.length > 0) {
      await prisma.partUsage.createMany({
        data: jobSeed.usages.map((u) => {
          const part = partsByNo.get(u.partNo)!;
          return {
            repairJobId: job.id,
            partId: part.id,
            qty: u.qty,
            unitPrice: part.unitPrice,
            issuedById: u.issuedById,
            issuedAt: u.issuedAt,
          };
        }),
      });
    }

    if (jobSeed.hasRepairWarranty && jobSeed.deliveredAt) {
      await prisma.warranty.upsert({
        where: { repairJobId: job.id },
        update: {
          deviceId: job.deviceId,
          type: WarrantyType.repair,
          startDate: jobSeed.deliveredAt,
          endDate: addDays(jobSeed.deliveredAt, 90),
        },
        create: {
          deviceId: job.deviceId,
          type: WarrantyType.repair,
          repairJobId: job.id,
          startDate: jobSeed.deliveredAt,
          endDate: addDays(jobSeed.deliveredAt, 90),
        },
      });
    }
  }

  const [
    usersCount,
    customersCount,
    techniciansCount,
    productsCount,
    devicesCount,
    salesCount,
    warrantiesCount,
    repairJobsCount,
    repairQuotesCount,
    statusLogsCount,
    partsCount,
    partUsagesCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.customer.count(),
    prisma.technician.count(),
    prisma.product.count(),
    prisma.device.count(),
    prisma.sale.count(),
    prisma.warranty.count(),
    prisma.repairJob.count(),
    prisma.repairQuote.count(),
    prisma.repairStatusLog.count(),
    prisma.part.count(),
    prisma.partUsage.count(),
  ]);

  console.log('Seed completed across all 12 tables:');
  console.table({
    users: usersCount,
    customers: customersCount,
    technicians: techniciansCount,
    products: productsCount,
    devices: devicesCount,
    sales: salesCount,
    warranties: warrantiesCount,
    repair_jobs: repairJobsCount,
    repair_quotes: repairQuotesCount,
    repair_status_logs: statusLogsCount,
    parts: partsCount,
    part_usages: partUsagesCount,
  });

  console.log('Demo accounts (password: password1234):');
  console.log('  - manager@phoneshop.local  (manager)');
  console.log('  - sales@phoneshop.local    (sales)');
  console.log('  - tech@phoneshop.local     (technician #1)');
  console.log('  - tech2@phoneshop.local    (technician #2)');
  console.log('  - customer@phoneshop.local (customer, phone: 0812345678)');
  console.log('Sample IMEIs: 358901234567801 (in_stock), 358901234567804 (sold + warranty), 359100000000001 (external repair)');
  console.log('Tracking tokens: demo-track-delivered, demo-track-repairing, demo-track-ready, demo-track-quote, demo-track-diagnosed, demo-track-received');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

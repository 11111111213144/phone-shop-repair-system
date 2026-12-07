import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/error.middleware';
import { sendSaleReceiptEmail } from '../../services/email.service';
import { generateSaleReceiptPdf } from '../../services/pdf.service';

import type { CreateProductInput, UpdateProductInput, CreateDeviceInput
            , ListDevicesQuery, CreateCustomerInput, CreateSaleInput} from './sales.schema';



// 1) GET api/sales/products?search=iphone
export async function listProducts(search?: string) {
    const keyword = search?.trim();

    return prisma.product.findMany({
        where: keyword
            ? {
                OR: [
                    { sku: { contains: keyword, mode: 'insensitive' } },
                    { brand: { contains: keyword, mode: 'insensitive' } },
                    { model: { contains: keyword, mode: 'insensitive' } },
                ],
            }
            : undefined,
        orderBy: { id: 'desc' },
        include: {
            // แถมนับจำนวนเครื่องที่ยังอยู่ในสต็อก (in_stock) ของแต่ละรุ่นให้ด้วย
            _count: {
                select: { devices: { where: { status: 'in_stock' } } },
            },
        },
    });
}

// 2) POST /api/sales/products
export async function createProduct(input: CreateProductInput) {
    const existing = await prisma.product.findUnique({
        where: { sku: input.sku },
    });
    if (existing) {
        throw new AppError('รหัส SKU นี้มีอยู่ในระบบแล้ว', 409);
    }

    return prisma.product.create({ data: input });
}

// 3) PATCH /api/sales/products/:id
export async function updateProduct(id: number, input: UpdateProductInput) {
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) {
        throw new AppError('ไม่พบรุ่นสินค้า', 404);
    }

    return prisma.product.update({
        where: { id },
        data: input,
    });
}

// GET Device /api/sales/devices?status=in_stock&imei=3567

export async function listDevice(query: ListDevicesQuery) {
    const imeiKeyword = query.imei?.trim();

    return prisma.device.findMany({
        where: {
            ...(query.status ? { status: query.status } : {}),
            ...(imeiKeyword ? { imei: { contains: imeiKeyword, mode: 'insensitive' } } : {}),
        },
        include: {
            product: true,
            customer: {
                select: { id: true, name: true, phone: true },
            },
        },
        orderBy: { createdAt: 'desc' },
    });
}

// POST Device /api/sales/devices
export async function createDevice(Input: CreateDeviceInput) {
    const product = await prisma.product.findUnique({
        where: { id: Input.productId },
    });

    if (!product) {
        throw new AppError('ไม่พบรุ่นสินค้าที่เลือก', 404);
    }

    const existingDevice = await prisma.device.findUnique({
        where: { imei: Input.imei },
    });

    if (existingDevice) {
        throw new AppError('IMEI เลขนี้มีอยู่ในระบบแล้ว', 409);
    }

    return prisma.device.create({
        data: {
            imei: Input.imei,
            productId: Input.productId,
            cost: Input.cost,
            status: 'in_stock',
        },
        include: {
            product: true,
        },
    });
}

export async function listCustomers(search?: string) {
    const keyword = search?.trim();

    return prisma.customer.findMany({
        where: keyword
            ? {
                OR: [
                    { name: { contains: keyword, mode: 'insensitive' } },
                    { phone: { contains: keyword, mode: 'insensitive' } },
                ],
            }
            : undefined,
        orderBy: { id: 'desc' },
        include: {
            _count: {
                select: { sales: true, repairJobs: true },
            },
        },
    });
}

export async function createCustomer(input: CreateCustomerInput) {
    const existing = await prisma.customer.findUnique({
        where: { phone: input.phone },
    });
    if (existing) {
        throw new AppError('เบอร์โทรศัพท์นี้มีอยู่ในระบบแล้ว', 409);
    }

    return prisma.customer.create({
        data: {
            name: input.name,
            phone: input.phone,
            email: input.email || null, // แปลง "" เป็น null ก่อนลง DB
        },
    });
}

function addMonths(date: Date, months: number): Date {
    const result = new Date(date);
    result.setMonth(result.getMonth() + months);
    return result;
}

function formatDatePrefix(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `SL-${y}${m}${d}-`;
}

export async function createSale(input: CreateSaleInput, soldById: number) {
  const createdSale = await prisma.$transaction(async (tx) => {
    // 1) เช็กว่ามีลูกค้าและเครื่องอยู่จริง
    const customer = await tx.customer.findUnique({
      where: { id: input.customerId },
    });
    if (!customer) {
      throw new AppError('ไม่พบข้อมูลลูกค้า', 404);
    }

    const device = await tx.device.findUnique({
      where: { id: input.deviceId },
      include: { product: true },
    });
    if (!device) {
      throw new AppError('ไม่พบเครื่องที่ต้องการขาย', 404);
    }
    if (device.status !== 'in_stock') {
      throw new AppError('เครื่องนี้ไม่อยู่ในสถานะพร้อมขาย', 409);
    }

    // 2) อัปเดตเครื่องแบบ Atomic กัน 2 คนกดขาย IMEI เดียวกันพร้อมกัน
    const updated = await tx.device.updateMany({
      where: { id: input.deviceId, status: 'in_stock' },
      data: { status: 'sold', customerId: input.customerId },
    });
    if (updated.count === 0) {
      throw new AppError('เครื่องนี้ถูกขายไปแล้ว', 409);
    }

    // 3) คำนวณราคาขาย + สร้างเลขใบเสร็จของวันนี้
    const total = input.total ?? Number(device.product?.price ?? 0);
    if (total <= 0) {
      throw new AppError('ไม่พบราคาสินค้า กรุณาระบุยอดขาย', 400);
    }

    const now = new Date();
    const prefix = formatDatePrefix(now);
    const latestSale = await tx.sale.findFirst({
      where: { saleNo: { startsWith: prefix } },
      orderBy: { saleNo: 'desc' },
      select: { saleNo: true },
    });
    const nextNumber = latestSale
      ? Number(latestSale.saleNo.slice(prefix.length)) + 1
      : 1;
    const saleNo = `${prefix}${String(nextNumber).padStart(4, '0')}`;

    // 4) บันทึกการขาย (Sale)
    const sale = await tx.sale.create({
      data: {
        saleNo,
        deviceId: input.deviceId,
        customerId: input.customerId,
        soldById,
        total,
        paymentMethod: input.paymentMethod,
      },
    });

    // 5) สร้างใบรับประกันเครื่อง (Warranty type = sale) ถ้ามีระยะประกัน
    const warrantyMonths = device.product?.warrantyMonths ?? 0;
    if (warrantyMonths > 0) {
      await tx.warranty.create({
        data: {
          deviceId: input.deviceId,
          type: 'sale',
          saleId: sale.id,
          startDate: now,
          endDate: addMonths(now, warrantyMonths),
        },
      });
    }

    // คืนใบเสร็จพร้อมรายละเอียดครบ
    return tx.sale.findUniqueOrThrow({
      where: { id: sale.id },
      include: {
        device: { include: { product: true } },
        customer: true,
        soldBy: { select: { id: true, fullName: true, email: true } },
        warranty: true,
      },
    });
  });

  if (createdSale.customer?.email) {
    const deviceLabel = createdSale.device.product
      ? `${createdSale.device.product.brand} ${createdSale.device.product.model}`
      : createdSale.device.modelName || 'Mobile Device';

    void sendSaleReceiptEmail({
      to: createdSale.customer.email,
      customerName: createdSale.customer.name,
      saleNo: createdSale.saleNo,
      deviceLabel,
      imei: createdSale.device.imei,
      total: createdSale.total,
    }).catch((err) => console.warn('[Email warning]', err));
  }

  return createdSale;
}

export async function listSales() {
  return prisma.sale.findMany({
    orderBy: { soldAt: 'desc' },
    include: {
      device: { include: { product: true } },
      customer: true,
      soldBy: { select: { id: true, fullName: true, email: true } },
      warranty: true,
    },
  });
}

export async function getSaleById(id: number) {
  const sale = await prisma.sale.findUnique({
    where: { id },
    include: {
      device: { include: { product: true } },
      customer: true,
      soldBy: { select: { id: true, fullName: true, email: true } },
      warranty: true,
    },
  });

  if (!sale) {
    throw new AppError('ไม่พบรายการขาย', 404);
  }

  return sale;
}

export async function getSaleReceiptPdf(id: number) {
  const sale = await getSaleById(id);
  const buffer = await generateSaleReceiptPdf(sale);
  return {
    filename: `${sale.saleNo}.pdf`,
    buffer,
  };
}

export async function checkWarrantyByImei(imei: string) {
  const device = await prisma.device.findUnique({
    where: { imei },
    include: {
      product: true,
      customer: { select: { id: true, name: true, phone: true } },
      warranties: {
        orderBy: { endDate: 'desc' },
        include: {
          sale: { select: { id: true, saleNo: true, soldAt: true } },
          repairJob: { select: { id: true, jobNo: true, deliveredAt: true } },
        },
      },
    },
  });

  if (!device) {
    throw new AppError('ไม่พบข้อมูลเครื่องจากเลข IMEI นี้', 404);
  }

  // เทียบระดับวัน (ตัดเวลาเป็น 00:00:00)
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const warranties = device.warranties.map((w) => {
    const end = new Date(w.endDate);
    end.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    return {
      ...w,
      isActive: diffDays >= 0,
      daysRemaining: diffDays >= 0 ? diffDays : 0,
    };
  });

  return {
    device: {
      id: device.id,
      imei: device.imei,
      status: device.status,
      modelName: device.modelName,
      product: device.product,
      customer: device.customer,
    },
    warranties,
  };
}



import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/error.middleware';
import type { CreateProductInput, UpdateProductInput, CreateDeviceInput, ListDevicesQuery } from './sales.schema';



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
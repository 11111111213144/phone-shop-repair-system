import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/error.middleware';
import {
  createProductSchema,
  updateProductSchema,
  createDeviceSchema,
  listDevicesQuerySchema,
  createCustomerSchema,
  createSaleSchema,
  checkWarrantyQuerySchema,
} from './sales.schema';
import {
  createProduct,
  listProducts,
  updateProduct,
  listDevice,
  createDevice,
  createCustomer,
  listCustomers,
  createSale,
  listSales,
  getSaleById,
  getSaleReceiptPdf,
  checkWarrantyByImei,
} from './sales.service';

export async function listProductsHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const search = typeof req.query.search === 'string' ? req.query.search : undefined;
        const data = await listProducts(search);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function createProductHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const input = createProductSchema.parse(req.body);
        const data = await createProduct(input);
        res.status(201).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function updateProductHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            throw new AppError('รหัสสินค้าไม่ถูกต้อง', 400);
        }

        const input = updateProductSchema.parse(req.body);
        const data = await updateProduct(id, input);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function listDevicesHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const query = listDevicesQuerySchema.parse(req.query);
        const data = await listDevice(query);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function createDeviceHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const input = createDeviceSchema.parse(req.body);
        const data = await createDevice(input);
        res.status(201).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function listCustomersHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const search = typeof req.query.search === 'string' ? req.query.search : undefined;
        const data = await listCustomers(search);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function createCustomerHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const input = createCustomerSchema.parse(req.body);
        const data = await createCustomer(input);
        res.status(201).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function listSalesHandler(
    _req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const data = await listSales();
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function getSaleByIdHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            throw new AppError('รหัสรายการขายไม่ถูกต้อง', 400);
        }

        const data = await getSaleById(id);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function createSaleHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        if (!req.user) {
            throw new AppError('Unauthorized', 401);
        }

        const input = createSaleSchema.parse(req.body);
        const data = await createSale(input, req.user.userId);
        res.status(201).json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function checkWarrantyHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const { imei } = checkWarrantyQuerySchema.parse(req.query);
        const data = await checkWarrantyByImei(imei);
        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
}

export async function getSaleReceiptPdfHandler(
    req: Request,
    res: Response,
    next: NextFunction,
) {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            throw new AppError('รหัสรายการขายไม่ถูกต้อง', 400);
        }

        const { filename, buffer } = await getSaleReceiptPdf(id);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
        res.send(buffer);
    } catch (error) {
        next(error);
    }
}

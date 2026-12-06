export const swaggerSpec = {
    openapi: '3.0.3',
    info: {
        title: 'Phone Shop & Repair Center API',
        version: '1.0.0',
        description: 'REST API สำหรับระบบร้านขายโทรศัพท์มือถือและศูนย์ซ่อม',
    },
    servers: [
        {
            url: '/api',
            description: 'API Base Path (ใช้ได้ทั้ง localhost และ Railway)',
        },
    ],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: 'http',
                scheme: 'bearer',
                bearerFormat: 'JWT',
            },
        },
    },
    paths: {
        '/health': {
            get: {
                tags: ['System'],
                summary: 'ตรวจสอบสถานะเซิร์ฟเวอร์',
                responses: {
                    '200': { description: 'OK' },
                },
            },
        },
        '/auth/login': {
            post: {
                tags: ['Auth'],
                summary: 'เข้าสู่ระบบเพื่อรับ JWT Token',
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['email', 'password'],
                                properties: {
                                    email: { type: 'string', example: 'manager@phoneshop.local' },
                                    password: { type: 'string', example: 'password1234' },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '200': { description: 'Login สำเร็จ ได้รับ token และข้อมูล user' },
                    '401': { description: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง' },
                },
            },
        },
        '/auth/me': {
            get: {
                tags: ['Auth'],
                summary: 'ดูข้อมูลผู้ใช้ที่ล็อกอินอยู่',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'ข้อมูลผู้ใช้ปัจจุบัน' },
                    '401': { description: 'Unauthorized' },
                },
            },
        },
        '/sales/products': {
            get: {
                tags: ['Sales - Products'],
                summary: 'ดู/ค้นหารายการรุ่นสินค้า',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'search',
                        in: 'query',
                        required: false,
                        schema: { type: 'string' },
                        description: 'ค้นหาจาก SKU, ยี่ห้อ หรือรุ่น',
                    },
                ],
                responses: {
                    '200': { description: 'รายการรุ่นสินค้า' },
                    '401': { description: 'Unauthorized' },
                },
            },
            post: {
                tags: ['Sales - Products'],
                summary: 'เพิ่มรุ่นสินค้าใหม่',
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['sku', 'brand', 'model', 'price', 'warrantyMonths'],
                                properties: {
                                    sku: { type: 'string', example: 'IP15P-256-BLK' },
                                    brand: { type: 'string', example: 'Apple' },
                                    model: { type: 'string', example: 'iPhone 15 Pro 256GB' },
                                    price: { type: 'number', example: 41900 },
                                    warrantyMonths: { type: 'integer', example: 12 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '201': { description: 'สร้างสำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง (Validation error)' },
                    '409': { description: 'รหัส SKU ซ้ำ' },
                },
            },
        },
        '/sales/products/{id}': {
            patch: {
                tags: ['Sales - Products'],
                summary: 'แก้ไขข้อมูลรุ่นสินค้า (ราคา / เดือนประกัน)',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'id',
                        in: 'path',
                        required: true,
                        schema: { type: 'integer', example: 1 },
                    },
                ],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    brand: { type: 'string', example: 'Apple' },
                                    model: { type: 'string', example: 'iPhone 15 Pro 256GB' },
                                    price: { type: 'number', example: 39900 },
                                    warrantyMonths: { type: 'integer', example: 24 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '200': { description: 'แก้ไขสำเร็จ' },
                    '400': { description: 'ข้อมูลหรือรหัสสินค้าไม่ถูกต้อง' },
                    '404': { description: 'ไม่พบรุ่นสินค้า' },
                },
            },
        },
        '/sales/devices': {
            get: {
                tags: ['Sales - Devices'],
                summary: 'ดูสต็อกเครื่องตาม IMEI',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'status',
                        in: 'query',
                        required: false,
                        schema: { type: 'string', enum: ['in_stock', 'sold', 'external'] },
                    },
                    {
                        name: 'imei',
                        in: 'query',
                        required: false,
                        schema: { type: 'string' },
                        description: 'ค้นหาเลข IMEI',
                    },
                ],
                responses: {
                    '200': { description: 'รายการเครื่องในสต็อก' },
                    '401': { description: 'Unauthorized' },
                },
            },
            post: {
                tags: ['Sales - Devices'],
                summary: 'รับเครื่องเข้าสต็อกด้วย IMEI',
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['imei', 'productId'],
                                properties: {
                                    imei: { type: 'string', example: '356789123456789' },
                                    productId: { type: 'integer', example: 1 },
                                    cost: { type: 'number', example: 35000 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '201': { description: 'รับเข้าสต็อกสำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง (Validation error)' },
                    '404': { description: 'ไม่พบรุ่นสินค้า' },
                    '409': { description: 'เลข IMEI ซ้ำ' },
                },
            },
        },
        '/sales/customers': {
            get: {
                tags: ['Sales - Customers'],
                summary: 'ดู/ค้นหาลูกค้าด้วยชื่อหรือเบอร์โทร',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'search',
                        in: 'query',
                        required: false,
                        schema: { type: 'string' },
                        description: 'ค้นหาจากชื่อหรือเบอร์โทรศัพท์',
                    },
                ],
                responses: {
                    '200': { description: 'รายการลูกค้า' },
                    '401': { description: 'Unauthorized' },
                },
            },
            post: {
                tags: ['Sales - Customers'],
                summary: 'เพิ่มลูกค้า walk-in ใหม่',
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['name', 'phone'],
                                properties: {
                                    name: { type: 'string', example: 'สมชาย ใจดี' },
                                    phone: { type: 'string', example: '0891234567' },
                                    email: { type: 'string', example: 'somchai@example.com' },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '201': { description: 'เพิ่มลูกค้าสำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง (Validation error)' },
                    '409': { description: 'เบอร์โทรศัพท์ซ้ำ' },
                },
            },
        },
        '/sales': {
            get: {
                tags: ['Sales - Orders'],
                summary: 'ดูประวัติการขายทั้งหมด',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'รายการขายทั้งหมด' },
                    '401': { description: 'Unauthorized' },
                },
            },
            post: {
                tags: ['Sales - Orders'],
                summary: 'สร้างรายการขายพร้อมออกใบรับประกัน (Transaction)',
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['deviceId', 'customerId', 'paymentMethod'],
                                properties: {
                                    deviceId: { type: 'integer', example: 1 },
                                    customerId: { type: 'integer', example: 1 },
                                    paymentMethod: {
                                        type: 'string',
                                        enum: ['cash', 'transfer', 'card'],
                                        example: 'transfer',
                                    },
                                    total: { type: 'number', example: 39900 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '201': { description: 'ขายสำเร็จ พร้อมเลขที่ใบเสร็จและใบรับประกัน' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง' },
                    '404': { description: 'ไม่พบลูกค้าหรือเครื่อง' },
                    '409': { description: 'เครื่องนี้ถูกขายไปแล้ว' },
                },
            },
        },
        '/sales/{id}': {
            get: {
                tags: ['Sales - Orders'],
                summary: 'ดูรายละเอียดใบเสร็จการขายตาม ID',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'id',
                        in: 'path',
                        required: true,
                        schema: { type: 'integer', example: 1 },
                    },
                ],
                responses: {
                    '200': { description: 'รายละเอียดการขาย' },
                    '400': { description: 'รหัสรายการขายไม่ถูกต้อง' },
                    '404': { description: 'ไม่พบรายการขาย' },
                },
            },
        },
        '/sales/warranties/check': {
            get: {
                tags: ['Sales - Warranties'],
                summary: 'ตรวจสอบประกันเครื่องและงานซ่อมจากเลข IMEI',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'imei',
                        in: 'query',
                        required: true,
                        schema: { type: 'string', example: '356789123456789' },
                        description: 'เลข IMEI 15 หลัก',
                    },
                ],
                responses: {
                    '200': { description: 'ข้อมูลเครื่องและรายการประกัน' },
                    '400': { description: 'กรุณากรอกเลข IMEI' },
                    '404': { description: 'ไม่พบข้อมูลเครื่อง' },
                },
            },
        },
    },
};
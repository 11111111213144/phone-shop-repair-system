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
        '/sales/{id}/receipt.pdf': {
            get: {
                tags: ['Sales - Orders'],
                summary: 'ดาวน์โหลด PDF ใบเสร็จรับเงินและใบรับประกัน',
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
                    '200': { description: 'ไฟล์ PDF ใบเสร็จรับเงิน' },
                    '404': { description: 'ไม่พบรายการขาย' },
                },
            },
        },
        '/sales/warranties/check': {
            get: {
                tags: ['Sales - Warranties'],
                summary: 'ตรวจสอบประกันเครื่องและงานซ่อมจากเลข IMEI (manager, sales, technician, customer)',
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
        '/parts': {
            get: {
                tags: ['Parts'],
                summary: 'ดู/ค้นหาอะไหล่ในคลัง',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'lowStock',
                        in: 'query',
                        required: false,
                        schema: { type: 'string', enum: ['true', 'false'] },
                        description: 'กรองเฉพาะอะไหล่ที่สต็อกต่ำกว่าหรือเท่ากับขั้นต่ำ',
                    },
                    {
                        name: 'search',
                        in: 'query',
                        required: false,
                        schema: { type: 'string' },
                        description: 'ค้นหาจากรหัสหรือชื่ออะไหล่',
                    },
                ],
                responses: {
                    '200': { description: 'รายการอะไหล่' },
                    '401': { description: 'Unauthorized' },
                },
            },
            post: {
                tags: ['Parts'],
                summary: 'เพิ่มรายการอะไหล่ใหม่',
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['partNo', 'name', 'stockQty', 'minQty', 'unitPrice'],
                                properties: {
                                    partNo: { type: 'string', example: 'BAT-IP15' },
                                    name: { type: 'string', example: 'แบตเตอรี่ iPhone 15' },
                                    stockQty: { type: 'integer', example: 10 },
                                    minQty: { type: 'integer', example: 3 },
                                    unitPrice: { type: 'number', example: 1200 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '201': { description: 'เพิ่มอะไหล่สำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง' },
                    '409': { description: 'รหัสอะไหล่ซ้ำ' },
                },
            },
        },
        '/parts/{id}': {
            patch: {
                tags: ['Parts'],
                summary: 'แก้ไขข้อมูลหรือปรับสต็อกอะไหล่',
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
                                    name: { type: 'string', example: 'แบตเตอรี่ iPhone 15 แท้' },
                                    minQty: { type: 'integer', example: 4 },
                                    unitPrice: { type: 'number', example: 1350 },
                                    adjustQty: { type: 'integer', example: 5 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '200': { description: 'อัปเดตสำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง' },
                    '404': { description: 'ไม่พบอะไหล่' },
                    '409': { description: 'สต็อกไม่เพียงพอ' },
                },
            },
        },
        '/repairs/technicians': {
            get: {
                tags: ['Repairs'],
                summary: 'ดึงรายชื่อช่างซ่อมที่เปิดใช้งาน',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'รายชื่อช่างซ่อม' },
                    '401': { description: 'Unauthorized' },
                },
            },
        },
        '/repairs': {
            get: {
                tags: ['Repairs'],
                summary: 'ดู/ค้นหารายการงานซ่อม',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'status',
                        in: 'query',
                        required: false,
                        schema: {
                            type: 'string',
                            enum: [
                                'received',
                                'diagnosed',
                                'awaiting_approval',
                                'approved',
                                'rejected',
                                'repairing',
                                'ready',
                                'delivered',
                            ],
                        },
                    },
                    {
                        name: 'technicianId',
                        in: 'query',
                        required: false,
                        schema: { type: 'integer' },
                    },
                    {
                        name: 'mine',
                        in: 'query',
                        required: false,
                        schema: { type: 'string', enum: ['true', 'false'] },
                        description: 'สำหรับช่างกรองเฉพาะงานที่ได้รับมอบหมาย',
                    },
                    {
                        name: 'search',
                        in: 'query',
                        required: false,
                        schema: { type: 'string' },
                        description: 'ค้นหาจากเลขใบงาน IMEI ชื่อ หรือเบอร์โทรลูกค้า',
                    },
                ],
                responses: {
                    '200': { description: 'รายการงานซ่อม' },
                    '401': { description: 'Unauthorized' },
                },
            },
            post: {
                tags: ['Repairs'],
                summary: 'รับเครื่องซ่อมใหม่ (Transaction)',
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['customerId', 'symptom'],
                                properties: {
                                    customerId: { type: 'integer', example: 1 },
                                    deviceId: { type: 'integer', example: 1 },
                                    imei: { type: 'string', example: '356789123456789' },
                                    modelName: { type: 'string', example: 'iPhone 14 Pro' },
                                    symptom: { type: 'string', example: 'หน้าจอแตก ทัชสกรีนไม่ติด' },
                                    technicianId: { type: 'integer', example: 1 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '201': { description: 'เปิดใบรับซ่อมสำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง' },
                    '404': { description: 'ไม่พบลูกค้า เครื่อง หรือช่างซ่อม' },
                    '409': { description: 'ไม่สามารถรับซ่อมเครื่องที่อยู่ในสต็อกขายได้' },
                },
            },
        },
        '/repairs/{id}': {
            get: {
                tags: ['Repairs'],
                summary: 'ดูรายละเอียดใบงานซ่อมตาม ID',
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
                    '200': { description: 'รายละเอียดใบงานซ่อม' },
                    '400': { description: 'รหัสใบงานไม่ถูกต้อง' },
                    '404': { description: 'ไม่พบใบงานซ่อม' },
                },
            },
        },
        '/repairs/{id}/assign': {
            patch: {
                tags: ['Repairs'],
                summary: 'มอบหมายหรือเปลี่ยนช่างซ่อม',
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
                                required: ['technicianId'],
                                properties: {
                                    technicianId: { type: 'integer', example: 1 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '200': { description: 'มอบหมายช่างสำเร็จ' },
                    '400': { description: 'ข้อมูลหรือสถานะบัญชีช่างไม่ถูกต้อง' },
                    '404': { description: 'ไม่พบใบงานหรือช่างซ่อม' },
                    '409': { description: 'งานซ่อมส่งมอบแล้ว ไม่สามารถเปลี่ยนช่างได้' },
                },
            },
        },
        '/repairs/{id}/quotes': {
            post: {
                tags: ['Repairs'],
                summary: 'สร้างใบเสนอราคาและส่งอนุมัติ (diagnosed -> awaiting_approval)',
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
                                required: ['laborFee', 'partsEstimate'],
                                properties: {
                                    laborFee: { type: 'number', example: 500 },
                                    partsEstimate: { type: 'number', example: 2500 },
                                    diagnosis: { type: 'string', example: 'จอ OLED แตก ต้องเปลี่ยนชุดจอใหม่' },
                                    note: { type: 'string', example: 'แจ้งราคาซ่อมให้ลูกค้าทางโทรศัพท์' },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '201': { description: 'สร้างใบเสนอราคาสำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง' },
                    '404': { description: 'ไม่พบใบงานซ่อม' },
                    '409': { description: 'สถานะใบงานไม่อนุญาตให้เสนอราคา' },
                },
            },
        },
        '/repairs/{id}/quotes/{quoteId}/decide': {
            patch: {
                tags: ['Repairs'],
                summary: 'บันทึกลูกค้าอนุมัติหรือปฏิเสธใบเสนอราคา',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'id',
                        in: 'path',
                        required: true,
                        schema: { type: 'integer', example: 1 },
                    },
                    {
                        name: 'quoteId',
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
                                required: ['decision'],
                                properties: {
                                    decision: { type: 'string', enum: ['approved', 'rejected'], example: 'approved' },
                                    note: { type: 'string', example: 'ลูกค้ายืนยันซ่อม' },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '200': { description: 'บันทึกการตัดสินใจสำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง' },
                    '404': { description: 'ไม่พบใบงานหรือใบเสนอราคา' },
                    '409': { description: 'สถานะไม่อนุญาตหรือตัดสินใจซ้ำ' },
                },
            },
        },
        '/repairs/{id}/status': {
            patch: {
                tags: ['Repairs'],
                summary: 'เปลี่ยนสถานะงานซ่อมตาม State Machine (พร้อมออกประกันซ่อมเมื่อ delivered)',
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
                                required: ['status'],
                                properties: {
                                    status: {
                                        type: 'string',
                                        enum: [
                                            'received',
                                            'diagnosed',
                                            'awaiting_approval',
                                            'approved',
                                            'rejected',
                                            'repairing',
                                            'ready',
                                            'delivered',
                                        ],
                                        example: 'diagnosed',
                                    },
                                    diagnosis: { type: 'string', example: 'สายแพรจอขาดและแบตเสื่อม' },
                                    note: { type: 'string', example: 'ตรวจเช็กเครื่องเบื้องต้นแล้ว' },
                                    warrantyDays: { type: 'integer', example: 90 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '200': { description: 'เปลี่ยนสถานะสำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้องหรือไม่ได้ระบุ diagnosis' },
                    '404': { description: 'ไม่พบใบงานซ่อม' },
                    '409': { description: 'ไม่สามารถเปลี่ยนข้ามขั้นตอนสถานะได้' },
                },
            },
        },
        '/repairs/{id}/parts': {
            post: {
                tags: ['Repairs'],
                summary: 'เบิกอะไหล่เข้างานซ่อมแบบตัดสต็อก Atomic',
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
                                required: ['partId', 'qty'],
                                properties: {
                                    partId: { type: 'integer', example: 1 },
                                    qty: { type: 'integer', example: 1 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '201': { description: 'เบิกอะไหล่สำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง' },
                    '404': { description: 'ไม่พบใบงานซ่อมหรืออะไหล่' },
                    '409': { description: 'สถานะงานไม่พร้อมเบิกหรืออะไหล่ในคลังไม่เพียงพอ' },
                },
            },
        },
        '/repairs/{id}/qr': {
            get: {
                tags: ['Repairs'],
                summary: 'สร้าง QR Code สำหรับลิงก์ติดตามสถานะงานซ่อม',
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
                    '200': { description: 'QR Code Data URL และ trackingUrl' },
                    '404': { description: 'ไม่พบใบงานซ่อม' },
                },
            },
        },
        '/repairs/{id}/receipt.pdf': {
            get: {
                tags: ['Repairs'],
                summary: 'ดาวน์โหลด PDF ใบรับซ่อม (แนบ QR Code ติดตามงาน)',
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
                    '200': { description: 'ไฟล์ PDF ใบรับซ่อม' },
                    '404': { description: 'ไม่พบใบงานซ่อม' },
                },
            },
        },
        '/repairs/{id}/notify': {
            post: {
                tags: ['Repairs'],
                summary: 'ส่งอีเมลแจ้งอัปเดตสถานะงานซ่อมให้ลูกค้า',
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
                    '200': { description: 'ส่งอีเมลสำเร็จ (หรือแสดงโหมด console preview เมื่อไม่ได้ตั้ง SMTP)' },
                    '400': { description: 'ลูกค้ารายนี้ไม่มีอีเมลในระบบ' },
                    '404': { description: 'ไม่พบใบงานซ่อม' },
                },
            },
        },
        '/repairs/track/{token}': {
            get: {
                tags: ['Repairs'],
                summary: 'ติดตามสถานะงานซ่อมด้วย tracking token (Public)',
                parameters: [
                    {
                        name: 'token',
                        in: 'path',
                        required: true,
                        schema: { type: 'string', example: 'sample-token' },
                    },
                ],
                responses: {
                    '200': { description: 'ข้อมูลติดตามสถานะงานซ่อม' },
                    '404': { description: 'ไม่พบข้อมูลงานซ่อมสำหรับรหัสติดตามนี้' },
                },
            },
        },
        '/repairs/my-customer-jobs': {
            get: {
                tags: ['Repairs - Customer Portal'],
                summary: 'ดูรายการงานซ่อมทั้งหมดของลูกค้าที่ล็อกอินอยู่ (Customer เท่านั้น)',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'รายการงานซ่อมของลูกค้า' },
                    '403': { description: 'Forbidden' },
                },
            },
        },
        '/repairs/my-customer-jobs/{id}/quotes/{quoteId}/decide': {
            patch: {
                tags: ['Repairs - Customer Portal'],
                summary: 'ลูกค้ากดอนุมัติหรือปฏิเสธใบเสนอราคาของงานตัวเอง (Customer เท่านั้น)',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'id',
                        in: 'path',
                        required: true,
                        schema: { type: 'integer', example: 1 },
                    },
                    {
                        name: 'quoteId',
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
                                required: ['decision'],
                                properties: {
                                    decision: { type: 'string', enum: ['approved', 'rejected'] },
                                    note: { type: 'string' },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '200': { description: 'บันทึกการตัดสินใจสำเร็จ' },
                    '403': { description: 'ไม่ใช่ใบงานของลูกค้าท่านนี้' },
                    '409': { description: 'สถานะใบงานไม่ถูกต้อง' },
                },
            },
        },
        '/repairs/my-customer-jobs/{id}/receipt.pdf': {
            get: {
                tags: ['Repairs - Customer Portal'],
                summary: 'ดาวน์โหลดใบรับซ่อม PDF ของงานตัวเอง (Customer เท่านั้น)',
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
                    '200': { description: 'PDF application/pdf' },
                    '403': { description: 'ไม่ใช่ใบงานของลูกค้าท่านนี้' },
                },
            },
        },
        '/users': {
            get: {
                tags: ['Users'],
                summary: 'ดู/ค้นหารายชื่อผู้ใช้งาน (Manager เท่านั้น)',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'role',
                        in: 'query',
                        required: false,
                        schema: {
                            type: 'string',
                            enum: ['manager', 'sales', 'technician', 'customer'],
                        },
                    },
                    {
                        name: 'isActive',
                        in: 'query',
                        required: false,
                        schema: { type: 'string', enum: ['true', 'false'] },
                    },
                    {
                        name: 'search',
                        in: 'query',
                        required: false,
                        schema: { type: 'string' },
                    },
                ],
                responses: {
                    '200': { description: 'รายชื่อผู้ใช้งาน' },
                    '403': { description: 'Forbidden' },
                },
            },
            post: {
                tags: ['Users'],
                summary: 'สร้างบัญชีผู้ใช้งานใหม่ (Manager เท่านั้น)',
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                required: ['email', 'password', 'fullName', 'role'],
                                properties: {
                                    email: { type: 'string', example: 'tech2@phoneshop.local' },
                                    password: { type: 'string', example: 'password1234' },
                                    fullName: { type: 'string', example: 'ช่างบี ซ่อมไว' },
                                    role: {
                                        type: 'string',
                                        enum: ['manager', 'sales', 'technician', 'customer'],
                                        example: 'technician',
                                    },
                                    specialty: { type: 'string', example: 'ซ่อมบอร์ด iPhone' },
                                    phone: { type: 'string', example: '0891112222' },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '201': { description: 'สร้างผู้ใช้งานสำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้อง' },
                    '409': { description: 'อีเมลหรือเบอร์โทรซ้ำ' },
                },
            },
        },
        '/users/{id}': {
            patch: {
                tags: ['Users'],
                summary: 'แก้ไขข้อมูล เปลี่ยนสิทธิ์ หรือระงับ/เปิดบัญชีผู้ใช้ (Manager เท่านั้น)',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'id',
                        in: 'path',
                        required: true,
                        schema: { type: 'integer', example: 2 },
                    },
                ],
                requestBody: {
                    required: true,
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    fullName: { type: 'string' },
                                    role: {
                                        type: 'string',
                                        enum: ['manager', 'sales', 'technician', 'customer'],
                                    },
                                    isActive: { type: 'boolean' },
                                    password: { type: 'string' },
                                    specialty: { type: 'string' },
                                },
                            },
                        },
                    },
                },
                responses: {
                    '200': { description: 'อัปเดตสำเร็จ' },
                    '400': { description: 'ข้อมูลไม่ถูกต้องหรือแก้สิทธิ์/ระงับตัวเอง' },
                    '404': { description: 'ไม่พบผู้ใช้งาน' },
                },
            },
        },
        '/reports/dashboard': {
            get: {
                tags: ['Reports'],
                summary: 'สรุปข้อมูล Dashboard ยอดขาย งานซ่อม สต็อกเครื่อง และอะไหล่ใกล้หมด',
                security: [{ bearerAuth: [] }],
                responses: {
                    '200': { description: 'ข้อมูล Dashboard' },
                    '403': { description: 'Forbidden' },
                },
            },
        },
        '/reports/revenue': {
            get: {
                tags: ['Reports'],
                summary: 'รายงานรายได้แยกการขายและงานซ่อมตามช่วงวันที่ (Manager เท่านั้น)',
                security: [{ bearerAuth: [] }],
                parameters: [
                    {
                        name: 'from',
                        in: 'query',
                        required: false,
                        schema: { type: 'string', example: '2026-12-01' },
                    },
                    {
                        name: 'to',
                        in: 'query',
                        required: false,
                        schema: { type: 'string', example: '2026-12-31' },
                    },
                ],
                responses: {
                    '200': { description: 'รายงานรายได้' },
                    '400': { description: 'รูปแบบวันที่ไม่ถูกต้อง' },
                    '403': { description: 'Forbidden' },
                },
            },
        },
    },
};
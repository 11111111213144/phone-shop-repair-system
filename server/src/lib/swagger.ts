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
    },
};
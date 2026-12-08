---
marp: true
theme: default
paginate: true
---

<!-- Slide 1 -->
# Phone Shop & Repair Center System
### MobilePro — ระบบจัดการร้านขายโทรศัพท์มือถือและศูนย์ซ่อมครบวงจร

- **Full-Stack Web Application**: React 19 + TypeScript + Express + PostgreSQL + Prisma
- **จุดเด่นหลัก**: ติดตามเลข IMEI ตลอดวงจรชีวิต + ใบรับซ่อม QR/PDF + Kanban 8 สถานะ

> *Speaker Note: แนะนำชื่อโปรเจกต์และปัญหาหลักของร้านมือถือ+ศูนย์ซ่อม ที่ต้องเชื่อมระบบขาย การรับประกัน คลังอะไหล่ และงานซ่อมเข้าด้วยกันในระบบเดียว*

---

<!-- Slide 2 -->
## ปัญหาที่พบ & เป้าหมายของระบบ

| ปัญหาหน้าร้านแบบเดิม | ทางแก้ในระบบ MobilePro |
| :--- | :--- |
| จดเลข IMEI / ประกันแยกกัน เช็กย้อนหลังยาก | ผูก IMEI ทุกเครื่อง (`in_stock` → `sold` → `warranty`) และดู IMEI Lifecycle ได้ทันที |
| ลูกค้าไม่รู้ความคืบหน้างานซ่อม ต้องโทรถามบ่อย | ออก **QR Code & Tracking Token** บนใบรับซ่อม PDF ติดตามสถานะออนไลน์ |
| สต็อกเครื่องซ้ำหรืออะไหล่ติดลบจากการเบิกชนกัน | ใช้ **Database Transaction + Atomic Conditional Update** ป้องกันขายซ้ำ/เบิกเกิน |
| ช่าง/ขาย/ลูกค้า เห็นข้อมูลปะปนกัน | แยกสิทธิ์ **RBAC 4 บทบาท** พร้อม Guardrails ทั้งฝั่ง Frontend และ Backend |

---

<!-- Slide 3 -->
## สถาปัตยกรรมและเทคโนโลยี (Tech Stack)

```text
[Client: Vercel]                            [Server: Railway]                     [DB: Railway]
React 19 + TypeScript + Vite   <--HTTPS-->  Express 4 + TypeScript (Zod + JWT) <--Prisma--> PostgreSQL
Tailwind CSS v4 + Lucide Icons              PDFKit + QRCode + Nodemailer + Swagger UI
```

- **Frontend**: React 19, React Router v7, Tailwind CSS v4, Lucide Icons, IBM Plex Sans Thai
- **Backend**: Express, TypeScript, Zod Validation, JWT + bcryptjs, Helmet + CORS
- **External / Background Services**: `PDFKit` (ใบเสร็จ/ใบรับซ่อม PDF), `QRCode`, `Nodemailer` (แจ้งเตือนลูกค้า), `Swagger UI` (`/api-docs`)

---

<!-- Slide 4 -->
## บทบาทผู้ใช้งานทั้ง 4 บทบาท (RBAC)

1. **Manager (`manager`)** — เข้าถึงครบทุกโมดูล ดู Dashboard, รายงานรายได้ + Export CSV, จัดการผู้ใช้และสิทธิ์
2. **Sales (`sales`)** — ขายสินค้า POS ตัดสต็อก IMEI, รับเครื่องเข้าคลัง, เปิดใบรับซ่อม, มอบหมายช่าง, ส่งมอบเครื่อง
3. **Technician (`technician`)** — หน้างานช่าง (`งานของฉัน`), บันทึกผลตรวจอาการ, เสนอราคา, เบิกอะไหล่, อัปเดตสถานะซ่อม
4. **Customer (`customer` / Public)** — เช็กประกันด้วย IMEI (`/sales/warranties`), ติดตามสถานะ, กดอนุมัติ/ปฏิเสธใบเสนอราคา และโหลดใบรับซ่อม PDF (`/track`)

---

<!-- Slide 5 -->
## ฐานข้อมูลเชิงสัมพันธ์ (12 ตาราง + Transaction)

```mermaid
erDiagram
    users ||--o| technicians : "เป็น"
    users ||--o| customers : "เป็น"
    products ||--o{ devices : "มี"
    customers ||--o{ devices : "ครอบครอง"
    devices ||--o| sales : "ขายใน"
    sales ||--o| warranties : "สร้างประกันขาย"
    devices ||--o{ repair_jobs : "ซ่อมใน"
    repair_jobs ||--o| warranties : "สร้างประกันซ่อม"
    repair_jobs ||--o{ repair_quotes : "มี"
    repair_jobs ||--o{ repair_status_logs : "บันทึก"
    repair_jobs ||--o{ part_usages : "เบิก"
    parts ||--o{ part_usages : "ถูกใช้ใน"
```

- **จุดสำคัญที่ใช้ Transaction**: ขายเครื่องตัดสต็อก + ออกประกัน (`POST /api/sales`), ตัดสินใจใบเสนอราคา + เปลี่ยนสถานะ, เบิกอะไหล่ตัดสต็อก (`stockQty >= qty`) และส่งมอบเครื่องออกประกันซ่อม 90 วัน

---

<!-- Slide 6 -->
## เวิร์กโฟลว์งานซ่อม 8 สถานะ (Strict Transitions)

```mermaid
stateDiagram-v2
    [*] --> received : รับเครื่องซ่อม
    received --> diagnosed : ช่างตรวจอาการ
    diagnosed --> awaiting_approval : ส่งใบเสนอราคา
    awaiting_approval --> approved : ลูกค้าอนุมัติ
    awaiting_approval --> rejected : ลูกค้าปฏิเสธ
    approved --> repairing : เริ่มซ่อม
    rejected --> ready : เตรียมคืนเครื่อง (ไม่ซ่อม)
    repairing --> ready : ซ่อมเสร็จ QC ผ่าน
    ready --> delivered : ส่งมอบ (+ ประกันซ่อม 90 วัน)
```

- บันทึก `repair_status_logs` ทุกครั้งที่มีการเปลี่ยนสถานะ พร้อมชื่อผู้ทำรายการและหมายเหตุ

---

<!-- Slide 7 -->
## ภาพรวมหน้าจอหลักทั้ง 13 หน้า (UI Showcase)

- **การขาย & สต็อก**: หน้าเข้าสู่ระบบ Split-Screen (หน้า 1), Dashboard ขาย/ซ่อม (หน้า 2), หน้าขายสินค้า POS (หน้า 3), สต็อกเครื่อง IMEI + Lifecycle Drawer (หน้า 4)
- **ศูนย์ซ่อม & อะไหล่**: ใบรับซ่อม 4 ขั้นตอน + แผนภาพรอยตำหนิ + ลายเซ็น (หน้า 5), ตรวจอาการ + ใบเสนอราคา (หน้า 6), กระดาน Kanban Drag & Drop (หน้า 7), หน้าช่าง: งานของฉัน (หน้า 8), คลังอะไหล่และการเบิก (หน้า 9)
- **บริการลูกค้า & ผู้บริหาร**: ตรวจสอบประกัน IMEI (หน้า 10), หน้าติดตามงานซ่อมสำหรับลูกค้า (หน้า 11), รายงานรายได้ + Export CSV (หน้า 12), จัดการผู้ใช้งานและสิทธิ์ (หน้า 13)

---

<!-- Slide 8 -->
## บริการเสริม (PDF, QR Code, Email)

1. **PDF Generator (`PDFKit`)**:
   - ใบเสร็จรับเงินงานขาย (`GET /api/sales/:id/receipt.pdf`)
   - ใบรับซ่อมพร้อม QR Code (`GET /api/repairs/:id/receipt.pdf` และ `/my-customer-jobs/:id/receipt.pdf`)
2. **QR Code Generator (`qrcode`)**: สร้าง Data URL + URL สำหรับสแกนติดตามงานจากหน้าร้านได้ทันที
3. **Email Notification (`nodemailer`)**: แจ้งเตือนใบเสนอราคา, เครื่องพร้อมรับ และสถานะงานซ่อม รองรับทั้ง SMTP จริงและ Console Preview Mode

---

<!-- Slide 9 -->
## ผลการทดสอบระบบ (QA & Automated Testing)

- **Vitest + Supertest Test Suite**: ครอบคลุม 7 ไฟล์ทดสอบ (`health`, `auth`, `sales`, `repairs`, `parts`, `admin`, `services`)
- **รายการทดสอบ UAT 18 กรณี (`docs/test-cases.md`)**:
  - RBAC แยก 4 บทบาท & Customer Data Ownership (`401` / `403`)
  - Concurrency & Stock Safety (`409 Conflict` เมื่อขายซ้ำหรือเบิกเกินสต็อก)
  - Workflow & Guardrail ทั้ง 8 สถานะ + เอกสาร Swagger UI & Postman Collection

---

<!-- Slide 10 -->
## ลำดับการสาธิตระบบสด (Live Demo Flow)

1. **พนักงานขาย (`sales@phoneshop.local`)**: ขายเครื่อง `358901234567801` ในหน้า `/sales` → โหลดใบเสร็จ PDF → เปิด `/repairs/new` รับซ่อมเครื่องลูกค้า
2. **ช่างซ่อม (`tech@phoneshop.local`)**: เปิด `/repairs/my-jobs` → บันทึกผลตรวจ + ส่งใบเสนอราคา
3. **ลูกค้า (`customer@phoneshop.local`)**: เข้า `/track` → ดู Timeline → กด **อนุมัติให้ซ่อม** → ตรวจประกันที่ `/sales/warranties`
4. **ช่างซ่อม → ผู้จัดการ (`manager@phoneshop.local`)**: เบิกอะไหล่ → ปิดงาน `ready` → ส่งมอบ `delivered` (เกิดประกันซ่อม 90 วัน) → ดู `/dashboard` และ Export CSV ที่ `/reports`

---

<!-- Slide 11 -->
## การ Deploy และส่งมอบ

- **Backend & Database**: Railway (Node.js / Express + PostgreSQL + Prisma Migrations + Seed ครบ 12 ตาราง)
- **Frontend**: Vercel (React + Vite SPA Rewrite พร้อมเชื่อมต่อ HTTPS API)
- **เอกสารประกอบครบชุด**: ER Diagram, Status Flow, Use Cases, Swagger UI (`/api-docs`), Postman Collection, QA Test Cases 18 ข้อ, คู่มือ Deploy

---

<!-- Slide 12 -->
# ขอบคุณครับ / Q&A
### MobilePro — Phone Shop & Repair Center System

- ทดลองใช้งานได้ที่หน้า `/login` ด้วยบัญชีตัวอย่าง (`password1234`)
- เอกสาร API ออนไลน์: `<backend-url>/api-docs`

# รายการทดสอบระบบ (QA & UAT Test Cases)

เอกสารทดสอบระบบ **Phone Shop & Repair Center System** ครอบคลุมทั้งการทดสอบฟังก์ชันหลัก (Functional), สิทธิ์การใช้งาน (RBAC), ความถูกต้องของธุรกรรม (Transaction & Stock Concurrency), และบริการภายนอก (PDF / QR / Email) รวม **18 กรณีทดสอบ**

---

## ตารางสรุปกรณีทดสอบ (TC-01 ถึง TC-18)

| Test ID | หมวด | เงื่อนไขตั้งต้น | ขั้นตอนการทดสอบ | ผลลัพธ์ที่คาดหวัง | การครอบคลุม (Automated Test) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Auth & RBAC | มีบัญชีทดสอบ 4 บทบาท (`password1234`) | เข้าหน้า `/login` คลิก Quick Demo Login ของ `manager`, `sales`, `tech`, `customer` หรือยิง `POST /api/auth/login` | ได้รับ JWT Token และเข้าสู่หน้าที่ตรงกับบทบาท (`customer` ไปหน้า `/track` โดยอัตโนมัติ) | `auth.test.ts` ✅ |
| **TC-02** | Auth & RBAC | ล็อกอินด้วยบทบาท `sales` หรือ `customer` | พยายามเข้าหน้า `/reports` หรือ `/users` หรือยิง `GET /api/users`, `GET /api/reports/revenue` | Frontend redirect ไป `/unauthorized`; API ตอบ `403 Forbidden` | `auth.test.ts`, `admin.test.ts` ✅ |
| **TC-03** | Auth & Security | ผู้ใช้ถูกระงับสิทธิ์ (`isActive = false`) | ยิง `POST /api/auth/login` ด้วยอีเมลที่ถูกระงับ | API ปฏิเสธการเข้าสู่ระบบ (`403`) | `auth.test.ts` ✅ |
| **TC-04** | POS & Sales | มีเครื่องสถานะ `in_stock` เช่น `358901234567801` | เปิดหน้า `/sales` เลือกรุ่น/สแกน IMEI เลือกลูกค้า เลือกวิธีชำระ (`cash`/`transfer`/`card`) แล้วกดยืนยันการขาย | สร้างบิลขาย + สร้างประกันขาย 12 เดือน + เปลี่ยนสถานะเครื่องเป็น `sold` ภายใน Transaction เดียว | `sales.test.ts` ✅ |
| **TC-05** | POS Concurrency | เครื่อง IMEI ถูกขายไปแล้ว (`sold`) หรือมี 2 คำขอพร้อมกัน | ยิง `POST /api/sales` ซ้ำสำหรับเครื่องที่สถานะไม่ใช่ `in_stock` | API ปฏิเสธด้วย `409 Conflict` ป้องกันการขายเครื่องซ้ำ | `sales.test.ts` ✅ |
| **TC-06** | Sales PDF Service | มีรายการขายที่บันทึกแล้ว | กดปุ่ม **ดาวน์โหลดใบเสร็จ PDF** หลังขาย หรือยิง `GET /api/sales/:id/receipt.pdf` | ได้รับไฟล์ PDF (`application/pdf`) แสดงเลขที่บิล, IMEI, ยอดเงิน และข้อมูลประกัน | `services.test.ts` ✅ |
| **TC-07** | IMEI Stock | ล็อกอินเป็น `manager` หรือ `sales` | เปิดหน้า `/sales/devices` กด `+ รับเครื่องเข้าสต็อก` กรอก IMEI ที่ซ้ำกับในระบบ หรือ IMEI ใหม่ 15 หลัก | IMEI ซ้ำตอบ `409 Conflict`; IMEI ใหม่ถูกบันทึกเป็น `in_stock` และคลิกดู IMEI Lifecycle Drawer ได้ | `sales.test.ts` ✅ |
| **TC-08** | Repair Intake & QR | ล็อกอินเป็น `sales` | เปิด `/repairs/new` เลือกลูกค้า walk-in หรือเครื่องนอกร้าน ระบุอาการ/มาร์กจุดตำหนิ แล้วบันทึก | สร้าง `RepairJob` (`received`) + `RepairStatusLog` เริ่มต้น + สร้าง `trackingToken`, QR Code และ PDF ใบรับซ่อม | `repairs.test.ts`, `services.test.ts` ✅ |
| **TC-09** | Diagnosis & Quote | มีงานซ่อมสถานะ `received` | ล็อกอินเป็น `technician` เปิด `/repairs/:id` บันทึกผลตรวจ (`diagnosed`) จากนั้นกรอกค่าแรงและค่าอะไหล่ประเมิน (`POST /api/repairs/:id/quotes`) | สถานะเปลี่ยนเป็น `awaiting_approval` พร้อมบันทึก `RepairQuote` (`pending`) และส่งอีเมลแจ้งลูกค้า | `repairs.test.ts` ✅ |
| **TC-10** | Quote Guardrail | มีงานซ่อมสถานะ `awaiting_approval` | ช่างพยายามเปลี่ยนสถานะเป็น `repairing` ทันทีโดยลูกค้ายังไม่อนุมัติ | API ปฏิเสธ (`409 Conflict`) ป้องกันการซ่อมก่อนได้รับอนุมัติ | `repairs.test.ts` ✅ |
| **TC-11** | Customer Portal | ล็อกอินด้วย `customer@phoneshop.local` ที่มีงาน `awaiting_approval` | เปิด `/track` เลือกใบงาน กด **อนุมัติให้ซ่อม** (หรือทดสอบกดของลูกค้าคนอื่นทาง API) | ใบงานของตนเองอนุมัติสำเร็จ (`200`) สถานะเปลี่ยนเป็น `approved`; หากเข้าถึงงานของผู้อื่น API ตอบ `403` | `repairs.test.ts` ✅ |
| **TC-12** | Kanban 8 Statuses | ล็อกอินเป็น `manager`/`technician` | เปิด `/repairs` กรองตามช่าง ลากวางการ์ดหรือกดปุ่ม `ถัดไป →` ตามลำดับ `approved -> repairing -> ready -> delivered` | เปลี่ยนสถานะถูกต้องตามลำดับ; หากลากข้ามขั้นที่ผิดเงื่อนไข API ตอบ `409` และแจ้งเตือน Toast | `repairs.test.ts` ✅ |
| **TC-13** | Repair Warranty | งานซ่อมผ่านขั้นตอน `repairing` และอยู่ที่ `ready` | กดส่งมอบเครื่อง (`delivered`) พร้อมระบุ `warrantyDays = 90` | สร้างเรคคอร์ด `Warranty` ประเภท `repair` อายุ 90 วันผูกกับเครื่องอัตโนมัติ | `repairs.test.ts` ✅ |
| **TC-14** | Parts & Low Stock | มีอะไหล่ในคลัง (เช่น `SCR-IP14P` เหลือ 2 ขั้นต่ำ 3) | เปิด `/parts` กรอง `ใกล้หมดสต็อก` และกด `+ รับเข้า / ปรับสต็อก` เพิ่ม +5 ชิ้น | แถวใกล้หมดแสดงไฮไลต์สีแดง; หลังปรับสต็อกจำนวนเพิ่มขึ้นแบบ Atomic | `parts.test.ts` ✅ |
| **TC-15** | Atomic Part Issue | งานซ่อมอยู่สถานะ `approved`/`repairing` | ช่างเบิกอะไหล่จากหน้า `/repairs/my-jobs` หรือ `/repairs/:id` (ทดสอบทั้งกรณีสต็อกพอและเกินสต็อก) | สต็อกพอ: ตัดสต็อก + บันทึก `PartUsage`; เบิกเกินสต็อก: ปฏิเสธ `409 Conflict` | `repairs.test.ts` ✅ |
| **TC-16** | Warranty Check | มีเครื่อง `358901234567804` (`sale`) และ `359100000000001` (`repair`) | เปิด `/sales/warranties` (ทดสอบด้วย role `customer` และ `sales`) กรอก IMEI | แสดงการ์ดประกันแยกประเภท พร้อม `isActive`, `daysRemaining` และ Progress Bar | `sales.test.ts` ✅ |
| **TC-17** | Dashboard & Reports | ล็อกอินเป็น `manager` | เปิด `/dashboard` และ `/reports` เลือกช่วงวันที่ และกด **Export CSV** | แสดง KPI, กราฟรายวัน, ผลงานรายช่างถูกต้อง และดาวน์โหลดไฟล์ CSV ภาษาไทย (`UTF-8 BOM`) ได้ | `admin.test.ts` ✅ |
| **TC-18** | User Mgmt & Responsive | ล็อกอินเป็น `manager` | เปิด `/users` ทดสอบสร้างบัญชีช่าง/พนักงาน และทดสอบแก้สิทธิ์/ระงับตัวเอง + ทดสอบ Responsive UI ที่ 375px / 1280px | ป้องกันการระงับ/ลดสิทธิ์ตัวเอง (`400`); หน้ารองรับมือถือด้วย Drawer Sidebar และ Scroll ตาราง/Kanban ได้ปกติ | `admin.test.ts` ✅ |

---

## วิธีรันชุดทดสอบอัตโนมัติ (Automated Test Suite)

```bash
# Backend Unit & API Integration Tests (Vitest + Supertest)
cd server
npm test

# TypeScript Check & Production Build (Server + Client)
npm --prefix server run build
npm --prefix client run build
npm --prefix client run lint
```

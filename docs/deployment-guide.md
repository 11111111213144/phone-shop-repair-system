# คู่มือการ Deploy ระบบรอบสุดท้าย (Production Deployment Checklist)

เอกสารสรุปขั้นตอนการนำระบบ **Phone Shop & Repair Center System** ขึ้นใช้งานจริงบน **Railway (Backend + PostgreSQL)** และ **Vercel (Frontend)** พร้อมการตรวจสอบหลัง Deploy

---

## 1. เตรียมโค้ดและผลักขึ้น GitHub

ก่อน Deploy รอบสุดท้าย ให้ตรวจสอบว่าผ่านทุกเกณฑ์ในเครื่องแล้ว:

```bash
# 1. ตรวจสอบ Build และ Unit Tests ฝั่ง Server
npm --prefix server run build
npm --prefix server test

# 2. ตรวจสอบ Build และ ESLint ฝั่ง Client
npm --prefix client run build
npm --prefix client run lint

# 3. Commit และ Push ขึ้น GitHub
git status
git add .
git commit -m "Complete row 9: QA test cases, docs, slides, customer tests"
git push origin main
```

---

## 2. Backend & PostgreSQL บน Railway

### การตั้งค่า Service (`server/`)
- **Root Directory**: `server`
- **Build Command**: `npm install && npx prisma generate && npm run build`
- **Start Command**: `npx prisma migrate deploy && npm run start`

### Environment Variables บน Railway
| ตัวแปร | ตัวอย่างค่า Production | หมายเหตุ |
| :--- | :--- | :--- |
| `NODE_ENV` | `production` | โหมด Production |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | เชื่อมจาก Railway Postgres service |
| `JWT_SECRET` | `<random-32+-char-secret>` | ห้ามใช้ค่า default ใน Production |
| `JWT_EXPIRES_IN` | `7d` | อายุ JWT Token |
| `CLIENT_URL` | `https://<your-vercel-app>.vercel.app` | รองรับหลายโดเมนคั่นด้วย `,` เพื่อเปิด CORS |
| `PUBLIC_APP_URL` | `https://<your-vercel-app>.vercel.app` | ใช้สร้าง URL ใน QR Code และอีเมลติดตามงาน |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | `(ไม่บังคับ)` | หากเว้น `SMTP_HOST` ว่าง ระบบจะทำงานในโหมด Console Preview โดยไม่ error |

### การ Seed ข้อมูลตัวอย่างเข้าฐานข้อมูล Production
เมื่อฐานข้อมูลบน Railway ผ่านการ Migrate แล้ว สามารถรัน Seed (idempotent) ครบทั้ง 12 ตารางได้ทันที:

```bash
cd server
railway run npm run prisma:seed
```

---

## 3. Frontend บน Vercel

### การตั้งค่า Project (`client/`)
- **Root Directory**: `client`
- **Framework Preset**: `Vite`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **SPA Routing**: ตั้งค่า Rewrite ทุกเส้นทางมาที่ `/index.html` ใน [vercel.json](file:///d:/Mobile%20Phone%20Shop%20and%20Repair%20Center/client/vercel.json) เรียบร้อยแล้ว

### Environment Variables บน Vercel
| ตัวแปร | ตัวอย่างค่า Production |
| :--- | :--- |
| `VITE_API_URL` | `https://<your-railway-backend>.up.railway.app/api` |

---

## 4. Smoke Test หลัง Deploy เสร็จ

1. **ตรวจสอบ API Health**: เปิด `https://<backend-url>/api/health` → ต้องตอบ `{ "success": true, "status": "ok" }`
2. **ตรวจสอบ Swagger Docs**: เปิด `https://<backend-url>/api-docs` → ต้องเห็นรายการ Endpoint ทั้งหมด
3. **ทดสอบ Login บนเว็บจริง (Vercel)**:
   - เข้าหน้า `/login` กด **Quick Demo Login** ของ `manager@phoneshop.local` (`password1234`)
   - ตรวจสอบหน้า `/dashboard`, `/sales`, `/repairs`, `/parts`, `/reports`, `/users`
4. **ทดสอบพอร์ทัลลูกค้า**:
   - เข้าด้วย `customer@phoneshop.local` (`password1234`)
   - ตรวจสอบหน้า `/sales/warranties` (ลองค้นหา `358901234567804`)
   - ตรวจสอบหน้า `/track` (กดอนุมัติใบเสนอราคา หรือดูใบรับซ่อม PDF)
5. **ทดสอบลิงก์สาธารณะ (ไม่ล็อกอิน)**: เปิด `/track/demo-track-ready` ใน Incognito Window

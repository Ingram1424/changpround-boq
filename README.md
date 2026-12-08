# Chang Pround Engineering — ระบบจัดทำใบเสนอราคาและ BOQ (Quotation & BOQ Management System)

เว็บแอปพลิเคชันสำหรับจัดทำใบเสนอราคา (Quotation) และ BOQ (Bill of Quantities) สำหรับ **บริษัท ช่างพราว เอ็นจิเนียริ่ง จำกัด (CHANG PROUND ENGINEERING CO., LTD.)** พัฒนาด้วย **Next.js 14 (App Router) + TypeScript + Tailwind CSS + Prisma ORM + PostgreSQL** รองรับระบบจัดการเวอร์ชัน Revision ที่ไม่เขียนทับเอกสารเดิม และการพิมพ์/ส่งออก PDF ภาษาไทยอย่างเป็นทางการ

---

## 1. จุดเด่นและฟังก์ชันหลัก (Features)

1. **ระบบเลขที่เอกสารต่อเนื่องอัตโนมัติ (Sequential Numbering)**
   - ออกเลขที่อัตโนมัติจาก Backend ในรูปแบบ `CP-[ปี พ.ศ. 2 หลัก]-[ลำดับ 3 หลัก]` เช่น `CP-69-001`
   - ดึงค่า Prefix จากหน้า **ตั้งค่าระบบและข้อมูลบริษัท** (`/settings`) ได้แบบ Dynamic (ค่าเริ่มต้น `CP`)
2. **ระบบทำสำเนา vs ระบบสร้าง Revision (แยกกันชัดเจน 100%)**
   - **Duplicate:** ทำสำเนาเป็นเอกสารใหม่ ได้รับเลขที่เอกสารใหม่ ไม่กระทบต้นฉบับ
   - **New Revision:** ใช้เลขที่เอกสารหลักเดิม สร้าง `Rev.00`, `Rev.01`, `Rev.02`... โดยแต่ละ Revision เป็น Snapshot ข้อมูลถาวร ไม่มีการเขียนทับ
3. **ระบบเปรียบเทียบ Revision (Diff Breakdown Tool)**
   - เปรียบเทียบสอง Revision ในหน้าเดียว แสดงรายการที่เพิ่ม, ตัดออก, หรือแก้ไขราคา/ปริมาณ พร้อมคำนวณผลต่างยอดเงินสุทธิ
4. **ตารางคำนวณ BOQ แบบ Excel ในเบราว์เซอร์**
   - จัดหมวดหมู่งาน (Categories) และรายการย่อย (Items) พร้อมรองรับการนำเข้าจาก Excel
   - คำนวณค่าวัสดุ ค่าแรง ค่าดำเนินการ ส่วนลด (% หรือ ฿), VAT 7% และถอดภาษี (Inclusive/Exclusive)
   - แปลงตัวเลขเป็นตัวหนังสือภาษาไทย (BahtText) อัตโนมัติ
5. **ระบบป้องกันการบันทึกทับ (Optimistic Concurrency Locking)**
   - ตรวจสอบฟิลด์ `version` ในฐานข้อมูลและแจ้งเตือน Conflict ทันทีเมื่อมีการบันทึกซ้อนกัน
6. **ระบบพิมพ์และส่งออก PDF มาตรฐานทางการ**
   - แสดงโลโก้และหัวจดหมายของ Chang Pround Engineering (ตั้งค่าข้อมูลที่อยู่ เบอร์โทร อีเมล เลขผู้เสียภาษี และโลโก้เพิ่มเติมได้ใน `/settings`)
   - รองรับตารางหลายหน้า ลายเซ็นดิจิทัล และรูปภาพหน้างาน
7. **ระบบจัดการลูกค้า / หน่วยงาน และโครงการ**
   - จัดการรายชื่อลูกค้า/หน่วยงาน โครงการ และสถานที่ปฏิบัติงานจากศูนย์กลาง
8. **ระบบ Template มาตรฐาน, Audit Log และ Database Backup**
   - ส่งออกข้อมูลทั้งหมดของระบบเป็น JSON Backup ได้จากหน้า `/settings`

---

## 2. การตั้งค่าและ Deploy บน Coolify + PostgreSQL

1. **สร้างฐานข้อมูล PostgreSQL** ใน Coolify และคัดลอก Connection String (`DATABASE_URL`)
2. **สร้างแอปพลิเคชัน (Next.js / Node.js)** ใน Coolify และตั้งค่า Environment Variables:
   ```ini
   DATABASE_URL="postgresql://user:password@postgres-host:5432/changpround_boq?schema=public"
   JWT_SECRET="<สุ่มคีย์ลับความยาวอย่างน้อย 32 ตัวอักษร>"
   PORT=3000
   ```
3. **คำสั่ง Build & Start:**
   - Build Command: `npm run build` (รัน `prisma generate && next build`)
   - Start Command: `npm start`
4. **หลัง Deploy ครั้งแรก (รันใน Terminal ของ Container บน Coolify):**
   ```bash
   # สร้างตารางฐานข้อมูล PostgreSQL
   npx prisma db push

   # สร้างบัญชีผู้ดูแลระบบ (Admin) คนแรก
   npm run create-admin
   ```
5. เข้าสู่ระบบที่หน้าเว็บ จากนั้นไปที่เมนู **ตั้งค่าระบบและบริษัท** (`/settings`) เพื่อกรอกที่อยู่ เบอร์โทร อีเมล และเลขประจำตัวผู้เสียภาษีของบริษัทให้ครบถ้วน

> **หมายเหตุความปลอดภัย:** บนเซิร์ฟเวอร์จริง **ห้ามรัน `npm run db:seed`** (สคริปต์ดังกล่าวสำหรับทดสอบในเครื่องเท่านั้นและจะลบข้อมูลทุกตาราง) ให้ใช้ `npm run create-admin` สำหรับสร้างบัญชีผู้ดูแลระบบแรกเสมอ

---

## 3. การรันพัฒนาในเครื่อง (Local Development)

```bash
# 1. ติดตั้ง Dependencies
npm install

# 2. ตั้งค่าไฟล์ .env (อ้างอิงจาก .env.example และใส่ DATABASE_URL ของ PostgreSQL)
cp .env.example .env

# 3. สร้างตารางฐานข้อมูลและสร้างบัญชี Admin แรก
npx prisma db push
npm run create-admin

# 4. รันเซิร์ฟเวอร์พัฒนา หรือ Production Build
npm run dev
# หรือ
npm run build && npm start
```

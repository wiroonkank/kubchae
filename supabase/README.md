# ตั้งค่าฐานข้อมูลกลาง (Supabase) · I wish health

ทำครั้งเดียว ใช้เวลาประมาณ 10 นาที

1. สมัคร/เข้าสู่ระบบที่ https://supabase.com → **New project**
   - Region: Southeast Asia (Singapore)
   - ตั้งรหัสผ่านฐานข้อมูล แล้วเก็บไว้เอง (ระบบครัวไม่ต้องใช้รหัสนี้)
2. **SQL Editor → New query** → วางไฟล์ [`schema.sql`](schema.sql) ทั้งไฟล์ → **Run**
3. เพิ่มพนักงานที่มีสิทธิ์ (ทำใน SQL Editor แก้อีเมลให้ตรง):
   ```sql
   insert into public.staff(email, name, role) values
     ('owner@example.com', 'เจ้าของร้าน', 'owner'),
     ('chef@example.com',  'พ่อครัว',     'chef')
   on conflict do nothing;
   ```
4. **Authentication → Users → Add user → Create new user**
   ใส่อีเมลเดียวกับข้อ 3 ตั้งรหัสผ่าน และติ๊ก **Auto Confirm User** (ทำทีละคน)
5. **Authentication → Sign In / Providers** → ปิด **Allow new users to sign up**
   (กันคนนอกสมัครเอง ถึงสมัครได้ก็ไม่มีสิทธิ์ดูข้อมูลอยู่แล้ว เพราะไม่อยู่ในตาราง staff)
6. **Project Settings → API** → คัดลอก **Project URL** และ **anon public key**
   แล้วเปิดแอป → กดปุ่มสถานะมุมขวาบน → วางค่า → เข้าสู่ระบบ
   - หรือส่งสองค่านี้ให้ผู้พัฒนาใส่ไว้ใน `CLOUD_DEFAULT` ในไฟล์ `iwish-kitchen.html` ทุกเครื่องจะได้ไม่ต้องกรอกเอง
   - **ห้ามใช้ service_role key** บนเว็บเด็ดขาด

เครื่องแรกที่ล็อกอินจะส่งข้อมูลในเครื่องขึ้นไปเป็นข้อมูลตั้งต้น เครื่องต่อ ๆ ไปจะดึงข้อมูลกลางมาใช้
(ข้อมูลเดิมของแต่ละเครื่องถูกสำรองไว้ ดาวน์โหลดได้จากหน้าต่าง "ฐานข้อมูลกลาง")

ดูว่าใครแก้อะไรเมื่อไร: Table Editor → `change_log`

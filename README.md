# KP e-Exam Platform

แพลตฟอร์มเตรียมสอบ ก.พ. ใช้ Frontend แบบ responsive และ Cloudflare Workers + D1 สำหรับ API และข้อมูล

## Repository workflow

- Default Branch ปัจจุบัน: `feat/ai-generated-full-simulation`
- `main` ยังคงเป็นอีก branch หนึ่งและไม่ได้ถือว่าเท่ากับ Default Branch
- งานเปลี่ยนแปลงควรทำใน feature/chore branch และส่ง Pull Request เพื่อ review
- ห้ามถือว่า Preview Build หรือ CI ผ่านเป็นหลักฐานว่า Staging/Production deploy แล้ว
- ห้าม Deploy หรือแก้ Production โดยไม่มีการอนุมัติแยกต่างหาก

## Frontend

- `index.html` — application shell, navigation และ page container
- `assets/styles.css` — responsive design system สำหรับ desktop / tablet / mobile
- `js/app.js` — Dashboard, การฝึกข้อสอบ, Mock Exam, คลังข้อสอบ, ผลการสอบ และสมาชิก
- `js/config.js` — public API endpoint และ feature flags
- `_headers` — security headers เบื้องต้น

## Backend และ Authentication

- API Worker อยู่ใน `workers/api/src/`
- `auth.js` — Google OAuth, server-side session, CSRF และ logout
- `authz.js` — server-side role enforcement
- `exam-engine.js` — Attempt, question snapshot, answer handling และ server-side scoring
- `admin.js` — Admin API handlers
- `workers/api/wrangler.staging.jsonc` — แยก Staging Worker และ Staging D1 binding

Role ต้องอ่านจาก server-side session/database เท่านั้น ห้ามเชื่อ role หรือสิทธิ์ที่ส่งมาจาก Browser การซ่อนเมนู Admin ฝั่ง Frontend เป็นเพียง UX ไม่ใช่การบังคับสิทธิ์

## Exam Engine

Flow ที่ออกแบบไว้:

1. โหลดปีสอบและชุดข้อสอบจาก API
2. ตรวจ Session และสิทธิ์ก่อนสร้าง Attempt
3. Server สร้างและเก็บ Question ID Snapshot
4. Browser ส่งคำตอบผ่าน API โดยมี Session/CSRF validation
5. Server ตรวจสิทธิ์เจ้าของ Attempt และสถานะ/เวลาสอบ
6. Server คำนวณคะแนนและบันทึกผลเมื่อ Submit
7. เปิดผลสอบ/เฉลยหลัง Submit ตามเงื่อนไขของระบบ

จำนวนข้อที่ API รองรับในโค้ดปัจจุบัน ได้แก่ 10, 25, 50 และ 100 ข้อ ทั้งนี้การมีโค้ด/API ไม่ได้ยืนยันว่าทุก flow เปิดใช้งานบน Environment จริงแล้ว

## สถานะ Environment

| Environment | สิ่งที่ยืนยันได้ | ข้อจำกัด |
|---|---|---|
| Source/CI | มี Unit Tests, Auth/Session tests และ Wrangler dry-run checks | CI ผ่านไม่ใช่ Runtime E2E |
| Preview | มี Cloudflare Preview Build checks ในบาง PR | ไม่เท่ากับการ Deploy Staging |
| Staging | มี isolated Worker/D1 config และ deployment workflow | ต้องตรวจ credentials และ D1 health ก่อน deploy |
| Production | มี Worker configuration/endpoint แยก | ห้ามเปลี่ยนแปลงโดยไม่มีอนุมัติแยก |

### Staging readiness

Staging deployment workflow ต้องได้รับการยืนยัน `confirm_staging=true` และผ่านการตรวจ Staging-only target, D1 binding, required Worker secrets, dry-run, deployed health/D1 connectivity และ integration checks

จาก GitHub Actions run ที่ตรวจล่าสุดก่อนการแก้ไขเอกสาร ขั้นตรวจ required Worker secrets รายงานว่าขาด `GOOGLE_CLIENT_SECRET` และ `SESSION_SECRET` จึงหยุดก่อน Deploy ขั้นนี้ต้องแก้ใน Staging Worker ผ่านช่องทางจัดการ Secrets ที่ได้รับอนุญาต โดยไม่ใส่ค่า secret ลงใน Git, PR, README หรือ log

**การเปลี่ยนแปลง Staging, การ Apply Migration และการ Deploy ต้องขออนุมัติแยกก่อนดำเนินการทุกครั้ง** งานใน PR นี้ไม่เปลี่ยน Worker, D1, Secrets หรือ Environment Variables

## CI และการทดสอบ

Workflow `.github/workflows/exam-engine-api.yml` ทำงานเมื่อมีการเปลี่ยนแปลงใน path ที่เกี่ยวข้องบน branch ที่ใช้งานอยู่ และเมื่อเปิด/อัปเดต Pull Request

คำสั่งหลักภายใน `workers/api`:

```bash
npm install
npm test
node --test test/auth.integration.test.js test/auth-revocation.integration.test.js
```

Auth/Session integration tests ที่ระบุข้างต้นใช้ local mocks และ database stubs ไม่ใช่การทดสอบบัญชี Google หรือฐานข้อมูล Staging จริง

การทดสอบที่เรียก Preview/Staging URL จะต้องแยกจากชุด deterministic tests และใช้เฉพาะ Environment ที่ได้รับอนุมัติ ห้ามส่งคำขอที่สร้าง/แก้ไขข้อมูลไปยัง Production

## UX/UI

- เอกสาร Blueprint และ User Flows: `docs/ux-ui/`
- หน้า Login, การสมัครสมาชิก/Google Login และ consent flow ต้องเชื่อมกับ Authentication ที่ยืนยันผลจาก Server
- ก่อนเปิดระบบจริง ต้องทดสอบการยอมรับ Terms of Service และ Privacy Policy/PDPA, การบันทึก consent และการปฏิเสธ/กลับมาแก้ไขตามข้อกำหนดของระบบ

## Security

- ห้าม commit Google Client Secret, Session Secret, private keys, service tokens หรือ credentials
- ห้ามเก็บ ID token ใน `localStorage` หรือ `sessionStorage`
- ใช้ Secure/HttpOnly cookies และ server-side session ตาม implementation
- ตรวจ CORS allowlist ให้ตรงกับ Frontend origin ของ Environment นั้น
- ห้ามส่ง `correct_index` หรือเฉลยไปยัง Browser ก่อน Submit
- ตรวจ User/Admin authorization, inactive accounts, CSRF, rate limits และ error handling ก่อนเปิดใช้งานจริง
- ไม่เปิดเผยค่าของ secrets หรือข้อมูลส่วนบุคคลในรายงาน, issue, commit หรือ test logs

## Local preview

เปิด static server จาก root ของ repository:

```bash
python -m http.server 8000
```

จากนั้นเข้า `http://localhost:8000` การเปิด static preview ไม่ได้เชื่อมต่อหรือยืนยัน API Runtime โดยอัตโนมัติ

## Change and deployment policy

1. ตรวจ branch/base และไฟล์ที่จะเปลี่ยนก่อนเริ่ม
2. แยกงานเป็น branch และ PR เพื่อ review
3. รอ CI และ review ก่อน merge
4. การ Apply Migration หรือ Deploy Staging ต้องได้รับอนุมัติแยก
5. Production ต้องได้รับอนุมัติแยกต่างหากเสมอ

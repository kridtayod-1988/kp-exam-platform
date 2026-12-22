-- KP e-Exam Platform: membership packages, payment orders, and premium entitlement.
-- Apply ONLY to kp_exam_platform_staging after explicit approval.
-- No secrets, provider credentials, or production data belong in this file.

-- Catalogue of membership packages. Plans without a positive price and a
-- duration (free, enterprise) are informational only and never purchasable.
CREATE TABLE IF NOT EXISTS packages (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  tagline TEXT NOT NULL DEFAULT '',
  price_thb INTEGER NOT NULL CHECK (price_thb >= 0),
  duration_days INTEGER CHECK (duration_days IS NULL OR duration_days > 0),
  features_json TEXT NOT NULL DEFAULT '[]'
    CHECK (json_valid(features_json) AND json_type(features_json) = 'array'),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO packages (id, name, tagline, price_thb, duration_days, features_json, is_active, sort_order) VALUES
  ('free', 'Free', 'เริ่มต้นฝึกและทำความคุ้นเคยกับระบบ', 0, NULL,
   '["ฝึกข้อสอบตามโควตาที่กำหนด","ดูผลการฝึกเบื้องต้น","ประวัติการสอบและคะแนนสะสม"]', 1, 1),
  ('premium30', 'Premium 30 วัน', 'เพิ่มขีดความสามารถการฝึกและวิเคราะห์ผลเชิงลึก', 299, 30,
   '["สนามจำลองเต็มรูปแบบ 100 ข้อ","รายงานวิเคราะห์รายหมวดวิชา","ติดตามแนวโน้มคะแนนย้อนหลัง","โควตาเริ่มชุดข้อสอบสูงขึ้น"]', 1, 2),
  ('premium90', 'Premium 90 วัน', 'ช่วงเตรียมสอบเข้มข้น ราคาประหยัดกว่า', 799, 90,
   '["สิทธิ์ทั้งหมดของ Premium 30 วัน","ใช้งานต่อเนื่อง 90 วัน","เหมาะกับรอบสอบ ก.พ. ประจำปี"]', 1, 3),
  ('enterprise', 'Enterprise', 'เครื่องมือสำหรับจัดการผู้เรียนเป็นกลุ่ม', 0, NULL,
   '["จัดการสมาชิกและสิทธิ์แบบกลุ่ม","รายงานภาพรวมองค์กร","ติดต่อทีมงานสำหรับข้อเสนอ"]', 1, 4);

-- Payment orders follow a strict lifecycle:
--   pending -> awaiting_verification -> paid
--   pending | awaiting_verification -> cancelled
--   pending (past expires_at)       -> expired
--   awaiting_verification           -> rejected (admin decision)
CREATE TABLE IF NOT EXISTS payment_orders (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  package_id TEXT NOT NULL REFERENCES packages(id),
  amount_thb INTEGER NOT NULL CHECK (amount_thb >= 0),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'awaiting_verification', 'paid', 'cancelled', 'expired', 'rejected')),
  payment_method TEXT NOT NULL
    CHECK (payment_method IN ('promptpay', 'bank_transfer')),
  payment_reference TEXT,
  expires_at TEXT,
  paid_at TEXT,
  verified_by TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (status <> 'awaiting_verification' OR payment_reference IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_payment_orders_user
  ON payment_orders(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_payment_orders_status
  ON payment_orders(status, created_at DESC);

-- Append-only audit trail for every lifecycle transition. Actor is the admin
-- profile for verification decisions and the buyer for customer actions.
CREATE TABLE IF NOT EXISTS payment_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL REFERENCES payment_orders(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  event_detail TEXT,
  actor_profile_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payment_events_order
  ON payment_events(order_id, created_at DESC);

-- Premium entitlement lives on the profile so the Exam Engine and Stats can
-- check it without joining orders. premium_until stays set after downgrade so
-- the history of the entitlement window remains auditable.
ALTER TABLE profiles ADD COLUMN plan TEXT NOT NULL DEFAULT 'free'
  CHECK (plan IN ('free', 'premium', 'enterprise'));
ALTER TABLE profiles ADD COLUMN premium_until TEXT;

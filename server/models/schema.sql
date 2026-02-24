CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(200) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS bills (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  category VARCHAR(100) NOT NULL,
  due_date DATE NOT NULL,
  reminder_days INTEGER DEFAULT 3,
  payment_method VARCHAR(100),
  is_recurring BOOLEAN DEFAULT FALSE,
  frequency VARCHAR(20),
  status VARCHAR(20) DEFAULT 'unpaid',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  renewal_date DATE NOT NULL,
  last_used_date DATE NOT NULL,
  status VARCHAR(20) DEFAULT 'active',
  is_autopay BOOLEAN DEFAULT FALSE,
  billing_cycle VARCHAR(20) DEFAULT 'monthly',
  created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS is_autopay BOOLEAN DEFAULT FALSE;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS billing_cycle VARCHAR(20) DEFAULT 'monthly';

CREATE TABLE IF NOT EXISTS payments_history (
  id SERIAL PRIMARY KEY,
  bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  paid_on TIMESTAMP NOT NULL,
  amount NUMERIC(12,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bill_id INTEGER REFERENCES bills(id) ON DELETE SET NULL,
  sent_at TIMESTAMP,
  type VARCHAR(50) NOT NULL,
  endpoint TEXT,
  p256dh TEXT,
  auth TEXT
);

CREATE INDEX IF NOT EXISTS idx_bills_user_due_status
ON bills (user_id, due_date, status);

CREATE INDEX IF NOT EXISTS idx_bills_user_status
ON bills (user_id, status);

CREATE INDEX IF NOT EXISTS idx_bills_user_category
ON bills (user_id, category);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_renewal_status
ON subscriptions (user_id, renewal_date, status);

CREATE INDEX IF NOT EXISTS idx_notifications_user_type
ON notifications (user_id, type);

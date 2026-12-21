-- Smart Dairy — Migration 003: Customer Cart & Configurable Subscriptions

-- 1. Persistent Customer Shopping Cart Items
CREATE TABLE IF NOT EXISTS cart_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity NUMERIC(10,3) NOT NULL CHECK (quantity > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_cart_items_user ON cart_items(user_id);

-- 2. Customer Subscriptions (Weekly, 15-Day, Monthly)
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  address_id UUID NOT NULL REFERENCES customer_addresses(id) ON DELETE RESTRICT,
  plan_type VARCHAR(20) NOT NULL CHECK (plan_type IN ('WEEKLY', 'BIWEEKLY', 'MONTHLY')),
  monthly_mode VARCHAR(20) NOT NULL DEFAULT 'THIRTY_DAYS' CHECK (monthly_mode IN ('THIRTY_DAYS', 'CALENDAR_MONTH')),
  delivery_pattern VARCHAR(20) NOT NULL CHECK (delivery_pattern IN ('EVERY_DAY', 'SELECTED_DAYS')),
  selected_days TEXT[] NOT NULL DEFAULT '{}'::TEXT[],
  quantity NUMERIC(10,3) NOT NULL CHECK (quantity > 0),
  locked_unit_price NUMERIC(10,2) NOT NULL CHECK (locked_unit_price >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'CANCELLED', 'COMPLETED')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  consent_accepted BOOLEAN NOT NULL DEFAULT FALSE CHECK (consent_accepted = TRUE),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_customer ON subscriptions(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);

-- 3. Scheduled Deliveries per Subscription (Unique constraint prevents duplicate deliveries)
CREATE TABLE IF NOT EXISTS subscription_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id UUID NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  scheduled_date DATE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'SKIPPED', 'DELIVERED', 'CANCELLED')),
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (subscription_id, scheduled_date)
);

CREATE INDEX IF NOT EXISTS idx_sub_deliveries_date ON subscription_deliveries(scheduled_date, status);

-- RemitAI — PostgreSQL схема
-- Запуск: psql -U postgres -d remitai -f schema.sql

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── Пользователи ────────────────────────────────────────────────────────────
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  phone           VARCHAR(20)  UNIQUE NOT NULL,
  email           VARCHAR(255) UNIQUE,
  full_name       VARCHAR(255),
  country         CHAR(3)      NOT NULL DEFAULT 'UZB',  -- ISO alpha-3
  kyc_status      VARCHAR(20)  NOT NULL DEFAULT 'none'
                  CHECK (kyc_status IN ('none','pending','verified','rejected')),
  kyc_applicant_id VARCHAR(100),                        -- Sumsub ID
  referral_code   VARCHAR(10)  UNIQUE DEFAULT upper(substr(md5(random()::text), 1, 8)),
  referred_by     UUID REFERENCES users(id),
  bonus_usd       NUMERIC(10,2) NOT NULL DEFAULT 0,
  is_active       BOOLEAN      NOT NULL DEFAULT true,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ─── Коридоры (направления переводов) ────────────────────────────────────────
CREATE TABLE corridors (
  id              SERIAL PRIMARY KEY,
  code            VARCHAR(10)  UNIQUE NOT NULL,  -- 'UZS_RUB'
  from_currency   CHAR(3)      NOT NULL,
  to_currency     CHAR(3)      NOT NULL,
  is_active       BOOLEAN      NOT NULL DEFAULT true,
  min_amount_usd  NUMERIC(10,2) NOT NULL DEFAULT 10,
  max_amount_usd  NUMERIC(10,2) NOT NULL DEFAULT 5000
);

INSERT INTO corridors (code, from_currency, to_currency) VALUES
  ('UZS_RUB', 'UZS', 'RUB'),
  ('USD_RUB',  'USD', 'RUB'),
  ('USD_KRW',  'USD', 'KRW'),
  ('USD_KZT',  'USD', 'KZT');

-- ─── Провайдеры маршрутов ─────────────────────────────────────────────────────
CREATE TABLE providers (
  id              SERIAL PRIMARY KEY,
  code            VARCHAR(30)  UNIQUE NOT NULL,  -- 'usdt_sbp'
  name            VARCHAR(100) NOT NULL,
  fee_percent     NUMERIC(5,3) NOT NULL,
  fixed_fee_usd   NUMERIC(6,2) NOT NULL DEFAULT 0,
  avg_minutes     INTEGER      NOT NULL,
  is_active       BOOLEAN      NOT NULL DEFAULT true
);

INSERT INTO providers (code, name, fee_percent, fixed_fee_usd, avg_minutes) VALUES
  ('usdt_sbp',      'USDT → СБП',      0.8,  0,   15),
  ('wise',          'Wise',            3.2,  0.5, 1440),
  ('western_union', 'Western Union',   6.5,  5,   60);

-- ─── Транзакции ───────────────────────────────────────────────────────────────
CREATE TABLE transactions (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES users(id),
  corridor_id     INTEGER NOT NULL REFERENCES corridors(id),
  provider_id     INTEGER NOT NULL REFERENCES providers(id),

  amount_usd      NUMERIC(12,2) NOT NULL,
  fee_usd         NUMERIC(10,4) NOT NULL,
  net_usd         NUMERIC(12,2) NOT NULL,
  rate            NUMERIC(14,6) NOT NULL,
  received_local  NUMERIC(16,2) NOT NULL,
  to_currency     CHAR(3) NOT NULL,

  status          VARCHAR(20) NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','processing','completed','failed','refunded')),

  recipient_phone VARCHAR(20),
  recipient_name  VARCHAR(255),
  recipient_card  VARCHAR(20),    -- зашифровано в app-слое

  external_tx_id  VARCHAR(255),   -- ID транзакции у провайдера
  error_message   TEXT,

  initiated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at    TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Курсы (история) ──────────────────────────────────────────────────────────
CREATE TABLE exchange_rates (
  id              SERIAL PRIMARY KEY,
  pair            VARCHAR(10) NOT NULL,   -- 'USDT/RUB'
  rate            NUMERIC(14,6) NOT NULL,
  source          VARCHAR(20) NOT NULL DEFAULT 'binance',
  fetched_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_rates_pair_time ON exchange_rates (pair, fetched_at DESC);

-- ─── Реферальные бонусы ───────────────────────────────────────────────────────
CREATE TABLE referral_bonuses (
  id              SERIAL PRIMARY KEY,
  referrer_id     UUID NOT NULL REFERENCES users(id),
  referred_id     UUID NOT NULL REFERENCES users(id),
  bonus_usd       NUMERIC(6,2) NOT NULL DEFAULT 5.00,
  tx_id           UUID REFERENCES transactions(id),
  paid_at         TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ─── Индексы ──────────────────────────────────────────────────────────────────
CREATE INDEX idx_users_phone        ON users (phone);
CREATE INDEX idx_users_kyc          ON users (kyc_status);
CREATE INDEX idx_tx_user            ON transactions (user_id);
CREATE INDEX idx_tx_status          ON transactions (status);
CREATE INDEX idx_tx_created         ON transactions (created_at DESC);

-- ─── Auto-updated_at trigger ──────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated    BEFORE UPDATE ON users        FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_tx_updated       BEFORE UPDATE ON transactions FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─── Полезные вьюхи ───────────────────────────────────────────────────────────
CREATE VIEW v_daily_stats AS
SELECT
  date_trunc('day', created_at) AS day,
  count(*)                      AS tx_count,
  sum(amount_usd)               AS volume_usd,
  sum(fee_usd)                  AS revenue_usd,
  count(DISTINCT user_id)       AS active_users
FROM transactions
WHERE status = 'completed'
GROUP BY 1
ORDER BY 1 DESC;

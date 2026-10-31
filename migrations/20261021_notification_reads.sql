-- Run once on the production database before deploying the notification-read UI.
-- This migration only adds an independent acknowledgement table. It does not
-- alter clients, subscriptions, payments, revenue, or email delivery records.
CREATE TABLE IF NOT EXISTS notification_reads (
  chatbot_id BIGINT NOT NULL REFERENCES chatbots(id) ON DELETE CASCADE,
  notif_type TEXT NOT NULL CHECK (notif_type IN ('unpaid_balance', 'expired', 'expiring_soon')),
  cycle_key TEXT NOT NULL,
  read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (chatbot_id, notif_type, cycle_key)
);

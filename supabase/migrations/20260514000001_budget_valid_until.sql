-- Add valid_until column to budgets table for proposal expiry feature
ALTER TABLE budgets
ADD COLUMN IF NOT EXISTS valid_until DATE;

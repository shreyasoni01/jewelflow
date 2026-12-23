-- 015_rate_history_audit_metadata.sql
-- Additive audit metadata columns for metal_rate_history

ALTER TABLE `metal_rate_history`
  ADD COLUMN `data_source` VARCHAR(64) DEFAULT 'Manual',
  ADD COLUMN `market_rate` DECIMAL(14,4) NULL,
  ADD COLUMN `provider_name` VARCHAR(191) NULL,
  ADD COLUMN `provider_updated_at` VARCHAR(64) NULL,
  ADD COLUMN `api_fetched_at` VARCHAR(64) NULL,
  ADD COLUMN `ist_timestamp` VARCHAR(64) NULL,
  ADD COLUMN `approved_by` VARCHAR(191) NULL,
  ADD COLUMN `approved_at` VARCHAR(64) NULL,
  ADD COLUMN `rate_status` VARCHAR(40) DEFAULT 'Approved';

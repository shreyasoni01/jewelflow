-- =============================================================================
-- Migration 010: Optional Customer 12-Digit Aadhaar Column & Search Index
-- Standard MySQL 8 & MariaDB compatible; executed idempotently by runner
-- Non-destructive & preserves all existing customer PAN and Aadhaar records
-- =============================================================================

SET NAMES utf8mb4;

ALTER TABLE `customers`
  ADD COLUMN `aadhaar` VARCHAR(12) NULL AFTER `gstin`;

ALTER TABLE `customers`
  ADD INDEX `idx_customers_aadhaar` (`aadhaar`);


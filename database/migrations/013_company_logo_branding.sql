-- =============================================================================
-- Migration 013: Company Logo Branding (MySQL 8.4 LTS)
-- =============================================================================
-- Restores parity with historical migration 013_company_logo_branding:
-- Ensures `companies.logo_url` exists and backfills NULL/blank values with the
-- official Bansi Jewellers logo asset path. Idempotent and non-destructive.
-- =============================================================================

ALTER TABLE `companies`
  ADD COLUMN `logo_url` VARCHAR(500) NULL
  DEFAULT '/assets/aistudio/Screenshot_2026-12-12_155021_0db657b3.png';

UPDATE `companies`
SET `logo_url` = '/assets/aistudio/Screenshot_2026-12-12_155021_0db657b3.png'
WHERE `logo_url` IS NULL OR TRIM(`logo_url`) = '';

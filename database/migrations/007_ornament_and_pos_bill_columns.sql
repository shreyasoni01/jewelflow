-- JewelFlow ERP Migration 007: 15-Column Ornament & POS Custom Bill Fields
-- Safe, additive, backward-compatible migration for MariaDB (XAMPP) & MySQL 8.
-- Preserves all existing ornament, invoice, and non-stock order records and IDs.

USE `newjewel`;

ALTER TABLE `ornaments`
  ADD COLUMN IF NOT EXISTS `quantity` DECIMAL(14,4) NOT NULL DEFAULT 1 AFTER `net_weight`,
  ADD COLUMN IF NOT EXISTS `metal_rate` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `quantity`,
  ADD COLUMN IF NOT EXISTS `metal_amount` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `metal_rate`,
  ADD COLUMN IF NOT EXISTS `hallmark_charge` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `stone_cost`,
  ADD COLUMN IF NOT EXISTS `item_discount` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `other_cost`,
  ADD COLUMN IF NOT EXISTS `remarks` TEXT NULL AFTER `description`;

ALTER TABLE `non_stock_orders`
  ADD COLUMN IF NOT EXISTS `metal_amount` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `rate_per_gm`,
  ADD COLUMN IF NOT EXISTS `hallmark_charge` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `stone_value`,
  ADD COLUMN IF NOT EXISTS `other_charges` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `hallmark_charge`;

UPDATE `ornaments`
SET `quantity` = 1
WHERE `quantity` IS NULL OR `quantity` <= 0;

UPDATE `non_stock_orders`
SET `metal_amount` = ROUND(`net_weight` * GREATEST(1, COALESCE(`quantity`, 1)) * `rate_per_gm`, 2)
WHERE (`metal_amount` IS NULL OR `metal_amount` = 0) AND `net_weight` > 0 AND `rate_per_gm` > 0;

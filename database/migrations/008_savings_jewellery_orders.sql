-- JewelFlow ERP Migration 008: Customer Savings Made-to-Order Jewellery Orders, Old Gold Exchange & Advance Payments
-- Safe, additive, idempotent migration targeting database `newjewel`.
-- Compatible with MySQL 5.7+ / MySQL 8.0+ / MariaDB 10.4+ (XAMPP). Zero DROP statements; preserves all existing records.

USE `newjewel`;

CREATE TABLE IF NOT EXISTS `customer_jewellery_orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_no` VARCHAR(48) NOT NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `branch_id` BIGINT UNSIGNED NOT NULL,
  `saving_account_id` BIGINT UNSIGNED NULL,
  `order_date` VARCHAR(20) NOT NULL,
  `expected_delivery_date` VARCHAR(20) NULL,
  `item_name` VARCHAR(255) NOT NULL,
  `category_name` VARCHAR(120) NULL,
  `hsn_code` VARCHAR(20) NOT NULL DEFAULT '7113',
  `huid` VARCHAR(48) NULL,
  `metal_name` VARCHAR(60) NOT NULL DEFAULT 'Gold',
  `purity_name` VARCHAR(40) NOT NULL DEFAULT '22K',
  `quantity` DECIMAL(12,3) NOT NULL DEFAULT 1.000,
  `gross_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `net_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `rate_per_gm` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `metal_amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `making_charge` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `hallmark_charge` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `stone_charge` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `extra_charge` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `discount_amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `taxable_amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `gst_rate` DECIMAL(6,2) NOT NULL DEFAULT 3.00,
  `gst_amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `total_amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `old_gold_adjusted` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `saving_adjusted` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `advance_paid` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `remaining_balance` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `status` VARCHAR(32) NOT NULL DEFAULT 'Pending',
  `remarks` TEXT NULL,
  `final_invoice_id` BIGINT UNSIGNED NULL,
  `delivered_at` DATETIME NULL,
  `created_by` VARCHAR(120) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cjo_order_no` (`order_no`),
  UNIQUE KEY `uq_cjo_final_invoice` (`final_invoice_id`),
  KEY `idx_cjo_customer_status` (`customer_id`, `status`),
  KEY `idx_cjo_branch_date` (`branch_id`, `order_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_order_old_gold` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT UNSIGNED NOT NULL,
  `old_gold_exchange_id` BIGINT UNSIGNED NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `branch_id` BIGINT UNSIGNED NOT NULL,
  `exchange_no` VARCHAR(48) NOT NULL,
  `metal_type` VARCHAR(40) NOT NULL DEFAULT 'Gold',
  `purity_label` VARCHAR(40) NOT NULL DEFAULT '22K',
  `purity_percent` DECIMAL(6,2) NOT NULL DEFAULT 91.60,
  `gross_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `stone_deduction_wt` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `net_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `applicable_rate` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `gross_value` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `melting_loss_percent` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `testing_deduction` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `final_exchange_amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `notes` TEXT NULL,
  `created_by` VARCHAR(120) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_coog_order` (`order_id`),
  KEY `idx_coog_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_order_payments` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT UNSIGNED NOT NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `branch_id` BIGINT UNSIGNED NOT NULL,
  `payment_source` VARCHAR(24) NOT NULL DEFAULT 'Advance',
  `saving_account_id` BIGINT UNSIGNED NULL,
  `saving_txn_id` BIGINT UNSIGNED NULL,
  `payment_id` BIGINT UNSIGNED NULL,
  `voucher_no` VARCHAR(48) NOT NULL,
  `amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `payment_mode` VARCHAR(32) NOT NULL DEFAULT 'Cash',
  `payment_date` VARCHAR(20) NOT NULL,
  `reference_no` VARCHAR(120) NULL,
  `idempotency_key` VARCHAR(120) NULL,
  `remarks` TEXT NULL,
  `created_by` VARCHAR(120) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cop_idempotency` (`idempotency_key`),
  KEY `idx_cop_order` (`order_id`),
  KEY `idx_cop_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`)
VALUES ('008', '008_savings_jewellery_orders', 'cjo008additive01');

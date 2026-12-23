-- =============================================================================
-- Migration 019: Multi-Tenant SaaS Foundation (MySQL 8.4 LTS)
-- =============================================================================
-- Prepares JewelFlow ERP for commercial multi-tenant SaaS operation while
-- preserving 100% of existing single-tenant IDs, foreign keys, and data by
-- assigning existing records to tenant_id = 1 (Bansi Jewellers).
--
-- Supports 2-5+ branches per tenant via `tenant_subscriptions.max_branches`
-- and composite `(tenant_id, ...)` indexes on core operational tables.
-- =============================================================================

CREATE TABLE IF NOT EXISTS `tenants` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_code` VARCHAR(64) NOT NULL,
  `business_name` VARCHAR(200) NOT NULL,
  `legal_name` VARCHAR(200) NULL,
  `gstin` VARCHAR(20) NULL,
  `timezone` VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata',
  `currency_code` VARCHAR(8) NOT NULL DEFAULT 'INR',
  `status` ENUM('trial','active','suspended','cancelled') NOT NULL DEFAULT 'active',
  `max_branches` INT UNSIGNED NOT NULL DEFAULT 5,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tenants_code` (`tenant_code`),
  KEY `idx_tenants_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tenant_subscriptions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `tenant_id` BIGINT UNSIGNED NOT NULL,
  `plan_code` VARCHAR(64) NOT NULL DEFAULT 'enterprise',
  `max_branches` INT UNSIGNED NOT NULL DEFAULT 5,
  `max_users` INT UNSIGNED NOT NULL DEFAULT 25,
  `billing_cycle` ENUM('monthly','annual','custom') NOT NULL DEFAULT 'annual',
  `status` ENUM('trial','active','past_due','cancelled') NOT NULL DEFAULT 'active',
  `starts_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `renews_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tsub_tenant` (`tenant_id`),
  KEY `idx_tsub_status` (`status`),
  CONSTRAINT `fk_tsub_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `tenants` (`id`, `tenant_code`, `business_name`, `legal_name`, `timezone`, `currency_code`, `status`, `max_branches`)
VALUES (1, 'BANSI-JMN', 'Bansi Jewellers', 'Bansi Jewellers', 'Asia/Kolkata', 'INR', 'active', 5);

INSERT IGNORE INTO `tenant_subscriptions` (`id`, `tenant_id`, `plan_code`, `max_branches`, `max_users`, `billing_cycle`, `status`)
VALUES (1, 1, 'founding-owner', 5, 50, 'annual', 'active');

-- Platform Super Admin flag (distinct from per-tenant Owner / Managing Director)
ALTER TABLE `users`
  ADD COLUMN `is_super_admin` TINYINT(1) NOT NULL DEFAULT 0;

-- Tenant scoping columns + composite indexes across core multi-tenant entities
ALTER TABLE `companies` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `companies` ADD INDEX `idx_companies_tenant` (`tenant_id`);

ALTER TABLE `branches` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `branches` ADD INDEX `idx_branches_tenant` (`tenant_id`);

ALTER TABLE `warehouses` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `warehouses` ADD INDEX `idx_warehouses_tenant_branch` (`tenant_id`, `branch_id`);

ALTER TABLE `users` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `users` ADD INDEX `idx_users_tenant` (`tenant_id`);

ALTER TABLE `roles` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `roles` ADD INDEX `idx_roles_tenant` (`tenant_id`);

ALTER TABLE `customers` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `customers` ADD INDEX `idx_customers_tenant` (`tenant_id`);

ALTER TABLE `suppliers` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `suppliers` ADD INDEX `idx_suppliers_tenant` (`tenant_id`);

ALTER TABLE `karigars` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `karigars` ADD INDEX `idx_karigars_tenant` (`tenant_id`);

ALTER TABLE `ornaments` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `ornaments` ADD INDEX `idx_ornaments_tenant_branch_status` (`tenant_id`, `branch_id`, `status`);

ALTER TABLE `ornament_label_settings` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `ornament_label_settings` ADD INDEX `idx_ols_tenant` (`tenant_id`);

ALTER TABLE `sales_invoices` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `sales_invoices` ADD INDEX `idx_sales_inv_tenant_branch_date` (`tenant_id`, `branch_id`, `invoice_date`);

ALTER TABLE `quotations` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `quotations` ADD INDEX `idx_quotations_tenant_branch` (`tenant_id`, `branch_id`);

ALTER TABLE `purchases` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `purchases` ADD INDEX `idx_purchases_tenant_branch` (`tenant_id`, `branch_id`);

ALTER TABLE `purchase_orders` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `purchase_orders` ADD INDEX `idx_po_tenant_branch` (`tenant_id`, `branch_id`);

ALTER TABLE `repair_orders` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `repair_orders` ADD INDEX `idx_repair_orders_tenant_branch` (`tenant_id`, `branch_id`);

ALTER TABLE `repairs` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `repairs` ADD INDEX `idx_repairs_tenant_branch` (`tenant_id`, `branch_id`);

ALTER TABLE `stock_transactions` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `stock_transactions` ADD INDEX `idx_stock_txns_tenant_branch` (`tenant_id`, `branch_id`);

ALTER TABLE `stock_transfers` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `stock_transfers` ADD INDEX `idx_stock_transfers_tenant` (`tenant_id`);

ALTER TABLE `customer_saving_accounts` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `customer_saving_accounts` ADD INDEX `idx_csa_tenant_branch` (`tenant_id`, `branch_id`);

ALTER TABLE `payments` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `payments` ADD INDEX `idx_payments_tenant` (`tenant_id`);

ALTER TABLE `receipts` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `receipts` ADD INDEX `idx_receipts_tenant` (`tenant_id`);

ALTER TABLE `expenses` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `expenses` ADD INDEX `idx_expenses_tenant_branch` (`tenant_id`, `branch_id`);

ALTER TABLE `notifications` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `notifications` ADD INDEX `idx_notifications_tenant` (`tenant_id`);

ALTER TABLE `audit_logs` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `audit_logs` ADD INDEX `idx_audit_logs_tenant` (`tenant_id`);

ALTER TABLE `accounting_periods` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `accounting_periods` ADD INDEX `idx_acct_periods_tenant` (`tenant_id`);

ALTER TABLE `financial_years` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `financial_years` ADD INDEX `idx_fy_tenant` (`tenant_id`);

ALTER TABLE `numbering_sequences` ADD COLUMN `tenant_id` BIGINT UNSIGNED NOT NULL DEFAULT 1;
ALTER TABLE `numbering_sequences` ADD INDEX `idx_num_seq_tenant_module` (`tenant_id`, `module_code`, `financial_year`);

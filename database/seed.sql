-- =============================================================================
-- JEWELFLOW SMART JEWELLERY ERP — INITIAL MYSQL / MARIADB SEED DATA
-- Run after importing database/schema.sql
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
USE newjewel;

-- Seed: companies (1 rows)
INSERT IGNORE INTO `companies` (`id`, `name`, `legal_name`, `gstin`, `pan`, `hm_license_no`, `phone`, `email`, `address`, `created_at`) VALUES (1, 'Bansi Jewellers', 'Bansi Jewellers', '24ARPG6854G1ZD', 'ARPG6854G', '799027908', '+91 97120 50447, +91 98252 43727', 'bansijewellers4@gmail.com', 'Old Chandi Bazar, Jamnagar 3610001', '2026-11-19 17:20:47');

-- Seed: branches (1 row)
INSERT IGNORE INTO `branches` (`id`, `company_id`, `code`, `name`, `city`, `state`, `phone`, `is_main`, `is_active`, `created_at`) VALUES (1, 1, 'JMN-MAIN', 'Jamnagar Showroom', 'Jamnagar', 'Gujarat', '+91 97120 50447', 1, 1, '2026-11-19 17:20:47');

-- Seed: warehouses (1 row)
INSERT IGNORE INTO `warehouses` (`id`, `branch_id`, `code`, `name`, `location_type`, `is_active`) VALUES (1, 1, 'WH-JMN-01', 'Jamnagar Main Vault', 'High Security Vault', 1);

-- Seed: warehouse_locations (2 rows)
INSERT IGNORE INTO `warehouse_locations` (`id`, `warehouse_id`, `code`, `name`, `rack_no`, `tray_no`, `security_zone`, `is_active`, `created_at`) VALUES (1, 1, 'WH-JMN-01-LOC1', 'Jamnagar Main Vault Tray A1', 'R-01', 'T-01', 'Zone-A High Security', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `warehouse_locations` (`id`, `warehouse_id`, `code`, `name`, `rack_no`, `tray_no`, `security_zone`, `is_active`, `created_at`) VALUES (2, 1, 'WH-JMN-01-LOC2', 'Jamnagar Main Vault Bullion Locker', 'R-02', 'T-04', 'Bullion Locker', 1, '2026-11-20 09:18:47');

-- Seed: roles (4 rows)
INSERT IGNORE INTO `roles` (`id`, `code`, `name`, `description`, `permissions_json`) VALUES (1, 'OWNER', 'Owner / Managing Director', 'Full ERP access including approvals, rates, accounting, and profit analysis', '["view","create","update","delete","approve","print","export"]');
INSERT IGNORE INTO `roles` (`id`, `code`, `name`, `description`, `permissions_json`) VALUES (2, 'BRANCH_MGR', 'Branch Manager', 'Branch operations, inventory transfers, rate updates, and discount approvals', '["view","create","update","approve","print","export"]');
INSERT IGNORE INTO `roles` (`id`, `code`, `name`, `description`, `permissions_json`) VALUES (3, 'SALES_EXEC', 'Sales Executive', 'POS billing, quotations, customer lookup, and repair intake', '["view","create","print"]');
INSERT IGNORE INTO `roles` (`id`, `code`, `name`, `description`, `permissions_json`) VALUES (4, 'ACCOUNTANT', 'Chartered Accountant', 'Double-entry ledger, GST registers, trial balance, and expense audit', '["view","create","update","print","export"]');

-- Seed: permissions (7 rows)
INSERT IGNORE INTO `permissions` (`id`, `code`, `name`, `module`, `description`, `is_active`) VALUES (1, 'view', 'View Records', 'Core', 'Read access across assigned ERP modules', 1);
INSERT IGNORE INTO `permissions` (`id`, `code`, `name`, `module`, `description`, `is_active`) VALUES (2, 'create', 'Create Records', 'Core', 'Create new transactions and master entries', 1);
INSERT IGNORE INTO `permissions` (`id`, `code`, `name`, `module`, `description`, `is_active`) VALUES (3, 'update', 'Update Records', 'Core', 'Modify existing records and statuses', 1);
INSERT IGNORE INTO `permissions` (`id`, `code`, `name`, `module`, `description`, `is_active`) VALUES (4, 'delete', 'Delete / Deactivate', 'Core', 'Deactivate master data or cancel drafts', 1);
INSERT IGNORE INTO `permissions` (`id`, `code`, `name`, `module`, `description`, `is_active`) VALUES (5, 'approve', 'Approve Workflows', 'Security', 'Approve rates, audits, discounts, and cancellations', 1);
INSERT IGNORE INTO `permissions` (`id`, `code`, `name`, `module`, `description`, `is_active`) VALUES (6, 'print', 'Print Documents', 'Core', 'Print GST tax invoices and QR certificates', 1);
INSERT IGNORE INTO `permissions` (`id`, `code`, `name`, `module`, `description`, `is_active`) VALUES (7, 'export', 'Export Data', 'Reports', 'Export CSV, Excel, and backup snapshots', 1);

-- Seed: role_permissions (21 rows)
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (1, 1, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (2, 1, 2, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (3, 1, 3, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (4, 1, 4, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (5, 1, 5, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (6, 1, 6, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (7, 1, 7, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (8, 2, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (9, 2, 2, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (10, 2, 3, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (11, 2, 5, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (12, 2, 6, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (13, 2, 7, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (14, 3, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (15, 3, 2, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (16, 3, 6, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (17, 4, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (18, 4, 2, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (19, 4, 3, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (20, 4, 6, '2026-11-20 09:18:47');
INSERT IGNORE INTO `role_permissions` (`id`, `role_id`, `permission_id`, `granted_at`) VALUES (21, 4, 7, '2026-11-20 09:18:47');

-- Seed: users (3 rows)
INSERT IGNORE INTO `users` (`id`, `company_id`, `branch_id`, `role_id`, `username`, `email`, `full_name`, `password_hash`, `phone`, `is_active`, `last_login_at`, `created_at`) VALUES (1, 1, 1, 1, 'ankitbhai.soni', 'owner@jewelflow.in', 'Ankitbhai Soni', '$2b$10$lNoPR94B5ex1vYYOIaEYqemRg7Q3zWdA0LKYEELDctqjGvk/Ont4W', '+91 97120 50447', 1, '2026-11-20 08:27:03', '2026-11-19 17:20:47');
INSERT IGNORE INTO `users` (`id`, `company_id`, `branch_id`, `role_id`, `username`, `email`, `full_name`, `password_hash`, `phone`, `is_active`, `last_login_at`, `created_at`) VALUES (3, 1, 1, 3, 'ankit.sales', 'sales@jewelflow.in', 'Ankitbhai Soni', '$2b$10$lNoPR94B5ex1vYYOIaEYqemRg7Q3zWdA0LKYEELDctqjGvk/Ont4W', '+91 98252 43727', 1, NULL, '2026-11-19 17:20:47');
INSERT IGNORE INTO `users` (`id`, `company_id`, `branch_id`, `role_id`, `username`, `email`, `full_name`, `password_hash`, `phone`, `is_active`, `last_login_at`, `created_at`) VALUES (4, 1, 1, 4, 'ankit.accounts', 'accountant@jewelflow.in', 'Ankitbhai Soni', '$2b$10$lNoPR94B5ex1vYYOIaEYqemRg7Q3zWdA0LKYEELDctqjGvk/Ont4W', '+91 97120 50447', 1, NULL, '2026-11-19 17:20:47');

-- Seed: user_roles (3 rows)
INSERT IGNORE INTO `user_roles` (`id`, `user_id`, `role_id`, `is_primary`, `assigned_at`) VALUES (1, 1, 1, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `user_roles` (`id`, `user_id`, `role_id`, `is_primary`, `assigned_at`) VALUES (3, 3, 3, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `user_roles` (`id`, `user_id`, `role_id`, `is_primary`, `assigned_at`) VALUES (4, 4, 4, 1, '2026-11-20 09:18:47');

-- Seed: user_branches (3 rows)
INSERT IGNORE INTO `user_branches` (`id`, `user_id`, `branch_id`, `is_default`, `assigned_at`) VALUES (1, 1, 1, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `user_branches` (`id`, `user_id`, `branch_id`, `is_default`, `assigned_at`) VALUES (5, 3, 1, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `user_branches` (`id`, `user_id`, `branch_id`, `is_default`, `assigned_at`) VALUES (6, 4, 1, 1, '2026-11-20 09:18:47');

-- Seed: metals (3 rows)
INSERT IGNORE INTO `metals` (`id`, `code`, `name`, `unit`, `is_active`, `image_url`) VALUES (1, 'AU', 'Gold', 'gm', 1, NULL);
INSERT IGNORE INTO `metals` (`id`, `code`, `name`, `unit`, `is_active`, `image_url`) VALUES (2, 'AG', 'Silver', 'gm', 1, NULL);
INSERT IGNORE INTO `metals` (`id`, `code`, `name`, `unit`, `is_active`, `image_url`) VALUES (3, 'PT', 'Platinum', 'gm', 1, NULL);

-- Seed: metal_master (3 rows)
INSERT IGNORE INTO `metal_master` (`id`, `code`, `name`, `unit`, `image_url`, `description`, `is_active`, `created_at`) VALUES (1, 'AU', 'Gold', 'gm', NULL, 'Gold Bullion & Ornament Metal', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `metal_master` (`id`, `code`, `name`, `unit`, `image_url`, `description`, `is_active`, `created_at`) VALUES (2, 'AG', 'Silver', 'gm', NULL, 'Silver Bullion & Ornament Metal', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `metal_master` (`id`, `code`, `name`, `unit`, `image_url`, `description`, `is_active`, `created_at`) VALUES (3, 'PT', 'Platinum', 'gm', NULL, 'Platinum Bullion & Ornament Metal', 1, '2026-11-20 09:18:47');

-- Seed: purities (7 rows)
INSERT IGNORE INTO `purities` (`id`, `metal_id`, `code`, `name`, `fineness`, `is_active`) VALUES (1, 1, '24K', '24K Fine Gold (999)', 0.999, 1);
INSERT IGNORE INTO `purities` (`id`, `metal_id`, `code`, `name`, `fineness`, `is_active`) VALUES (2, 1, '22K', '22K BIS Hallmarked (916)', 0.916, 1);
INSERT IGNORE INTO `purities` (`id`, `metal_id`, `code`, `name`, `fineness`, `is_active`) VALUES (3, 1, '18K', '18K Diamond Grade (750)', 0.75, 1);
INSERT IGNORE INTO `purities` (`id`, `metal_id`, `code`, `name`, `fineness`, `is_active`) VALUES (4, 1, '14K', '14K Contemporary (585)', 0.585, 1);
INSERT IGNORE INTO `purities` (`id`, `metal_id`, `code`, `name`, `fineness`, `is_active`) VALUES (5, 2, '999S', '999 Fine Silver', 0.999, 1);
INSERT IGNORE INTO `purities` (`id`, `metal_id`, `code`, `name`, `fineness`, `is_active`) VALUES (6, 2, '925S', '925 Sterling Silver', 0.925, 1);
INSERT IGNORE INTO `purities` (`id`, `metal_id`, `code`, `name`, `fineness`, `is_active`) VALUES (7, 3, '950PT', '950 Platinum', 0.95, 1);
INSERT IGNORE INTO `purities` (`id`, `metal_id`, `code`, `name`, `fineness`, `is_active`) VALUES (8, 2, '900S', 'Silver 900 (Coin Silver)', 0.9, 1);
INSERT IGNORE INTO `purities` (`id`, `metal_id`, `code`, `name`, `fineness`, `is_active`) VALUES (9, 1, '20K', '20K (833 Gold)', 0.833, 1);

-- Seed: purity_master (9 rows)
INSERT IGNORE INTO `purity_master` (`id`, `metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`, `created_at`) VALUES (1, 1, '24K', '24K Fine Gold (999)', 0.999, '24K', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `purity_master` (`id`, `metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`, `created_at`) VALUES (2, 1, '22K', '22K BIS Hallmarked (916)', 0.916, '22K', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `purity_master` (`id`, `metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`, `created_at`) VALUES (3, 1, '18K', '18K Diamond Grade (750)', 0.75, '18K', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `purity_master` (`id`, `metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`, `created_at`) VALUES (4, 1, '14K', '14K Contemporary (585)', 0.585, '14K', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `purity_master` (`id`, `metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`, `created_at`) VALUES (5, 2, '999S', '999 Fine Silver', 0.999, '999S', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `purity_master` (`id`, `metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`, `created_at`) VALUES (6, 2, '925S', '925 Sterling Silver', 0.925, '925S', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `purity_master` (`id`, `metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`, `created_at`) VALUES (7, 3, '950PT', '950 Platinum', 0.95, '950PT', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `purity_master` (`id`, `metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`, `created_at`) VALUES (8, 2, '900S', 'Silver 900 (Coin Silver)', 0.9, '900S', 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `purity_master` (`id`, `metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`, `created_at`) VALUES (9, 1, '20K', '20K (833 Gold)', 0.833, '20K', 1, '2026-11-20 09:18:47');

-- Seed: categories (5 rows)
INSERT IGNORE INTO `categories` (`id`, `code`, `name`, `hsn_code`, `default_making_type`, `default_making_value`, `is_active`) VALUES (1, 'NCK', 'Necklaces & Chokers', '7113', 'per_gram', 850, 1);
INSERT IGNORE INTO `categories` (`id`, `code`, `name`, `hsn_code`, `default_making_type`, `default_making_value`, `is_active`) VALUES (2, 'RNG', 'Rings & Solitaires', '7113', 'per_gram', 950, 1);
INSERT IGNORE INTO `categories` (`id`, `code`, `name`, `hsn_code`, `default_making_type`, `default_making_value`, `is_active`) VALUES (3, 'BNG', 'Bangles & Kadas', '7113', 'per_gram', 720, 1);
INSERT IGNORE INTO `categories` (`id`, `code`, `name`, `hsn_code`, `default_making_type`, `default_making_value`, `is_active`) VALUES (4, 'ERG', 'Earrings & Jhumkas', '7113', 'per_gram', 680, 1);
INSERT IGNORE INTO `categories` (`id`, `code`, `name`, `hsn_code`, `default_making_type`, `default_making_value`, `is_active`) VALUES (5, 'BLN', 'Bullion Coins & Bars', '7108', 'flat', 250, 1);

-- Seed: category_master (5 rows)
INSERT IGNORE INTO `category_master` (`id`, `code`, `name`, `hsn_code`, `default_making_type`, `default_making_value`, `image_url`, `is_active`, `created_at`) VALUES (1, 'NCK', 'Necklaces & Chokers', '7113', 'per_gram', 850, NULL, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `category_master` (`id`, `code`, `name`, `hsn_code`, `default_making_type`, `default_making_value`, `image_url`, `is_active`, `created_at`) VALUES (2, 'RNG', 'Rings & Solitaires', '7113', 'per_gram', 950, NULL, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `category_master` (`id`, `code`, `name`, `hsn_code`, `default_making_type`, `default_making_value`, `image_url`, `is_active`, `created_at`) VALUES (3, 'BNG', 'Bangles & Kadas', '7113', 'per_gram', 720, NULL, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `category_master` (`id`, `code`, `name`, `hsn_code`, `default_making_type`, `default_making_value`, `image_url`, `is_active`, `created_at`) VALUES (4, 'ERG', 'Earrings & Jhumkas', '7113', 'per_gram', 680, NULL, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `category_master` (`id`, `code`, `name`, `hsn_code`, `default_making_type`, `default_making_value`, `image_url`, `is_active`, `created_at`) VALUES (5, 'BLN', 'Bullion Coins & Bars', '7108', 'flat', 250, NULL, 1, '2026-11-20 09:18:47');

-- Seed: subcategories (4 rows)
INSERT IGNORE INTO `subcategories` (`id`, `category_id`, `code`, `name`, `is_active`, `image_url`) VALUES (1, 1, 'CHK', 'Heritage Chokers', 1, NULL);
INSERT IGNORE INTO `subcategories` (`id`, `category_id`, `code`, `name`, `is_active`, `image_url`) VALUES (2, 2, 'SOL', 'Diamond Solitaires', 1, NULL);
INSERT IGNORE INTO `subcategories` (`id`, `category_id`, `code`, `name`, `is_active`, `image_url`) VALUES (3, 3, 'JAD', 'Jadau Kadas', 1, NULL);
INSERT IGNORE INTO `subcategories` (`id`, `category_id`, `code`, `name`, `is_active`, `image_url`) VALUES (4, 4, 'JHM', 'Filigree Jhumkas', 1, NULL);

-- Seed: subcategory_master (4 rows)
INSERT IGNORE INTO `subcategory_master` (`id`, `category_id`, `code`, `name`, `image_url`, `is_active`, `created_at`) VALUES (1, 1, 'CHK', 'Heritage Chokers', NULL, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `subcategory_master` (`id`, `category_id`, `code`, `name`, `image_url`, `is_active`, `created_at`) VALUES (2, 2, 'SOL', 'Diamond Solitaires', NULL, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `subcategory_master` (`id`, `category_id`, `code`, `name`, `image_url`, `is_active`, `created_at`) VALUES (3, 3, 'JAD', 'Jadau Kadas', NULL, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `subcategory_master` (`id`, `category_id`, `code`, `name`, `image_url`, `is_active`, `created_at`) VALUES (4, 4, 'JHM', 'Filigree Jhumkas', NULL, 1, '2026-11-20 09:18:47');

-- Seed: unit_master (4 rows)
INSERT IGNORE INTO `unit_master` (`id`, `code`, `name`, `symbol`, `description`, `image_url`, `conversion_factor`, `is_active`) VALUES (1, 'GM', 'Grams', 'g', 'Standard metric weight for precious metals', NULL, 1, 1);
INSERT IGNORE INTO `unit_master` (`id`, `code`, `name`, `symbol`, `description`, `image_url`, `conversion_factor`, `is_active`) VALUES (2, 'CT', 'Carats', 'ct', 'Gemstone & diamond weight (1 ct = 0.200 gm)', NULL, 0.2, 1);
INSERT IGNORE INTO `unit_master` (`id`, `code`, `name`, `symbol`, `description`, `image_url`, `conversion_factor`, `is_active`) VALUES (3, 'KG', 'Kilograms', 'kg', 'Bulk silver & refinery bullion', NULL, 1000, 1);
INSERT IGNORE INTO `unit_master` (`id`, `code`, `name`, `symbol`, `description`, `image_url`, `conversion_factor`, `is_active`) VALUES (4, 'PCS', 'Pieces', 'pcs', 'Unit piece count for finished ornaments', NULL, 1, 1);

-- Seed: stones (4 rows)
INSERT IGNORE INTO `stones` (`id`, `code`, `name`, `shape`, `color`, `grade`, `unit`, `default_rate`, `is_active`, `image_url`) VALUES (1, 'STN-DIA', 'Natural Diamond', 'Round Brilliant', 'E-F', 'VVS1', 'ct', 68000, 1, NULL);
INSERT IGNORE INTO `stones` (`id`, `code`, `name`, `shape`, `color`, `grade`, `unit`, `default_rate`, `is_active`, `image_url`) VALUES (2, 'STN-EMR', 'Zambian Emerald', 'Oval Cabochon', 'Vivid Green', 'AAA', 'ct', 14500, 1, NULL);
INSERT IGNORE INTO `stones` (`id`, `code`, `name`, `shape`, `color`, `grade`, `unit`, `default_rate`, `is_active`, `image_url`) VALUES (3, 'STN-RBY', 'Burmese Ruby', 'Cushion', 'Pigeon Blood', 'AAA', 'ct', 18000, 1, NULL);
INSERT IGNORE INTO `stones` (`id`, `code`, `name`, `shape`, `color`, `grade`, `unit`, `default_rate`, `is_active`, `image_url`) VALUES (4, 'STN-PRL', 'Basra Freshwater Pearl', 'Drop', 'Ivory Lustre', 'AA+', 'ct', 1200, 1, NULL);

-- Seed: stone_master (4 rows)
INSERT IGNORE INTO `stone_master` (`id`, `code`, `name`, `shape`, `color`, `grade`, `unit`, `default_rate`, `image_url`, `is_active`, `created_at`) VALUES (1, 'STN-DIA', 'Natural Diamond', 'Round Brilliant', 'E-F', 'VVS1', 'ct', 68000, NULL, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `stone_master` (`id`, `code`, `name`, `shape`, `color`, `grade`, `unit`, `default_rate`, `image_url`, `is_active`, `created_at`) VALUES (2, 'STN-EMR', 'Zambian Emerald', 'Oval Cabochon', 'Vivid Green', 'AAA', 'ct', 14500, NULL, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `stone_master` (`id`, `code`, `name`, `shape`, `color`, `grade`, `unit`, `default_rate`, `image_url`, `is_active`, `created_at`) VALUES (3, 'STN-RBY', 'Burmese Ruby', 'Cushion', 'Pigeon Blood', 'AAA', 'ct', 18000, NULL, 1, '2026-11-20 09:18:47');
INSERT IGNORE INTO `stone_master` (`id`, `code`, `name`, `shape`, `color`, `grade`, `unit`, `default_rate`, `image_url`, `is_active`, `created_at`) VALUES (4, 'STN-PRL', 'Basra Freshwater Pearl', 'Drop', 'Ivory Lustre', 'AA+', 'ct', 1200, NULL, 1, '2026-11-20 09:18:47');

-- Seed: stone_shape_master (5 rows)
INSERT IGNORE INTO `stone_shape_master` (`id`, `code`, `name`, `description`, `is_active`) VALUES (1, 'RND', 'Round Brilliant', NULL, 1);
INSERT IGNORE INTO `stone_shape_master` (`id`, `code`, `name`, `description`, `is_active`) VALUES (2, 'OVL', 'Oval', NULL, 1);
INSERT IGNORE INTO `stone_shape_master` (`id`, `code`, `name`, `description`, `is_active`) VALUES (3, 'PRN', 'Princess', NULL, 1);
INSERT IGNORE INTO `stone_shape_master` (`id`, `code`, `name`, `description`, `is_active`) VALUES (4, 'EMR', 'Emerald Cut', NULL, 1);
INSERT IGNORE INTO `stone_shape_master` (`id`, `code`, `name`, `description`, `is_active`) VALUES (5, 'CAB', 'Cabochon', NULL, 1);

-- Seed: stone_color_master (4 rows)
INSERT IGNORE INTO `stone_color_master` (`id`, `code`, `name`, `grade_tier`, `is_active`) VALUES (1, 'EF', 'E-F Colorless', 'Top White', 1);
INSERT IGNORE INTO `stone_color_master` (`id`, `code`, `name`, `grade_tier`, `is_active`) VALUES (2, 'GH', 'G-H Near Colorless', 'Fine White', 1);
INSERT IGNORE INTO `stone_color_master` (`id`, `code`, `name`, `grade_tier`, `is_active`) VALUES (3, 'ZAMB', 'Vivid Emerald Green', 'Gem Grade', 1);
INSERT IGNORE INTO `stone_color_master` (`id`, `code`, `name`, `grade_tier`, `is_active`) VALUES (4, 'PIGN', 'Pigeon Blood Red', 'Gem Grade', 1);

-- Seed: stone_grade_master (4 rows)
INSERT IGNORE INTO `stone_grade_master` (`id`, `code`, `name`, `clarity_scale`, `is_active`) VALUES (1, 'VVS1', 'VVS1-IF', 'GIA Loupe Clean', 1);
INSERT IGNORE INTO `stone_grade_master` (`id`, `code`, `name`, `clarity_scale`, `is_active`) VALUES (2, 'VS1', 'VS1-VS2', 'Eye Clean', 1);
INSERT IGNORE INTO `stone_grade_master` (`id`, `code`, `name`, `clarity_scale`, `is_active`) VALUES (3, 'SI1', 'SI1', 'Commercial Fine', 1);
INSERT IGNORE INTO `stone_grade_master` (`id`, `code`, `name`, `clarity_scale`, `is_active`) VALUES (4, 'AAA', 'AAA Natural', 'Coloured Stone Top', 1);

-- Seed: hsn_master (4 rows)
INSERT IGNORE INTO `hsn_master` (`id`, `hsn_code`, `description`, `default_cgst_rate`, `default_sgst_rate`, `default_igst_rate`, `is_active`) VALUES (1, '7113', 'Articles of jewellery & parts thereof, of precious metal', 1.5, 1.5, 3, 1);
INSERT IGNORE INTO `hsn_master` (`id`, `hsn_code`, `description`, `default_cgst_rate`, `default_sgst_rate`, `default_igst_rate`, `is_active`) VALUES (2, '7108', 'Gold bullion bars, coins & unwrought forms', 1.5, 1.5, 3, 1);
INSERT IGNORE INTO `hsn_master` (`id`, `hsn_code`, `description`, `default_cgst_rate`, `default_sgst_rate`, `default_igst_rate`, `is_active`) VALUES (3, '7102', 'Cut & polished loose diamonds', 0.75, 0.75, 1.5, 1);
INSERT IGNORE INTO `hsn_master` (`id`, `hsn_code`, `description`, `default_cgst_rate`, `default_sgst_rate`, `default_igst_rate`, `is_active`) VALUES (4, '9987', 'Jewellery repair, polishing & customization services', 9, 9, 18, 1);

-- Seed: tax_configs (2 rows)
INSERT IGNORE INTO `tax_configs` (`id`, `name`, `tax_type`, `hsn_code`, `cgst_rate`, `sgst_rate`, `igst_rate`, `cess_rate`, `effective_from`, `effective_to`, `is_active`) VALUES (1, 'GST 3% Jewellery', 'GST', '7113', 1.5, 1.5, 3, 0, '2020-04-01', NULL, 1);
INSERT IGNORE INTO `tax_configs` (`id`, `name`, `tax_type`, `hsn_code`, `cgst_rate`, `sgst_rate`, `igst_rate`, `cess_rate`, `effective_from`, `effective_to`, `is_active`) VALUES (2, 'GST 5% Job Work & Repair', 'GST', '9988', 2.5, 2.5, 5, 0, '2020-04-01', NULL, 1);

-- Seed: tax_master (2 rows)
INSERT IGNORE INTO `tax_master` (`id`, `tax_code`, `tax_name`, `hsn_code`, `cgst_rate`, `sgst_rate`, `igst_rate`, `cess_rate`, `is_active`) VALUES (1, 'TAX-1', 'GST 3% Jewellery', '7113', 1.5, 1.5, 3, 0, 1);
INSERT IGNORE INTO `tax_master` (`id`, `tax_code`, `tax_name`, `hsn_code`, `cgst_rate`, `sgst_rate`, `igst_rate`, `cess_rate`, `is_active`) VALUES (2, 'TAX-2', 'GST 5% Job Work & Repair', '9988', 2.5, 2.5, 5, 0, 1);

-- Seed: payment_modes (6 rows)
INSERT IGNORE INTO `payment_modes` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (1, 'CASH', 'Cash Counter', '1001', 1);
INSERT IGNORE INTO `payment_modes` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (2, 'UPI', 'UPI / QR Instant', '1002', 1);
INSERT IGNORE INTO `payment_modes` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (3, 'CARD', 'Credit / Debit Card', '1002', 1);
INSERT IGNORE INTO `payment_modes` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (4, 'BANK', 'NEFT / RTGS / Bank', '1002', 1);
INSERT IGNORE INTO `payment_modes` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (5, 'ADVANCE', 'Customer Advance', '2002', 1);
INSERT IGNORE INTO `payment_modes` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (6, 'CREDIT', 'Customer Credit A/C', '1006', 1);

-- Seed: expense_categories (6 rows)
INSERT IGNORE INTO `expense_categories` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (1, 'RENT', 'Showroom Rent', '5002', 1);
INSERT IGNORE INTO `expense_categories` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (2, 'SALARY', 'Staff Salaries', '5001', 1);
INSERT IGNORE INTO `expense_categories` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (3, 'ELEC', 'Electricity & Security', '5003', 1);
INSERT IGNORE INTO `expense_categories` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (4, 'ADVT', 'Marketing & Exhibitions', '5004', 1);
INSERT IGNORE INTO `expense_categories` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (5, 'HLMK', 'Hallmarking Charges', '5005', 1);
INSERT IGNORE INTO `expense_categories` (`id`, `code`, `name`, `account_code`, `is_active`) VALUES (6, 'BANK', 'Card & Bank Charges', '5005', 1);

-- Seed: calculation_configs (3 rows)
INSERT IGNORE INTO `calculation_configs` (`id`, `name`, `method_code`, `description`, `making_rate_per_gm`, `making_percent`, `wastage_percent`, `hallmark_charge`, `is_default`) VALUES (1, 'Method A — Component Detailed', 'METHOD_A', 'Gold Value + Making Charge + Wastage + Stone Value + Hallmark + Other Charges', 850, 12, 2.5, 45, 1);
INSERT IGNORE INTO `calculation_configs` (`id`, `name`, `method_code`, `description`, `making_rate_per_gm`, `making_percent`, `wastage_percent`, `hallmark_charge`, `is_default`) VALUES (2, 'Method B — Per Gram Making', 'METHOD_B', '(Net Weight × Metal Rate) + (Net Weight × Making/gm) + Stone Value + Other Charges', 950, 0, 0, 45, 0);
INSERT IGNORE INTO `calculation_configs` (`id`, `name`, `method_code`, `description`, `making_rate_per_gm`, `making_percent`, `wastage_percent`, `hallmark_charge`, `is_default`) VALUES (3, 'Method C — Percentage Making & Wastage', 'METHOD_C', 'Gold Value + Making % + Wastage % + Stone Value', 0, 14, 3, 45, 0);

-- Seed: accounts (19 rows)
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (1, '1001', 'Cash in Hand', 'Assets', 'Current Asset', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (2, '1002', 'HDFC Bullion Bank A/C', 'Assets', 'Bank', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (3, '1003', 'Gold Stock Inventory', 'Assets', 'Inventory', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (4, '1004', 'Silver Stock Inventory', 'Assets', 'Inventory', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (5, '1005', 'Diamond & Gemstone Inventory', 'Assets', 'Inventory', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (6, '1006', 'Customer Receivables', 'Assets', 'Receivable', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (7, '1007', 'GST Input Credit', 'Assets', 'Tax Asset', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (8, '2001', 'Supplier Payables', 'Liabilities', 'Payable', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (9, '2002', 'Customer Advances & Schemes', 'Liabilities', 'Current Liability', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (10, '2003', 'GST Output Payable', 'Liabilities', 'Tax Liability', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (11, '3001', 'Proprietor Capital A/C', 'Equity', 'Capital', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (12, '4001', 'Jewellery Sales A/C', 'Income', 'Revenue', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (13, '4002', 'Making & Labour Charges Income', 'Income', 'Revenue', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (14, '4003', 'Repair & Service Income', 'Income', 'Revenue', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (15, '5001', 'Staff Salaries Expense', 'Expenses', 'Operating Expense', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (16, '5002', 'Showroom Rent Expense', 'Expenses', 'Operating Expense', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (17, '5003', 'Electricity & Vault Security', 'Expenses', 'Operating Expense', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (18, '5004', 'Marketing & Exhibitions', 'Expenses', 'Operating Expense', 0, 1, 1);
INSERT IGNORE INTO `accounts` (`id`, `code`, `name`, `account_group`, `account_type`, `opening_balance`, `is_system`, `is_active`) VALUES (19, '5005', 'Hallmarking & Bank Charges', 'Expenses', 'Operating Expense', 0, 1, 1);

-- Seed: account_groups (5 rows)
INSERT IGNORE INTO `account_groups` (`id`, `code`, `name`, `nature`, `display_order`) VALUES (1, 'AST', 'Assets', 'Asset', 1);
INSERT IGNORE INTO `account_groups` (`id`, `code`, `name`, `nature`, `display_order`) VALUES (2, 'LIA', 'Liabilities', 'Liability', 2);
INSERT IGNORE INTO `account_groups` (`id`, `code`, `name`, `nature`, `display_order`) VALUES (3, 'EQT', 'Equity & Capital', 'Equity', 3);
INSERT IGNORE INTO `account_groups` (`id`, `code`, `name`, `nature`, `display_order`) VALUES (4, 'INC', 'Income & Revenue', 'Income', 4);
INSERT IGNORE INTO `account_groups` (`id`, `code`, `name`, `nature`, `display_order`) VALUES (5, 'EXP', 'Operating Expenses & COGS', 'Expense', 5);

-- Seed: account_types (5 rows)
INSERT IGNORE INTO `account_types` (`id`, `group_id`, `code`, `name`, `normal_balance`) VALUES (1, 1, 'CURR_AST', 'Current Assets', 'Debit');
INSERT IGNORE INTO `account_types` (`id`, `group_id`, `code`, `name`, `normal_balance`) VALUES (2, 2, 'CURR_LIA', 'Current Liabilities', 'Credit');
INSERT IGNORE INTO `account_types` (`id`, `group_id`, `code`, `name`, `normal_balance`) VALUES (3, 3, 'CAP_EQT', 'Owner Capital', 'Credit');
INSERT IGNORE INTO `account_types` (`id`, `group_id`, `code`, `name`, `normal_balance`) VALUES (4, 4, 'SALES_INC', 'Showroom Revenue', 'Credit');
INSERT IGNORE INTO `account_types` (`id`, `group_id`, `code`, `name`, `normal_balance`) VALUES (5, 5, 'OP_EXP', 'Showroom & Manufacturing Expense', 'Debit');

-- Seed: chart_of_accounts (19 rows)
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (1, 1, 1, NULL, '1001', 'Cash in Hand', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (2, 2, 1, NULL, '1002', 'HDFC Bullion Bank A/C', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (3, 3, 1, NULL, '1003', 'Gold Stock Inventory', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (4, 4, 1, NULL, '1004', 'Silver Stock Inventory', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (5, 5, 1, NULL, '1005', 'Diamond & Gemstone Inventory', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (6, 6, 1, NULL, '1006', 'Customer Receivables', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (7, 7, 1, NULL, '1007', 'GST Input Credit', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (8, 8, 2, NULL, '2001', 'Supplier Payables', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (9, 9, 2, NULL, '2002', 'Customer Advances & Schemes', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (10, 10, 2, NULL, '2003', 'GST Output Payable', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (11, 11, 3, NULL, '3001', 'Proprietor Capital A/C', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (12, 12, 4, NULL, '4001', 'Jewellery Sales A/C', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (13, 13, 4, NULL, '4002', 'Making & Labour Charges Income', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (14, 14, 4, NULL, '4003', 'Repair & Service Income', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (15, 15, 5, NULL, '5001', 'Staff Salaries Expense', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (16, 16, 5, NULL, '5002', 'Showroom Rent Expense', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (17, 17, 5, NULL, '5003', 'Electricity & Vault Security', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (18, 18, 5, NULL, '5004', 'Marketing & Exhibitions', 0, 1, 1);
INSERT IGNORE INTO `chart_of_accounts` (`id`, `account_id`, `group_id`, `type_id`, `code`, `name`, `opening_balance`, `is_system`, `is_active`) VALUES (19, 19, 5, NULL, '5005', 'Hallmarking & Bank Charges', 0, 1, 1);

-- Seed: financial_years (1 rows)
INSERT IGNORE INTO `financial_years` (`id`, `code`, `name`, `start_date`, `end_date`, `is_current`, `is_closed`) VALUES (1, 'FY2026-27', 'FY 2026-27 (Apr 2026 – Mar 2027)', '2026-04-01', '2027-03-31', 1, 0);

-- Seed: accounting_periods (1 rows)
INSERT IGNORE INTO `accounting_periods` (`id`, `financial_year_id`, `period_name`, `start_date`, `end_date`, `is_locked`) VALUES (1, 1, 'Q3 FY26-27 (Oct–Dec 2026)', '2026-10-01', '2026-12-31', 0);

-- Seed: system_settings (13 rows)
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES ('invoice_prefix', 'Invoice', 'INV-2026-', 'System', '2026-11-19 17:20:47');
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES ('invoice_next_number', 'Invoice', '1', 'System', '2026-11-19 17:20:47');
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES ('currency_symbol', 'General', '₹', 'System', '2026-11-19 17:20:47');
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES ('date_format', 'General', 'DD MMM YYYY', 'System', '2026-11-19 17:20:47');
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES ('gst_pricing_mode', 'GST', 'exclusive', 'System', '2026-11-19 17:20:47');
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES ('default_gst_rate', 'GST', '3', 'System', '2026-11-19 17:20:47');
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES ('audit_trail_retention_days', 'Security', '3650', 'System', '2026-11-19 17:20:47');
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES ('auto_backup_schedule', 'Backup', 'Daily 23:30 IST', 'System', '2026-11-19 17:20:47');

-- Seed: settings (13 rows)
INSERT IGNORE INTO `settings` (`id`, `setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES (1, 'invoice_prefix', 'Invoice', 'INV-2026-', 'System', '2026-11-20 09:18:47');
INSERT IGNORE INTO `settings` (`id`, `setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES (2, 'invoice_next_number', 'Invoice', '1', 'System', '2026-11-20 09:18:47');
INSERT IGNORE INTO `settings` (`id`, `setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES (3, 'currency_symbol', 'General', '₹', 'System', '2026-11-20 09:18:47');
INSERT IGNORE INTO `settings` (`id`, `setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES (4, 'date_format', 'General', 'DD MMM YYYY', 'System', '2026-11-20 09:18:47');
INSERT IGNORE INTO `settings` (`id`, `setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES (5, 'gst_pricing_mode', 'GST', 'exclusive', 'System', '2026-11-20 09:18:47');
INSERT IGNORE INTO `settings` (`id`, `setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES (6, 'default_gst_rate', 'GST', '3', 'System', '2026-11-20 09:18:47');
INSERT IGNORE INTO `settings` (`id`, `setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES (12, 'audit_trail_retention_days', 'Security', '3650', 'System', '2026-11-20 09:18:47');
INSERT IGNORE INTO `settings` (`id`, `setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`) VALUES (13, 'auto_backup_schedule', 'Backup', 'Daily 23:30 IST', 'System', '2026-11-20 09:18:47');

-- Seed: numbering_sequences (8 rows)
INSERT IGNORE INTO `numbering_sequences` (`id`, `module_code`, `prefix`, `next_number`, `padding`, `financial_year`, `updated_at`) VALUES (1, 'SALES_INVOICE', 'INV-2026-', 1, 3, '2026-27', '2026-11-20 09:18:47');
INSERT IGNORE INTO `numbering_sequences` (`id`, `module_code`, `prefix`, `next_number`, `padding`, `financial_year`, `updated_at`) VALUES (2, 'QUOTATION', 'QTN-2026-', 1, 3, '2026-27', '2026-11-20 09:18:47');
INSERT IGNORE INTO `numbering_sequences` (`id`, `module_code`, `prefix`, `next_number`, `padding`, `financial_year`, `updated_at`) VALUES (3, 'PURCHASE', 'PUR-2026-', 1, 3, '2026-27', '2026-11-20 09:18:47');
INSERT IGNORE INTO `numbering_sequences` (`id`, `module_code`, `prefix`, `next_number`, `padding`, `financial_year`, `updated_at`) VALUES (4, 'ORNAMENT', 'ORN-2026-', 1, 3, '2026-27', '2026-11-20 09:18:47');
INSERT IGNORE INTO `numbering_sequences` (`id`, `module_code`, `prefix`, `next_number`, `padding`, `financial_year`, `updated_at`) VALUES (5, 'KARIGAR_JOB', 'JOB-2026-', 1, 3, '2026-27', '2026-11-20 09:18:47');
INSERT IGNORE INTO `numbering_sequences` (`id`, `module_code`, `prefix`, `next_number`, `padding`, `financial_year`, `updated_at`) VALUES (6, 'REPAIR', 'REP-2026-', 1, 3, '2026-27', '2026-11-20 09:18:47');
INSERT IGNORE INTO `numbering_sequences` (`id`, `module_code`, `prefix`, `next_number`, `padding`, `financial_year`, `updated_at`) VALUES (7, 'HALLMARK', 'HLM-2026-', 1, 3, '2026-27', '2026-11-20 09:18:47');
INSERT IGNORE INTO `numbering_sequences` (`id`, `module_code`, `prefix`, `next_number`, `padding`, `financial_year`, `updated_at`) VALUES (8, 'OLD_GOLD', 'OGE-2026-', 1, 3, '2026-27', '2026-11-20 09:18:47');

-- Seed: notification_templates (3 rows)
INSERT IGNORE INTO `notification_templates` (`id`, `code`, `channel`, `title_template`, `body_template`, `is_active`) VALUES (1, 'INVOICE_ISSUED', 'Email', 'Bansi Jewellers Tax Invoice {{invoice_no}}', 'Thank you for your purchase of {{total_amount}}. Digital HUID certificate is now active in your Jewellery Vault.', 1);
INSERT IGNORE INTO `notification_templates` (`id`, `code`, `channel`, `title_template`, `body_template`, `is_active`) VALUES (2, 'REPAIR_READY', 'SMS', 'Repair {{repair_no}} Ready for Delivery', 'Your ornament is ready for collection at {{branch_name}}.', 1);
INSERT IGNORE INTO `notification_templates` (`id`, `code`, `channel`, `title_template`, `body_template`, `is_active`) VALUES (3, 'SCHEME_DUE', 'WhatsApp', 'Scheme Installment Reminder', 'Your monthly installment of {{amount}} for {{enrollment_no}} is due on {{due_date}}.', 1);


SET FOREIGN_KEY_CHECKS = 1;

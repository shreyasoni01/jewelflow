-- =============================================================================
-- JEWELFLOW SMART JEWELLERY ERP — COMPLETE MYSQL 8 / MARIADB (XAMPP) SCHEMA
-- Includes all 136 specification tables + full relational compatibility tables
-- Engine: InnoDB | Charset: utf8mb4_unicode_ci
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS newjewel CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE newjewel;

CREATE TABLE IF NOT EXISTS `companies` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(191) NOT NULL,
  legal_name VARCHAR(191) NOT NULL,
  gstin VARCHAR(191),
  pan VARCHAR(191),
  hm_license_no VARCHAR(191) DEFAULT '799027908',
  phone VARCHAR(191),
  email VARCHAR(191),
  address TEXT,
  logo_url VARCHAR(512) DEFAULT '/assets/aistudio/Screenshot_2026-12-12_155021_0db657b3.png',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `branches` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  city VARCHAR(191),
  state VARCHAR(191),
  phone VARCHAR(191),
  is_main BIGINT UNSIGNED DEFAULT 0,
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `warehouses` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  location_type VARCHAR(191) DEFAULT 'Showroom Vault',
  is_active BIGINT UNSIGNED DEFAULT 1,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `roles` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  description TEXT,
  permissions_json TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  company_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  username VARCHAR(191) NOT NULL UNIQUE,
  email VARCHAR(191) NOT NULL UNIQUE,
  full_name VARCHAR(191) NOT NULL,
  password_hash VARCHAR(191) NOT NULL,
  phone VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1,
  last_login_at VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `audit_logs` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED,
  user_name VARCHAR(191) NOT NULL,
  module VARCHAR(191) NOT NULL,
  action VARCHAR(191) NOT NULL,
  reference_type VARCHAR(191),
  reference_id VARCHAR(191),
  old_value_json TEXT,
  new_value_json TEXT,
  ip_address VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `approval_requests` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED,
  module VARCHAR(191) NOT NULL,
  reference_type VARCHAR(191) NOT NULL,
  reference_id BIGINT UNSIGNED NOT NULL,
  request_title VARCHAR(191) NOT NULL,
  request_details_json TEXT,
  requested_by VARCHAR(191) NOT NULL,
  status VARCHAR(191) DEFAULT 'Pending',
  approved_by VARCHAR(191),
  decision_reason VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  decided_at VARCHAR(191),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notifications` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED,
  user_id BIGINT UNSIGNED,
  type VARCHAR(191) NOT NULL,
  priority VARCHAR(191) DEFAULT 'Medium',
  title VARCHAR(191) NOT NULL,
  message VARCHAR(191) NOT NULL,
  link_path VARCHAR(191),
  is_read BIGINT UNSIGNED DEFAULT 0,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `metals` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  unit VARCHAR(191) DEFAULT 'gm',
  image_url VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purities` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  metal_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  fineness DECIMAL(14,4) NOT NULL,
  is_active BIGINT UNSIGNED DEFAULT 1,
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `categories` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  hsn_code VARCHAR(191) DEFAULT '7113',
  default_making_type VARCHAR(191) DEFAULT 'per_gram',
  default_making_value DECIMAL(14,4) DEFAULT 650,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subcategories` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  image_url VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1,
  FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stones` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  shape VARCHAR(191),
  color VARCHAR(191),
  grade VARCHAR(191),
  unit VARCHAR(191) DEFAULT 'ct',
  default_rate DECIMAL(14,4) NOT NULL,
  image_url VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tax_configs` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(191) NOT NULL,
  tax_type VARCHAR(191) NOT NULL,
  hsn_code VARCHAR(191) NOT NULL,
  cgst_rate DECIMAL(14,4) NOT NULL,
  sgst_rate DECIMAL(14,4) NOT NULL,
  igst_rate DECIMAL(14,4) NOT NULL,
  cess_rate DECIMAL(14,4) DEFAULT 0,
  effective_from VARCHAR(191) NOT NULL,
  effective_to VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_modes` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  account_code VARCHAR(191) NOT NULL,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expense_categories` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  account_code VARCHAR(191) NOT NULL,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `calculation_configs` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(191) NOT NULL,
  method_code VARCHAR(191) NOT NULL UNIQUE,
  description TEXT,
  making_rate_per_gm DECIMAL(14,4) DEFAULT 650,
  making_percent DECIMAL(14,4) DEFAULT 12,
  wastage_percent DECIMAL(14,4) DEFAULT 2.5,
  hallmark_charge DECIMAL(14,4) DEFAULT 45,
  is_default BIGINT UNSIGNED DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `metal_rates` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED,
  metal_id BIGINT UNSIGNED NOT NULL,
  purity_id BIGINT UNSIGNED NOT NULL,
  rate_per_gram DECIMAL(14,4) NOT NULL,
  unit VARCHAR(191) DEFAULT 'gm',
  source VARCHAR(191) DEFAULT 'IBJA Bullion Feed',
  data_source VARCHAR(64) DEFAULT 'Manual',
  effective_date VARCHAR(191) NOT NULL,
  effective_time VARCHAR(191) NOT NULL,
  entered_by VARCHAR(191) NOT NULL,
  approved_by VARCHAR(191),
  status VARCHAR(191) DEFAULT 'Approved',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `suppliers` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  contact_person VARCHAR(191),
  mobile VARCHAR(191) NOT NULL,
  email VARCHAR(191),
  gstin VARCHAR(191),
  pan VARCHAR(191),
  address TEXT,
  city VARCHAR(191),
  state VARCHAR(191),
  payable_balance DECIMAL(14,4) DEFAULT 0,
  metal_payable_gm DECIMAL(14,4) DEFAULT 0,
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ornaments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ornament_code VARCHAR(191) NOT NULL UNIQUE,
  barcode VARCHAR(191) NOT NULL UNIQUE,
  sku VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  category_id BIGINT UNSIGNED NOT NULL,
  subcategory_id BIGINT UNSIGNED,
  design_number VARCHAR(191),
  collection_name VARCHAR(191),
  brand VARCHAR(191) DEFAULT 'Bansi Jewellers',
  brand_id BIGINT UNSIGNED,
  design_id BIGINT UNSIGNED,
  unit_id BIGINT UNSIGNED,
  gender VARCHAR(191) DEFAULT 'Women',
  occasion VARCHAR(191) DEFAULT 'Bridal & Festive',
  size VARCHAR(64) NULL,
  description TEXT,
  remarks TEXT NULL,
  metal_id BIGINT UNSIGNED NOT NULL,
  purity_id BIGINT UNSIGNED NOT NULL,
  fineness DECIMAL(14,4) NOT NULL,
  gross_weight DECIMAL(14,4) NOT NULL,
  stone_weight DECIMAL(14,4) DEFAULT 0,
  other_weight DECIMAL(14,4) DEFAULT 0,
  net_weight DECIMAL(14,4) NOT NULL,
  quantity DECIMAL(14,4) NOT NULL DEFAULT 1,
  metal_rate DECIMAL(14,4) NOT NULL DEFAULT 0,
  metal_amount DECIMAL(14,4) NOT NULL DEFAULT 0,
  wastage_percent DECIMAL(14,4) DEFAULT 0,
  fine_weight DECIMAL(14,4) NOT NULL,
  huid VARCHAR(191),
  bis_center VARCHAR(191),
  hallmark_status VARCHAR(191) DEFAULT 'Verified',
  hallmark_date VARCHAR(191),
  supplier_id BIGINT UNSIGNED,
  purchase_cost DECIMAL(14,4) DEFAULT 0,
  making_per_gm DECIMAL(14,4) NOT NULL DEFAULT 0,
  making_cost DECIMAL(14,4) DEFAULT 0,
  stone_cost DECIMAL(14,4) DEFAULT 0,
  hallmark_charge DECIMAL(14,4) NOT NULL DEFAULT 0,
  other_cost DECIMAL(14,4) DEFAULT 0,
  item_discount DECIMAL(14,4) NOT NULL DEFAULT 0,
  total_cost DECIMAL(14,4) DEFAULT 0,
  selling_price DECIMAL(14,4) DEFAULT 0,
  branch_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED,
  stock_location VARCHAR(191) DEFAULT 'Showcase A-1',
  status VARCHAR(191) DEFAULT 'Available',
  is_hallmarked BIGINT UNSIGNED DEFAULT 1,
  certificate_no VARCHAR(191),
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`),
  FOREIGN KEY (`subcategory_id`) REFERENCES `subcategories`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`),
  FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ornament_components` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ornament_id BIGINT UNSIGNED NOT NULL,
  material_type VARCHAR(191) NOT NULL,
  material_name VARCHAR(191) NOT NULL,
  quantity DECIMAL(14,4) DEFAULT 1,
  weight DECIMAL(14,4) DEFAULT 0,
  unit VARCHAR(191) DEFAULT 'gm',
  rate DECIMAL(14,4) DEFAULT 0,
  amount DECIMAL(14,4) DEFAULT 0,
  notes TEXT,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ornament_images` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ornament_id BIGINT UNSIGNED NOT NULL,
  image_type VARCHAR(191) DEFAULT 'Front',
  file_path VARCHAR(191) NOT NULL,
  is_primary BIGINT UNSIGNED DEFAULT 0,
  sort_order BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ornament_timeline` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ornament_id BIGINT UNSIGNED NOT NULL,
  event_type VARCHAR(191) NOT NULL,
  title VARCHAR(191) NOT NULL,
  description TEXT,
  branch_id BIGINT UNSIGNED,
  reference_type VARCHAR(191),
  reference_id VARCHAR(191),
  created_by VARCHAR(191) DEFAULT 'System',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `metal_inventory` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED,
  metal_id BIGINT UNSIGNED NOT NULL,
  purity_id BIGINT UNSIGNED NOT NULL,
  gross_weight DECIMAL(14,4) DEFAULT 0,
  fine_weight DECIMAL(14,4) DEFAULT 0,
  avg_cost_per_gm DECIMAL(14,4) DEFAULT 0,
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(branch_id, metal_id, purity_id),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stone_inventory` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED,
  stone_id BIGINT UNSIGNED NOT NULL,
  lot_code VARCHAR(191) NOT NULL UNIQUE,
  quantity_pcs BIGINT UNSIGNED DEFAULT 0,
  weight_ct DECIMAL(14,4) DEFAULT 0,
  avg_rate DECIMAL(14,4) DEFAULT 0,
  total_value DECIMAL(14,4) DEFAULT 0,
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`),
  FOREIGN KEY (`stone_id`) REFERENCES `stones`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `loose_materials` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED,
  material_code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  material_type VARCHAR(191) NOT NULL,
  metal_id BIGINT UNSIGNED,
  purity_id BIGINT UNSIGNED,
  quantity DECIMAL(14,4) DEFAULT 0,
  weight_gm DECIMAL(14,4) DEFAULT 0,
  unit VARCHAR(191) DEFAULT 'gm',
  avg_cost DECIMAL(14,4) DEFAULT 0,
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_transactions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  layer_type VARCHAR(191) NOT NULL,
  item_ref_id BIGINT UNSIGNED,
  item_name VARCHAR(191) NOT NULL,
  txn_type VARCHAR(191) NOT NULL,
  qty_delta DECIMAL(14,4) DEFAULT 0,
  weight_delta DECIMAL(14,4) DEFAULT 0,
  fine_weight_delta DECIMAL(14,4) DEFAULT 0,
  value_delta DECIMAL(14,4) DEFAULT 0,
  reference_type VARCHAR(191),
  reference_id VARCHAR(191),
  notes TEXT,
  created_by VARCHAR(191) DEFAULT 'System',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_transfers` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transfer_no VARCHAR(191) NOT NULL UNIQUE,
  from_branch_id BIGINT UNSIGNED NOT NULL,
  to_branch_id BIGINT UNSIGNED NOT NULL,
  status VARCHAR(191) DEFAULT 'Requested',
  total_items BIGINT UNSIGNED DEFAULT 0,
  total_weight DECIMAL(14,4) DEFAULT 0,
  total_value DECIMAL(14,4) DEFAULT 0,
  requested_by VARCHAR(191) NOT NULL,
  approved_by VARCHAR(191),
  dispatched_at VARCHAR(191),
  received_at VARCHAR(191),
  notes TEXT,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`from_branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`to_branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_transfer_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transfer_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED NOT NULL,
  ornament_code VARCHAR(191) NOT NULL,
  ornament_name VARCHAR(191) NOT NULL,
  gross_weight DECIMAL(14,4) NOT NULL,
  net_weight DECIMAL(14,4) NOT NULL,
  value DECIMAL(14,4) NOT NULL,
  FOREIGN KEY (`transfer_id`) REFERENCES `stock_transfers`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_audits` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  audit_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  audit_date VARCHAR(191) NOT NULL,
  metal_id BIGINT UNSIGNED NOT NULL,
  system_weight DECIMAL(14,4) NOT NULL,
  physical_weight DECIMAL(14,4) NOT NULL,
  variance_weight DECIMAL(14,4) NOT NULL,
  variance_value DECIMAL(14,4) NOT NULL,
  status VARCHAR(191) DEFAULT 'Pending Approval',
  notes TEXT,
  created_by VARCHAR(191) NOT NULL,
  approved_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customers` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_code VARCHAR(191) NOT NULL UNIQUE,
  full_name VARCHAR(191) NOT NULL,
  mobile VARCHAR(191) NOT NULL UNIQUE,
  email VARCHAR(191),
  password_hash VARCHAR(191),
  address TEXT,
  city VARCHAR(191),
  state VARCHAR(191) DEFAULT 'Gujarat',
  pan VARCHAR(191),
  gstin VARCHAR(191),
  aadhaar VARCHAR(12) NULL,
  dob VARCHAR(191),
  anniversary VARCHAR(191),
  loyalty_points BIGINT UNSIGNED DEFAULT 0,
  advance_balance DECIMAL(14,4) DEFAULT 0,
  outstanding_balance DECIMAL(14,4) DEFAULT 0,
  metal_balance_gm DECIMAL(14,4) DEFAULT 0,
  notes TEXT,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_interactions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  interaction_type VARCHAR(191) NOT NULL,
  subject VARCHAR(191) NOT NULL,
  notes TEXT,
  follow_up_date VARCHAR(191),
  follow_up_time VARCHAR(32),
  is_private TINYINT(1) NOT NULL DEFAULT 1,
  created_by VARCHAR(191),
  updated_by VARCHAR(191),
  updated_at DATETIME NULL,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_wishlist` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED NOT NULL,
  notes TEXT,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(customer_id, ornament_id),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_documents` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  doc_type VARCHAR(191) NOT NULL,
  doc_number VARCHAR(191),
  file_path VARCHAR(191) NOT NULL,
  status VARCHAR(191) DEFAULT 'Verified',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `metal_ledger` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  entity_type VARCHAR(191) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  entity_name VARCHAR(191) NOT NULL,
  branch_id BIGINT UNSIGNED,
  metal_id BIGINT UNSIGNED NOT NULL,
  purity_id BIGINT UNSIGNED,
  txn_date VARCHAR(191) NOT NULL,
  particular VARCHAR(191) NOT NULL,
  gross_weight DECIMAL(14,4) DEFAULT 0,
  fine_weight_in DECIMAL(14,4) DEFAULT 0,
  fine_weight_out DECIMAL(14,4) DEFAULT 0,
  fine_balance DECIMAL(14,4) DEFAULT 0,
  reference_type VARCHAR(191),
  reference_id VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quotations` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quotation_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  quotation_date VARCHAR(191) NOT NULL,
  valid_until VARCHAR(191) NOT NULL,
  calc_method VARCHAR(191) DEFAULT 'METHOD_A',
  subtotal DECIMAL(14,4) DEFAULT 0,
  gst_amount DECIMAL(14,4) DEFAULT 0,
  total_amount DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Open',
  notes TEXT,
  created_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `quotation_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  quotation_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED,
  description TEXT NOT NULL,
  metal_name VARCHAR(191) NOT NULL,
  purity_name VARCHAR(191) NOT NULL,
  size VARCHAR(64) NULL,
  gross_weight DECIMAL(14,4) NOT NULL,
  net_weight DECIMAL(14,4) NOT NULL,
  stone_weight DECIMAL(14,4) DEFAULT 0,
  locked_rate DECIMAL(14,4) NOT NULL,
  making_per_gm DECIMAL(14,4) NOT NULL DEFAULT 0,
  making_charge DECIMAL(14,4) DEFAULT 0,
  wastage_charge DECIMAL(14,4) DEFAULT 0,
  stone_value DECIMAL(14,4) DEFAULT 0,
  other_charges DECIMAL(14,4) DEFAULT 0,
  line_total DECIMAL(14,4) NOT NULL,
  FOREIGN KEY (`quotation_id`) REFERENCES `quotations`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sales_invoices` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  quotation_id BIGINT UNSIGNED,
  invoice_date VARCHAR(191) NOT NULL,
  salesperson_id BIGINT UNSIGNED,
  calc_method VARCHAR(191) DEFAULT 'METHOD_A',
  taxable_amount DECIMAL(14,4) DEFAULT 0,
  discount_amount DECIMAL(14,4) DEFAULT 0,
  cgst_amount DECIMAL(14,4) DEFAULT 0,
  sgst_amount DECIMAL(14,4) DEFAULT 0,
  igst_amount DECIMAL(14,4) DEFAULT 0,
  gst_amount DECIMAL(14,4) DEFAULT 0,
  old_gold_adjustment DECIMAL(14,4) DEFAULT 0,
  saving_adjustment DECIMAL(14,4) DEFAULT 0,
  advance_adjustment DECIMAL(14,4) DEFAULT 0,
  round_off DECIMAL(14,4) DEFAULT 0,
  total_amount DECIMAL(14,4) NOT NULL,
  paid_amount DECIMAL(14,4) DEFAULT 0,
  balance_amount DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Finalized',
  reprint_count INT DEFAULT 0,
  remarks TEXT NULL,
  cancellation_reason VARCHAR(191),
  cancelled_by VARCHAR(191),
  offline_client_id VARCHAR(191) UNIQUE,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
  FOREIGN KEY (`quotation_id`) REFERENCES `quotations`(`id`),
  FOREIGN KEY (`salesperson_id`) REFERENCES `users`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sales_invoice_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED NULL,
  ornament_code VARCHAR(191) NOT NULL,
  ornament_name VARCHAR(191) NOT NULL,
  category_name VARCHAR(191) NULL,
  hsn_code VARCHAR(191) DEFAULT '7113',
  metal_name VARCHAR(191) NOT NULL,
  purity_name VARCHAR(191) NOT NULL,
  huid VARCHAR(191),
  size VARCHAR(64) NULL,
  gross_weight DECIMAL(14,4) NOT NULL,
  stone_weight DECIMAL(14,4) DEFAULT 0,
  net_weight DECIMAL(14,4) NOT NULL,
  quantity DECIMAL(14,4) DEFAULT 1,
  locked_rate_per_gm DECIMAL(14,4) NOT NULL,
  metal_value DECIMAL(14,4) NOT NULL,
  making_per_gm DECIMAL(14,4) NOT NULL DEFAULT 0,
  making_charge DECIMAL(14,4) DEFAULT 0,
  wastage_percent DECIMAL(14,4) DEFAULT 0,
  wastage_charge DECIMAL(14,4) DEFAULT 0,
  stone_value DECIMAL(14,4) DEFAULT 0,
  hallmark_charge DECIMAL(14,4) DEFAULT 0,
  other_charges DECIMAL(14,4) DEFAULT 0,
  discount_amount DECIMAL(14,4) DEFAULT 0,
  taxable_value DECIMAL(14,4) NOT NULL,
  gst_rate DECIMAL(14,4) DEFAULT 3,
  gst_amount DECIMAL(14,4) NOT NULL,
  line_total DECIMAL(14,4) NOT NULL,
  cost_price DECIMAL(14,4) DEFAULT 0,
  gross_profit DECIMAL(14,4) DEFAULT 0,
  is_non_stock TINYINT(1) DEFAULT 0,
  item_source_type VARCHAR(64) DEFAULT 'Stock',
  remarks TEXT NULL,
  order_status VARCHAR(64) NULL,
  linked_ornament_id BIGINT UNSIGNED NULL,
  stock_deducted TINYINT(1) DEFAULT 1,
  stock_linked_at DATETIME NULL,
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`),
  FOREIGN KEY (`linked_ornament_id`) REFERENCES `ornaments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `old_gold_exchanges` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  exchange_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED,
  item_description VARCHAR(191) NOT NULL,
  metal_type VARCHAR(40) NOT NULL DEFAULT 'Gold',
  gross_weight DECIMAL(14,4) NOT NULL,
  stone_weight DECIMAL(14,4) DEFAULT 0,
  net_weight DECIMAL(14,4) NOT NULL,
  purity_label VARCHAR(191) NOT NULL,
  purity_percent DECIMAL(14,4) NOT NULL,
  melting_loss_percent DECIMAL(14,4) DEFAULT 2.0,
  fine_gold_gm DECIMAL(14,4) NOT NULL,
  purchase_rate DECIMAL(14,4) NOT NULL,
  deduction_amount DECIMAL(14,4) DEFAULT 0,
  testing_deduction DECIMAL(14,4) DEFAULT 0,
  final_value DECIMAL(14,4) NOT NULL,
  status VARCHAR(191) DEFAULT 'Approved',
  approved_by VARCHAR(191),
  notes TEXT,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  voucher_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  party_type VARCHAR(191) NOT NULL,
  party_id BIGINT UNSIGNED NOT NULL,
  party_name VARCHAR(191) NOT NULL,
  reference_type VARCHAR(191),
  reference_id BIGINT UNSIGNED,
  payment_direction VARCHAR(191) NOT NULL,
  payment_date VARCHAR(191) NOT NULL,
  payment_mode VARCHAR(191) NOT NULL,
  amount DECIMAL(14,4) NOT NULL,
  reference_no VARCHAR(191),
  notes TEXT,
  created_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `digital_certificates` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  certificate_no VARCHAR(191) NOT NULL UNIQUE,
  ornament_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED,
  customer_id BIGINT UNSIGNED,
  issued_date VARCHAR(191) NOT NULL,
  verification_hash VARCHAR(191) NOT NULL UNIQUE,
  qr_payload TEXT NOT NULL,
  status VARCHAR(191) DEFAULT 'Active',
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`),
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purchases` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purchase_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  purchase_type VARCHAR(191) NOT NULL,
  purchase_date VARCHAR(191) NOT NULL,
  grn_no VARCHAR(191),
  qc_status VARCHAR(191) DEFAULT 'Passed',
  subtotal DECIMAL(14,4) DEFAULT 0,
  gst_amount DECIMAL(14,4) DEFAULT 0,
  total_amount DECIMAL(14,4) NOT NULL,
  paid_amount DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Received',
  notes TEXT,
  created_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purchase_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purchase_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED,
  description TEXT NOT NULL,
  metal_id BIGINT UNSIGNED,
  purity_id BIGINT UNSIGNED,
  gross_weight DECIMAL(14,4) NOT NULL,
  net_weight DECIMAL(14,4) NOT NULL,
  rate_per_gm DECIMAL(14,4) NOT NULL,
  making_cost DECIMAL(14,4) DEFAULT 0,
  stone_cost DECIMAL(14,4) DEFAULT 0,
  line_total DECIMAL(14,4) NOT NULL,
  FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karigars` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  karigar_code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  mobile VARCHAR(191) NOT NULL,
  address TEXT,
  specialization VARCHAR(191),
  gold_limit_gm DECIMAL(14,4) DEFAULT 250,
  rate_type VARCHAR(191) DEFAULT 'Per Gram',
  labour_rate DECIMAL(14,4) DEFAULT 450,
  loss_threshold_percent DECIMAL(14,4) DEFAULT 1.5,
  metal_outstanding_gm DECIMAL(14,4) DEFAULT 0,
  cash_outstanding DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Active',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karigar_jobs` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  karigar_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED,
  order_ref VARCHAR(191),
  design_name VARCHAR(191) NOT NULL,
  metal_id BIGINT UNSIGNED NOT NULL,
  purity_id BIGINT UNSIGNED NOT NULL,
  issued_weight DECIMAL(14,4) NOT NULL,
  expected_loss_percent DECIMAL(14,4) DEFAULT 1.5,
  expected_return_weight DECIMAL(14,4) NOT NULL,
  actual_return_weight DECIMAL(14,4) DEFAULT 0,
  actual_loss_weight DECIMAL(14,4) DEFAULT 0,
  excess_loss_weight DECIMAL(14,4) DEFAULT 0,
  labour_charges DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'In Progress',
  due_date VARCHAR(191),
  returned_at VARCHAR(191),
  notes TEXT,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`karigar_id`) REFERENCES `karigars`(`id`),
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repairs` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  repair_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  ornament_name VARCHAR(191) NOT NULL,
  problem_description VARCHAR(191) NOT NULL,
  received_weight DECIMAL(14,4) NOT NULL,
  estimated_cost DECIMAL(14,4) DEFAULT 0,
  final_charges DECIMAL(14,4) DEFAULT 0,
  material_used_gm DECIMAL(14,4) DEFAULT 0,
  karigar_id BIGINT UNSIGNED,
  expected_date VARCHAR(191),
  actual_date VARCHAR(191),
  status VARCHAR(191) DEFAULT 'Received',
  notes TEXT,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
  FOREIGN KEY (`karigar_id`) REFERENCES `karigars`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hallmark_requests` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  request_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  centre_name VARCHAR(191) NOT NULL,
  submitted_date VARCHAR(191) NOT NULL,
  expected_date VARCHAR(191),
  status VARCHAR(191) DEFAULT 'Submitted',
  total_pieces BIGINT UNSIGNED DEFAULT 0,
  hallmark_charges DECIMAL(14,4) DEFAULT 0,
  notes TEXT,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hallmark_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED NOT NULL,
  ornament_code VARCHAR(191) NOT NULL,
  ornament_name VARCHAR(191) NOT NULL,
  gross_weight DECIMAL(14,4) NOT NULL,
  purity_code VARCHAR(191) NOT NULL,
  huid VARCHAR(191),
  verification_status VARCHAR(191) DEFAULT 'Pending',
  verified_at VARCHAR(191),
  FOREIGN KEY (`request_id`) REFERENCES `hallmark_requests`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schemes` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  scheme_code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  duration_months BIGINT UNSIGNED NOT NULL,
  min_monthly_amount DECIMAL(14,4) NOT NULL,
  bonus_percent DECIMAL(14,4) NOT NULL,
  bonus_description VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_schemes` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  enrollment_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  scheme_id BIGINT UNSIGNED NOT NULL,
  monthly_amount DECIMAL(14,4) NOT NULL,
  start_date VARCHAR(191) NOT NULL,
  maturity_date VARCHAR(191) NOT NULL,
  installments_paid BIGINT UNSIGNED DEFAULT 0,
  total_paid DECIMAL(14,4) DEFAULT 0,
  bonus_earned DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Active',
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
  FOREIGN KEY (`scheme_id`) REFERENCES `schemes`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `scheme_installments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  enrollment_id BIGINT UNSIGNED NOT NULL,
  installment_no BIGINT UNSIGNED NOT NULL,
  due_date VARCHAR(191) NOT NULL,
  paid_date VARCHAR(191),
  amount DECIMAL(14,4) NOT NULL,
  payment_mode VARCHAR(191),
  status VARCHAR(191) DEFAULT 'Due',
  FOREIGN KEY (`enrollment_id`) REFERENCES `customer_schemes`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expenses` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  expense_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED,
  category_name VARCHAR(191) NOT NULL,
  supplier_name VARCHAR(191),
  expense_date VARCHAR(191) NOT NULL,
  payment_mode VARCHAR(191) NOT NULL,
  base_amount DECIMAL(14,4) NOT NULL,
  gst_amount DECIMAL(14,4) DEFAULT 0,
  total_amount DECIMAL(14,4) NOT NULL,
  status VARCHAR(191) DEFAULT 'Approved',
  approved_by VARCHAR(191),
  notes TEXT,
  created_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`category_id`) REFERENCES `expense_categories`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `accounts` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  account_group VARCHAR(191) NOT NULL,
  account_type VARCHAR(191) NOT NULL,
  opening_balance DECIMAL(14,4) DEFAULT 0,
  is_system BIGINT UNSIGNED DEFAULT 1,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `journal_entries` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  voucher_no VARCHAR(191) NOT NULL UNIQUE,
  voucher_type VARCHAR(191) NOT NULL,
  branch_id BIGINT UNSIGNED,
  entry_date VARCHAR(191) NOT NULL,
  narration TEXT NOT NULL,
  reference_type VARCHAR(191),
  reference_id VARCHAR(191),
  total_debit DECIMAL(14,4) NOT NULL,
  total_credit DECIMAL(14,4) NOT NULL,
  status VARCHAR(191) DEFAULT 'Posted',
  created_by VARCHAR(191) DEFAULT 'System',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `journal_entry_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  entry_id BIGINT UNSIGNED NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  account_code VARCHAR(191) NOT NULL,
  account_name VARCHAR(191) NOT NULL,
  debit DECIMAL(14,4) DEFAULT 0,
  credit DECIMAL(14,4) DEFAULT 0,
  party_type VARCHAR(191),
  party_id BIGINT UNSIGNED,
  FOREIGN KEY (`entry_id`) REFERENCES `journal_entries`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `system_settings` (
  setting_key VARCHAR(191) NOT NULL PRIMARY KEY,
  setting_group VARCHAR(191) NOT NULL,
  setting_value VARCHAR(191) NOT NULL,
  updated_by VARCHAR(191) DEFAULT 'System',
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_notifications` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  type VARCHAR(191) NOT NULL,
  title VARCHAR(191) NOT NULL,
  message VARCHAR(191) NOT NULL,
  is_read BIGINT UNSIGNED DEFAULT 0,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `crm_leads` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  full_name VARCHAR(191) NOT NULL,
  mobile VARCHAR(191) NOT NULL,
  email VARCHAR(191),
  source VARCHAR(191) DEFAULT 'Walk-in',
  interest_category VARCHAR(191) DEFAULT 'Bridal Gold',
  estimated_budget DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'New',
  assigned_to VARCHAR(191),
  converted_customer_id BIGINT UNSIGNED,
  follow_up_date VARCHAR(191),
  notes TEXT,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`converted_customer_id`) REFERENCES `customers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `crm_appointments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  appointment_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED,
  visitor_name VARCHAR(191) NOT NULL,
  visitor_mobile VARCHAR(191) NOT NULL,
  appointment_date VARCHAR(191) NOT NULL,
  time_slot VARCHAR(191) DEFAULT '11:30 AM',
  purpose VARCHAR(191) DEFAULT 'Bridal Jewellery Consultation',
  stylist_name VARCHAR(191) DEFAULT 'Ankitbhai Soni',
  status VARCHAR(191) DEFAULT 'Scheduled',
  notes TEXT,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_feedback` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED,
  invoice_id BIGINT UNSIGNED,
  rating BIGINT UNSIGNED NOT NULL,
  category VARCHAR(191) DEFAULT 'Showroom Experience',
  comments TEXT NOT NULL,
  status VARCHAR(191) DEFAULT 'Open',
  staff_reply VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repair_images` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  repair_id BIGINT UNSIGNED NOT NULL,
  stage VARCHAR(191) NOT NULL DEFAULT 'Before',
  file_path VARCHAR(191) NOT NULL,
  caption VARCHAR(191),
  uploaded_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`repair_id`) REFERENCES `repairs`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX `idx_ornaments_code` ON `ornaments` (ornament_code);
CREATE INDEX `idx_ornaments_barcode` ON `ornaments` (barcode);
CREATE INDEX `idx_ornaments_huid` ON `ornaments` (huid);
CREATE INDEX `idx_ornaments_status` ON `ornaments` (status);
CREATE INDEX `idx_invoices_date` ON `sales_invoices` (invoice_date);
CREATE INDEX `idx_invoices_customer` ON `sales_invoices` (customer_id);
CREATE INDEX `idx_rates_purity_date` ON `metal_rates` (purity_id, effective_date);
CREATE INDEX `idx_stock_txns_branch` ON `stock_transactions` (branch_id, created_at);
CREATE INDEX `idx_audit_logs_module` ON `audit_logs` (module, created_at);
CREATE INDEX `idx_cust_notif_customer` ON `customer_notifications` (customer_id, is_read);
CREATE INDEX `idx_crm_leads_status` ON `crm_leads` (status);
CREATE INDEX `idx_crm_appts_date` ON `crm_appointments` (appointment_date);
CREATE INDEX `idx_repair_images_repair` ON `repair_images` (repair_id);
-- =========================================================================
-- COMPLETE 136-TABLE RELATIONAL ERP EXTENSION (PRESERVING ALL LIVE TABLES)
-- =========================================================================
CREATE TABLE IF NOT EXISTS `password_reset_tokens` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_type VARCHAR(191) NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  identifier VARCHAR(191) NOT NULL,
  token_hash VARCHAR(191) NOT NULL,
  expires_at VARCHAR(191) NOT NULL,
  used_at VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `warehouse_locations` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  warehouse_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  rack_no VARCHAR(191),
  tray_no VARCHAR(191),
  security_zone VARCHAR(191) DEFAULT 'Vault-A',
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `permissions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  module VARCHAR(191) NOT NULL,
  description TEXT,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `role_permissions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  role_id BIGINT UNSIGNED NOT NULL,
  permission_id BIGINT UNSIGNED NOT NULL,
  granted_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(role_id, permission_id),
  FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_roles` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  is_primary BIGINT UNSIGNED DEFAULT 1,
  assigned_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, role_id),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_branches` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  is_default BIGINT UNSIGNED DEFAULT 0,
  assigned_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, branch_id),
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `login_sessions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  session_token_id VARCHAR(191) NOT NULL UNIQUE,
  ip_address VARCHAR(191),
  user_agent VARCHAR(191),
  remember_me BIGINT UNSIGNED DEFAULT 0,
  is_active BIGINT UNSIGNED DEFAULT 1,
  expires_at VARCHAR(191) NOT NULL,
  revoked_at VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `metal_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  unit VARCHAR(191) DEFAULT 'gm',
  image_url VARCHAR(191),
  description TEXT,
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purity_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  metal_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  fineness DECIMAL(14,4) NOT NULL,
  karat_label VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`metal_id`) REFERENCES `metal_master`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `category_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  hsn_code VARCHAR(191) DEFAULT '7113',
  default_making_type VARCHAR(191) DEFAULT 'per_gram',
  default_making_value DECIMAL(14,4) DEFAULT 650,
  image_url VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subcategory_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  image_url VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`category_id`) REFERENCES `category_master`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `brand_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  origin_city VARCHAR(191),
  description TEXT,
  image_url VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `design_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  category_id BIGINT UNSIGNED,
  collection_name VARCHAR(191),
  artisan_style VARCHAR(191),
  image_url VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `unit_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  symbol VARCHAR(191) NOT NULL,
  description TEXT,
  image_url VARCHAR(191),
  conversion_factor DECIMAL(14,4) DEFAULT 1,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stone_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  shape VARCHAR(191),
  color VARCHAR(191),
  grade VARCHAR(191),
  unit VARCHAR(191) DEFAULT 'ct',
  default_rate DECIMAL(14,4) DEFAULT 0,
  image_url VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stone_shape_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  description TEXT,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stone_color_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  grade_tier VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stone_grade_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  clarity_scale VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hsn_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  hsn_code VARCHAR(191) NOT NULL UNIQUE,
  description TEXT NOT NULL,
  default_cgst_rate DECIMAL(14,4) DEFAULT 1.5,
  default_sgst_rate DECIMAL(14,4) DEFAULT 1.5,
  default_igst_rate DECIMAL(14,4) DEFAULT 3.0,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `rate_sources` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  feed_type VARCHAR(191) DEFAULT 'Manual',
  endpoint_url VARCHAR(191),
  is_primary BIGINT UNSIGNED DEFAULT 0,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `metal_rate_history` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rate_id BIGINT UNSIGNED,
  branch_id BIGINT UNSIGNED,
  metal_id BIGINT UNSIGNED NOT NULL,
  purity_id BIGINT UNSIGNED NOT NULL,
  previous_rate DECIMAL(14,4) DEFAULT 0,
  new_rate DECIMAL(14,4) NOT NULL,
  source_name VARCHAR(191) DEFAULT 'IBJA Bullion Feed',
  data_source VARCHAR(64) DEFAULT 'Manual',
  market_rate DECIMAL(14,4) NULL,
  provider_name VARCHAR(191) NULL,
  provider_updated_at VARCHAR(64) NULL,
  api_fetched_at VARCHAR(64) NULL,
  ist_timestamp VARCHAR(64) NULL,
  approved_by VARCHAR(191) NULL,
  approved_at VARCHAR(64) NULL,
  rate_status VARCHAR(40) DEFAULT 'Approved',
  effective_date VARCHAR(191) NOT NULL,
  effective_time VARCHAR(191) NOT NULL,
  changed_by VARCHAR(191) NOT NULL,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`rate_id`) REFERENCES `metal_rates`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `rate_approvals` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  rate_id BIGINT UNSIGNED NOT NULL,
  requested_rate DECIMAL(14,4) NOT NULL,
  requested_by VARCHAR(191) NOT NULL,
  approved_by VARCHAR(191),
  status VARCHAR(191) DEFAULT 'Approved',
  remarks TEXT,
  decided_at VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`rate_id`) REFERENCES `metal_rates`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ornament_documents` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ornament_id BIGINT UNSIGNED NOT NULL,
  doc_type VARCHAR(191) NOT NULL,
  doc_title VARCHAR(191) NOT NULL,
  file_path VARCHAR(191) NOT NULL,
  uploaded_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ornament_barcodes` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ornament_id BIGINT UNSIGNED NOT NULL,
  barcode VARCHAR(191) NOT NULL UNIQUE,
  qr_payload TEXT,
  printed_count BIGINT UNSIGNED DEFAULT 0,
  last_printed_at VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ornament_status_history` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ornament_id BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(191),
  to_status VARCHAR(191) NOT NULL,
  reason VARCHAR(191),
  reference_type VARCHAR(191),
  reference_id VARCHAR(191),
  changed_by VARCHAR(191) NOT NULL,
  changed_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ornament_location_history` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ornament_id BIGINT UNSIGNED NOT NULL,
  from_branch_id BIGINT UNSIGNED,
  to_branch_id BIGINT UNSIGNED NOT NULL,
  from_location VARCHAR(191),
  to_location VARCHAR(191) NOT NULL,
  moved_by VARCHAR(191) NOT NULL,
  moved_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`from_branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`to_branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hallmark_centres` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  recognition_no VARCHAR(191),
  city VARCHAR(191),
  state VARCHAR(191),
  phone VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hallmark_request_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED NOT NULL,
  ornament_code VARCHAR(191) NOT NULL,
  gross_weight DECIMAL(14,4) NOT NULL,
  purity_code VARCHAR(191) NOT NULL,
  huid VARCHAR(191),
  status VARCHAR(191) DEFAULT 'Pending',
  FOREIGN KEY (`request_id`) REFERENCES `hallmark_requests`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `huid_records` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ornament_id BIGINT UNSIGNED NOT NULL,
  huid VARCHAR(191) NOT NULL UNIQUE,
  hallmark_centre_id BIGINT UNSIGNED,
  purity_verified VARCHAR(191) NOT NULL,
  verified_date VARCHAR(191) NOT NULL,
  certificate_ref VARCHAR(191),
  status VARCHAR(191) DEFAULT 'Verified',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`hallmark_centre_id`) REFERENCES `hallmark_centres`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hallmark_status_history` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  request_id BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(191),
  to_status VARCHAR(191) NOT NULL,
  remarks TEXT,
  updated_by VARCHAR(191) NOT NULL,
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`request_id`) REFERENCES `hallmark_requests`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_addresses` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  address_type VARCHAR(191) DEFAULT 'Primary',
  address_line1 VARCHAR(191) NOT NULL,
  address_line2 VARCHAR(191),
  city VARCHAR(191),
  state VARCHAR(191),
  pincode VARCHAR(191),
  is_default BIGINT UNSIGNED DEFAULT 1,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_notes` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  note_title VARCHAR(191),
  note_body VARCHAR(191) NOT NULL,
  is_pinned BIGINT UNSIGNED DEFAULT 0,
  created_by VARCHAR(191) NOT NULL,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_login` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL UNIQUE,
  login_identifier VARCHAR(191) NOT NULL UNIQUE,
  password_hash VARCHAR(191) NOT NULL,
  is_locked BIGINT UNSIGNED DEFAULT 0,
  failed_attempts BIGINT UNSIGNED DEFAULT 0,
  last_login_at VARCHAR(191),
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_otp` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED,
  mobile_or_email VARCHAR(191) NOT NULL,
  otp_code_hash VARCHAR(191) NOT NULL,
  purpose VARCHAR(191) DEFAULT 'LOGIN',
  expires_at VARCHAR(191) NOT NULL,
  verified_at VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_sessions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  session_token_id VARCHAR(191) NOT NULL UNIQUE,
  ip_address VARCHAR(191),
  user_agent VARCHAR(191),
  is_active BIGINT UNSIGNED DEFAULT 1,
  expires_at VARCHAR(191) NOT NULL,
  revoked_at VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_devices` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  device_name VARCHAR(191) NOT NULL,
  platform VARCHAR(191) DEFAULT 'Web PWA',
  push_token VARCHAR(191),
  last_active_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_jewellery` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED,
  certificate_no VARCHAR(191),
  acquired_date VARCHAR(191) NOT NULL,
  purchase_value DECIMAL(14,4) DEFAULT 0,
  current_estimated_value DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Owned',
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`),
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `supplier_addresses` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_id BIGINT UNSIGNED NOT NULL,
  address_type VARCHAR(191) DEFAULT 'Registered Office',
  address_line1 VARCHAR(191) NOT NULL,
  city VARCHAR(191),
  state VARCHAR(191),
  pincode VARCHAR(191),
  is_default BIGINT UNSIGNED DEFAULT 1,
  FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `supplier_documents` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  supplier_id BIGINT UNSIGNED NOT NULL,
  doc_type VARCHAR(191) NOT NULL,
  doc_number VARCHAR(191),
  file_path VARCHAR(191) NOT NULL,
  verified_status VARCHAR(191) DEFAULT 'Verified',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purchase_orders` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  po_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  order_date VARCHAR(191) NOT NULL,
  expected_date VARCHAR(191),
  total_weight DECIMAL(14,4) DEFAULT 0,
  total_amount DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Approved',
  notes TEXT,
  created_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purchase_order_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  po_id BIGINT UNSIGNED NOT NULL,
  description TEXT NOT NULL,
  metal_id BIGINT UNSIGNED,
  purity_id BIGINT UNSIGNED,
  ordered_qty DECIMAL(14,4) DEFAULT 1,
  ordered_weight DECIMAL(14,4) DEFAULT 0,
  estimated_rate DECIMAL(14,4) DEFAULT 0,
  line_total DECIMAL(14,4) DEFAULT 0,
  FOREIGN KEY (`po_id`) REFERENCES `purchase_orders`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `goods_receipts` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  grn_no VARCHAR(191) NOT NULL UNIQUE,
  po_id BIGINT UNSIGNED,
  branch_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  receipt_date VARCHAR(191) NOT NULL,
  qc_status VARCHAR(191) DEFAULT 'Passed',
  received_by VARCHAR(191),
  notes TEXT,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`po_id`) REFERENCES `purchase_orders`(`id`),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `goods_receipt_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  grn_id BIGINT UNSIGNED NOT NULL,
  description TEXT NOT NULL,
  metal_id BIGINT UNSIGNED,
  purity_id BIGINT UNSIGNED,
  gross_weight DECIMAL(14,4) DEFAULT 0,
  net_weight DECIMAL(14,4) DEFAULT 0,
  qc_passed BIGINT UNSIGNED DEFAULT 1,
  FOREIGN KEY (`grn_id`) REFERENCES `goods_receipts`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purchase_invoices` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purchase_invoice_no VARCHAR(191) NOT NULL UNIQUE,
  purchase_id BIGINT UNSIGNED,
  grn_id BIGINT UNSIGNED,
  branch_id BIGINT UNSIGNED NOT NULL,
  supplier_id BIGINT UNSIGNED NOT NULL,
  invoice_date VARCHAR(191) NOT NULL,
  subtotal DECIMAL(14,4) DEFAULT 0,
  gst_amount DECIMAL(14,4) DEFAULT 0,
  total_amount DECIMAL(14,4) DEFAULT 0,
  paid_amount DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Posted',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`purchase_id`) REFERENCES `purchases`(`id`),
  FOREIGN KEY (`grn_id`) REFERENCES `goods_receipts`(`id`),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`supplier_id`) REFERENCES `suppliers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `purchase_invoice_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  purchase_invoice_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED,
  description TEXT NOT NULL,
  gross_weight DECIMAL(14,4) DEFAULT 0,
  net_weight DECIMAL(14,4) DEFAULT 0,
  rate_per_gm DECIMAL(14,4) DEFAULT 0,
  making_cost DECIMAL(14,4) DEFAULT 0,
  stone_cost DECIMAL(14,4) DEFAULT 0,
  line_total DECIMAL(14,4) DEFAULT 0,
  FOREIGN KEY (`purchase_invoice_id`) REFERENCES `purchase_invoices`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sales_orders` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  quotation_id BIGINT UNSIGNED,
  order_date VARCHAR(191) NOT NULL,
  delivery_date VARCHAR(191),
  total_amount DECIMAL(14,4) DEFAULT 0,
  advance_paid DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Confirmed',
  notes TEXT,
  created_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
  FOREIGN KEY (`quotation_id`) REFERENCES `quotations`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sales_order_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED,
  description TEXT NOT NULL,
  quantity DECIMAL(14,4) DEFAULT 1,
  estimated_weight DECIMAL(14,4) DEFAULT 0,
  estimated_amount DECIMAL(14,4) DEFAULT 0,
  FOREIGN KEY (`order_id`) REFERENCES `sales_orders`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sales_returns` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  return_no VARCHAR(191) NOT NULL UNIQUE,
  invoice_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  return_date VARCHAR(191) NOT NULL,
  return_amount DECIMAL(14,4) NOT NULL,
  reason VARCHAR(191),
  refund_mode VARCHAR(191) DEFAULT 'Credit Note',
  created_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `sales_return_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  return_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED,
  ornament_name VARCHAR(191) NOT NULL,
  net_weight DECIMAL(14,4) DEFAULT 0,
  refund_amount DECIMAL(14,4) NOT NULL,
  FOREIGN KEY (`return_id`) REFERENCES `sales_returns`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `old_gold_transactions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED,
  transaction_date VARCHAR(191) NOT NULL,
  total_gross_weight DECIMAL(14,4) DEFAULT 0,
  total_net_weight DECIMAL(14,4) DEFAULT 0,
  total_fine_weight DECIMAL(14,4) DEFAULT 0,
  total_valuation DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Approved',
  created_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `old_gold_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  transaction_id BIGINT UNSIGNED NOT NULL,
  item_description VARCHAR(191) NOT NULL,
  metal_type VARCHAR(40) NOT NULL DEFAULT 'Gold',
  gross_weight DECIMAL(14,4) NOT NULL,
  stone_weight DECIMAL(14,4) DEFAULT 0,
  net_weight DECIMAL(14,4) NOT NULL,
  purity_label VARCHAR(191) NOT NULL,
  purity_percent DECIMAL(14,4) NOT NULL,
  melting_loss_percent DECIMAL(14,4) DEFAULT 2.0,
  testing_deduction DECIMAL(14,4) DEFAULT 0,
  fine_gold_gm DECIMAL(14,4) NOT NULL,
  rate_per_gm DECIMAL(14,4) NOT NULL,
  final_value DECIMAL(14,4) NOT NULL,
  FOREIGN KEY (`transaction_id`) REFERENCES `old_gold_transactions`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `exchange_transactions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  exchange_ref VARCHAR(191) NOT NULL UNIQUE,
  old_gold_txn_id BIGINT UNSIGNED,
  invoice_id BIGINT UNSIGNED,
  customer_id BIGINT UNSIGNED NOT NULL,
  exchange_value DECIMAL(14,4) NOT NULL,
  exchange_date VARCHAR(191) NOT NULL,
  notes TEXT,
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`old_gold_txn_id`) REFERENCES `old_gold_transactions`(`id`),
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `receipts` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  receipt_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  receipt_date VARCHAR(191) NOT NULL,
  payment_mode VARCHAR(191) NOT NULL,
  amount DECIMAL(14,4) NOT NULL,
  reference_no VARCHAR(191),
  notes TEXT,
  created_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `receipt_allocations` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  receipt_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED NOT NULL,
  allocated_amount DECIMAL(14,4) NOT NULL,
  FOREIGN KEY (`receipt_id`) REFERENCES `receipts`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_allocations` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  payment_id BIGINT UNSIGNED NOT NULL,
  reference_type VARCHAR(191) NOT NULL,
  reference_id BIGINT UNSIGNED NOT NULL,
  allocated_amount DECIMAL(14,4) NOT NULL,
  FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_advances` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  advance_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  advance_date VARCHAR(191) NOT NULL,
  source_type VARCHAR(191) DEFAULT 'Receipt',
  amount DECIMAL(14,4) NOT NULL,
  remaining_amount DECIMAL(14,4) NOT NULL,
  status VARCHAR(191) DEFAULT 'Open',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_advance_adjustments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  advance_id BIGINT UNSIGNED NOT NULL,
  invoice_id BIGINT UNSIGNED NOT NULL,
  adjusted_amount DECIMAL(14,4) NOT NULL,
  adjusted_date VARCHAR(191) NOT NULL,
  FOREIGN KEY (`advance_id`) REFERENCES `customer_advances`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_balances` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  branch_id BIGINT UNSIGNED NOT NULL,
  warehouse_id BIGINT UNSIGNED,
  layer_type VARCHAR(191) NOT NULL,
  item_code VARCHAR(191) NOT NULL,
  item_name VARCHAR(191) NOT NULL,
  qty_balance DECIMAL(14,4) DEFAULT 0,
  weight_balance_gm DECIMAL(14,4) DEFAULT 0,
  valuation_amount DECIMAL(14,4) DEFAULT 0,
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(branch_id, layer_type, item_code),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_adjustments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  adjustment_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  adjustment_date VARCHAR(191) NOT NULL,
  layer_type VARCHAR(191) NOT NULL,
  reason VARCHAR(191) NOT NULL,
  status VARCHAR(191) DEFAULT 'Posted',
  created_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_adjustment_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  adjustment_id BIGINT UNSIGNED NOT NULL,
  item_ref_id BIGINT UNSIGNED,
  item_name VARCHAR(191) NOT NULL,
  qty_delta DECIMAL(14,4) DEFAULT 0,
  weight_delta DECIMAL(14,4) DEFAULT 0,
  notes TEXT,
  FOREIGN KEY (`adjustment_id`) REFERENCES `stock_adjustments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_counts` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  count_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  count_date VARCHAR(191) NOT NULL,
  layer_type VARCHAR(191) DEFAULT 'Piece',
  status VARCHAR(191) DEFAULT 'Completed',
  counted_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_count_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  count_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED,
  item_code VARCHAR(191) NOT NULL,
  system_weight DECIMAL(14,4) DEFAULT 0,
  physical_weight DECIMAL(14,4) DEFAULT 0,
  variance_weight DECIMAL(14,4) DEFAULT 0,
  FOREIGN KEY (`count_id`) REFERENCES `stock_counts`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `stock_variances` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  audit_id BIGINT UNSIGNED,
  branch_id BIGINT UNSIGNED NOT NULL,
  metal_id BIGINT UNSIGNED,
  variance_weight DECIMAL(14,4) NOT NULL,
  variance_value DECIMAL(14,4) NOT NULL,
  resolution_status VARCHAR(191) DEFAULT 'Pending',
  resolved_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`audit_id`) REFERENCES `stock_audits`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karigar_job_materials` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_id BIGINT UNSIGNED NOT NULL,
  material_type VARCHAR(191) NOT NULL,
  metal_id BIGINT UNSIGNED,
  purity_id BIGINT UNSIGNED,
  issued_weight DECIMAL(14,4) NOT NULL,
  returned_weight DECIMAL(14,4) DEFAULT 0,
  FOREIGN KEY (`job_id`) REFERENCES `karigar_jobs`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karigar_material_issues` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  issue_no VARCHAR(191) NOT NULL UNIQUE,
  job_id BIGINT UNSIGNED NOT NULL,
  karigar_id BIGINT UNSIGNED NOT NULL,
  issue_date VARCHAR(191) NOT NULL,
  metal_id BIGINT UNSIGNED NOT NULL,
  purity_id BIGINT UNSIGNED NOT NULL,
  gross_weight DECIMAL(14,4) NOT NULL,
  fine_weight DECIMAL(14,4) NOT NULL,
  issued_by VARCHAR(191),
  FOREIGN KEY (`job_id`) REFERENCES `karigar_jobs`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`karigar_id`) REFERENCES `karigars`(`id`),
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karigar_material_returns` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  return_no VARCHAR(191) NOT NULL UNIQUE,
  job_id BIGINT UNSIGNED NOT NULL,
  karigar_id BIGINT UNSIGNED NOT NULL,
  return_date VARCHAR(191) NOT NULL,
  finished_weight DECIMAL(14,4) NOT NULL,
  scrap_weight DECIMAL(14,4) DEFAULT 0,
  loss_weight DECIMAL(14,4) DEFAULT 0,
  received_by VARCHAR(191),
  FOREIGN KEY (`job_id`) REFERENCES `karigar_jobs`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`karigar_id`) REFERENCES `karigars`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karigar_losses` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_id BIGINT UNSIGNED NOT NULL,
  karigar_id BIGINT UNSIGNED NOT NULL,
  expected_loss_gm DECIMAL(14,4) NOT NULL,
  actual_loss_gm DECIMAL(14,4) NOT NULL,
  excess_loss_gm DECIMAL(14,4) DEFAULT 0,
  approval_status VARCHAR(191) DEFAULT 'Approved',
  approved_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`job_id`) REFERENCES `karigar_jobs`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`karigar_id`) REFERENCES `karigars`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karigar_payments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  voucher_no VARCHAR(191) NOT NULL UNIQUE,
  karigar_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  payment_date VARCHAR(191) NOT NULL,
  payment_mode VARCHAR(191) NOT NULL,
  amount DECIMAL(14,4) NOT NULL,
  notes TEXT,
  created_by VARCHAR(191),
  FOREIGN KEY (`karigar_id`) REFERENCES `karigars`(`id`),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `karigar_settlements` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  settlement_no VARCHAR(191) NOT NULL UNIQUE,
  karigar_id BIGINT UNSIGNED NOT NULL,
  settlement_date VARCHAR(191) NOT NULL,
  metal_settled_gm DECIMAL(14,4) DEFAULT 0,
  cash_settled DECIMAL(14,4) DEFAULT 0,
  remarks TEXT,
  settled_by VARCHAR(191),
  FOREIGN KEY (`karigar_id`) REFERENCES `karigars`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repair_orders` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  repair_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  order_date VARCHAR(191) NOT NULL,
  expected_date VARCHAR(191),
  estimated_cost DECIMAL(14,4) DEFAULT 0,
  final_charges DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'Received',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repair_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  repair_id BIGINT UNSIGNED NOT NULL,
  item_name VARCHAR(191) NOT NULL,
  issue_description VARCHAR(191),
  received_weight DECIMAL(14,4) DEFAULT 0,
  metal_purity VARCHAR(191) DEFAULT '22K',
  FOREIGN KEY (`repair_id`) REFERENCES `repairs`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repair_materials` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  repair_id BIGINT UNSIGNED NOT NULL,
  material_name VARCHAR(191) NOT NULL,
  quantity_gm DECIMAL(14,4) DEFAULT 0,
  cost_amount DECIMAL(14,4) DEFAULT 0,
  FOREIGN KEY (`repair_id`) REFERENCES `repairs`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repair_status_history` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  repair_id BIGINT UNSIGNED NOT NULL,
  from_status VARCHAR(191),
  to_status VARCHAR(191) NOT NULL,
  remarks TEXT,
  updated_by VARCHAR(191) NOT NULL,
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`repair_id`) REFERENCES `repairs`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `repair_payments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  repair_id BIGINT UNSIGNED NOT NULL,
  payment_id BIGINT UNSIGNED,
  payment_date VARCHAR(191) NOT NULL,
  payment_mode VARCHAR(191) NOT NULL,
  amount DECIMAL(14,4) NOT NULL,
  FOREIGN KEY (`repair_id`) REFERENCES `repairs`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `scheme_rules` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  scheme_id BIGINT UNSIGNED NOT NULL,
  rule_name VARCHAR(191) NOT NULL,
  min_installments BIGINT UNSIGNED DEFAULT 11,
  grace_days BIGINT UNSIGNED DEFAULT 7,
  early_closure_bonus_pct DECIMAL(14,4) DEFAULT 0,
  making_discount_pct DECIMAL(14,4) DEFAULT 0,
  FOREIGN KEY (`scheme_id`) REFERENCES `schemes`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `scheme_payments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  enrollment_id BIGINT UNSIGNED NOT NULL,
  installment_id BIGINT UNSIGNED,
  payment_id BIGINT UNSIGNED,
  payment_date VARCHAR(191) NOT NULL,
  payment_mode VARCHAR(191) NOT NULL,
  amount DECIMAL(14,4) NOT NULL,
  FOREIGN KEY (`enrollment_id`) REFERENCES `customer_schemes`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`installment_id`) REFERENCES `scheme_installments`(`id`),
  FOREIGN KEY (`payment_id`) REFERENCES `payments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `scheme_maturity` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  enrollment_id BIGINT UNSIGNED NOT NULL UNIQUE,
  maturity_date VARCHAR(191) NOT NULL,
  principal_paid DECIMAL(14,4) NOT NULL,
  bonus_amount DECIMAL(14,4) NOT NULL,
  total_maturity_value DECIMAL(14,4) NOT NULL,
  redemption_mode VARCHAR(191) DEFAULT 'Advance Credit',
  redeemed_at VARCHAR(191),
  processed_by VARCHAR(191),
  FOREIGN KEY (`enrollment_id`) REFERENCES `customer_schemes`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `account_groups` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  nature VARCHAR(191) NOT NULL,
  display_order BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `account_types` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  group_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  normal_balance VARCHAR(191) NOT NULL,
  FOREIGN KEY (`group_id`) REFERENCES `account_groups`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `chart_of_accounts` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_id BIGINT UNSIGNED,
  group_id BIGINT UNSIGNED,
  type_id BIGINT UNSIGNED,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  opening_balance DECIMAL(14,4) DEFAULT 0,
  is_system BIGINT UNSIGNED DEFAULT 1,
  is_active BIGINT UNSIGNED DEFAULT 1,
  FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`),
  FOREIGN KEY (`group_id`) REFERENCES `account_groups`(`id`),
  FOREIGN KEY (`type_id`) REFERENCES `account_types`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ledger_transactions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  journal_entry_id BIGINT UNSIGNED NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  account_code VARCHAR(191) NOT NULL,
  branch_id BIGINT UNSIGNED,
  txn_date VARCHAR(191) NOT NULL,
  debit DECIMAL(14,4) DEFAULT 0,
  credit DECIMAL(14,4) DEFAULT 0,
  running_balance DECIMAL(14,4) DEFAULT 0,
  narration TEXT,
  FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `metal_ledger_transactions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  metal_ledger_id BIGINT UNSIGNED,
  entity_type VARCHAR(191) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  metal_id BIGINT UNSIGNED NOT NULL,
  purity_id BIGINT UNSIGNED,
  txn_date VARCHAR(191) NOT NULL,
  fine_delta_gm DECIMAL(14,4) NOT NULL,
  reference_type VARCHAR(191),
  reference_id VARCHAR(191),
  FOREIGN KEY (`metal_ledger_id`) REFERENCES `metal_ledger`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`metal_id`) REFERENCES `metals`(`id`),
  FOREIGN KEY (`purity_id`) REFERENCES `purities`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `financial_years` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL,
  start_date VARCHAR(191) NOT NULL,
  end_date VARCHAR(191) NOT NULL,
  is_current BIGINT UNSIGNED DEFAULT 0,
  is_closed BIGINT UNSIGNED DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `accounting_periods` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  financial_year_id BIGINT UNSIGNED NOT NULL,
  period_name VARCHAR(191) NOT NULL,
  start_date VARCHAR(191) NOT NULL,
  end_date VARCHAR(191) NOT NULL,
  is_locked BIGINT UNSIGNED DEFAULT 0,
  FOREIGN KEY (`financial_year_id`) REFERENCES `financial_years`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tax_master` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tax_code VARCHAR(191) NOT NULL UNIQUE,
  tax_name VARCHAR(191) NOT NULL,
  hsn_code VARCHAR(191) NOT NULL,
  cgst_rate DECIMAL(14,4) NOT NULL,
  sgst_rate DECIMAL(14,4) NOT NULL,
  igst_rate DECIMAL(14,4) NOT NULL,
  cess_rate DECIMAL(14,4) DEFAULT 0,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `invoice_tax_details` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_id BIGINT UNSIGNED NOT NULL,
  hsn_code VARCHAR(191) NOT NULL,
  taxable_amount DECIMAL(14,4) NOT NULL,
  cgst_rate DECIMAL(14,4) DEFAULT 0,
  cgst_amount DECIMAL(14,4) DEFAULT 0,
  sgst_rate DECIMAL(14,4) DEFAULT 0,
  sgst_amount DECIMAL(14,4) DEFAULT 0,
  igst_rate DECIMAL(14,4) DEFAULT 0,
  igst_amount DECIMAL(14,4) DEFAULT 0,
  total_tax DECIMAL(14,4) NOT NULL,
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expense_attachments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  expense_id BIGINT UNSIGNED NOT NULL,
  file_name VARCHAR(191) NOT NULL,
  file_path VARCHAR(191) NOT NULL,
  uploaded_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `leads` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  full_name VARCHAR(191) NOT NULL,
  mobile VARCHAR(191) NOT NULL,
  email VARCHAR(191),
  source VARCHAR(191) DEFAULT 'Walk-in',
  interest_category VARCHAR(191),
  estimated_budget DECIMAL(14,4) DEFAULT 0,
  status VARCHAR(191) DEFAULT 'New',
  assigned_to VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `lead_followups` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id BIGINT UNSIGNED NOT NULL,
  followup_date VARCHAR(191) NOT NULL,
  channel VARCHAR(191) DEFAULT 'Phone',
  summary VARCHAR(191) NOT NULL,
  next_followup_date VARCHAR(191),
  created_by VARCHAR(191),
  FOREIGN KEY (`lead_id`) REFERENCES `crm_leads`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `appointments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  appointment_no VARCHAR(191) NOT NULL UNIQUE,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED,
  visitor_name VARCHAR(191) NOT NULL,
  visitor_mobile VARCHAR(191) NOT NULL,
  appointment_date VARCHAR(191) NOT NULL,
  time_slot VARCHAR(191),
  purpose VARCHAR(191),
  status VARCHAR(191) DEFAULT 'Scheduled',
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_wishlists` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_id BIGINT UNSIGNED NOT NULL UNIQUE,
  title VARCHAR(191) DEFAULT 'My Jewellery Wishlist',
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_wishlist_items` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  wishlist_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED NOT NULL,
  notes TEXT,
  added_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(wishlist_id, ornament_id),
  FOREIGN KEY (`wishlist_id`) REFERENCES `customer_wishlists`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_templates` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(191) NOT NULL UNIQUE,
  channel VARCHAR(191) NOT NULL,
  title_template VARCHAR(191) NOT NULL,
  body_template TEXT NOT NULL,
  is_active BIGINT UNSIGNED DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_queue` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  template_code VARCHAR(191),
  recipient_type VARCHAR(191) NOT NULL,
  recipient_id BIGINT UNSIGNED,
  channel VARCHAR(191) NOT NULL,
  subject VARCHAR(191) NOT NULL,
  payload_json TEXT,
  status VARCHAR(191) DEFAULT 'Queued',
  scheduled_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notification_logs` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  queue_id BIGINT UNSIGNED,
  channel VARCHAR(191) NOT NULL,
  recipient VARCHAR(191) NOT NULL,
  delivery_status VARCHAR(191) NOT NULL,
  provider_message VARCHAR(191),
  logged_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (`queue_id`) REFERENCES `notification_queue`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `file_attachments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  entity_type VARCHAR(191) NOT NULL,
  entity_id BIGINT UNSIGNED NOT NULL,
  file_name VARCHAR(191) NOT NULL,
  mime_type VARCHAR(191),
  file_size BIGINT UNSIGNED DEFAULT 0,
  file_path VARCHAR(191) NOT NULL,
  uploaded_by VARCHAR(191),
  created_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `settings` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  setting_key VARCHAR(191) NOT NULL UNIQUE,
  setting_group VARCHAR(191) NOT NULL,
  setting_value VARCHAR(191) NOT NULL,
  updated_by VARCHAR(191) DEFAULT 'System',
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `numbering_sequences` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  module_code VARCHAR(191) NOT NULL UNIQUE,
  prefix VARCHAR(191) NOT NULL,
  next_number BIGINT UNSIGNED NOT NULL DEFAULT 1,
  padding BIGINT UNSIGNED DEFAULT 3,
  financial_year VARCHAR(191) DEFAULT '2026-27',
  updated_at DATETIME NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX `idx_pwd_reset_identifier` ON `password_reset_tokens` (identifier);
CREATE INDEX `idx_login_sessions_user` ON `login_sessions` (user_id, is_active);
CREATE INDEX `idx_customer_sessions_cust` ON `customer_sessions` (customer_id, is_active);
CREATE INDEX `idx_ornament_status_hist` ON `ornament_status_history` (ornament_id);
CREATE INDEX `idx_huid_records_huid` ON `huid_records` (huid);
CREATE INDEX `idx_ledger_txns_acc` ON `ledger_transactions` (account_code, txn_date);

CREATE TABLE IF NOT EXISTS `live_rate_snapshots` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider_id VARCHAR(64) NOT NULL,
  provider_name VARCHAR(191) NOT NULL,
  pricing_basis VARCHAR(191) NOT NULL,
  market_mode VARCHAR(32) NOT NULL DEFAULT 'spot_adjusted',
  market_location VARCHAR(191) NOT NULL DEFAULT 'Jamnagar, Gujarat, India',
  raw_usd_oz_gold DECIMAL(14,4) NULL,
  raw_usd_oz_silver DECIMAL(14,4) NULL,
  usd_inr_rate DECIMAL(12,4) NULL,
  external_gold_24k_per_gm DECIMAL(12,2) NULL,
  external_silver_999_per_gm DECIMAL(12,2) NULL,
  prev_external_gold_24k_per_gm DECIMAL(12,2) NULL,
  prev_external_silver_999_per_gm DECIMAL(12,2) NULL,
  gold_24k_per_gm DECIMAL(12,2) NULL,
  gold_22k_per_gm DECIMAL(12,2) NULL,
  gold_20k_per_gm DECIMAL(12,2) NULL,
  gold_18k_per_gm DECIMAL(12,2) NULL,
  gold_14k_per_gm DECIMAL(12,2) NULL,
  silver_999_per_gm DECIMAL(12,2) NULL,
  silver_925_per_gm DECIMAL(12,2) NULL,
  silver_900_per_gm DECIMAL(12,2) NULL,
  price_change_24k_per_gm DECIMAL(12,2) NOT NULL DEFAULT 0,
  price_change_percent_24k DECIMAL(10,4) NOT NULL DEFAULT 0,
  silver_price_change_per_gm DECIMAL(12,2) NOT NULL DEFAULT 0,
  silver_price_change_percent DECIMAL(10,4) NOT NULL DEFAULT 0,
  market_direction VARCHAR(16) NOT NULL DEFAULT 'flat',
  local_gold_adjustment_per_gm DECIMAL(12,2) NOT NULL DEFAULT 0,
  local_silver_adjustment_per_gm DECIMAL(12,2) NOT NULL DEFAULT 0,
  includes_import_duty TINYINT(1) NOT NULL DEFAULT 0,
  includes_gst TINYINT(1) NOT NULL DEFAULT 0,
  formula_summary TEXT NULL,
  provider_timestamp VARCHAR(128) NULL,
  fetched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_attempt_at VARCHAR(64) NULL,
  freshness_status VARCHAR(32) NOT NULL DEFAULT 'LIVE',
  last_error TEXT NULL,
  raw_meta_json TEXT NULL,
  INDEX `idx_live_rate_snapshots_fetched` (`fetched_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `non_stock_orders` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_no VARCHAR(64) NOT NULL UNIQUE,
  invoice_id BIGINT UNSIGNED NOT NULL,
  invoice_item_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  ornament_id BIGINT UNSIGNED NULL,
  item_name VARCHAR(191) NOT NULL,
  category_name VARCHAR(191) NULL,
  hsn_code VARCHAR(32) NOT NULL DEFAULT '7113',
  metal_name VARCHAR(64) NOT NULL,
  purity_name VARCHAR(64) NOT NULL,
  size VARCHAR(64) NULL,
  gross_weight DECIMAL(14,4) NOT NULL DEFAULT 0,
  stone_weight DECIMAL(14,4) NOT NULL DEFAULT 0,
  net_weight DECIMAL(14,4) NOT NULL DEFAULT 0,
  quantity DECIMAL(14,4) NOT NULL DEFAULT 1,
  rate_per_gm DECIMAL(14,4) NOT NULL DEFAULT 0,
  metal_amount DECIMAL(14,4) NOT NULL DEFAULT 0,
  making_per_gm DECIMAL(14,4) NOT NULL DEFAULT 0,
  making_charge DECIMAL(14,4) NOT NULL DEFAULT 0,
  wastage_charge DECIMAL(14,4) NOT NULL DEFAULT 0,
  stone_value DECIMAL(14,4) NOT NULL DEFAULT 0,
  hallmark_charge DECIMAL(14,4) NOT NULL DEFAULT 0,
  other_charges DECIMAL(14,4) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(14,4) NOT NULL DEFAULT 0,
  gst_rate DECIMAL(6,2) NOT NULL DEFAULT 3,
  gst_amount DECIMAL(14,4) NOT NULL DEFAULT 0,
  final_amount DECIMAL(14,4) NOT NULL DEFAULT 0,
  remarks TEXT NULL,
  item_source_type VARCHAR(64) NOT NULL DEFAULT 'Made to Order',
  status VARCHAR(64) NOT NULL DEFAULT 'Pending',
  linked_ornament_id BIGINT UNSIGNED NULL,
  stock_deducted TINYINT(1) NOT NULL DEFAULT 0,
  linked_at DATETIME NULL,
  status_history_json TEXT NULL,
  created_by VARCHAR(191) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_non_stock_orders_cust` (`customer_id`, `status`),
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
  FOREIGN KEY (`ornament_id`) REFERENCES `ornaments`(`id`),
  FOREIGN KEY (`linked_ornament_id`) REFERENCES `ornaments`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_saving_accounts` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  account_no VARCHAR(64) NOT NULL UNIQUE,
  customer_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  scheme_name VARCHAR(191) NOT NULL DEFAULT 'Monthly Jewellery Saving Plan',
  target_monthly_amount DECIMAL(14,4) NOT NULL DEFAULT 0,
  duration_months INT NOT NULL DEFAULT 11,
  start_date VARCHAR(32) NOT NULL,
  total_deposited DECIMAL(14,4) NOT NULL DEFAULT 0,
  total_adjusted DECIMAL(14,4) NOT NULL DEFAULT 0,
  total_reversed DECIMAL(14,4) NOT NULL DEFAULT 0,
  available_balance DECIMAL(14,4) NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'Active',
  notes TEXT NULL,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_by VARCHAR(191) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_saving_accounts_cust` (`customer_id`, `status`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_saving_transactions` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  txn_no VARCHAR(64) NOT NULL UNIQUE,
  receipt_no VARCHAR(64) NULL UNIQUE,
  account_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  branch_id BIGINT UNSIGNED NOT NULL,
  txn_type VARCHAR(32) NOT NULL,
  txn_date VARCHAR(32) NOT NULL,
  txn_time VARCHAR(32) NOT NULL,
  deposit_month INT NOT NULL,
  deposit_year INT NOT NULL,
  amount DECIMAL(14,4) NOT NULL,
  balance_before DECIMAL(14,4) NOT NULL DEFAULT 0,
  balance_after DECIMAL(14,4) NOT NULL DEFAULT 0,
  payment_mode VARCHAR(64) NULL,
  reference_no VARCHAR(191) NULL,
  invoice_id BIGINT UNSIGNED NULL,
  reversed_txn_id BIGINT UNSIGNED NULL,
  idempotency_key VARCHAR(191) NULL UNIQUE,
  remarks TEXT NULL,
  created_by VARCHAR(191) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_saving_txns_acc_date` (`account_id`, `txn_date`),
  INDEX `idx_saving_txns_cust_ym` (`customer_id`, `deposit_year`, `deposit_month`),
  FOREIGN KEY (`account_id`) REFERENCES `customer_saving_accounts`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
  FOREIGN KEY (`branch_id`) REFERENCES `branches`(`id`),
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`),
  FOREIGN KEY (`reversed_txn_id`) REFERENCES `customer_saving_transactions`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `invoice_saving_adjustments` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  invoice_id BIGINT UNSIGNED NOT NULL,
  saving_account_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  saving_txn_id BIGINT UNSIGNED NULL,
  adjusted_amount DECIMAL(14,4) NOT NULL,
  reversed_amount DECIMAL(14,4) NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'Applied',
  created_by VARCHAR(191) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reversed_at DATETIME NULL,
  INDEX `idx_inv_saving_adj_inv` (`invoice_id`, `status`),
  FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`saving_account_id`) REFERENCES `customer_saving_accounts`(`id`),
  FOREIGN KEY (`customer_id`) REFERENCES `customers`(`id`),
  FOREIGN KEY (`saving_txn_id`) REFERENCES `customer_saving_transactions`(`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  version VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL UNIQUE,
  checksum VARCHAR(64) NOT NULL,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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
  `photo_url` VARCHAR(255) NULL,
  `metal_name` VARCHAR(60) NOT NULL DEFAULT 'Gold',
  `purity_name` VARCHAR(40) NOT NULL DEFAULT '22K',
  `size` VARCHAR(64) NULL,
  `quantity` DECIMAL(12,3) NOT NULL DEFAULT 1.000,
  `gross_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `net_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `rate_per_gm` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `metal_amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `making_per_gm` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `making_charge` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `wastage_percent` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `wastage_charge` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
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
  `karigar_id` BIGINT UNSIGNED NULL,
  `karigar_job_id` BIGINT UNSIGNED NULL,
  `linked_ornament_id` BIGINT UNSIGNED NULL,
  `final_invoice_id` BIGINT UNSIGNED NULL,
  `delivered_at` DATETIME NULL,
  `is_demo` TINYINT(1) NOT NULL DEFAULT 0,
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
  `item_description` VARCHAR(191) NULL,
  `metal_type` VARCHAR(40) NOT NULL DEFAULT 'Gold',
  `purity_label` VARCHAR(40) NOT NULL DEFAULT '22K',
  `purity_percent` DECIMAL(6,2) NOT NULL DEFAULT 91.60,
  `gross_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `stone_deduction_wt` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `net_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `applicable_rate` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `gross_value` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `melting_loss_percent` DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  `fine_gold_gm` DECIMAL(14,4) NOT NULL DEFAULT 0,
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

CREATE TABLE IF NOT EXISTS `customer_order_history` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT UNSIGNED NOT NULL,
  `action_type` VARCHAR(40) NOT NULL DEFAULT 'EDIT',
  `summary` TEXT NOT NULL,
  `old_value_json` LONGTEXT NULL,
  `new_value_json` LONGTEXT NULL,
  `changed_by` VARCHAR(120) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_coh_order` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_vault_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `vault_code` VARCHAR(48) NOT NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `item_name` VARCHAR(255) NOT NULL,
  `category_name` VARCHAR(120) NULL,
  `metal_name` VARCHAR(60) NOT NULL DEFAULT 'Gold',
  `purity_name` VARCHAR(40) NOT NULL DEFAULT '22K',
  `huid` VARCHAR(48) NULL,
  `size` VARCHAR(64) NULL,
  `gross_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `net_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `stone_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `photo_url` VARCHAR(255) NULL,
  `purchase_invoice_id` BIGINT UNSIGNED NULL,
  `purchase_invoice_no` VARCHAR(64) NULL,
  `purchase_date` VARCHAR(20) NULL,
  `purchase_value` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `ownership_status` VARCHAR(40) NOT NULL DEFAULT 'In Customer Vault',
  `source_type` VARCHAR(40) NOT NULL DEFAULT 'Showroom Purchase',
  `source_order_id` BIGINT UNSIGNED NULL,
  `source_ornament_id` BIGINT UNSIGNED NULL,
  `notes` TEXT NULL,
  `is_demo` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by` VARCHAR(120) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cvi_code` (`vault_code`),
  KEY `idx_cvi_customer` (`customer_id`),
  KEY `idx_cvi_huid` (`huid`),
  KEY `idx_cvi_invoice_no` (`purchase_invoice_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_vault_transactions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `vault_item_id` BIGINT UNSIGNED NOT NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `event_type` VARCHAR(48) NOT NULL,
  `event_date` VARCHAR(20) NOT NULL,
  `reference_no` VARCHAR(120) NULL,
  `amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `notes` TEXT NULL,
  `created_by` VARCHAR(120) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cvt_item` (`vault_item_id`),
  KEY `idx_cvt_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ornament_label_settings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `setting_key` VARCHAR(64) NOT NULL DEFAULT 'default',
  `selected_size` VARCHAR(32) NOT NULL DEFAULT '18x12mm',
  `custom_width_mm` DECIMAL(8,2) NOT NULL DEFAULT 18.00,
  `custom_height_mm` DECIMAL(8,2) NOT NULL DEFAULT 12.00,
  `showroom_name` VARCHAR(120) NOT NULL DEFAULT 'BANSI JEWELLERS',
  `fields_config_json` LONGTEXT NOT NULL,
  `updated_by` VARCHAR(120) NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ols_setting_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `master_dropdown_options` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `group_key` VARCHAR(64) NOT NULL,
  `code` VARCHAR(48) NOT NULL DEFAULT '',
  `label` VARCHAR(160) NOT NULL,
  `meta_json` LONGTEXT NOT NULL,
  `display_order` INT NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `is_system` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mdo_group_label` (`group_key`, `label`),
  KEY `idx_mdo_group_order` (`group_key`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `login_attempts` (
  `attempt_key` VARCHAR(191) NOT NULL,
  `attempt_count` INT UNSIGNED NOT NULL DEFAULT 1,
  `reset_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`attempt_key`),
  KEY `idx_login_attempts_reset_at` (`reset_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- Multi-Tenant SaaS Foundation (mirrors migration 019)
-- -----------------------------------------------------------------------------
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

SET FOREIGN_KEY_CHECKS = 1;
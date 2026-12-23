-- =============================================================================
-- JewelFlow ERP — Remove ALL Demo Business Data from Existing Local MySQL DB
-- =============================================================================
-- WARNING — READ BEFORE EXECUTING:
--   1. Confirm you have selected `newjewel` ONLY (NEVER run on another DB!).
--   2. Take a full mysqldump backup FIRST:
--        mysqldump -u root -p --single-transaction --routines --triggers newjewel > newjewel_backup_before_purge.sql
--   3. Run ONLY on a local MySQL database containing OLD DEMO business data and
--      NO genuine live showroom transactions you need to keep.
--   4. Preferred safer option (includes automatic dry-run, FK scan, exact DB
--      name lock, and auth-hash integrity check):
--        cd backend
--        node scripts/purge_demo_business_data.js --dry-run
--        node scripts/purge_demo_business_data.js --reset-business-data-keep-login --database=newjewel --confirm=RESET_BUSINESS_DATA
--   5. STRICTLY PRESERVES:
--      users (login accounts & password hashes), roles, permissions,
--      role_permissions, user_roles, user_branches, companies, branches,
--      warehouses, warehouse_locations, tenants, tenant_subscriptions,
--      master catalogs, settings, system_settings, ornament_label_settings,
--      master_dropdown_options, accounts (balances->0), chart_of_accounts
--      (balances->0), numbering_sequences (next_number->1), and
--      schema_migrations.
-- =============================================================================

USE `newjewel`;
SELECT DATABASE() AS active_database_confirm_must_be_newjewel;

SET FOREIGN_KEY_CHECKS = 0;

TRUNCATE TABLE `sales_invoice_items`;
TRUNCATE TABLE `invoice_tax_details`;
TRUNCATE TABLE `invoice_saving_adjustments`;
TRUNCATE TABLE `sales_return_items`;
TRUNCATE TABLE `sales_returns`;
TRUNCATE TABLE `sales_order_items`;
TRUNCATE TABLE `sales_orders`;
TRUNCATE TABLE `sales_invoices`;
TRUNCATE TABLE `quotation_items`;
TRUNCATE TABLE `quotations`;

TRUNCATE TABLE `receipt_allocations`;
TRUNCATE TABLE `receipts`;
TRUNCATE TABLE `payment_allocations`;
TRUNCATE TABLE `payments`;
TRUNCATE TABLE `expense_attachments`;
TRUNCATE TABLE `expenses`;
TRUNCATE TABLE `journal_entry_items`;
TRUNCATE TABLE `journal_entries`;
TRUNCATE TABLE `ledger_transactions`;

TRUNCATE TABLE `old_gold_items`;
TRUNCATE TABLE `exchange_transactions`;
TRUNCATE TABLE `old_gold_transactions`;
TRUNCATE TABLE `old_gold_exchanges`;

TRUNCATE TABLE `purchase_invoice_items`;
TRUNCATE TABLE `purchase_invoices`;
TRUNCATE TABLE `purchase_order_items`;
TRUNCATE TABLE `purchase_orders`;
TRUNCATE TABLE `goods_receipt_items`;
TRUNCATE TABLE `goods_receipts`;
TRUNCATE TABLE `purchase_items`;
TRUNCATE TABLE `purchases`;

TRUNCATE TABLE `ornament_barcodes`;
TRUNCATE TABLE `ornament_components`;
TRUNCATE TABLE `ornament_documents`;
TRUNCATE TABLE `ornament_images`;
TRUNCATE TABLE `ornament_location_history`;
TRUNCATE TABLE `ornament_status_history`;
TRUNCATE TABLE `ornament_timeline`;
TRUNCATE TABLE `digital_certificates`;
TRUNCATE TABLE `huid_records`;
TRUNCATE TABLE `hallmark_items`;
TRUNCATE TABLE `hallmark_request_items`;
TRUNCATE TABLE `hallmark_status_history`;
TRUNCATE TABLE `hallmark_requests`;
TRUNCATE TABLE `ornaments`;

TRUNCATE TABLE `stock_adjustment_items`;
TRUNCATE TABLE `stock_adjustments`;
TRUNCATE TABLE `stock_count_items`;
TRUNCATE TABLE `stock_counts`;
TRUNCATE TABLE `stock_transfer_items`;
TRUNCATE TABLE `stock_transfers`;
TRUNCATE TABLE `stock_variances`;
TRUNCATE TABLE `stock_audits`;
TRUNCATE TABLE `stock_balances`;
TRUNCATE TABLE `stock_transactions`;
TRUNCATE TABLE `metal_ledger_transactions`;
TRUNCATE TABLE `metal_ledger`;
TRUNCATE TABLE `metal_inventory`;
TRUNCATE TABLE `stone_inventory`;
TRUNCATE TABLE `loose_materials`;

TRUNCATE TABLE `karigar_job_materials`;
TRUNCATE TABLE `karigar_material_issues`;
TRUNCATE TABLE `karigar_material_returns`;
TRUNCATE TABLE `karigar_losses`;
TRUNCATE TABLE `karigar_payments`;
TRUNCATE TABLE `karigar_settlements`;
TRUNCATE TABLE `karigar_jobs`;
TRUNCATE TABLE `karigars`;

TRUNCATE TABLE `repair_images`;
TRUNCATE TABLE `repair_items`;
TRUNCATE TABLE `repair_materials`;
TRUNCATE TABLE `repair_payments`;
TRUNCATE TABLE `repair_status_history`;
TRUNCATE TABLE `repair_orders`;
TRUNCATE TABLE `repairs`;

TRUNCATE TABLE `customer_vault_transactions`;
TRUNCATE TABLE `customer_vault_items`;
TRUNCATE TABLE `customer_order_history`;
TRUNCATE TABLE `customer_order_old_gold`;
TRUNCATE TABLE `customer_order_payments`;
TRUNCATE TABLE `customer_jewellery_orders`;
TRUNCATE TABLE `customer_jewellery`;
TRUNCATE TABLE `customer_saving_transactions`;
TRUNCATE TABLE `customer_saving_accounts`;
TRUNCATE TABLE `customer_advance_adjustments`;
TRUNCATE TABLE `customer_advances`;
TRUNCATE TABLE `customer_wishlist_items`;
TRUNCATE TABLE `customer_wishlists`;
TRUNCATE TABLE `customer_wishlist`;
TRUNCATE TABLE `customer_addresses`;
TRUNCATE TABLE `customer_documents`;
TRUNCATE TABLE `customer_devices`;
TRUNCATE TABLE `customer_feedback`;
TRUNCATE TABLE `customer_interactions`;
TRUNCATE TABLE `customer_notes`;
TRUNCATE TABLE `customer_notifications`;
TRUNCATE TABLE `customer_login`;
TRUNCATE TABLE `customer_otp`;
TRUNCATE TABLE `customer_sessions`;
TRUNCATE TABLE `customer_schemes`;
TRUNCATE TABLE `customers`;

TRUNCATE TABLE `scheme_installments`;
TRUNCATE TABLE `scheme_maturity`;
TRUNCATE TABLE `scheme_payments`;
TRUNCATE TABLE `scheme_rules`;
TRUNCATE TABLE `schemes`;

TRUNCATE TABLE `supplier_addresses`;
TRUNCATE TABLE `supplier_documents`;
TRUNCATE TABLE `suppliers`;

TRUNCATE TABLE `live_rate_snapshots`;
TRUNCATE TABLE `metal_rate_history`;
TRUNCATE TABLE `metal_rates`;
TRUNCATE TABLE `rate_approvals`;
TRUNCATE TABLE `rate_sources`;

TRUNCATE TABLE `lead_followups`;
TRUNCATE TABLE `crm_leads`;
TRUNCATE TABLE `leads`;
TRUNCATE TABLE `crm_appointments`;
TRUNCATE TABLE `appointments`;
TRUNCATE TABLE `non_stock_orders`;
TRUNCATE TABLE `approval_requests`;
TRUNCATE TABLE `notification_logs`;
TRUNCATE TABLE `notification_queue`;
TRUNCATE TABLE `notifications`;
TRUNCATE TABLE `file_attachments`;
TRUNCATE TABLE `audit_logs`;
TRUNCATE TABLE `login_sessions`;

UPDATE `accounts` SET `opening_balance` = 0;
UPDATE `chart_of_accounts` SET `opening_balance` = 0;
UPDATE `numbering_sequences` SET `next_number` = 1;
UPDATE `system_settings` SET `setting_value` = '1' WHERE `setting_key` = 'invoice_next_number';
UPDATE `settings` SET `setting_value` = '1' WHERE `setting_key` = 'invoice_next_number';

SET FOREIGN_KEY_CHECKS = 1;

-- =============================================================================
-- POST-CLEANUP VERIFICATION QUERIES (should show 0 business rows & 4 users)
-- =============================================================================
SELECT 'users_preserved' AS check_name, COUNT(*) AS row_count FROM `users`
UNION ALL SELECT 'roles_preserved', COUNT(*) FROM `roles`
UNION ALL SELECT 'permissions_preserved', COUNT(*) FROM `permissions`
UNION ALL SELECT 'ornaments', COUNT(*) FROM `ornaments`
UNION ALL SELECT 'customers', COUNT(*) FROM `customers`
UNION ALL SELECT 'suppliers', COUNT(*) FROM `suppliers`
UNION ALL SELECT 'karigars', COUNT(*) FROM `karigars`
UNION ALL SELECT 'sales_invoices', COUNT(*) FROM `sales_invoices`
UNION ALL SELECT 'purchases', COUNT(*) FROM `purchases`
UNION ALL SELECT 'payments', COUNT(*) FROM `payments`
UNION ALL SELECT 'repairs', COUNT(*) FROM `repairs`
UNION ALL SELECT 'journal_entries', COUNT(*) FROM `journal_entries`
UNION ALL SELECT 'stock_transactions', COUNT(*) FROM `stock_transactions`
UNION ALL SELECT 'digital_certificates', COUNT(*) FROM `digital_certificates`
UNION ALL SELECT 'customer_jewellery', COUNT(*) FROM `customer_jewellery`
UNION ALL SELECT 'notifications', COUNT(*) FROM `notifications`
UNION ALL SELECT 'accounts_nonzero_opening', COUNT(*) FROM `accounts` WHERE COALESCE(`opening_balance`, 0) != 0
UNION ALL SELECT 'numbering_not_at_1', COUNT(*) FROM `numbering_sequences` WHERE `next_number` != 1;

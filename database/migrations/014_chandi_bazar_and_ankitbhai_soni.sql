-- =============================================================================
-- Migration 014: Business Address -> Old Chandi Bazar, Jamnagar &
-- Owner / Sales Executive / Accountant / Customer -> Ankitbhai Soni
-- Non-destructive update for existing newjewel MySQL/MariaDB databases
-- =============================================================================

SET NAMES utf8mb4;

USE newjewel;

UPDATE `companies`
SET `address` = REPLACE(`address`, 'Old Soni Bazar', 'Old Chandi Bazar')
WHERE `address` LIKE '%Old Soni Bazar%';

UPDATE `companies`
SET `address` = 'Old Chandi Bazar, Jamnagar 3610001'
WHERE `id` = 1 AND (`address` IS NULL OR TRIM(`address`) = '');

UPDATE `users`
SET `full_name` = 'Ankitbhai Soni'
WHERE `id` IN (1, 3, 4);

UPDATE `users`
SET `username` = 'ankit.sales',
    `full_name` = 'Ankitbhai Soni'
WHERE `username` = 'rameshbhai.soni' OR `id` = 3;

UPDATE `customers`
SET `full_name` = 'Ankitbhai Soni',
    `email` = CASE
      WHEN LOWER(COALESCE(`email`, '')) = 'prince.zala@gmail.com' THEN 'ankitbhai.soni@gmail.com'
      ELSE `email`
    END,
    `address` = REPLACE(COALESCE(`address`, 'Old Chandi Bazar'), 'Old Soni Bazar', 'Old Chandi Bazar')
WHERE `id` = 1 OR `full_name` = 'Prince Zala';

UPDATE `customer_addresses`
SET `address_line1` = REPLACE(`address_line1`, 'Old Soni Bazar', 'Old Chandi Bazar')
WHERE `address_line1` LIKE '%Old Soni Bazar%';

UPDATE `karigars`
SET `address` = REPLACE(`address`, 'Old Soni Bazar', 'Old Chandi Bazar')
WHERE `address` LIKE '%Old Soni Bazar%';

UPDATE `crm_appointments`
SET `visitor_name` = REPLACE(`visitor_name`, 'Prince Zala', 'Ankitbhai Soni'),
    `stylist_name` = REPLACE(`stylist_name`, 'Rameshbhai Soni', 'Ankitbhai Soni')
WHERE `visitor_name` LIKE '%Prince Zala%' OR `stylist_name` LIKE '%Rameshbhai Soni%';

UPDATE `appointments`
SET `visitor_name` = REPLACE(`visitor_name`, 'Prince Zala', 'Ankitbhai Soni')
WHERE `visitor_name` LIKE '%Prince Zala%';

UPDATE `crm_leads`
SET `assigned_to` = REPLACE(`assigned_to`, 'Rameshbhai Soni', 'Ankitbhai Soni')
WHERE `assigned_to` LIKE '%Rameshbhai Soni%';

UPDATE `leads`
SET `assigned_to` = REPLACE(`assigned_to`, 'Rameshbhai Soni', 'Ankitbhai Soni')
WHERE `assigned_to` LIKE '%Rameshbhai Soni%';

UPDATE `customer_interactions`
SET `created_by` = REPLACE(`created_by`, 'Rameshbhai Soni', 'Ankitbhai Soni')
WHERE `created_by` LIKE '%Rameshbhai Soni%';

UPDATE `ornament_timeline`
SET `title` = REPLACE(`title`, 'Prince Zala', 'Ankitbhai Soni'),
    `created_by` = REPLACE(`created_by`, 'Rameshbhai Soni', 'Ankitbhai Soni')
WHERE `title` LIKE '%Prince Zala%' OR `created_by` LIKE '%Rameshbhai Soni%';

UPDATE `stock_transactions`
SET `notes` = REPLACE(`notes`, 'Prince Zala', 'Ankitbhai Soni'),
    `created_by` = REPLACE(`created_by`, 'Rameshbhai Soni', 'Ankitbhai Soni')
WHERE `notes` LIKE '%Prince Zala%' OR `created_by` LIKE '%Rameshbhai Soni%';

UPDATE `payments`
SET `party_name` = REPLACE(`party_name`, 'Prince Zala', 'Ankitbhai Soni'),
    `created_by` = REPLACE(`created_by`, 'Rameshbhai Soni', 'Ankitbhai Soni')
WHERE `party_name` LIKE '%Prince Zala%' OR `created_by` LIKE '%Rameshbhai Soni%';

UPDATE `receipts`
SET `created_by` = REPLACE(`created_by`, 'Rameshbhai Soni', 'Ankitbhai Soni')
WHERE `created_by` LIKE '%Rameshbhai Soni%';

UPDATE `quotations`
SET `created_by` = REPLACE(`created_by`, 'Rameshbhai Soni', 'Ankitbhai Soni')
WHERE `created_by` LIKE '%Rameshbhai Soni%';

UPDATE `journal_entries`
SET `narration` = REPLACE(`narration`, 'Prince Zala', 'Ankitbhai Soni'),
    `created_by` = REPLACE(`created_by`, 'Rameshbhai Soni', 'Ankitbhai Soni')
WHERE `narration` LIKE '%Prince Zala%' OR `created_by` LIKE '%Rameshbhai Soni%';

UPDATE `ledger_transactions`
SET `narration` = REPLACE(`narration`, 'Prince Zala', 'Ankitbhai Soni')
WHERE `narration` LIKE '%Prince Zala%';

INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`)
VALUES ('014', '014_chandi_bazar_and_ankitbhai_soni', 'mysql-014');

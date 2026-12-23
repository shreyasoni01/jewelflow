/*M!999999\- enable the sandbox mode */ 
-- MariaDB dump 10.19  Distrib 10.11.16-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: newjewel
-- ------------------------------------------------------
-- Server version	10.11.16-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `account_groups`
--

DROP TABLE IF EXISTS `account_groups`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `account_groups` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `nature` varchar(191) NOT NULL,
  `display_order` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `account_groups`
--

LOCK TABLES `account_groups` WRITE;
/*!40000 ALTER TABLE `account_groups` DISABLE KEYS */;
INSERT INTO `account_groups` VALUES
(1,'AST','Assets','Asset',1),
(2,'LIA','Liabilities','Liability',2),
(3,'EQT','Equity & Capital','Equity',3),
(4,'INC','Income & Revenue','Income',4),
(5,'EXP','Operating Expenses & COGS','Expense',5);
/*!40000 ALTER TABLE `account_groups` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `account_types`
--

DROP TABLE IF EXISTS `account_types`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `account_types` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `group_id` bigint(20) unsigned NOT NULL,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `normal_balance` varchar(191) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `group_id` (`group_id`),
  CONSTRAINT `account_types_ibfk_1` FOREIGN KEY (`group_id`) REFERENCES `account_groups` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `account_types`
--

LOCK TABLES `account_types` WRITE;
/*!40000 ALTER TABLE `account_types` DISABLE KEYS */;
INSERT INTO `account_types` VALUES
(1,1,'CURR_AST','Current Assets','Debit'),
(2,2,'CURR_LIA','Current Liabilities','Credit'),
(3,3,'CAP_EQT','Owner Capital','Credit'),
(4,4,'SALES_INC','Showroom Revenue','Credit'),
(5,5,'OP_EXP','Showroom & Manufacturing Expense','Debit');
/*!40000 ALTER TABLE `account_types` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `accounting_periods`
--

DROP TABLE IF EXISTS `accounting_periods`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `accounting_periods` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `financial_year_id` bigint(20) unsigned NOT NULL,
  `period_name` varchar(191) NOT NULL,
  `start_date` varchar(191) NOT NULL,
  `end_date` varchar(191) NOT NULL,
  `is_locked` bigint(20) unsigned DEFAULT 0,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `financial_year_id` (`financial_year_id`),
  KEY `idx_acct_periods_tenant` (`tenant_id`),
  CONSTRAINT `accounting_periods_ibfk_1` FOREIGN KEY (`financial_year_id`) REFERENCES `financial_years` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `accounting_periods`
--

LOCK TABLES `accounting_periods` WRITE;
/*!40000 ALTER TABLE `accounting_periods` DISABLE KEYS */;
INSERT INTO `accounting_periods` VALUES
(1,1,'Q3 FY26-27 (Oct–Dec 2026)','2026-10-01','2026-12-31',0,1);
/*!40000 ALTER TABLE `accounting_periods` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `accounts`
--

DROP TABLE IF EXISTS `accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `accounts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `account_group` varchar(191) NOT NULL,
  `account_type` varchar(191) NOT NULL,
  `opening_balance` decimal(14,4) DEFAULT 0.0000,
  `is_system` bigint(20) unsigned DEFAULT 1,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=20 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `accounts`
--

LOCK TABLES `accounts` WRITE;
/*!40000 ALTER TABLE `accounts` DISABLE KEYS */;
INSERT INTO `accounts` VALUES
(1,'1001','Cash in Hand','Assets','Current Asset',0.0000,1,1),
(2,'1002','HDFC Bullion Bank A/C','Assets','Bank',0.0000,1,1),
(3,'1003','Gold Stock Inventory','Assets','Inventory',0.0000,1,1),
(4,'1004','Silver Stock Inventory','Assets','Inventory',0.0000,1,1),
(5,'1005','Diamond & Gemstone Inventory','Assets','Inventory',0.0000,1,1),
(6,'1006','Customer Receivables','Assets','Receivable',0.0000,1,1),
(7,'1007','GST Input Credit','Assets','Tax Asset',0.0000,1,1),
(8,'2001','Supplier Payables','Liabilities','Payable',0.0000,1,1),
(9,'2002','Customer Advances & Schemes','Liabilities','Current Liability',0.0000,1,1),
(10,'2003','GST Output Payable','Liabilities','Tax Liability',0.0000,1,1),
(11,'3001','Proprietor Capital A/C','Equity','Capital',0.0000,1,1),
(12,'4001','Jewellery Sales A/C','Income','Revenue',0.0000,1,1),
(13,'4002','Making & Labour Charges Income','Income','Revenue',0.0000,1,1),
(14,'4003','Repair & Service Income','Income','Revenue',0.0000,1,1),
(15,'5001','Staff Salaries Expense','Expenses','Operating Expense',0.0000,1,1),
(16,'5002','Showroom Rent Expense','Expenses','Operating Expense',0.0000,1,1),
(17,'5003','Electricity & Vault Security','Expenses','Operating Expense',0.0000,1,1),
(18,'5004','Marketing & Exhibitions','Expenses','Operating Expense',0.0000,1,1),
(19,'5005','Hallmarking & Bank Charges','Expenses','Operating Expense',0.0000,1,1);
/*!40000 ALTER TABLE `accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `appointments`
--

DROP TABLE IF EXISTS `appointments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `appointments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `appointment_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned DEFAULT NULL,
  `visitor_name` varchar(191) NOT NULL,
  `visitor_mobile` varchar(191) NOT NULL,
  `appointment_date` varchar(191) NOT NULL,
  `time_slot` varchar(191) DEFAULT NULL,
  `purpose` varchar(191) DEFAULT NULL,
  `status` varchar(191) DEFAULT 'Scheduled',
  PRIMARY KEY (`id`),
  UNIQUE KEY `appointment_no` (`appointment_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `appointments_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `appointments_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `appointments`
--

LOCK TABLES `appointments` WRITE;
/*!40000 ALTER TABLE `appointments` DISABLE KEYS */;
/*!40000 ALTER TABLE `appointments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `approval_requests`
--

DROP TABLE IF EXISTS `approval_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `approval_requests` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` bigint(20) unsigned DEFAULT NULL,
  `module` varchar(191) NOT NULL,
  `reference_type` varchar(191) NOT NULL,
  `reference_id` bigint(20) unsigned NOT NULL,
  `request_title` varchar(191) NOT NULL,
  `request_details_json` text DEFAULT NULL,
  `requested_by` varchar(191) NOT NULL,
  `status` varchar(191) DEFAULT 'Pending',
  `approved_by` varchar(191) DEFAULT NULL,
  `decision_reason` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `decided_at` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `approval_requests_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `approval_requests`
--

LOCK TABLES `approval_requests` WRITE;
/*!40000 ALTER TABLE `approval_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `approval_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `audit_logs`
--

DROP TABLE IF EXISTS `audit_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `user_name` varchar(191) NOT NULL,
  `module` varchar(191) NOT NULL,
  `action` varchar(191) NOT NULL,
  `reference_type` varchar(191) DEFAULT NULL,
  `reference_id` varchar(191) DEFAULT NULL,
  `old_value_json` text DEFAULT NULL,
  `new_value_json` text DEFAULT NULL,
  `ip_address` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_audit_logs_module` (`module`,`created_at`),
  KEY `idx_audit_logs_tenant` (`tenant_id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `audit_logs`
--

LOCK TABLES `audit_logs` WRITE;
/*!40000 ALTER TABLE `audit_logs` DISABLE KEYS */;
INSERT INTO `audit_logs` VALUES
(1,1,'Ankitbhai Soni','Auth','STAFF_LOGIN','User','1',NULL,NULL,'127.0.0.1','2026-12-23 13:44:58',1),
(2,1,'Ankitbhai Soni','Auth','STAFF_LOGIN','User','1',NULL,NULL,'127.0.0.1','2026-12-23 13:57:29',1);
/*!40000 ALTER TABLE `audit_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `branches`
--

DROP TABLE IF EXISTS `branches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `branches` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint(20) unsigned NOT NULL,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `city` varchar(191) DEFAULT NULL,
  `state` varchar(191) DEFAULT NULL,
  `phone` varchar(191) DEFAULT NULL,
  `is_main` bigint(20) unsigned DEFAULT 0,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `company_id` (`company_id`),
  KEY `idx_branches_tenant` (`tenant_id`),
  CONSTRAINT `branches_ibfk_1` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `branches`
--

LOCK TABLES `branches` WRITE;
/*!40000 ALTER TABLE `branches` DISABLE KEYS */;
INSERT INTO `branches` VALUES
(1,1,'JMN-MAIN','Jamnagar Showroom','Jamnagar','Gujarat','+91 97120 50447',1,1,'2026-11-19 17:20:47',1);
/*!40000 ALTER TABLE `branches` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `brand_master`
--

DROP TABLE IF EXISTS `brand_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `brand_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `origin_city` varchar(191) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `image_url` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `brand_master`
--

LOCK TABLES `brand_master` WRITE;
/*!40000 ALTER TABLE `brand_master` DISABLE KEYS */;
INSERT INTO `brand_master` VALUES
(1,'BJ-ROYALE','Bansi Heritage Royale','Jamnagar','Handcrafted bridal polki and jadau couture',NULL,1,'2026-11-20 09:18:47'),
(2,'BJ-SOLITAIRE','Bansi Atelier Solitaires','Surat','IGI/GIA certified diamond engagement collections',NULL,1,'2026-11-20 09:18:47'),
(3,'BJ-DIVINE','Swarna Mandir Collection','Jaipur','Antique 22K temple & Nakshi heritage pieces',NULL,1,'2026-11-20 09:18:47');
/*!40000 ALTER TABLE `brand_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `calculation_configs`
--

DROP TABLE IF EXISTS `calculation_configs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `calculation_configs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(191) NOT NULL,
  `method_code` varchar(191) NOT NULL,
  `description` text DEFAULT NULL,
  `making_rate_per_gm` decimal(14,4) DEFAULT 650.0000,
  `making_percent` decimal(14,4) DEFAULT 12.0000,
  `wastage_percent` decimal(14,4) DEFAULT 2.5000,
  `hallmark_charge` decimal(14,4) DEFAULT 45.0000,
  `is_default` bigint(20) unsigned DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `method_code` (`method_code`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `calculation_configs`
--

LOCK TABLES `calculation_configs` WRITE;
/*!40000 ALTER TABLE `calculation_configs` DISABLE KEYS */;
INSERT INTO `calculation_configs` VALUES
(1,'Method A — Component Detailed','METHOD_A','Gold Value + Making Charge + Wastage + Stone Value + Hallmark + Other Charges',850.0000,12.0000,2.5000,45.0000,1),
(2,'Method B — Per Gram Making','METHOD_B','(Net Weight × Metal Rate) + (Net Weight × Making/gm) + Stone Value + Other Charges',950.0000,0.0000,0.0000,45.0000,0),
(3,'Method C — Percentage Making & Wastage','METHOD_C','Gold Value + Making % + Wastage % + Stone Value',0.0000,14.0000,3.0000,45.0000,0);
/*!40000 ALTER TABLE `calculation_configs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `categories`
--

DROP TABLE IF EXISTS `categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `categories` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `hsn_code` varchar(191) DEFAULT '7113',
  `default_making_type` varchar(191) DEFAULT 'per_gram',
  `default_making_value` decimal(14,4) DEFAULT 650.0000,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `categories`
--

LOCK TABLES `categories` WRITE;
/*!40000 ALTER TABLE `categories` DISABLE KEYS */;
INSERT INTO `categories` VALUES
(1,'NCK','Necklaces & Chokers','7113','per_gram',850.0000,1),
(2,'RNG','Rings & Solitaires','7113','per_gram',950.0000,1),
(3,'BNG','Bangles & Kadas','7113','per_gram',720.0000,1),
(4,'ERG','Earrings & Jhumkas','7113','per_gram',680.0000,1),
(5,'BLN','Bullion Coins & Bars','7108','flat',250.0000,1);
/*!40000 ALTER TABLE `categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `category_master`
--

DROP TABLE IF EXISTS `category_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `category_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `hsn_code` varchar(191) DEFAULT '7113',
  `default_making_type` varchar(191) DEFAULT 'per_gram',
  `default_making_value` decimal(14,4) DEFAULT 650.0000,
  `image_url` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `category_master`
--

LOCK TABLES `category_master` WRITE;
/*!40000 ALTER TABLE `category_master` DISABLE KEYS */;
INSERT INTO `category_master` VALUES
(1,'NCK','Necklaces & Chokers','7113','per_gram',850.0000,NULL,1,'2026-11-20 09:18:47'),
(2,'RNG','Rings & Solitaires','7113','per_gram',950.0000,NULL,1,'2026-11-20 09:18:47'),
(3,'BNG','Bangles & Kadas','7113','per_gram',720.0000,NULL,1,'2026-11-20 09:18:47'),
(4,'ERG','Earrings & Jhumkas','7113','per_gram',680.0000,NULL,1,'2026-11-20 09:18:47'),
(5,'BLN','Bullion Coins & Bars','7108','flat',250.0000,NULL,1,'2026-11-20 09:18:47');
/*!40000 ALTER TABLE `category_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `chart_of_accounts`
--

DROP TABLE IF EXISTS `chart_of_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `chart_of_accounts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `account_id` bigint(20) unsigned DEFAULT NULL,
  `group_id` bigint(20) unsigned DEFAULT NULL,
  `type_id` bigint(20) unsigned DEFAULT NULL,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `opening_balance` decimal(14,4) DEFAULT 0.0000,
  `is_system` bigint(20) unsigned DEFAULT 1,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `account_id` (`account_id`),
  KEY `group_id` (`group_id`),
  KEY `type_id` (`type_id`),
  CONSTRAINT `chart_of_accounts_ibfk_1` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`),
  CONSTRAINT `chart_of_accounts_ibfk_2` FOREIGN KEY (`group_id`) REFERENCES `account_groups` (`id`),
  CONSTRAINT `chart_of_accounts_ibfk_3` FOREIGN KEY (`type_id`) REFERENCES `account_types` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=20 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `chart_of_accounts`
--

LOCK TABLES `chart_of_accounts` WRITE;
/*!40000 ALTER TABLE `chart_of_accounts` DISABLE KEYS */;
INSERT INTO `chart_of_accounts` VALUES
(1,1,5,NULL,'1001','Cash in Hand',0.0000,1,1),
(2,2,5,NULL,'1002','HDFC Bullion Bank A/C',0.0000,1,1),
(3,3,5,NULL,'1003','Gold Stock Inventory',0.0000,1,1),
(4,4,5,NULL,'1004','Silver Stock Inventory',0.0000,1,1),
(5,5,5,NULL,'1005','Diamond & Gemstone Inventory',0.0000,1,1),
(6,6,5,NULL,'1006','Customer Receivables',0.0000,1,1),
(7,7,5,NULL,'1007','GST Input Credit',0.0000,1,1),
(8,8,5,NULL,'2001','Supplier Payables',0.0000,1,1),
(9,9,5,NULL,'2002','Customer Advances & Schemes',0.0000,1,1),
(10,10,5,NULL,'2003','GST Output Payable',0.0000,1,1),
(11,11,3,NULL,'3001','Proprietor Capital A/C',0.0000,1,1),
(12,12,4,NULL,'4001','Jewellery Sales A/C',0.0000,1,1),
(13,13,4,NULL,'4002','Making & Labour Charges Income',0.0000,1,1),
(14,14,4,NULL,'4003','Repair & Service Income',0.0000,1,1),
(15,15,5,NULL,'5001','Staff Salaries Expense',0.0000,1,1),
(16,16,5,NULL,'5002','Showroom Rent Expense',0.0000,1,1),
(17,17,5,NULL,'5003','Electricity & Vault Security',0.0000,1,1),
(18,18,5,NULL,'5004','Marketing & Exhibitions',0.0000,1,1),
(19,19,5,NULL,'5005','Hallmarking & Bank Charges',0.0000,1,1);
/*!40000 ALTER TABLE `chart_of_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `companies`
--

DROP TABLE IF EXISTS `companies`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `companies` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(191) NOT NULL,
  `legal_name` varchar(191) NOT NULL,
  `gstin` varchar(191) DEFAULT NULL,
  `pan` varchar(191) DEFAULT NULL,
  `hm_license_no` varchar(191) DEFAULT '799027908',
  `phone` varchar(191) DEFAULT NULL,
  `email` varchar(191) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_companies_tenant` (`tenant_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `companies`
--

LOCK TABLES `companies` WRITE;
/*!40000 ALTER TABLE `companies` DISABLE KEYS */;
INSERT INTO `companies` VALUES
(1,'Bansi Jewellers','Bansi Jewellers','24ARPG6854G1ZD','ARPG6854G','799027908','+91 97120 50447, +91 98252 43727','bansijewellers4@gmail.com','Old Chandi Bazar, Jamnagar 3610001','2026-11-19 17:20:47',1);
/*!40000 ALTER TABLE `companies` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `crm_appointments`
--

DROP TABLE IF EXISTS `crm_appointments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `crm_appointments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `appointment_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned DEFAULT NULL,
  `visitor_name` varchar(191) NOT NULL,
  `visitor_mobile` varchar(191) NOT NULL,
  `appointment_date` varchar(191) NOT NULL,
  `time_slot` varchar(191) DEFAULT '11:30 AM',
  `purpose` varchar(191) DEFAULT 'Bridal Jewellery Consultation',
  `stylist_name` varchar(191) DEFAULT 'Rameshbhai Soni',
  `status` varchar(191) DEFAULT 'Scheduled',
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `appointment_no` (`appointment_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  KEY `idx_crm_appts_date` (`appointment_date`),
  CONSTRAINT `crm_appointments_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `crm_appointments_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `crm_appointments`
--

LOCK TABLES `crm_appointments` WRITE;
/*!40000 ALTER TABLE `crm_appointments` DISABLE KEYS */;
/*!40000 ALTER TABLE `crm_appointments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `crm_leads`
--

DROP TABLE IF EXISTS `crm_leads`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `crm_leads` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `lead_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `full_name` varchar(191) NOT NULL,
  `mobile` varchar(191) NOT NULL,
  `email` varchar(191) DEFAULT NULL,
  `source` varchar(191) DEFAULT 'Walk-in',
  `interest_category` varchar(191) DEFAULT 'Bridal Gold',
  `estimated_budget` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'New',
  `assigned_to` varchar(191) DEFAULT NULL,
  `converted_customer_id` bigint(20) unsigned DEFAULT NULL,
  `follow_up_date` varchar(191) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `lead_no` (`lead_no`),
  KEY `branch_id` (`branch_id`),
  KEY `converted_customer_id` (`converted_customer_id`),
  KEY `idx_crm_leads_status` (`status`),
  CONSTRAINT `crm_leads_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `crm_leads_ibfk_2` FOREIGN KEY (`converted_customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `crm_leads`
--

LOCK TABLES `crm_leads` WRITE;
/*!40000 ALTER TABLE `crm_leads` DISABLE KEYS */;
/*!40000 ALTER TABLE `crm_leads` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_addresses`
--

DROP TABLE IF EXISTS `customer_addresses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_addresses` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `address_type` varchar(191) DEFAULT 'Primary',
  `address_line1` varchar(191) NOT NULL,
  `address_line2` varchar(191) DEFAULT NULL,
  `city` varchar(191) DEFAULT NULL,
  `state` varchar(191) DEFAULT NULL,
  `pincode` varchar(191) DEFAULT NULL,
  `is_default` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `customer_addresses_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_addresses`
--

LOCK TABLES `customer_addresses` WRITE;
/*!40000 ALTER TABLE `customer_addresses` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_addresses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_advance_adjustments`
--

DROP TABLE IF EXISTS `customer_advance_adjustments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_advance_adjustments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `advance_id` bigint(20) unsigned NOT NULL,
  `invoice_id` bigint(20) unsigned NOT NULL,
  `adjusted_amount` decimal(14,4) NOT NULL,
  `adjusted_date` varchar(191) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `advance_id` (`advance_id`),
  KEY `invoice_id` (`invoice_id`),
  CONSTRAINT `customer_advance_adjustments_ibfk_1` FOREIGN KEY (`advance_id`) REFERENCES `customer_advances` (`id`) ON DELETE CASCADE,
  CONSTRAINT `customer_advance_adjustments_ibfk_2` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_advance_adjustments`
--

LOCK TABLES `customer_advance_adjustments` WRITE;
/*!40000 ALTER TABLE `customer_advance_adjustments` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_advance_adjustments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_advances`
--

DROP TABLE IF EXISTS `customer_advances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_advances` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `advance_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `advance_date` varchar(191) NOT NULL,
  `source_type` varchar(191) DEFAULT 'Receipt',
  `amount` decimal(14,4) NOT NULL,
  `remaining_amount` decimal(14,4) NOT NULL,
  `status` varchar(191) DEFAULT 'Open',
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `advance_no` (`advance_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `customer_advances_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `customer_advances_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_advances`
--

LOCK TABLES `customer_advances` WRITE;
/*!40000 ALTER TABLE `customer_advances` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_advances` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_devices`
--

DROP TABLE IF EXISTS `customer_devices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_devices` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `device_name` varchar(191) NOT NULL,
  `platform` varchar(191) DEFAULT 'Web PWA',
  `push_token` varchar(191) DEFAULT NULL,
  `last_active_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `customer_devices_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_devices`
--

LOCK TABLES `customer_devices` WRITE;
/*!40000 ALTER TABLE `customer_devices` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_devices` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_documents`
--

DROP TABLE IF EXISTS `customer_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_documents` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `doc_type` varchar(191) NOT NULL,
  `doc_number` varchar(191) DEFAULT NULL,
  `file_path` varchar(191) NOT NULL,
  `status` varchar(191) DEFAULT 'Verified',
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `customer_documents_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_documents`
--

LOCK TABLES `customer_documents` WRITE;
/*!40000 ALTER TABLE `customer_documents` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_documents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_feedback`
--

DROP TABLE IF EXISTS `customer_feedback`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_feedback` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned DEFAULT NULL,
  `invoice_id` bigint(20) unsigned DEFAULT NULL,
  `rating` bigint(20) unsigned NOT NULL,
  `category` varchar(191) DEFAULT 'Showroom Experience',
  `comments` text NOT NULL,
  `status` varchar(191) DEFAULT 'Open',
  `staff_reply` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `customer_id` (`customer_id`),
  KEY `branch_id` (`branch_id`),
  KEY `invoice_id` (`invoice_id`),
  CONSTRAINT `customer_feedback_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `customer_feedback_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `customer_feedback_ibfk_3` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_feedback`
--

LOCK TABLES `customer_feedback` WRITE;
/*!40000 ALTER TABLE `customer_feedback` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_feedback` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_interactions`
--

DROP TABLE IF EXISTS `customer_interactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_interactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `interaction_type` varchar(191) NOT NULL,
  `subject` varchar(191) NOT NULL,
  `notes` text DEFAULT NULL,
  `follow_up_date` varchar(191) DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `follow_up_time` varchar(32) DEFAULT NULL,
  `is_private` tinyint(1) NOT NULL DEFAULT 1,
  `updated_by` varchar(120) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `customer_interactions_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_interactions`
--

LOCK TABLES `customer_interactions` WRITE;
/*!40000 ALTER TABLE `customer_interactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_interactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_jewellery`
--

DROP TABLE IF EXISTS `customer_jewellery`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_jewellery` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `invoice_id` bigint(20) unsigned DEFAULT NULL,
  `certificate_no` varchar(191) DEFAULT NULL,
  `acquired_date` varchar(191) NOT NULL,
  `purchase_value` decimal(14,4) DEFAULT 0.0000,
  `current_estimated_value` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Owned',
  PRIMARY KEY (`id`),
  KEY `customer_id` (`customer_id`),
  KEY `ornament_id` (`ornament_id`),
  KEY `invoice_id` (`invoice_id`),
  CONSTRAINT `customer_jewellery_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `customer_jewellery_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`),
  CONSTRAINT `customer_jewellery_ibfk_3` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_jewellery`
--

LOCK TABLES `customer_jewellery` WRITE;
/*!40000 ALTER TABLE `customer_jewellery` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_jewellery` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_jewellery_orders`
--

DROP TABLE IF EXISTS `customer_jewellery_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_jewellery_orders` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_no` varchar(48) NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `saving_account_id` bigint(20) unsigned DEFAULT NULL,
  `order_date` varchar(20) NOT NULL,
  `expected_delivery_date` varchar(20) DEFAULT NULL,
  `item_name` varchar(255) NOT NULL,
  `category_name` varchar(120) DEFAULT NULL,
  `hsn_code` varchar(20) NOT NULL DEFAULT '7113',
  `huid` varchar(48) DEFAULT NULL,
  `metal_name` varchar(60) NOT NULL DEFAULT 'Gold',
  `purity_name` varchar(40) NOT NULL DEFAULT '22K',
  `quantity` decimal(12,3) NOT NULL DEFAULT 1.000,
  `gross_weight` decimal(14,3) NOT NULL DEFAULT 0.000,
  `net_weight` decimal(14,3) NOT NULL DEFAULT 0.000,
  `rate_per_gm` decimal(14,2) NOT NULL DEFAULT 0.00,
  `metal_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `making_charge` decimal(14,2) NOT NULL DEFAULT 0.00,
  `hallmark_charge` decimal(14,2) NOT NULL DEFAULT 0.00,
  `stone_charge` decimal(14,2) NOT NULL DEFAULT 0.00,
  `extra_charge` decimal(14,2) NOT NULL DEFAULT 0.00,
  `discount_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `taxable_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `gst_rate` decimal(6,2) NOT NULL DEFAULT 3.00,
  `gst_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `total_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `old_gold_adjusted` decimal(14,2) NOT NULL DEFAULT 0.00,
  `saving_adjusted` decimal(14,2) NOT NULL DEFAULT 0.00,
  `advance_paid` decimal(14,2) NOT NULL DEFAULT 0.00,
  `remaining_balance` decimal(14,2) NOT NULL DEFAULT 0.00,
  `status` varchar(32) NOT NULL DEFAULT 'Pending',
  `remarks` text DEFAULT NULL,
  `final_invoice_id` bigint(20) unsigned DEFAULT NULL,
  `delivered_at` datetime DEFAULT NULL,
  `created_by` varchar(120) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `size` varchar(64) DEFAULT NULL,
  `photo_url` varchar(255) DEFAULT NULL,
  `wastage_percent` decimal(6,2) NOT NULL DEFAULT 0.00,
  `wastage_charge` decimal(14,2) NOT NULL DEFAULT 0.00,
  `karigar_id` bigint(20) unsigned DEFAULT NULL,
  `karigar_job_id` bigint(20) unsigned DEFAULT NULL,
  `linked_ornament_id` bigint(20) unsigned DEFAULT NULL,
  `is_demo` tinyint(1) NOT NULL DEFAULT 0,
  `making_per_gm` decimal(14,2) NOT NULL DEFAULT 0.00,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cjo_order_no` (`order_no`),
  UNIQUE KEY `uq_cjo_final_invoice` (`final_invoice_id`),
  KEY `idx_cjo_customer_status` (`customer_id`,`status`),
  KEY `idx_cjo_branch_date` (`branch_id`,`order_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_jewellery_orders`
--

LOCK TABLES `customer_jewellery_orders` WRITE;
/*!40000 ALTER TABLE `customer_jewellery_orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_jewellery_orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_login`
--

DROP TABLE IF EXISTS `customer_login`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_login` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `login_identifier` varchar(191) NOT NULL,
  `password_hash` varchar(191) NOT NULL,
  `is_locked` bigint(20) unsigned DEFAULT 0,
  `failed_attempts` bigint(20) unsigned DEFAULT 0,
  `last_login_at` varchar(191) DEFAULT NULL,
  `updated_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `customer_id` (`customer_id`),
  UNIQUE KEY `login_identifier` (`login_identifier`),
  CONSTRAINT `customer_login_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_login`
--

LOCK TABLES `customer_login` WRITE;
/*!40000 ALTER TABLE `customer_login` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_login` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_notes`
--

DROP TABLE IF EXISTS `customer_notes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_notes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `note_title` varchar(191) DEFAULT NULL,
  `note_body` varchar(191) NOT NULL,
  `is_pinned` bigint(20) unsigned DEFAULT 0,
  `created_by` varchar(191) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `customer_notes_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_notes`
--

LOCK TABLES `customer_notes` WRITE;
/*!40000 ALTER TABLE `customer_notes` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_notes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_notifications`
--

DROP TABLE IF EXISTS `customer_notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_notifications` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `type` varchar(191) NOT NULL,
  `title` varchar(191) NOT NULL,
  `message` varchar(191) NOT NULL,
  `is_read` bigint(20) unsigned DEFAULT 0,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_cust_notif_customer` (`customer_id`,`is_read`),
  CONSTRAINT `customer_notifications_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_notifications`
--

LOCK TABLES `customer_notifications` WRITE;
/*!40000 ALTER TABLE `customer_notifications` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_order_history`
--

DROP TABLE IF EXISTS `customer_order_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_order_history` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint(20) unsigned NOT NULL,
  `action_type` varchar(40) NOT NULL DEFAULT 'EDIT',
  `summary` text NOT NULL,
  `old_value_json` longtext DEFAULT NULL,
  `new_value_json` longtext DEFAULT NULL,
  `changed_by` varchar(120) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_coh_order` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_order_history`
--

LOCK TABLES `customer_order_history` WRITE;
/*!40000 ALTER TABLE `customer_order_history` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_order_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_order_old_gold`
--

DROP TABLE IF EXISTS `customer_order_old_gold`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_order_old_gold` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint(20) unsigned NOT NULL,
  `old_gold_exchange_id` bigint(20) unsigned DEFAULT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `exchange_no` varchar(48) NOT NULL,
  `item_description` varchar(191) DEFAULT NULL,
  `metal_type` varchar(40) NOT NULL DEFAULT 'Gold',
  `purity_label` varchar(40) NOT NULL DEFAULT '22K',
  `purity_percent` decimal(6,2) NOT NULL DEFAULT 91.60,
  `gross_weight` decimal(14,3) NOT NULL DEFAULT 0.000,
  `stone_deduction_wt` decimal(14,3) NOT NULL DEFAULT 0.000,
  `net_weight` decimal(14,3) NOT NULL DEFAULT 0.000,
  `applicable_rate` decimal(14,2) NOT NULL DEFAULT 0.00,
  `gross_value` decimal(14,2) NOT NULL DEFAULT 0.00,
  `melting_loss_percent` decimal(6,2) NOT NULL DEFAULT 0.00,
  `fine_gold_gm` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `testing_deduction` decimal(14,2) NOT NULL DEFAULT 0.00,
  `final_exchange_amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  `created_by` varchar(120) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_coog_order` (`order_id`),
  KEY `idx_coog_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_order_old_gold`
--

LOCK TABLES `customer_order_old_gold` WRITE;
/*!40000 ALTER TABLE `customer_order_old_gold` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_order_old_gold` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_order_payments`
--

DROP TABLE IF EXISTS `customer_order_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_order_payments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `payment_source` varchar(24) NOT NULL DEFAULT 'Advance',
  `saving_account_id` bigint(20) unsigned DEFAULT NULL,
  `saving_txn_id` bigint(20) unsigned DEFAULT NULL,
  `payment_id` bigint(20) unsigned DEFAULT NULL,
  `voucher_no` varchar(48) NOT NULL,
  `amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `payment_mode` varchar(32) NOT NULL DEFAULT 'Cash',
  `payment_date` varchar(20) NOT NULL,
  `reference_no` varchar(120) DEFAULT NULL,
  `idempotency_key` varchar(120) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `created_by` varchar(120) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cop_idempotency` (`idempotency_key`),
  KEY `idx_cop_order` (`order_id`),
  KEY `idx_cop_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_order_payments`
--

LOCK TABLES `customer_order_payments` WRITE;
/*!40000 ALTER TABLE `customer_order_payments` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_order_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_otp`
--

DROP TABLE IF EXISTS `customer_otp`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_otp` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned DEFAULT NULL,
  `mobile_or_email` varchar(191) NOT NULL,
  `otp_code_hash` varchar(191) NOT NULL,
  `purpose` varchar(191) DEFAULT 'LOGIN',
  `expires_at` varchar(191) NOT NULL,
  `verified_at` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `customer_otp_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_otp`
--

LOCK TABLES `customer_otp` WRITE;
/*!40000 ALTER TABLE `customer_otp` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_otp` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_saving_accounts`
--

DROP TABLE IF EXISTS `customer_saving_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_saving_accounts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `account_no` varchar(64) NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `scheme_name` varchar(191) NOT NULL DEFAULT 'Monthly Jewellery Saving Plan',
  `target_monthly_amount` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `duration_months` int(11) NOT NULL DEFAULT 11,
  `start_date` varchar(32) NOT NULL,
  `total_deposited` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `total_adjusted` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `total_reversed` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `available_balance` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `status` varchar(32) NOT NULL DEFAULT 'Active',
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `is_demo` tinyint(1) NOT NULL DEFAULT 0,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `account_no` (`account_no`),
  KEY `idx_saving_accounts_cust` (`customer_id`,`status`),
  KEY `branch_id` (`branch_id`),
  KEY `idx_csa_tenant_branch` (`tenant_id`,`branch_id`),
  CONSTRAINT `customer_saving_accounts_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `customer_saving_accounts_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_saving_accounts`
--

LOCK TABLES `customer_saving_accounts` WRITE;
/*!40000 ALTER TABLE `customer_saving_accounts` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_saving_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_saving_transactions`
--

DROP TABLE IF EXISTS `customer_saving_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_saving_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `txn_no` varchar(64) NOT NULL,
  `receipt_no` varchar(64) DEFAULT NULL,
  `account_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `txn_type` varchar(32) NOT NULL,
  `txn_date` varchar(32) NOT NULL,
  `txn_time` varchar(32) NOT NULL,
  `deposit_month` int(11) NOT NULL,
  `deposit_year` int(11) NOT NULL,
  `amount` decimal(14,4) NOT NULL,
  `balance_before` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `balance_after` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `payment_mode` varchar(64) DEFAULT NULL,
  `reference_no` varchar(191) DEFAULT NULL,
  `invoice_id` bigint(20) unsigned DEFAULT NULL,
  `reversed_txn_id` bigint(20) unsigned DEFAULT NULL,
  `idempotency_key` varchar(191) DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `txn_no` (`txn_no`),
  UNIQUE KEY `receipt_no` (`receipt_no`),
  UNIQUE KEY `idempotency_key` (`idempotency_key`),
  KEY `idx_saving_txns_acc_date` (`account_id`,`txn_date`),
  KEY `idx_saving_txns_cust_ym` (`customer_id`,`deposit_year`,`deposit_month`),
  KEY `branch_id` (`branch_id`),
  KEY `invoice_id` (`invoice_id`),
  KEY `reversed_txn_id` (`reversed_txn_id`),
  CONSTRAINT `customer_saving_transactions_ibfk_1` FOREIGN KEY (`account_id`) REFERENCES `customer_saving_accounts` (`id`),
  CONSTRAINT `customer_saving_transactions_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `customer_saving_transactions_ibfk_3` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `customer_saving_transactions_ibfk_4` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`),
  CONSTRAINT `customer_saving_transactions_ibfk_5` FOREIGN KEY (`reversed_txn_id`) REFERENCES `customer_saving_transactions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_saving_transactions`
--

LOCK TABLES `customer_saving_transactions` WRITE;
/*!40000 ALTER TABLE `customer_saving_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_saving_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_schemes`
--

DROP TABLE IF EXISTS `customer_schemes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_schemes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `enrollment_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `scheme_id` bigint(20) unsigned NOT NULL,
  `monthly_amount` decimal(14,4) NOT NULL,
  `start_date` varchar(191) NOT NULL,
  `maturity_date` varchar(191) NOT NULL,
  `installments_paid` bigint(20) unsigned DEFAULT 0,
  `total_paid` decimal(14,4) DEFAULT 0.0000,
  `bonus_earned` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Active',
  PRIMARY KEY (`id`),
  UNIQUE KEY `enrollment_no` (`enrollment_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  KEY `scheme_id` (`scheme_id`),
  CONSTRAINT `customer_schemes_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `customer_schemes_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `customer_schemes_ibfk_3` FOREIGN KEY (`scheme_id`) REFERENCES `schemes` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_schemes`
--

LOCK TABLES `customer_schemes` WRITE;
/*!40000 ALTER TABLE `customer_schemes` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_schemes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_sessions`
--

DROP TABLE IF EXISTS `customer_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_sessions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `session_token_id` varchar(191) NOT NULL,
  `ip_address` varchar(191) DEFAULT NULL,
  `user_agent` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `expires_at` varchar(191) NOT NULL,
  `revoked_at` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `session_token_id` (`session_token_id`),
  KEY `idx_customer_sessions_cust` (`customer_id`,`is_active`),
  CONSTRAINT `customer_sessions_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_sessions`
--

LOCK TABLES `customer_sessions` WRITE;
/*!40000 ALTER TABLE `customer_sessions` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_vault_items`
--

DROP TABLE IF EXISTS `customer_vault_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_vault_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `vault_code` varchar(48) NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `item_name` varchar(255) NOT NULL,
  `category_name` varchar(120) DEFAULT NULL,
  `metal_name` varchar(60) NOT NULL DEFAULT 'Gold',
  `purity_name` varchar(40) NOT NULL DEFAULT '22K',
  `huid` varchar(48) DEFAULT NULL,
  `size` varchar(64) DEFAULT NULL,
  `gross_weight` decimal(14,3) NOT NULL DEFAULT 0.000,
  `net_weight` decimal(14,3) NOT NULL DEFAULT 0.000,
  `stone_weight` decimal(14,3) NOT NULL DEFAULT 0.000,
  `photo_url` varchar(255) DEFAULT NULL,
  `purchase_invoice_id` bigint(20) unsigned DEFAULT NULL,
  `purchase_invoice_no` varchar(64) DEFAULT NULL,
  `purchase_date` varchar(20) DEFAULT NULL,
  `purchase_value` decimal(14,2) NOT NULL DEFAULT 0.00,
  `ownership_status` varchar(40) NOT NULL DEFAULT 'In Customer Vault',
  `source_type` varchar(40) NOT NULL DEFAULT 'Showroom Purchase',
  `source_order_id` bigint(20) unsigned DEFAULT NULL,
  `source_ornament_id` bigint(20) unsigned DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `is_demo` tinyint(1) NOT NULL DEFAULT 0,
  `created_by` varchar(120) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cvi_code` (`vault_code`),
  KEY `idx_cvi_customer` (`customer_id`),
  KEY `idx_cvi_huid` (`huid`),
  KEY `idx_cvi_invoice_no` (`purchase_invoice_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_vault_items`
--

LOCK TABLES `customer_vault_items` WRITE;
/*!40000 ALTER TABLE `customer_vault_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_vault_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_vault_transactions`
--

DROP TABLE IF EXISTS `customer_vault_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_vault_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `vault_item_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `event_type` varchar(48) NOT NULL,
  `event_date` varchar(20) NOT NULL,
  `reference_no` varchar(120) DEFAULT NULL,
  `amount` decimal(14,2) NOT NULL DEFAULT 0.00,
  `notes` text DEFAULT NULL,
  `created_by` varchar(120) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_cvt_item` (`vault_item_id`),
  KEY `idx_cvt_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_vault_transactions`
--

LOCK TABLES `customer_vault_transactions` WRITE;
/*!40000 ALTER TABLE `customer_vault_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_vault_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_wishlist`
--

DROP TABLE IF EXISTS `customer_wishlist`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_wishlist` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `customer_id` (`customer_id`,`ornament_id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `customer_wishlist_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `customer_wishlist_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_wishlist`
--

LOCK TABLES `customer_wishlist` WRITE;
/*!40000 ALTER TABLE `customer_wishlist` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_wishlist` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_wishlist_items`
--

DROP TABLE IF EXISTS `customer_wishlist_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_wishlist_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `wishlist_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `notes` text DEFAULT NULL,
  `added_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `wishlist_id` (`wishlist_id`,`ornament_id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `customer_wishlist_items_ibfk_1` FOREIGN KEY (`wishlist_id`) REFERENCES `customer_wishlists` (`id`) ON DELETE CASCADE,
  CONSTRAINT `customer_wishlist_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_wishlist_items`
--

LOCK TABLES `customer_wishlist_items` WRITE;
/*!40000 ALTER TABLE `customer_wishlist_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_wishlist_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customer_wishlists`
--

DROP TABLE IF EXISTS `customer_wishlists`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customer_wishlists` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_id` bigint(20) unsigned NOT NULL,
  `title` varchar(191) DEFAULT 'My Jewellery Wishlist',
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `customer_id` (`customer_id`),
  CONSTRAINT `customer_wishlists_ibfk_1` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customer_wishlists`
--

LOCK TABLES `customer_wishlists` WRITE;
/*!40000 ALTER TABLE `customer_wishlists` DISABLE KEYS */;
/*!40000 ALTER TABLE `customer_wishlists` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `customers`
--

DROP TABLE IF EXISTS `customers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `customers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `customer_code` varchar(191) NOT NULL,
  `full_name` varchar(191) NOT NULL,
  `mobile` varchar(191) NOT NULL,
  `email` varchar(191) DEFAULT NULL,
  `password_hash` varchar(191) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(191) DEFAULT NULL,
  `state` varchar(191) DEFAULT 'Maharashtra',
  `pan` varchar(191) DEFAULT NULL,
  `gstin` varchar(191) DEFAULT NULL,
  `aadhaar` varchar(12) DEFAULT NULL,
  `dob` varchar(191) DEFAULT NULL,
  `anniversary` varchar(191) DEFAULT NULL,
  `loyalty_points` bigint(20) unsigned DEFAULT 0,
  `advance_balance` decimal(14,4) DEFAULT 0.0000,
  `outstanding_balance` decimal(14,4) DEFAULT 0.0000,
  `metal_balance_gm` decimal(14,4) DEFAULT 0.0000,
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `is_demo` tinyint(1) NOT NULL DEFAULT 0,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `customer_code` (`customer_code`),
  UNIQUE KEY `mobile` (`mobile`),
  KEY `idx_customers_aadhaar` (`aadhaar`),
  KEY `idx_customers_tenant` (`tenant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `customers`
--

LOCK TABLES `customers` WRITE;
/*!40000 ALTER TABLE `customers` DISABLE KEYS */;
/*!40000 ALTER TABLE `customers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `design_master`
--

DROP TABLE IF EXISTS `design_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `design_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `category_id` bigint(20) unsigned DEFAULT NULL,
  `collection_name` varchar(191) DEFAULT NULL,
  `artisan_style` varchar(191) DEFAULT NULL,
  `image_url` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `category_id` (`category_id`),
  CONSTRAINT `design_master_ibfk_1` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `design_master`
--

LOCK TABLES `design_master` WRITE;
/*!40000 ALTER TABLE `design_master` DISABLE KEYS */;
INSERT INTO `design_master` VALUES
(1,'DSG-2026-101','Rajwada Kundan Filigree',1,'Royal Bridal 2026','Bikaneri Meenakari',NULL,1,'2026-11-20 09:18:47'),
(2,'DSG-2026-102','Maharaja Pavé Halo',1,'Atelier Solitaires','Micro-Pavé Setting',NULL,1,'2026-11-20 09:18:47'),
(3,'DSG-2026-103','Panna Polki Kada',1,'Nizam Heritage','Open-Back Polki',NULL,1,'2026-11-20 09:18:47');
/*!40000 ALTER TABLE `design_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `digital_certificates`
--

DROP TABLE IF EXISTS `digital_certificates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `digital_certificates` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `certificate_no` varchar(191) NOT NULL,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `invoice_id` bigint(20) unsigned DEFAULT NULL,
  `customer_id` bigint(20) unsigned DEFAULT NULL,
  `issued_date` varchar(191) NOT NULL,
  `verification_hash` varchar(191) NOT NULL,
  `qr_payload` text NOT NULL,
  `status` varchar(191) DEFAULT 'Active',
  PRIMARY KEY (`id`),
  UNIQUE KEY `certificate_no` (`certificate_no`),
  UNIQUE KEY `verification_hash` (`verification_hash`),
  KEY `ornament_id` (`ornament_id`),
  KEY `invoice_id` (`invoice_id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `digital_certificates_ibfk_1` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`),
  CONSTRAINT `digital_certificates_ibfk_2` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`),
  CONSTRAINT `digital_certificates_ibfk_3` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `digital_certificates`
--

LOCK TABLES `digital_certificates` WRITE;
/*!40000 ALTER TABLE `digital_certificates` DISABLE KEYS */;
/*!40000 ALTER TABLE `digital_certificates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `exchange_transactions`
--

DROP TABLE IF EXISTS `exchange_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `exchange_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `exchange_ref` varchar(191) NOT NULL,
  `old_gold_txn_id` bigint(20) unsigned DEFAULT NULL,
  `invoice_id` bigint(20) unsigned DEFAULT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `exchange_value` decimal(14,4) NOT NULL,
  `exchange_date` varchar(191) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `exchange_ref` (`exchange_ref`),
  KEY `old_gold_txn_id` (`old_gold_txn_id`),
  KEY `invoice_id` (`invoice_id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `exchange_transactions_ibfk_1` FOREIGN KEY (`old_gold_txn_id`) REFERENCES `old_gold_transactions` (`id`),
  CONSTRAINT `exchange_transactions_ibfk_2` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`),
  CONSTRAINT `exchange_transactions_ibfk_3` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `exchange_transactions`
--

LOCK TABLES `exchange_transactions` WRITE;
/*!40000 ALTER TABLE `exchange_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `exchange_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expense_attachments`
--

DROP TABLE IF EXISTS `expense_attachments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_attachments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `expense_id` bigint(20) unsigned NOT NULL,
  `file_name` varchar(191) NOT NULL,
  `file_path` varchar(191) NOT NULL,
  `uploaded_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `expense_id` (`expense_id`),
  CONSTRAINT `expense_attachments_ibfk_1` FOREIGN KEY (`expense_id`) REFERENCES `expenses` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expense_attachments`
--

LOCK TABLES `expense_attachments` WRITE;
/*!40000 ALTER TABLE `expense_attachments` DISABLE KEYS */;
/*!40000 ALTER TABLE `expense_attachments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expense_categories`
--

DROP TABLE IF EXISTS `expense_categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `expense_categories` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `account_code` varchar(191) NOT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expense_categories`
--

LOCK TABLES `expense_categories` WRITE;
/*!40000 ALTER TABLE `expense_categories` DISABLE KEYS */;
INSERT INTO `expense_categories` VALUES
(1,'RENT','Showroom Rent','5002',1),
(2,'SALARY','Staff Salaries','5001',1),
(3,'ELEC','Electricity & Security','5003',1),
(4,'ADVT','Marketing & Exhibitions','5004',1),
(5,'HLMK','Hallmarking Charges','5005',1),
(6,'BANK','Card & Bank Charges','5005',1);
/*!40000 ALTER TABLE `expense_categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `expenses`
--

DROP TABLE IF EXISTS `expenses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `expenses` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `expense_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `category_id` bigint(20) unsigned DEFAULT NULL,
  `category_name` varchar(191) NOT NULL,
  `supplier_name` varchar(191) DEFAULT NULL,
  `expense_date` varchar(191) NOT NULL,
  `payment_mode` varchar(191) NOT NULL,
  `base_amount` decimal(14,4) NOT NULL,
  `gst_amount` decimal(14,4) DEFAULT 0.0000,
  `total_amount` decimal(14,4) NOT NULL,
  `status` varchar(191) DEFAULT 'Approved',
  `approved_by` varchar(191) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `expense_no` (`expense_no`),
  KEY `branch_id` (`branch_id`),
  KEY `category_id` (`category_id`),
  KEY `idx_expenses_tenant_branch` (`tenant_id`,`branch_id`),
  CONSTRAINT `expenses_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `expenses_ibfk_2` FOREIGN KEY (`category_id`) REFERENCES `expense_categories` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `expenses`
--

LOCK TABLES `expenses` WRITE;
/*!40000 ALTER TABLE `expenses` DISABLE KEYS */;
/*!40000 ALTER TABLE `expenses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `file_attachments`
--

DROP TABLE IF EXISTS `file_attachments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `file_attachments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `entity_type` varchar(191) NOT NULL,
  `entity_id` bigint(20) unsigned NOT NULL,
  `file_name` varchar(191) NOT NULL,
  `mime_type` varchar(191) DEFAULT NULL,
  `file_size` bigint(20) unsigned DEFAULT 0,
  `file_path` varchar(191) NOT NULL,
  `uploaded_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `file_attachments`
--

LOCK TABLES `file_attachments` WRITE;
/*!40000 ALTER TABLE `file_attachments` DISABLE KEYS */;
/*!40000 ALTER TABLE `file_attachments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `financial_years`
--

DROP TABLE IF EXISTS `financial_years`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `financial_years` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `start_date` varchar(191) NOT NULL,
  `end_date` varchar(191) NOT NULL,
  `is_current` bigint(20) unsigned DEFAULT 0,
  `is_closed` bigint(20) unsigned DEFAULT 0,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `idx_fy_tenant` (`tenant_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `financial_years`
--

LOCK TABLES `financial_years` WRITE;
/*!40000 ALTER TABLE `financial_years` DISABLE KEYS */;
INSERT INTO `financial_years` VALUES
(1,'FY2026-27','FY 2026-27 (Apr 2026 – Mar 2027)','2026-04-01','2027-03-31',1,0,1);
/*!40000 ALTER TABLE `financial_years` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `goods_receipt_items`
--

DROP TABLE IF EXISTS `goods_receipt_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `goods_receipt_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `grn_id` bigint(20) unsigned NOT NULL,
  `description` text NOT NULL,
  `metal_id` bigint(20) unsigned DEFAULT NULL,
  `purity_id` bigint(20) unsigned DEFAULT NULL,
  `gross_weight` decimal(14,4) DEFAULT 0.0000,
  `net_weight` decimal(14,4) DEFAULT 0.0000,
  `qc_passed` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `grn_id` (`grn_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `goods_receipt_items_ibfk_1` FOREIGN KEY (`grn_id`) REFERENCES `goods_receipts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `goods_receipt_items_ibfk_2` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `goods_receipt_items_ibfk_3` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `goods_receipt_items`
--

LOCK TABLES `goods_receipt_items` WRITE;
/*!40000 ALTER TABLE `goods_receipt_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `goods_receipt_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `goods_receipts`
--

DROP TABLE IF EXISTS `goods_receipts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `goods_receipts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `grn_no` varchar(191) NOT NULL,
  `po_id` bigint(20) unsigned DEFAULT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `supplier_id` bigint(20) unsigned NOT NULL,
  `receipt_date` varchar(191) NOT NULL,
  `qc_status` varchar(191) DEFAULT 'Passed',
  `received_by` varchar(191) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `grn_no` (`grn_no`),
  KEY `po_id` (`po_id`),
  KEY `branch_id` (`branch_id`),
  KEY `supplier_id` (`supplier_id`),
  CONSTRAINT `goods_receipts_ibfk_1` FOREIGN KEY (`po_id`) REFERENCES `purchase_orders` (`id`),
  CONSTRAINT `goods_receipts_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `goods_receipts_ibfk_3` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `goods_receipts`
--

LOCK TABLES `goods_receipts` WRITE;
/*!40000 ALTER TABLE `goods_receipts` DISABLE KEYS */;
/*!40000 ALTER TABLE `goods_receipts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hallmark_centres`
--

DROP TABLE IF EXISTS `hallmark_centres`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `hallmark_centres` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `recognition_no` varchar(191) DEFAULT NULL,
  `city` varchar(191) DEFAULT NULL,
  `state` varchar(191) DEFAULT NULL,
  `phone` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hallmark_centres`
--

LOCK TABLES `hallmark_centres` WRITE;
/*!40000 ALTER TABLE `hallmark_centres` DISABLE KEYS */;
INSERT INTO `hallmark_centres` VALUES
(1,'BIS-JMN-01','Jamnagar BIS Assay & Hallmarking Centre','AHC/WRO/2021/0118','Jamnagar','Gujarat','+91 288 255 4470',1),
(2,'BIS-AMD-02','Ahmedabad Precision Assay Lab','AHC/WRO/2022/0409','Ahmedabad','Gujarat','+91 79 2658 1190',1);
/*!40000 ALTER TABLE `hallmark_centres` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hallmark_items`
--

DROP TABLE IF EXISTS `hallmark_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `hallmark_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `ornament_code` varchar(191) NOT NULL,
  `ornament_name` varchar(191) NOT NULL,
  `gross_weight` decimal(14,4) NOT NULL,
  `purity_code` varchar(191) NOT NULL,
  `huid` varchar(191) DEFAULT NULL,
  `verification_status` varchar(191) DEFAULT 'Pending',
  `verified_at` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `request_id` (`request_id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `hallmark_items_ibfk_1` FOREIGN KEY (`request_id`) REFERENCES `hallmark_requests` (`id`) ON DELETE CASCADE,
  CONSTRAINT `hallmark_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hallmark_items`
--

LOCK TABLES `hallmark_items` WRITE;
/*!40000 ALTER TABLE `hallmark_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `hallmark_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hallmark_request_items`
--

DROP TABLE IF EXISTS `hallmark_request_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `hallmark_request_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `ornament_code` varchar(191) NOT NULL,
  `gross_weight` decimal(14,4) NOT NULL,
  `purity_code` varchar(191) NOT NULL,
  `huid` varchar(191) DEFAULT NULL,
  `status` varchar(191) DEFAULT 'Pending',
  PRIMARY KEY (`id`),
  KEY `request_id` (`request_id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `hallmark_request_items_ibfk_1` FOREIGN KEY (`request_id`) REFERENCES `hallmark_requests` (`id`) ON DELETE CASCADE,
  CONSTRAINT `hallmark_request_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hallmark_request_items`
--

LOCK TABLES `hallmark_request_items` WRITE;
/*!40000 ALTER TABLE `hallmark_request_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `hallmark_request_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hallmark_requests`
--

DROP TABLE IF EXISTS `hallmark_requests`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `hallmark_requests` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `request_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `centre_name` varchar(191) NOT NULL,
  `submitted_date` varchar(191) NOT NULL,
  `expected_date` varchar(191) DEFAULT NULL,
  `status` varchar(191) DEFAULT 'Submitted',
  `total_pieces` bigint(20) unsigned DEFAULT 0,
  `hallmark_charges` decimal(14,4) DEFAULT 0.0000,
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `request_no` (`request_no`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `hallmark_requests_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hallmark_requests`
--

LOCK TABLES `hallmark_requests` WRITE;
/*!40000 ALTER TABLE `hallmark_requests` DISABLE KEYS */;
/*!40000 ALTER TABLE `hallmark_requests` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hallmark_status_history`
--

DROP TABLE IF EXISTS `hallmark_status_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `hallmark_status_history` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `request_id` bigint(20) unsigned NOT NULL,
  `from_status` varchar(191) DEFAULT NULL,
  `to_status` varchar(191) NOT NULL,
  `remarks` text DEFAULT NULL,
  `updated_by` varchar(191) NOT NULL,
  `updated_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `request_id` (`request_id`),
  CONSTRAINT `hallmark_status_history_ibfk_1` FOREIGN KEY (`request_id`) REFERENCES `hallmark_requests` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hallmark_status_history`
--

LOCK TABLES `hallmark_status_history` WRITE;
/*!40000 ALTER TABLE `hallmark_status_history` DISABLE KEYS */;
/*!40000 ALTER TABLE `hallmark_status_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `hsn_master`
--

DROP TABLE IF EXISTS `hsn_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `hsn_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `hsn_code` varchar(191) NOT NULL,
  `description` text NOT NULL,
  `default_cgst_rate` decimal(14,4) DEFAULT 1.5000,
  `default_sgst_rate` decimal(14,4) DEFAULT 1.5000,
  `default_igst_rate` decimal(14,4) DEFAULT 3.0000,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `hsn_code` (`hsn_code`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `hsn_master`
--

LOCK TABLES `hsn_master` WRITE;
/*!40000 ALTER TABLE `hsn_master` DISABLE KEYS */;
INSERT INTO `hsn_master` VALUES
(1,'7113','Articles of jewellery & parts thereof, of precious metal',1.5000,1.5000,3.0000,1),
(2,'7108','Gold bullion bars, coins & unwrought forms',1.5000,1.5000,3.0000,1),
(3,'7102','Cut & polished loose diamonds',0.7500,0.7500,1.5000,1),
(4,'9987','Jewellery repair, polishing & customization services',9.0000,9.0000,18.0000,1);
/*!40000 ALTER TABLE `hsn_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `huid_records`
--

DROP TABLE IF EXISTS `huid_records`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `huid_records` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `huid` varchar(191) NOT NULL,
  `hallmark_centre_id` bigint(20) unsigned DEFAULT NULL,
  `purity_verified` varchar(191) NOT NULL,
  `verified_date` varchar(191) NOT NULL,
  `certificate_ref` varchar(191) DEFAULT NULL,
  `status` varchar(191) DEFAULT 'Verified',
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `huid` (`huid`),
  KEY `ornament_id` (`ornament_id`),
  KEY `hallmark_centre_id` (`hallmark_centre_id`),
  KEY `idx_huid_records_huid` (`huid`),
  CONSTRAINT `huid_records_ibfk_1` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `huid_records_ibfk_2` FOREIGN KEY (`hallmark_centre_id`) REFERENCES `hallmark_centres` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `huid_records`
--

LOCK TABLES `huid_records` WRITE;
/*!40000 ALTER TABLE `huid_records` DISABLE KEYS */;
/*!40000 ALTER TABLE `huid_records` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invoice_saving_adjustments`
--

DROP TABLE IF EXISTS `invoice_saving_adjustments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `invoice_saving_adjustments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `invoice_id` bigint(20) unsigned NOT NULL,
  `saving_account_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `saving_txn_id` bigint(20) unsigned DEFAULT NULL,
  `adjusted_amount` decimal(14,4) NOT NULL,
  `reversed_amount` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `status` varchar(32) NOT NULL DEFAULT 'Applied',
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `reversed_at` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_inv_saving_adj_inv` (`invoice_id`,`status`),
  KEY `saving_account_id` (`saving_account_id`),
  KEY `customer_id` (`customer_id`),
  KEY `saving_txn_id` (`saving_txn_id`),
  CONSTRAINT `invoice_saving_adjustments_ibfk_1` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`) ON DELETE CASCADE,
  CONSTRAINT `invoice_saving_adjustments_ibfk_2` FOREIGN KEY (`saving_account_id`) REFERENCES `customer_saving_accounts` (`id`),
  CONSTRAINT `invoice_saving_adjustments_ibfk_3` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `invoice_saving_adjustments_ibfk_4` FOREIGN KEY (`saving_txn_id`) REFERENCES `customer_saving_transactions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invoice_saving_adjustments`
--

LOCK TABLES `invoice_saving_adjustments` WRITE;
/*!40000 ALTER TABLE `invoice_saving_adjustments` DISABLE KEYS */;
/*!40000 ALTER TABLE `invoice_saving_adjustments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `invoice_tax_details`
--

DROP TABLE IF EXISTS `invoice_tax_details`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `invoice_tax_details` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `invoice_id` bigint(20) unsigned NOT NULL,
  `hsn_code` varchar(191) NOT NULL,
  `taxable_amount` decimal(14,4) NOT NULL,
  `cgst_rate` decimal(14,4) DEFAULT 0.0000,
  `cgst_amount` decimal(14,4) DEFAULT 0.0000,
  `sgst_rate` decimal(14,4) DEFAULT 0.0000,
  `sgst_amount` decimal(14,4) DEFAULT 0.0000,
  `igst_rate` decimal(14,4) DEFAULT 0.0000,
  `igst_amount` decimal(14,4) DEFAULT 0.0000,
  `total_tax` decimal(14,4) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `invoice_id` (`invoice_id`),
  CONSTRAINT `invoice_tax_details_ibfk_1` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `invoice_tax_details`
--

LOCK TABLES `invoice_tax_details` WRITE;
/*!40000 ALTER TABLE `invoice_tax_details` DISABLE KEYS */;
/*!40000 ALTER TABLE `invoice_tax_details` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `journal_entries`
--

DROP TABLE IF EXISTS `journal_entries`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `journal_entries` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `voucher_no` varchar(191) NOT NULL,
  `voucher_type` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned DEFAULT NULL,
  `entry_date` varchar(191) NOT NULL,
  `narration` text NOT NULL,
  `reference_type` varchar(191) DEFAULT NULL,
  `reference_id` varchar(191) DEFAULT NULL,
  `total_debit` decimal(14,4) NOT NULL,
  `total_credit` decimal(14,4) NOT NULL,
  `status` varchar(191) DEFAULT 'Posted',
  `created_by` varchar(191) DEFAULT 'System',
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `voucher_no` (`voucher_no`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `journal_entries_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `journal_entries`
--

LOCK TABLES `journal_entries` WRITE;
/*!40000 ALTER TABLE `journal_entries` DISABLE KEYS */;
/*!40000 ALTER TABLE `journal_entries` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `journal_entry_items`
--

DROP TABLE IF EXISTS `journal_entry_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `journal_entry_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `entry_id` bigint(20) unsigned NOT NULL,
  `account_id` bigint(20) unsigned NOT NULL,
  `account_code` varchar(191) NOT NULL,
  `account_name` varchar(191) NOT NULL,
  `debit` decimal(14,4) DEFAULT 0.0000,
  `credit` decimal(14,4) DEFAULT 0.0000,
  `party_type` varchar(191) DEFAULT NULL,
  `party_id` bigint(20) unsigned DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `entry_id` (`entry_id`),
  KEY `account_id` (`account_id`),
  CONSTRAINT `journal_entry_items_ibfk_1` FOREIGN KEY (`entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE CASCADE,
  CONSTRAINT `journal_entry_items_ibfk_2` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `journal_entry_items`
--

LOCK TABLES `journal_entry_items` WRITE;
/*!40000 ALTER TABLE `journal_entry_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `journal_entry_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `karigar_job_materials`
--

DROP TABLE IF EXISTS `karigar_job_materials`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `karigar_job_materials` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `job_id` bigint(20) unsigned NOT NULL,
  `material_type` varchar(191) NOT NULL,
  `metal_id` bigint(20) unsigned DEFAULT NULL,
  `purity_id` bigint(20) unsigned DEFAULT NULL,
  `issued_weight` decimal(14,4) NOT NULL,
  `returned_weight` decimal(14,4) DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  KEY `job_id` (`job_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `karigar_job_materials_ibfk_1` FOREIGN KEY (`job_id`) REFERENCES `karigar_jobs` (`id`) ON DELETE CASCADE,
  CONSTRAINT `karigar_job_materials_ibfk_2` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `karigar_job_materials_ibfk_3` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `karigar_job_materials`
--

LOCK TABLES `karigar_job_materials` WRITE;
/*!40000 ALTER TABLE `karigar_job_materials` DISABLE KEYS */;
/*!40000 ALTER TABLE `karigar_job_materials` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `karigar_jobs`
--

DROP TABLE IF EXISTS `karigar_jobs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `karigar_jobs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `job_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `karigar_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned DEFAULT NULL,
  `order_ref` varchar(191) DEFAULT NULL,
  `design_name` varchar(191) NOT NULL,
  `metal_id` bigint(20) unsigned NOT NULL,
  `purity_id` bigint(20) unsigned NOT NULL,
  `issued_weight` decimal(14,4) NOT NULL,
  `expected_loss_percent` decimal(14,4) DEFAULT 1.5000,
  `expected_return_weight` decimal(14,4) NOT NULL,
  `actual_return_weight` decimal(14,4) DEFAULT 0.0000,
  `actual_loss_weight` decimal(14,4) DEFAULT 0.0000,
  `excess_loss_weight` decimal(14,4) DEFAULT 0.0000,
  `labour_charges` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'In Progress',
  `due_date` varchar(191) DEFAULT NULL,
  `returned_at` varchar(191) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `job_no` (`job_no`),
  KEY `branch_id` (`branch_id`),
  KEY `karigar_id` (`karigar_id`),
  KEY `ornament_id` (`ornament_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `karigar_jobs_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `karigar_jobs_ibfk_2` FOREIGN KEY (`karigar_id`) REFERENCES `karigars` (`id`),
  CONSTRAINT `karigar_jobs_ibfk_3` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`),
  CONSTRAINT `karigar_jobs_ibfk_4` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `karigar_jobs_ibfk_5` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `karigar_jobs`
--

LOCK TABLES `karigar_jobs` WRITE;
/*!40000 ALTER TABLE `karigar_jobs` DISABLE KEYS */;
/*!40000 ALTER TABLE `karigar_jobs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `karigar_losses`
--

DROP TABLE IF EXISTS `karigar_losses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `karigar_losses` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `job_id` bigint(20) unsigned NOT NULL,
  `karigar_id` bigint(20) unsigned NOT NULL,
  `expected_loss_gm` decimal(14,4) NOT NULL,
  `actual_loss_gm` decimal(14,4) NOT NULL,
  `excess_loss_gm` decimal(14,4) DEFAULT 0.0000,
  `approval_status` varchar(191) DEFAULT 'Approved',
  `approved_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `job_id` (`job_id`),
  KEY `karigar_id` (`karigar_id`),
  CONSTRAINT `karigar_losses_ibfk_1` FOREIGN KEY (`job_id`) REFERENCES `karigar_jobs` (`id`) ON DELETE CASCADE,
  CONSTRAINT `karigar_losses_ibfk_2` FOREIGN KEY (`karigar_id`) REFERENCES `karigars` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `karigar_losses`
--

LOCK TABLES `karigar_losses` WRITE;
/*!40000 ALTER TABLE `karigar_losses` DISABLE KEYS */;
/*!40000 ALTER TABLE `karigar_losses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `karigar_material_issues`
--

DROP TABLE IF EXISTS `karigar_material_issues`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `karigar_material_issues` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `issue_no` varchar(191) NOT NULL,
  `job_id` bigint(20) unsigned NOT NULL,
  `karigar_id` bigint(20) unsigned NOT NULL,
  `issue_date` varchar(191) NOT NULL,
  `metal_id` bigint(20) unsigned NOT NULL,
  `purity_id` bigint(20) unsigned NOT NULL,
  `gross_weight` decimal(14,4) NOT NULL,
  `fine_weight` decimal(14,4) NOT NULL,
  `issued_by` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `issue_no` (`issue_no`),
  KEY `job_id` (`job_id`),
  KEY `karigar_id` (`karigar_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `karigar_material_issues_ibfk_1` FOREIGN KEY (`job_id`) REFERENCES `karigar_jobs` (`id`) ON DELETE CASCADE,
  CONSTRAINT `karigar_material_issues_ibfk_2` FOREIGN KEY (`karigar_id`) REFERENCES `karigars` (`id`),
  CONSTRAINT `karigar_material_issues_ibfk_3` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `karigar_material_issues_ibfk_4` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `karigar_material_issues`
--

LOCK TABLES `karigar_material_issues` WRITE;
/*!40000 ALTER TABLE `karigar_material_issues` DISABLE KEYS */;
/*!40000 ALTER TABLE `karigar_material_issues` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `karigar_material_returns`
--

DROP TABLE IF EXISTS `karigar_material_returns`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `karigar_material_returns` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `return_no` varchar(191) NOT NULL,
  `job_id` bigint(20) unsigned NOT NULL,
  `karigar_id` bigint(20) unsigned NOT NULL,
  `return_date` varchar(191) NOT NULL,
  `finished_weight` decimal(14,4) NOT NULL,
  `scrap_weight` decimal(14,4) DEFAULT 0.0000,
  `loss_weight` decimal(14,4) DEFAULT 0.0000,
  `received_by` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `return_no` (`return_no`),
  KEY `job_id` (`job_id`),
  KEY `karigar_id` (`karigar_id`),
  CONSTRAINT `karigar_material_returns_ibfk_1` FOREIGN KEY (`job_id`) REFERENCES `karigar_jobs` (`id`) ON DELETE CASCADE,
  CONSTRAINT `karigar_material_returns_ibfk_2` FOREIGN KEY (`karigar_id`) REFERENCES `karigars` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `karigar_material_returns`
--

LOCK TABLES `karigar_material_returns` WRITE;
/*!40000 ALTER TABLE `karigar_material_returns` DISABLE KEYS */;
/*!40000 ALTER TABLE `karigar_material_returns` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `karigar_payments`
--

DROP TABLE IF EXISTS `karigar_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `karigar_payments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `voucher_no` varchar(191) NOT NULL,
  `karigar_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `payment_date` varchar(191) NOT NULL,
  `payment_mode` varchar(191) NOT NULL,
  `amount` decimal(14,4) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `voucher_no` (`voucher_no`),
  KEY `karigar_id` (`karigar_id`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `karigar_payments_ibfk_1` FOREIGN KEY (`karigar_id`) REFERENCES `karigars` (`id`),
  CONSTRAINT `karigar_payments_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `karigar_payments`
--

LOCK TABLES `karigar_payments` WRITE;
/*!40000 ALTER TABLE `karigar_payments` DISABLE KEYS */;
/*!40000 ALTER TABLE `karigar_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `karigar_settlements`
--

DROP TABLE IF EXISTS `karigar_settlements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `karigar_settlements` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `settlement_no` varchar(191) NOT NULL,
  `karigar_id` bigint(20) unsigned NOT NULL,
  `settlement_date` varchar(191) NOT NULL,
  `metal_settled_gm` decimal(14,4) DEFAULT 0.0000,
  `cash_settled` decimal(14,4) DEFAULT 0.0000,
  `remarks` text DEFAULT NULL,
  `settled_by` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `settlement_no` (`settlement_no`),
  KEY `karigar_id` (`karigar_id`),
  CONSTRAINT `karigar_settlements_ibfk_1` FOREIGN KEY (`karigar_id`) REFERENCES `karigars` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `karigar_settlements`
--

LOCK TABLES `karigar_settlements` WRITE;
/*!40000 ALTER TABLE `karigar_settlements` DISABLE KEYS */;
/*!40000 ALTER TABLE `karigar_settlements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `karigars`
--

DROP TABLE IF EXISTS `karigars`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `karigars` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `karigar_code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `mobile` varchar(191) NOT NULL,
  `address` text DEFAULT NULL,
  `specialization` varchar(191) DEFAULT NULL,
  `gold_limit_gm` decimal(14,4) DEFAULT 250.0000,
  `rate_type` varchar(191) DEFAULT 'Per Gram',
  `labour_rate` decimal(14,4) DEFAULT 450.0000,
  `loss_threshold_percent` decimal(14,4) DEFAULT 1.5000,
  `metal_outstanding_gm` decimal(14,4) DEFAULT 0.0000,
  `cash_outstanding` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Active',
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `karigar_code` (`karigar_code`),
  KEY `idx_karigars_tenant` (`tenant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `karigars`
--

LOCK TABLES `karigars` WRITE;
/*!40000 ALTER TABLE `karigars` DISABLE KEYS */;
/*!40000 ALTER TABLE `karigars` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `lead_followups`
--

DROP TABLE IF EXISTS `lead_followups`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `lead_followups` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `lead_id` bigint(20) unsigned NOT NULL,
  `followup_date` varchar(191) NOT NULL,
  `channel` varchar(191) DEFAULT 'Phone',
  `summary` varchar(191) NOT NULL,
  `next_followup_date` varchar(191) DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `lead_id` (`lead_id`),
  CONSTRAINT `lead_followups_ibfk_1` FOREIGN KEY (`lead_id`) REFERENCES `crm_leads` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `lead_followups`
--

LOCK TABLES `lead_followups` WRITE;
/*!40000 ALTER TABLE `lead_followups` DISABLE KEYS */;
/*!40000 ALTER TABLE `lead_followups` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `leads`
--

DROP TABLE IF EXISTS `leads`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `leads` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `lead_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `full_name` varchar(191) NOT NULL,
  `mobile` varchar(191) NOT NULL,
  `email` varchar(191) DEFAULT NULL,
  `source` varchar(191) DEFAULT 'Walk-in',
  `interest_category` varchar(191) DEFAULT NULL,
  `estimated_budget` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'New',
  `assigned_to` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `lead_no` (`lead_no`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `leads_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `leads`
--

LOCK TABLES `leads` WRITE;
/*!40000 ALTER TABLE `leads` DISABLE KEYS */;
/*!40000 ALTER TABLE `leads` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ledger_transactions`
--

DROP TABLE IF EXISTS `ledger_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ledger_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `journal_entry_id` bigint(20) unsigned NOT NULL,
  `account_id` bigint(20) unsigned NOT NULL,
  `account_code` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned DEFAULT NULL,
  `txn_date` varchar(191) NOT NULL,
  `debit` decimal(14,4) DEFAULT 0.0000,
  `credit` decimal(14,4) DEFAULT 0.0000,
  `running_balance` decimal(14,4) DEFAULT 0.0000,
  `narration` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `journal_entry_id` (`journal_entry_id`),
  KEY `account_id` (`account_id`),
  KEY `branch_id` (`branch_id`),
  KEY `idx_ledger_txns_acc` (`account_code`,`txn_date`),
  CONSTRAINT `ledger_transactions_ibfk_1` FOREIGN KEY (`journal_entry_id`) REFERENCES `journal_entries` (`id`) ON DELETE CASCADE,
  CONSTRAINT `ledger_transactions_ibfk_2` FOREIGN KEY (`account_id`) REFERENCES `accounts` (`id`),
  CONSTRAINT `ledger_transactions_ibfk_3` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ledger_transactions`
--

LOCK TABLES `ledger_transactions` WRITE;
/*!40000 ALTER TABLE `ledger_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `ledger_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `live_rate_snapshots`
--

DROP TABLE IF EXISTS `live_rate_snapshots`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `live_rate_snapshots` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `provider_id` varchar(64) NOT NULL,
  `provider_name` varchar(191) NOT NULL,
  `pricing_basis` varchar(191) NOT NULL,
  `market_mode` varchar(32) NOT NULL DEFAULT 'spot_adjusted',
  `market_location` varchar(191) NOT NULL DEFAULT 'Jamnagar, Gujarat, India',
  `raw_usd_oz_gold` decimal(14,4) DEFAULT NULL,
  `raw_usd_oz_silver` decimal(14,4) DEFAULT NULL,
  `usd_inr_rate` decimal(12,4) DEFAULT NULL,
  `external_gold_24k_per_gm` decimal(12,2) DEFAULT NULL,
  `external_silver_999_per_gm` decimal(12,2) DEFAULT NULL,
  `prev_external_gold_24k_per_gm` decimal(12,2) DEFAULT NULL,
  `prev_external_silver_999_per_gm` decimal(12,2) DEFAULT NULL,
  `gold_24k_per_gm` decimal(12,2) DEFAULT NULL,
  `gold_22k_per_gm` decimal(12,2) DEFAULT NULL,
  `gold_20k_per_gm` decimal(12,2) DEFAULT NULL,
  `gold_18k_per_gm` decimal(12,2) DEFAULT NULL,
  `gold_14k_per_gm` decimal(12,2) DEFAULT NULL,
  `silver_999_per_gm` decimal(12,2) DEFAULT NULL,
  `silver_925_per_gm` decimal(12,2) DEFAULT NULL,
  `silver_900_per_gm` decimal(12,2) DEFAULT NULL,
  `price_change_24k_per_gm` decimal(12,2) NOT NULL DEFAULT 0.00,
  `price_change_percent_24k` decimal(10,4) NOT NULL DEFAULT 0.0000,
  `silver_price_change_per_gm` decimal(12,2) NOT NULL DEFAULT 0.00,
  `silver_price_change_percent` decimal(10,4) NOT NULL DEFAULT 0.0000,
  `market_direction` varchar(16) NOT NULL DEFAULT 'flat',
  `local_gold_adjustment_per_gm` decimal(12,2) NOT NULL DEFAULT 0.00,
  `local_silver_adjustment_per_gm` decimal(12,2) NOT NULL DEFAULT 0.00,
  `includes_import_duty` tinyint(1) NOT NULL DEFAULT 0,
  `includes_gst` tinyint(1) NOT NULL DEFAULT 0,
  `formula_summary` text DEFAULT NULL,
  `provider_timestamp` varchar(128) DEFAULT NULL,
  `fetched_at` datetime NOT NULL DEFAULT current_timestamp(),
  `last_attempt_at` varchar(64) DEFAULT NULL,
  `freshness_status` varchar(32) NOT NULL DEFAULT 'LIVE',
  `last_error` text DEFAULT NULL,
  `raw_meta_json` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_live_rate_snapshots_fetched` (`fetched_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `live_rate_snapshots`
--

LOCK TABLES `live_rate_snapshots` WRITE;
/*!40000 ALTER TABLE `live_rate_snapshots` DISABLE KEYS */;
/*!40000 ALTER TABLE `live_rate_snapshots` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `login_sessions`
--

DROP TABLE IF EXISTS `login_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `login_sessions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `session_token_id` varchar(191) NOT NULL,
  `ip_address` varchar(191) DEFAULT NULL,
  `user_agent` varchar(191) DEFAULT NULL,
  `remember_me` bigint(20) unsigned DEFAULT 0,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `expires_at` varchar(191) NOT NULL,
  `revoked_at` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `session_token_id` (`session_token_id`),
  KEY `idx_login_sessions_user` (`user_id`,`is_active`),
  CONSTRAINT `login_sessions_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `login_sessions`
--

LOCK TABLES `login_sessions` WRITE;
/*!40000 ALTER TABLE `login_sessions` DISABLE KEYS */;
INSERT INTO `login_sessions` VALUES
(1,1,'0bdd1834-5f7c-4582-ae82-564f7001c4d6','127.0.0.1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0',1,1,'2027-01-22T08:14:58.785Z',NULL,'2026-12-23 13:44:58'),
(2,1,'e05029a5-181a-47db-b5d8-818f37cae92a','127.0.0.1','Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0',1,1,'2027-01-22T08:27:29.447Z',NULL,'2026-12-23 13:57:29');
/*!40000 ALTER TABLE `login_sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `loose_materials`
--

DROP TABLE IF EXISTS `loose_materials`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `loose_materials` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` bigint(20) unsigned NOT NULL,
  `warehouse_id` bigint(20) unsigned DEFAULT NULL,
  `material_code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `material_type` varchar(191) NOT NULL,
  `metal_id` bigint(20) unsigned DEFAULT NULL,
  `purity_id` bigint(20) unsigned DEFAULT NULL,
  `quantity` decimal(14,4) DEFAULT 0.0000,
  `weight_gm` decimal(14,4) DEFAULT 0.0000,
  `unit` varchar(191) DEFAULT 'gm',
  `avg_cost` decimal(14,4) DEFAULT 0.0000,
  `updated_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `material_code` (`material_code`),
  KEY `branch_id` (`branch_id`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `loose_materials_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `loose_materials_ibfk_2` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `loose_materials_ibfk_3` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `loose_materials_ibfk_4` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `loose_materials`
--

LOCK TABLES `loose_materials` WRITE;
/*!40000 ALTER TABLE `loose_materials` DISABLE KEYS */;
/*!40000 ALTER TABLE `loose_materials` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `master_dropdown_options`
--

DROP TABLE IF EXISTS `master_dropdown_options`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `master_dropdown_options` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `group_key` varchar(64) NOT NULL,
  `code` varchar(48) NOT NULL DEFAULT '',
  `label` varchar(160) NOT NULL,
  `meta_json` longtext NOT NULL,
  `display_order` int(11) NOT NULL DEFAULT 1,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `is_system` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mdo_group_label` (`group_key`,`label`),
  KEY `idx_mdo_group_order` (`group_key`,`display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `master_dropdown_options`
--

LOCK TABLES `master_dropdown_options` WRITE;
/*!40000 ALTER TABLE `master_dropdown_options` DISABLE KEYS */;
/*!40000 ALTER TABLE `master_dropdown_options` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `metal_inventory`
--

DROP TABLE IF EXISTS `metal_inventory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `metal_inventory` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` bigint(20) unsigned NOT NULL,
  `warehouse_id` bigint(20) unsigned DEFAULT NULL,
  `metal_id` bigint(20) unsigned NOT NULL,
  `purity_id` bigint(20) unsigned NOT NULL,
  `gross_weight` decimal(14,4) DEFAULT 0.0000,
  `fine_weight` decimal(14,4) DEFAULT 0.0000,
  `avg_cost_per_gm` decimal(14,4) DEFAULT 0.0000,
  `updated_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `branch_id` (`branch_id`,`metal_id`,`purity_id`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `metal_inventory_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `metal_inventory_ibfk_2` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `metal_inventory_ibfk_3` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `metal_inventory_ibfk_4` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `metal_inventory`
--

LOCK TABLES `metal_inventory` WRITE;
/*!40000 ALTER TABLE `metal_inventory` DISABLE KEYS */;
/*!40000 ALTER TABLE `metal_inventory` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `metal_ledger`
--

DROP TABLE IF EXISTS `metal_ledger`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `metal_ledger` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `entity_type` varchar(191) NOT NULL,
  `entity_id` bigint(20) unsigned NOT NULL,
  `entity_name` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned DEFAULT NULL,
  `metal_id` bigint(20) unsigned NOT NULL,
  `purity_id` bigint(20) unsigned DEFAULT NULL,
  `txn_date` varchar(191) NOT NULL,
  `particular` varchar(191) NOT NULL,
  `gross_weight` decimal(14,4) DEFAULT 0.0000,
  `fine_weight_in` decimal(14,4) DEFAULT 0.0000,
  `fine_weight_out` decimal(14,4) DEFAULT 0.0000,
  `fine_balance` decimal(14,4) DEFAULT 0.0000,
  `reference_type` varchar(191) DEFAULT NULL,
  `reference_id` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `branch_id` (`branch_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `metal_ledger_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `metal_ledger_ibfk_2` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `metal_ledger_ibfk_3` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `metal_ledger`
--

LOCK TABLES `metal_ledger` WRITE;
/*!40000 ALTER TABLE `metal_ledger` DISABLE KEYS */;
/*!40000 ALTER TABLE `metal_ledger` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `metal_ledger_transactions`
--

DROP TABLE IF EXISTS `metal_ledger_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `metal_ledger_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `metal_ledger_id` bigint(20) unsigned DEFAULT NULL,
  `entity_type` varchar(191) NOT NULL,
  `entity_id` bigint(20) unsigned NOT NULL,
  `metal_id` bigint(20) unsigned NOT NULL,
  `purity_id` bigint(20) unsigned DEFAULT NULL,
  `txn_date` varchar(191) NOT NULL,
  `fine_delta_gm` decimal(14,4) NOT NULL,
  `reference_type` varchar(191) DEFAULT NULL,
  `reference_id` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `metal_ledger_id` (`metal_ledger_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `metal_ledger_transactions_ibfk_1` FOREIGN KEY (`metal_ledger_id`) REFERENCES `metal_ledger` (`id`) ON DELETE CASCADE,
  CONSTRAINT `metal_ledger_transactions_ibfk_2` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `metal_ledger_transactions_ibfk_3` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `metal_ledger_transactions`
--

LOCK TABLES `metal_ledger_transactions` WRITE;
/*!40000 ALTER TABLE `metal_ledger_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `metal_ledger_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `metal_master`
--

DROP TABLE IF EXISTS `metal_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `metal_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `unit` varchar(191) DEFAULT 'gm',
  `image_url` varchar(191) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `metal_master`
--

LOCK TABLES `metal_master` WRITE;
/*!40000 ALTER TABLE `metal_master` DISABLE KEYS */;
INSERT INTO `metal_master` VALUES
(1,'AU','Gold','gm',NULL,'Gold Bullion & Ornament Metal',1,'2026-11-20 09:18:47'),
(2,'AG','Silver','gm',NULL,'Silver Bullion & Ornament Metal',1,'2026-11-20 09:18:47'),
(3,'PT','Platinum','gm',NULL,'Platinum Bullion & Ornament Metal',1,'2026-11-20 09:18:47');
/*!40000 ALTER TABLE `metal_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `metal_rate_history`
--

DROP TABLE IF EXISTS `metal_rate_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `metal_rate_history` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `rate_id` bigint(20) unsigned DEFAULT NULL,
  `branch_id` bigint(20) unsigned DEFAULT NULL,
  `metal_id` bigint(20) unsigned NOT NULL,
  `purity_id` bigint(20) unsigned NOT NULL,
  `previous_rate` decimal(14,4) DEFAULT 0.0000,
  `new_rate` decimal(14,4) NOT NULL,
  `source_name` varchar(191) DEFAULT 'IBJA Bullion Feed',
  `effective_date` varchar(191) NOT NULL,
  `effective_time` varchar(191) NOT NULL,
  `changed_by` varchar(191) NOT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `data_source` varchar(64) DEFAULT 'Manual',
  `market_rate` decimal(14,4) DEFAULT NULL,
  `provider_name` varchar(191) DEFAULT NULL,
  `provider_updated_at` varchar(64) DEFAULT NULL,
  `api_fetched_at` varchar(64) DEFAULT NULL,
  `ist_timestamp` varchar(64) DEFAULT NULL,
  `approved_by` varchar(191) DEFAULT NULL,
  `approved_at` varchar(64) DEFAULT NULL,
  `rate_status` varchar(40) DEFAULT 'Approved',
  PRIMARY KEY (`id`),
  KEY `rate_id` (`rate_id`),
  KEY `branch_id` (`branch_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `metal_rate_history_ibfk_1` FOREIGN KEY (`rate_id`) REFERENCES `metal_rates` (`id`) ON DELETE SET NULL,
  CONSTRAINT `metal_rate_history_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `metal_rate_history_ibfk_3` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `metal_rate_history_ibfk_4` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `metal_rate_history`
--

LOCK TABLES `metal_rate_history` WRITE;
/*!40000 ALTER TABLE `metal_rate_history` DISABLE KEYS */;
/*!40000 ALTER TABLE `metal_rate_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `metal_rates`
--

DROP TABLE IF EXISTS `metal_rates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `metal_rates` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` bigint(20) unsigned DEFAULT NULL,
  `metal_id` bigint(20) unsigned NOT NULL,
  `purity_id` bigint(20) unsigned NOT NULL,
  `rate_per_gram` decimal(14,4) NOT NULL,
  `unit` varchar(191) DEFAULT 'gm',
  `source` varchar(191) DEFAULT 'IBJA Bullion Feed',
  `data_source` varchar(64) DEFAULT 'Manual',
  `effective_date` varchar(191) NOT NULL,
  `effective_time` varchar(191) NOT NULL,
  `entered_by` varchar(191) NOT NULL,
  `approved_by` varchar(191) DEFAULT NULL,
  `status` varchar(191) DEFAULT 'Approved',
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `branch_id` (`branch_id`),
  KEY `metal_id` (`metal_id`),
  KEY `idx_rates_purity_date` (`purity_id`,`effective_date`),
  CONSTRAINT `metal_rates_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `metal_rates_ibfk_2` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `metal_rates_ibfk_3` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `metal_rates`
--

LOCK TABLES `metal_rates` WRITE;
/*!40000 ALTER TABLE `metal_rates` DISABLE KEYS */;
/*!40000 ALTER TABLE `metal_rates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `metals`
--

DROP TABLE IF EXISTS `metals`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `metals` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `unit` varchar(191) DEFAULT 'gm',
  `image_url` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `metals`
--

LOCK TABLES `metals` WRITE;
/*!40000 ALTER TABLE `metals` DISABLE KEYS */;
INSERT INTO `metals` VALUES
(1,'AU','Gold','gm',NULL,1),
(2,'AG','Silver','gm',NULL,1),
(3,'PT','Platinum','gm',NULL,1);
/*!40000 ALTER TABLE `metals` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `non_stock_orders`
--

DROP TABLE IF EXISTS `non_stock_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `non_stock_orders` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_no` varchar(64) NOT NULL,
  `invoice_id` bigint(20) unsigned NOT NULL,
  `invoice_item_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned DEFAULT NULL,
  `item_name` varchar(191) NOT NULL,
  `category_name` varchar(191) DEFAULT NULL,
  `metal_name` varchar(64) NOT NULL,
  `purity_name` varchar(64) NOT NULL,
  `gross_weight` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `stone_weight` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `net_weight` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `quantity` decimal(14,4) NOT NULL DEFAULT 1.0000,
  `rate_per_gm` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `metal_amount` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `making_charge` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `wastage_charge` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `stone_value` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `hallmark_charge` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `other_charges` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `discount_amount` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `gst_amount` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `final_amount` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `remarks` text DEFAULT NULL,
  `item_source_type` varchar(64) NOT NULL DEFAULT 'Made to Order',
  `status` varchar(64) NOT NULL DEFAULT 'Pending',
  `linked_ornament_id` bigint(20) unsigned DEFAULT NULL,
  `stock_deducted` tinyint(1) NOT NULL DEFAULT 0,
  `linked_at` datetime DEFAULT NULL,
  `status_history_json` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `hsn_code` varchar(32) NOT NULL DEFAULT '7113',
  `size` varchar(64) DEFAULT NULL,
  `making_per_gm` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `gst_rate` decimal(6,2) NOT NULL DEFAULT 3.00,
  PRIMARY KEY (`id`),
  UNIQUE KEY `order_no` (`order_no`),
  KEY `idx_non_stock_orders_cust` (`customer_id`,`status`),
  KEY `invoice_id` (`invoice_id`),
  KEY `branch_id` (`branch_id`),
  KEY `ornament_id` (`ornament_id`),
  KEY `linked_ornament_id` (`linked_ornament_id`),
  CONSTRAINT `non_stock_orders_ibfk_1` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`) ON DELETE CASCADE,
  CONSTRAINT `non_stock_orders_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `non_stock_orders_ibfk_3` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `non_stock_orders_ibfk_4` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`),
  CONSTRAINT `non_stock_orders_ibfk_5` FOREIGN KEY (`linked_ornament_id`) REFERENCES `ornaments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `non_stock_orders`
--

LOCK TABLES `non_stock_orders` WRITE;
/*!40000 ALTER TABLE `non_stock_orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `non_stock_orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notification_logs`
--

DROP TABLE IF EXISTS `notification_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_logs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `queue_id` bigint(20) unsigned DEFAULT NULL,
  `channel` varchar(191) NOT NULL,
  `recipient` varchar(191) NOT NULL,
  `delivery_status` varchar(191) NOT NULL,
  `provider_message` varchar(191) DEFAULT NULL,
  `logged_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `queue_id` (`queue_id`),
  CONSTRAINT `notification_logs_ibfk_1` FOREIGN KEY (`queue_id`) REFERENCES `notification_queue` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notification_logs`
--

LOCK TABLES `notification_logs` WRITE;
/*!40000 ALTER TABLE `notification_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `notification_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notification_queue`
--

DROP TABLE IF EXISTS `notification_queue`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_queue` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `template_code` varchar(191) DEFAULT NULL,
  `recipient_type` varchar(191) NOT NULL,
  `recipient_id` bigint(20) unsigned DEFAULT NULL,
  `channel` varchar(191) NOT NULL,
  `subject` varchar(191) NOT NULL,
  `payload_json` text DEFAULT NULL,
  `status` varchar(191) DEFAULT 'Queued',
  `scheduled_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notification_queue`
--

LOCK TABLES `notification_queue` WRITE;
/*!40000 ALTER TABLE `notification_queue` DISABLE KEYS */;
/*!40000 ALTER TABLE `notification_queue` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notification_templates`
--

DROP TABLE IF EXISTS `notification_templates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `notification_templates` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `channel` varchar(191) NOT NULL,
  `title_template` varchar(191) NOT NULL,
  `body_template` text NOT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notification_templates`
--

LOCK TABLES `notification_templates` WRITE;
/*!40000 ALTER TABLE `notification_templates` DISABLE KEYS */;
INSERT INTO `notification_templates` VALUES
(1,'INVOICE_ISSUED','Email','Bansi Jewellers Tax Invoice {{invoice_no}}','Thank you for your purchase of {{total_amount}}. Digital HUID certificate is now active in your Jewellery Vault.',1),
(2,'REPAIR_READY','SMS','Repair {{repair_no}} Ready for Delivery','Your ornament is ready for collection at {{branch_name}}.',1),
(3,'SCHEME_DUE','WhatsApp','Scheme Installment Reminder','Your monthly installment of {{amount}} for {{enrollment_no}} is due on {{due_date}}.',1);
/*!40000 ALTER TABLE `notification_templates` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` bigint(20) unsigned DEFAULT NULL,
  `user_id` bigint(20) unsigned DEFAULT NULL,
  `type` varchar(191) NOT NULL,
  `priority` varchar(191) DEFAULT 'Medium',
  `title` varchar(191) NOT NULL,
  `message` varchar(191) NOT NULL,
  `link_path` varchar(191) DEFAULT NULL,
  `is_read` bigint(20) unsigned DEFAULT 0,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `branch_id` (`branch_id`),
  KEY `user_id` (`user_id`),
  KEY `idx_notifications_tenant` (`tenant_id`),
  CONSTRAINT `notifications_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `notifications_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notifications`
--

LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `numbering_sequences`
--

DROP TABLE IF EXISTS `numbering_sequences`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `numbering_sequences` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `module_code` varchar(191) NOT NULL,
  `prefix` varchar(191) NOT NULL,
  `next_number` bigint(20) unsigned NOT NULL DEFAULT 1,
  `padding` bigint(20) unsigned DEFAULT 3,
  `financial_year` varchar(191) DEFAULT '2026-27',
  `updated_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `module_code` (`module_code`),
  KEY `idx_num_seq_tenant_module` (`tenant_id`,`module_code`,`financial_year`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `numbering_sequences`
--

LOCK TABLES `numbering_sequences` WRITE;
/*!40000 ALTER TABLE `numbering_sequences` DISABLE KEYS */;
INSERT INTO `numbering_sequences` VALUES
(1,'SALES_INVOICE','INV-2026-',1,3,'2026-27','2026-12-19 13:53:48',1),
(2,'QUOTATION','QTN-2026-',1,3,'2026-27','2026-11-20 09:18:47',1),
(3,'PURCHASE','PUR-2026-',1,3,'2026-27','2026-11-20 09:18:47',1),
(4,'ORNAMENT','ORN-2026-',1,3,'2026-27','2026-11-20 09:18:47',1),
(5,'KARIGAR_JOB','JOB-2026-',1,3,'2026-27','2026-11-20 09:18:47',1),
(6,'REPAIR','REP-2026-',1,3,'2026-27','2026-11-20 09:18:47',1),
(7,'HALLMARK','HLM-2026-',1,3,'2026-27','2026-11-20 09:18:47',1),
(8,'OLD_GOLD','OGE-2026-',1,3,'2026-27','2026-11-20 09:18:47',1);
/*!40000 ALTER TABLE `numbering_sequences` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `old_gold_exchanges`
--

DROP TABLE IF EXISTS `old_gold_exchanges`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `old_gold_exchanges` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `exchange_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `invoice_id` bigint(20) unsigned DEFAULT NULL,
  `item_description` varchar(191) NOT NULL,
  `metal_type` varchar(40) NOT NULL DEFAULT 'Gold',
  `gross_weight` decimal(14,4) NOT NULL,
  `stone_weight` decimal(14,4) DEFAULT 0.0000,
  `net_weight` decimal(14,4) NOT NULL,
  `purity_label` varchar(191) NOT NULL,
  `purity_percent` decimal(14,4) NOT NULL,
  `melting_loss_percent` decimal(14,4) DEFAULT 2.0000,
  `fine_gold_gm` decimal(14,4) NOT NULL,
  `purchase_rate` decimal(14,4) NOT NULL,
  `deduction_amount` decimal(14,4) DEFAULT 0.0000,
  `testing_deduction` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `final_value` decimal(14,4) NOT NULL,
  `status` varchar(191) DEFAULT 'Approved',
  `approved_by` varchar(191) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `exchange_no` (`exchange_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  KEY `invoice_id` (`invoice_id`),
  CONSTRAINT `old_gold_exchanges_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `old_gold_exchanges_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `old_gold_exchanges_ibfk_3` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `old_gold_exchanges`
--

LOCK TABLES `old_gold_exchanges` WRITE;
/*!40000 ALTER TABLE `old_gold_exchanges` DISABLE KEYS */;
/*!40000 ALTER TABLE `old_gold_exchanges` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `old_gold_items`
--

DROP TABLE IF EXISTS `old_gold_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `old_gold_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `transaction_id` bigint(20) unsigned NOT NULL,
  `item_description` varchar(191) NOT NULL,
  `metal_type` varchar(40) NOT NULL DEFAULT 'Gold',
  `gross_weight` decimal(14,4) NOT NULL,
  `stone_weight` decimal(14,4) DEFAULT 0.0000,
  `net_weight` decimal(14,4) NOT NULL,
  `purity_label` varchar(191) NOT NULL,
  `purity_percent` decimal(14,4) NOT NULL,
  `melting_loss_percent` decimal(14,4) DEFAULT 2.0000,
  `testing_deduction` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `fine_gold_gm` decimal(14,4) NOT NULL,
  `rate_per_gm` decimal(14,4) NOT NULL,
  `final_value` decimal(14,4) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `transaction_id` (`transaction_id`),
  CONSTRAINT `old_gold_items_ibfk_1` FOREIGN KEY (`transaction_id`) REFERENCES `old_gold_transactions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `old_gold_items`
--

LOCK TABLES `old_gold_items` WRITE;
/*!40000 ALTER TABLE `old_gold_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `old_gold_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `old_gold_transactions`
--

DROP TABLE IF EXISTS `old_gold_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `old_gold_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `transaction_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `invoice_id` bigint(20) unsigned DEFAULT NULL,
  `transaction_date` varchar(191) NOT NULL,
  `total_gross_weight` decimal(14,4) DEFAULT 0.0000,
  `total_net_weight` decimal(14,4) DEFAULT 0.0000,
  `total_fine_weight` decimal(14,4) DEFAULT 0.0000,
  `total_valuation` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Approved',
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `transaction_no` (`transaction_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  KEY `invoice_id` (`invoice_id`),
  CONSTRAINT `old_gold_transactions_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `old_gold_transactions_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `old_gold_transactions_ibfk_3` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `old_gold_transactions`
--

LOCK TABLES `old_gold_transactions` WRITE;
/*!40000 ALTER TABLE `old_gold_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `old_gold_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ornament_barcodes`
--

DROP TABLE IF EXISTS `ornament_barcodes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ornament_barcodes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `barcode` varchar(191) NOT NULL,
  `qr_payload` text DEFAULT NULL,
  `printed_count` bigint(20) unsigned DEFAULT 0,
  `last_printed_at` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `barcode` (`barcode`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `ornament_barcodes_ibfk_1` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ornament_barcodes`
--

LOCK TABLES `ornament_barcodes` WRITE;
/*!40000 ALTER TABLE `ornament_barcodes` DISABLE KEYS */;
/*!40000 ALTER TABLE `ornament_barcodes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ornament_components`
--

DROP TABLE IF EXISTS `ornament_components`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ornament_components` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `material_type` varchar(191) NOT NULL,
  `material_name` varchar(191) NOT NULL,
  `quantity` decimal(14,4) DEFAULT 1.0000,
  `weight` decimal(14,4) DEFAULT 0.0000,
  `unit` varchar(191) DEFAULT 'gm',
  `rate` decimal(14,4) DEFAULT 0.0000,
  `amount` decimal(14,4) DEFAULT 0.0000,
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `ornament_components_ibfk_1` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ornament_components`
--

LOCK TABLES `ornament_components` WRITE;
/*!40000 ALTER TABLE `ornament_components` DISABLE KEYS */;
/*!40000 ALTER TABLE `ornament_components` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ornament_documents`
--

DROP TABLE IF EXISTS `ornament_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ornament_documents` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `doc_type` varchar(191) NOT NULL,
  `doc_title` varchar(191) NOT NULL,
  `file_path` varchar(191) NOT NULL,
  `uploaded_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `ornament_documents_ibfk_1` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ornament_documents`
--

LOCK TABLES `ornament_documents` WRITE;
/*!40000 ALTER TABLE `ornament_documents` DISABLE KEYS */;
/*!40000 ALTER TABLE `ornament_documents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ornament_images`
--

DROP TABLE IF EXISTS `ornament_images`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ornament_images` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `image_type` varchar(191) DEFAULT 'Front',
  `file_path` varchar(191) NOT NULL,
  `is_primary` bigint(20) unsigned DEFAULT 0,
  `sort_order` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `ornament_images_ibfk_1` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ornament_images`
--

LOCK TABLES `ornament_images` WRITE;
/*!40000 ALTER TABLE `ornament_images` DISABLE KEYS */;
/*!40000 ALTER TABLE `ornament_images` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ornament_label_settings`
--

DROP TABLE IF EXISTS `ornament_label_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ornament_label_settings` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `setting_key` varchar(64) NOT NULL DEFAULT 'default',
  `selected_size` varchar(32) NOT NULL DEFAULT '18x12mm',
  `custom_width_mm` decimal(8,2) NOT NULL DEFAULT 18.00,
  `custom_height_mm` decimal(8,2) NOT NULL DEFAULT 12.00,
  `showroom_name` varchar(120) NOT NULL DEFAULT 'BANSI JEWELLERS',
  `fields_config_json` longtext NOT NULL,
  `updated_by` varchar(120) DEFAULT NULL,
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `strip_length_mm` decimal(8,2) NOT NULL DEFAULT 30.00,
  `strip_width_mm` decimal(8,2) NOT NULL DEFAULT 2.50,
  `corner_radius_mm` decimal(8,2) NOT NULL DEFAULT 2.00,
  `print_margin_mm` decimal(8,2) NOT NULL DEFAULT 0.80,
  `print_density` int(11) NOT NULL DEFAULT 100,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ols_setting_key` (`setting_key`),
  KEY `idx_ols_tenant` (`tenant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ornament_label_settings`
--

LOCK TABLES `ornament_label_settings` WRITE;
/*!40000 ALTER TABLE `ornament_label_settings` DISABLE KEYS */;
/*!40000 ALTER TABLE `ornament_label_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ornament_location_history`
--

DROP TABLE IF EXISTS `ornament_location_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ornament_location_history` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `from_branch_id` bigint(20) unsigned DEFAULT NULL,
  `to_branch_id` bigint(20) unsigned NOT NULL,
  `from_location` varchar(191) DEFAULT NULL,
  `to_location` varchar(191) NOT NULL,
  `moved_by` varchar(191) NOT NULL,
  `moved_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `ornament_id` (`ornament_id`),
  KEY `from_branch_id` (`from_branch_id`),
  KEY `to_branch_id` (`to_branch_id`),
  CONSTRAINT `ornament_location_history_ibfk_1` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `ornament_location_history_ibfk_2` FOREIGN KEY (`from_branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `ornament_location_history_ibfk_3` FOREIGN KEY (`to_branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ornament_location_history`
--

LOCK TABLES `ornament_location_history` WRITE;
/*!40000 ALTER TABLE `ornament_location_history` DISABLE KEYS */;
/*!40000 ALTER TABLE `ornament_location_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ornament_status_history`
--

DROP TABLE IF EXISTS `ornament_status_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ornament_status_history` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `from_status` varchar(191) DEFAULT NULL,
  `to_status` varchar(191) NOT NULL,
  `reason` varchar(191) DEFAULT NULL,
  `reference_type` varchar(191) DEFAULT NULL,
  `reference_id` varchar(191) DEFAULT NULL,
  `changed_by` varchar(191) NOT NULL,
  `changed_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_ornament_status_hist` (`ornament_id`),
  CONSTRAINT `ornament_status_history_ibfk_1` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ornament_status_history`
--

LOCK TABLES `ornament_status_history` WRITE;
/*!40000 ALTER TABLE `ornament_status_history` DISABLE KEYS */;
/*!40000 ALTER TABLE `ornament_status_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ornament_timeline`
--

DROP TABLE IF EXISTS `ornament_timeline`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ornament_timeline` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `event_type` varchar(191) NOT NULL,
  `title` varchar(191) NOT NULL,
  `description` text DEFAULT NULL,
  `branch_id` bigint(20) unsigned DEFAULT NULL,
  `reference_type` varchar(191) DEFAULT NULL,
  `reference_id` varchar(191) DEFAULT NULL,
  `created_by` varchar(191) DEFAULT 'System',
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `ornament_id` (`ornament_id`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `ornament_timeline_ibfk_1` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`) ON DELETE CASCADE,
  CONSTRAINT `ornament_timeline_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ornament_timeline`
--

LOCK TABLES `ornament_timeline` WRITE;
/*!40000 ALTER TABLE `ornament_timeline` DISABLE KEYS */;
/*!40000 ALTER TABLE `ornament_timeline` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `ornaments`
--

DROP TABLE IF EXISTS `ornaments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ornaments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `ornament_code` varchar(191) NOT NULL,
  `barcode` varchar(191) NOT NULL,
  `sku` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `category_id` bigint(20) unsigned NOT NULL,
  `subcategory_id` bigint(20) unsigned DEFAULT NULL,
  `design_number` varchar(191) DEFAULT NULL,
  `collection_name` varchar(191) DEFAULT NULL,
  `brand` varchar(191) DEFAULT 'Bansi Jewellers',
  `brand_id` bigint(20) unsigned DEFAULT NULL,
  `design_id` bigint(20) unsigned DEFAULT NULL,
  `unit_id` bigint(20) unsigned DEFAULT NULL,
  `gender` varchar(191) DEFAULT 'Women',
  `occasion` varchar(191) DEFAULT 'Bridal & Festive',
  `description` text DEFAULT NULL,
  `remarks` text DEFAULT NULL,
  `metal_id` bigint(20) unsigned NOT NULL,
  `purity_id` bigint(20) unsigned NOT NULL,
  `fineness` decimal(14,4) NOT NULL,
  `gross_weight` decimal(14,4) NOT NULL,
  `stone_weight` decimal(14,4) DEFAULT 0.0000,
  `other_weight` decimal(14,4) DEFAULT 0.0000,
  `net_weight` decimal(14,4) NOT NULL,
  `quantity` decimal(14,4) NOT NULL DEFAULT 1.0000,
  `metal_rate` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `metal_amount` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `wastage_percent` decimal(14,4) DEFAULT 0.0000,
  `fine_weight` decimal(14,4) NOT NULL,
  `huid` varchar(191) DEFAULT NULL,
  `bis_center` varchar(191) DEFAULT NULL,
  `hallmark_status` varchar(191) DEFAULT 'Verified',
  `hallmark_date` varchar(191) DEFAULT NULL,
  `supplier_id` bigint(20) unsigned DEFAULT NULL,
  `purchase_cost` decimal(14,4) DEFAULT 0.0000,
  `making_cost` decimal(14,4) DEFAULT 0.0000,
  `stone_cost` decimal(14,4) DEFAULT 0.0000,
  `hallmark_charge` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `other_cost` decimal(14,4) DEFAULT 0.0000,
  `item_discount` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `total_cost` decimal(14,4) DEFAULT 0.0000,
  `selling_price` decimal(14,4) DEFAULT 0.0000,
  `branch_id` bigint(20) unsigned NOT NULL,
  `warehouse_id` bigint(20) unsigned DEFAULT NULL,
  `stock_location` varchar(191) DEFAULT 'Showcase A-1',
  `status` varchar(191) DEFAULT 'Available',
  `is_hallmarked` bigint(20) unsigned DEFAULT 1,
  `certificate_no` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT current_timestamp(),
  `size` varchar(64) DEFAULT NULL,
  `is_demo` tinyint(1) NOT NULL DEFAULT 0,
  `making_per_gm` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `is_archived` tinyint(1) NOT NULL DEFAULT 0,
  `archived_at` datetime DEFAULT NULL,
  `archived_by` varchar(120) DEFAULT NULL,
  `qr_token` varchar(32) DEFAULT NULL,
  `ornament_type` varchar(64) DEFAULT NULL,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ornament_code` (`ornament_code`),
  UNIQUE KEY `barcode` (`barcode`),
  UNIQUE KEY `sku` (`sku`),
  UNIQUE KEY `uq_ornaments_qr_token` (`qr_token`),
  KEY `category_id` (`category_id`),
  KEY `subcategory_id` (`subcategory_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  KEY `supplier_id` (`supplier_id`),
  KEY `branch_id` (`branch_id`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `idx_ornaments_code` (`ornament_code`),
  KEY `idx_ornaments_barcode` (`barcode`),
  KEY `idx_ornaments_huid` (`huid`),
  KEY `idx_ornaments_status` (`status`),
  KEY `idx_ornaments_tenant_branch_status` (`tenant_id`,`branch_id`,`status`),
  CONSTRAINT `ornaments_ibfk_1` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`),
  CONSTRAINT `ornaments_ibfk_2` FOREIGN KEY (`subcategory_id`) REFERENCES `subcategories` (`id`),
  CONSTRAINT `ornaments_ibfk_3` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `ornaments_ibfk_4` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`),
  CONSTRAINT `ornaments_ibfk_5` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`),
  CONSTRAINT `ornaments_ibfk_6` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `ornaments_ibfk_7` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `ornaments`
--

LOCK TABLES `ornaments` WRITE;
/*!40000 ALTER TABLE `ornaments` DISABLE KEYS */;
/*!40000 ALTER TABLE `ornaments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `password_reset_tokens`
--

DROP TABLE IF EXISTS `password_reset_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `password_reset_tokens` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `account_type` varchar(191) NOT NULL,
  `account_id` bigint(20) unsigned NOT NULL,
  `identifier` varchar(191) NOT NULL,
  `token_hash` varchar(191) NOT NULL,
  `expires_at` varchar(191) NOT NULL,
  `used_at` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_pwd_reset_identifier` (`identifier`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `password_reset_tokens`
--

LOCK TABLES `password_reset_tokens` WRITE;
/*!40000 ALTER TABLE `password_reset_tokens` DISABLE KEYS */;
/*!40000 ALTER TABLE `password_reset_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payment_allocations`
--

DROP TABLE IF EXISTS `payment_allocations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_allocations` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `payment_id` bigint(20) unsigned NOT NULL,
  `reference_type` varchar(191) NOT NULL,
  `reference_id` bigint(20) unsigned NOT NULL,
  `allocated_amount` decimal(14,4) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `payment_id` (`payment_id`),
  CONSTRAINT `payment_allocations_ibfk_1` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payment_allocations`
--

LOCK TABLES `payment_allocations` WRITE;
/*!40000 ALTER TABLE `payment_allocations` DISABLE KEYS */;
/*!40000 ALTER TABLE `payment_allocations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payment_modes`
--

DROP TABLE IF EXISTS `payment_modes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payment_modes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `account_code` varchar(191) NOT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payment_modes`
--

LOCK TABLES `payment_modes` WRITE;
/*!40000 ALTER TABLE `payment_modes` DISABLE KEYS */;
INSERT INTO `payment_modes` VALUES
(1,'CASH','Cash Counter','1001',1),
(2,'UPI','UPI / QR Instant','1002',1),
(3,'CARD','Credit / Debit Card','1002',1),
(4,'BANK','NEFT / RTGS / Bank','1002',1),
(5,'ADVANCE','Customer Advance','2002',1),
(6,'CREDIT','Customer Credit A/C','1006',1);
/*!40000 ALTER TABLE `payment_modes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payments`
--

DROP TABLE IF EXISTS `payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `voucher_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `party_type` varchar(191) NOT NULL,
  `party_id` bigint(20) unsigned NOT NULL,
  `party_name` varchar(191) NOT NULL,
  `reference_type` varchar(191) DEFAULT NULL,
  `reference_id` bigint(20) unsigned DEFAULT NULL,
  `payment_direction` varchar(191) NOT NULL,
  `payment_date` varchar(191) NOT NULL,
  `payment_mode` varchar(191) NOT NULL,
  `amount` decimal(14,4) NOT NULL,
  `reference_no` varchar(191) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `voucher_no` (`voucher_no`),
  KEY `branch_id` (`branch_id`),
  KEY `idx_payments_tenant` (`tenant_id`),
  CONSTRAINT `payments_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payments`
--

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
/*!40000 ALTER TABLE `payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `permissions`
--

DROP TABLE IF EXISTS `permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `permissions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `module` varchar(191) NOT NULL,
  `description` text DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `permissions`
--

LOCK TABLES `permissions` WRITE;
/*!40000 ALTER TABLE `permissions` DISABLE KEYS */;
INSERT INTO `permissions` VALUES
(1,'view','View Records','Core','Read access across assigned ERP modules',1),
(2,'create','Create Records','Core','Create new transactions and master entries',1),
(3,'update','Update Records','Core','Modify existing records and statuses',1),
(4,'delete','Delete / Deactivate','Core','Deactivate master data or cancel drafts',1),
(5,'approve','Approve Workflows','Security','Approve rates, audits, discounts, and cancellations',1),
(6,'print','Print Documents','Core','Print GST tax invoices and QR certificates',1),
(7,'export','Export Data','Reports','Export CSV, Excel, and backup snapshots',1);
/*!40000 ALTER TABLE `permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_invoice_items`
--

DROP TABLE IF EXISTS `purchase_invoice_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_invoice_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `purchase_invoice_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned DEFAULT NULL,
  `description` text NOT NULL,
  `gross_weight` decimal(14,4) DEFAULT 0.0000,
  `net_weight` decimal(14,4) DEFAULT 0.0000,
  `rate_per_gm` decimal(14,4) DEFAULT 0.0000,
  `making_cost` decimal(14,4) DEFAULT 0.0000,
  `stone_cost` decimal(14,4) DEFAULT 0.0000,
  `line_total` decimal(14,4) DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  KEY `purchase_invoice_id` (`purchase_invoice_id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `purchase_invoice_items_ibfk_1` FOREIGN KEY (`purchase_invoice_id`) REFERENCES `purchase_invoices` (`id`) ON DELETE CASCADE,
  CONSTRAINT `purchase_invoice_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_invoice_items`
--

LOCK TABLES `purchase_invoice_items` WRITE;
/*!40000 ALTER TABLE `purchase_invoice_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_invoice_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_invoices`
--

DROP TABLE IF EXISTS `purchase_invoices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_invoices` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `purchase_invoice_no` varchar(191) NOT NULL,
  `purchase_id` bigint(20) unsigned DEFAULT NULL,
  `grn_id` bigint(20) unsigned DEFAULT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `supplier_id` bigint(20) unsigned NOT NULL,
  `invoice_date` varchar(191) NOT NULL,
  `subtotal` decimal(14,4) DEFAULT 0.0000,
  `gst_amount` decimal(14,4) DEFAULT 0.0000,
  `total_amount` decimal(14,4) DEFAULT 0.0000,
  `paid_amount` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Posted',
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchase_invoice_no` (`purchase_invoice_no`),
  KEY `purchase_id` (`purchase_id`),
  KEY `grn_id` (`grn_id`),
  KEY `branch_id` (`branch_id`),
  KEY `supplier_id` (`supplier_id`),
  CONSTRAINT `purchase_invoices_ibfk_1` FOREIGN KEY (`purchase_id`) REFERENCES `purchases` (`id`),
  CONSTRAINT `purchase_invoices_ibfk_2` FOREIGN KEY (`grn_id`) REFERENCES `goods_receipts` (`id`),
  CONSTRAINT `purchase_invoices_ibfk_3` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `purchase_invoices_ibfk_4` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_invoices`
--

LOCK TABLES `purchase_invoices` WRITE;
/*!40000 ALTER TABLE `purchase_invoices` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_invoices` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_items`
--

DROP TABLE IF EXISTS `purchase_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `purchase_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned DEFAULT NULL,
  `description` text NOT NULL,
  `metal_id` bigint(20) unsigned DEFAULT NULL,
  `purity_id` bigint(20) unsigned DEFAULT NULL,
  `gross_weight` decimal(14,4) NOT NULL,
  `net_weight` decimal(14,4) NOT NULL,
  `rate_per_gm` decimal(14,4) NOT NULL,
  `making_cost` decimal(14,4) DEFAULT 0.0000,
  `stone_cost` decimal(14,4) DEFAULT 0.0000,
  `line_total` decimal(14,4) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `purchase_id` (`purchase_id`),
  KEY `ornament_id` (`ornament_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `purchase_items_ibfk_1` FOREIGN KEY (`purchase_id`) REFERENCES `purchases` (`id`) ON DELETE CASCADE,
  CONSTRAINT `purchase_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`),
  CONSTRAINT `purchase_items_ibfk_3` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `purchase_items_ibfk_4` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_items`
--

LOCK TABLES `purchase_items` WRITE;
/*!40000 ALTER TABLE `purchase_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_order_items`
--

DROP TABLE IF EXISTS `purchase_order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_order_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `po_id` bigint(20) unsigned NOT NULL,
  `description` text NOT NULL,
  `metal_id` bigint(20) unsigned DEFAULT NULL,
  `purity_id` bigint(20) unsigned DEFAULT NULL,
  `ordered_qty` decimal(14,4) DEFAULT 1.0000,
  `ordered_weight` decimal(14,4) DEFAULT 0.0000,
  `estimated_rate` decimal(14,4) DEFAULT 0.0000,
  `line_total` decimal(14,4) DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  KEY `po_id` (`po_id`),
  KEY `metal_id` (`metal_id`),
  KEY `purity_id` (`purity_id`),
  CONSTRAINT `purchase_order_items_ibfk_1` FOREIGN KEY (`po_id`) REFERENCES `purchase_orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `purchase_order_items_ibfk_2` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`),
  CONSTRAINT `purchase_order_items_ibfk_3` FOREIGN KEY (`purity_id`) REFERENCES `purities` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_order_items`
--

LOCK TABLES `purchase_order_items` WRITE;
/*!40000 ALTER TABLE `purchase_order_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_order_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchase_orders`
--

DROP TABLE IF EXISTS `purchase_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchase_orders` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `po_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `supplier_id` bigint(20) unsigned NOT NULL,
  `order_date` varchar(191) NOT NULL,
  `expected_date` varchar(191) DEFAULT NULL,
  `total_weight` decimal(14,4) DEFAULT 0.0000,
  `total_amount` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Approved',
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `po_no` (`po_no`),
  KEY `branch_id` (`branch_id`),
  KEY `supplier_id` (`supplier_id`),
  KEY `idx_po_tenant_branch` (`tenant_id`,`branch_id`),
  CONSTRAINT `purchase_orders_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `purchase_orders_ibfk_2` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchase_orders`
--

LOCK TABLES `purchase_orders` WRITE;
/*!40000 ALTER TABLE `purchase_orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchase_orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purchases`
--

DROP TABLE IF EXISTS `purchases`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `purchases` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `purchase_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `supplier_id` bigint(20) unsigned NOT NULL,
  `purchase_type` varchar(191) NOT NULL,
  `purchase_date` varchar(191) NOT NULL,
  `grn_no` varchar(191) DEFAULT NULL,
  `qc_status` varchar(191) DEFAULT 'Passed',
  `subtotal` decimal(14,4) DEFAULT 0.0000,
  `gst_amount` decimal(14,4) DEFAULT 0.0000,
  `total_amount` decimal(14,4) NOT NULL,
  `paid_amount` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Received',
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `purchase_no` (`purchase_no`),
  KEY `branch_id` (`branch_id`),
  KEY `supplier_id` (`supplier_id`),
  KEY `idx_purchases_tenant_branch` (`tenant_id`,`branch_id`),
  CONSTRAINT `purchases_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `purchases_ibfk_2` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purchases`
--

LOCK TABLES `purchases` WRITE;
/*!40000 ALTER TABLE `purchases` DISABLE KEYS */;
/*!40000 ALTER TABLE `purchases` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purities`
--

DROP TABLE IF EXISTS `purities`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `purities` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `metal_id` bigint(20) unsigned NOT NULL,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `fineness` decimal(14,4) NOT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `metal_id` (`metal_id`),
  CONSTRAINT `purities_ibfk_1` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purities`
--

LOCK TABLES `purities` WRITE;
/*!40000 ALTER TABLE `purities` DISABLE KEYS */;
INSERT INTO `purities` VALUES
(1,1,'24K','24K Fine Gold (999)',0.9990,1),
(2,1,'22K','22K BIS Hallmarked (916)',0.9160,1),
(3,1,'18K','18K Diamond Grade (750)',0.7500,1),
(4,1,'14K','14K Contemporary (585)',0.5850,1),
(5,2,'999S','999 Fine Silver',0.9990,1),
(6,2,'925S','925 Sterling Silver',0.9250,1),
(7,3,'950PT','950 Platinum',0.9500,1),
(8,2,'900S','Silver 900 (Coin Silver)',0.9000,1),
(9,1,'20K','20K (833 Gold)',0.8330,1);
/*!40000 ALTER TABLE `purities` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `purity_master`
--

DROP TABLE IF EXISTS `purity_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `purity_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `metal_id` bigint(20) unsigned NOT NULL,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `fineness` decimal(14,4) NOT NULL,
  `karat_label` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `metal_id` (`metal_id`),
  CONSTRAINT `purity_master_ibfk_1` FOREIGN KEY (`metal_id`) REFERENCES `metal_master` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=10 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `purity_master`
--

LOCK TABLES `purity_master` WRITE;
/*!40000 ALTER TABLE `purity_master` DISABLE KEYS */;
INSERT INTO `purity_master` VALUES
(1,1,'24K','24K Fine Gold (999)',0.9990,'24K',1,'2026-11-20 09:18:47'),
(2,1,'22K','22K BIS Hallmarked (916)',0.9160,'22K',1,'2026-11-20 09:18:47'),
(3,1,'18K','18K Diamond Grade (750)',0.7500,'18K',1,'2026-11-20 09:18:47'),
(4,1,'14K','14K Contemporary (585)',0.5850,'14K',1,'2026-11-20 09:18:47'),
(5,2,'999S','999 Fine Silver',0.9990,'999S',1,'2026-11-20 09:18:47'),
(6,2,'925S','925 Sterling Silver',0.9250,'925S',1,'2026-11-20 09:18:47'),
(7,3,'950PT','950 Platinum',0.9500,'950PT',1,'2026-11-20 09:18:47'),
(8,2,'900S','Silver 900 (Coin Silver)',0.9000,'900S',1,'2026-11-20 09:18:47'),
(9,1,'20K','20K (833 Gold)',0.8330,'20K',1,'2026-12-21 19:28:42');
/*!40000 ALTER TABLE `purity_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `quotation_items`
--

DROP TABLE IF EXISTS `quotation_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `quotation_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `quotation_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned DEFAULT NULL,
  `description` text NOT NULL,
  `metal_name` varchar(191) NOT NULL,
  `purity_name` varchar(191) NOT NULL,
  `gross_weight` decimal(14,4) NOT NULL,
  `net_weight` decimal(14,4) NOT NULL,
  `stone_weight` decimal(14,4) DEFAULT 0.0000,
  `locked_rate` decimal(14,4) NOT NULL,
  `making_charge` decimal(14,4) DEFAULT 0.0000,
  `wastage_charge` decimal(14,4) DEFAULT 0.0000,
  `stone_value` decimal(14,4) DEFAULT 0.0000,
  `other_charges` decimal(14,4) DEFAULT 0.0000,
  `line_total` decimal(14,4) NOT NULL,
  `size` varchar(64) DEFAULT NULL,
  `making_per_gm` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `rate_source_basis` varchar(64) DEFAULT NULL,
  `rate_source_provider` varchar(120) DEFAULT NULL,
  `rate_source_timestamp` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `quotation_id` (`quotation_id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `quotation_items_ibfk_1` FOREIGN KEY (`quotation_id`) REFERENCES `quotations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `quotation_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `quotation_items`
--

LOCK TABLES `quotation_items` WRITE;
/*!40000 ALTER TABLE `quotation_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `quotation_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `quotations`
--

DROP TABLE IF EXISTS `quotations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `quotations` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `quotation_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `quotation_date` varchar(191) NOT NULL,
  `valid_until` varchar(191) NOT NULL,
  `calc_method` varchar(191) DEFAULT 'METHOD_A',
  `subtotal` decimal(14,4) DEFAULT 0.0000,
  `gst_amount` decimal(14,4) DEFAULT 0.0000,
  `total_amount` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Open',
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `rate_source_basis` varchar(64) DEFAULT NULL,
  `rate_source_provider` varchar(120) DEFAULT NULL,
  `rate_source_timestamp` datetime DEFAULT NULL,
  `rate_source_synced_at` datetime DEFAULT NULL,
  `rate_source_market_basis` varchar(64) DEFAULT NULL,
  `rate_locked_at` datetime DEFAULT NULL,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `quotation_no` (`quotation_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  KEY `idx_quotations_tenant_branch` (`tenant_id`,`branch_id`),
  CONSTRAINT `quotations_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `quotations_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `quotations`
--

LOCK TABLES `quotations` WRITE;
/*!40000 ALTER TABLE `quotations` DISABLE KEYS */;
/*!40000 ALTER TABLE `quotations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `rate_approvals`
--

DROP TABLE IF EXISTS `rate_approvals`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `rate_approvals` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `rate_id` bigint(20) unsigned NOT NULL,
  `requested_rate` decimal(14,4) NOT NULL,
  `requested_by` varchar(191) NOT NULL,
  `approved_by` varchar(191) DEFAULT NULL,
  `status` varchar(191) DEFAULT 'Approved',
  `remarks` text DEFAULT NULL,
  `decided_at` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `rate_id` (`rate_id`),
  CONSTRAINT `rate_approvals_ibfk_1` FOREIGN KEY (`rate_id`) REFERENCES `metal_rates` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `rate_approvals`
--

LOCK TABLES `rate_approvals` WRITE;
/*!40000 ALTER TABLE `rate_approvals` DISABLE KEYS */;
/*!40000 ALTER TABLE `rate_approvals` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `rate_sources`
--

DROP TABLE IF EXISTS `rate_sources`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `rate_sources` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `feed_type` varchar(191) DEFAULT 'Manual',
  `endpoint_url` varchar(191) DEFAULT NULL,
  `is_primary` bigint(20) unsigned DEFAULT 0,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `rate_sources`
--

LOCK TABLES `rate_sources` WRITE;
/*!40000 ALTER TABLE `rate_sources` DISABLE KEYS */;
/*!40000 ALTER TABLE `rate_sources` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `receipt_allocations`
--

DROP TABLE IF EXISTS `receipt_allocations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `receipt_allocations` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `receipt_id` bigint(20) unsigned NOT NULL,
  `invoice_id` bigint(20) unsigned NOT NULL,
  `allocated_amount` decimal(14,4) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `receipt_id` (`receipt_id`),
  KEY `invoice_id` (`invoice_id`),
  CONSTRAINT `receipt_allocations_ibfk_1` FOREIGN KEY (`receipt_id`) REFERENCES `receipts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `receipt_allocations_ibfk_2` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `receipt_allocations`
--

LOCK TABLES `receipt_allocations` WRITE;
/*!40000 ALTER TABLE `receipt_allocations` DISABLE KEYS */;
/*!40000 ALTER TABLE `receipt_allocations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `receipts`
--

DROP TABLE IF EXISTS `receipts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `receipts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `receipt_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `receipt_date` varchar(191) NOT NULL,
  `payment_mode` varchar(191) NOT NULL,
  `amount` decimal(14,4) NOT NULL,
  `reference_no` varchar(191) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `receipt_no` (`receipt_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  KEY `idx_receipts_tenant` (`tenant_id`),
  CONSTRAINT `receipts_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `receipts_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `receipts`
--

LOCK TABLES `receipts` WRITE;
/*!40000 ALTER TABLE `receipts` DISABLE KEYS */;
/*!40000 ALTER TABLE `receipts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `repair_images`
--

DROP TABLE IF EXISTS `repair_images`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `repair_images` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `repair_id` bigint(20) unsigned NOT NULL,
  `stage` varchar(191) NOT NULL DEFAULT 'Before',
  `file_path` varchar(191) NOT NULL,
  `caption` varchar(191) DEFAULT NULL,
  `uploaded_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_repair_images_repair` (`repair_id`),
  CONSTRAINT `repair_images_ibfk_1` FOREIGN KEY (`repair_id`) REFERENCES `repairs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `repair_images`
--

LOCK TABLES `repair_images` WRITE;
/*!40000 ALTER TABLE `repair_images` DISABLE KEYS */;
/*!40000 ALTER TABLE `repair_images` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `repair_items`
--

DROP TABLE IF EXISTS `repair_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `repair_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `repair_id` bigint(20) unsigned NOT NULL,
  `item_name` varchar(191) NOT NULL,
  `issue_description` varchar(191) DEFAULT NULL,
  `received_weight` decimal(14,4) DEFAULT 0.0000,
  `metal_purity` varchar(191) DEFAULT '22K',
  PRIMARY KEY (`id`),
  KEY `repair_id` (`repair_id`),
  CONSTRAINT `repair_items_ibfk_1` FOREIGN KEY (`repair_id`) REFERENCES `repairs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `repair_items`
--

LOCK TABLES `repair_items` WRITE;
/*!40000 ALTER TABLE `repair_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `repair_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `repair_materials`
--

DROP TABLE IF EXISTS `repair_materials`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `repair_materials` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `repair_id` bigint(20) unsigned NOT NULL,
  `material_name` varchar(191) NOT NULL,
  `quantity_gm` decimal(14,4) DEFAULT 0.0000,
  `cost_amount` decimal(14,4) DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  KEY `repair_id` (`repair_id`),
  CONSTRAINT `repair_materials_ibfk_1` FOREIGN KEY (`repair_id`) REFERENCES `repairs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `repair_materials`
--

LOCK TABLES `repair_materials` WRITE;
/*!40000 ALTER TABLE `repair_materials` DISABLE KEYS */;
/*!40000 ALTER TABLE `repair_materials` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `repair_orders`
--

DROP TABLE IF EXISTS `repair_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `repair_orders` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `repair_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `order_date` varchar(191) NOT NULL,
  `expected_date` varchar(191) DEFAULT NULL,
  `estimated_cost` decimal(14,4) DEFAULT 0.0000,
  `final_charges` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Received',
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `repair_no` (`repair_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  KEY `idx_repair_orders_tenant_branch` (`tenant_id`,`branch_id`),
  CONSTRAINT `repair_orders_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `repair_orders_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `repair_orders`
--

LOCK TABLES `repair_orders` WRITE;
/*!40000 ALTER TABLE `repair_orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `repair_orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `repair_payments`
--

DROP TABLE IF EXISTS `repair_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `repair_payments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `repair_id` bigint(20) unsigned NOT NULL,
  `payment_id` bigint(20) unsigned DEFAULT NULL,
  `payment_date` varchar(191) NOT NULL,
  `payment_mode` varchar(191) NOT NULL,
  `amount` decimal(14,4) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `repair_id` (`repair_id`),
  KEY `payment_id` (`payment_id`),
  CONSTRAINT `repair_payments_ibfk_1` FOREIGN KEY (`repair_id`) REFERENCES `repairs` (`id`) ON DELETE CASCADE,
  CONSTRAINT `repair_payments_ibfk_2` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `repair_payments`
--

LOCK TABLES `repair_payments` WRITE;
/*!40000 ALTER TABLE `repair_payments` DISABLE KEYS */;
/*!40000 ALTER TABLE `repair_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `repair_status_history`
--

DROP TABLE IF EXISTS `repair_status_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `repair_status_history` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `repair_id` bigint(20) unsigned NOT NULL,
  `from_status` varchar(191) DEFAULT NULL,
  `to_status` varchar(191) NOT NULL,
  `remarks` text DEFAULT NULL,
  `updated_by` varchar(191) NOT NULL,
  `updated_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `repair_id` (`repair_id`),
  CONSTRAINT `repair_status_history_ibfk_1` FOREIGN KEY (`repair_id`) REFERENCES `repairs` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `repair_status_history`
--

LOCK TABLES `repair_status_history` WRITE;
/*!40000 ALTER TABLE `repair_status_history` DISABLE KEYS */;
/*!40000 ALTER TABLE `repair_status_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `repairs`
--

DROP TABLE IF EXISTS `repairs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `repairs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `repair_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `ornament_name` varchar(191) NOT NULL,
  `problem_description` varchar(191) NOT NULL,
  `received_weight` decimal(14,4) NOT NULL,
  `estimated_cost` decimal(14,4) DEFAULT 0.0000,
  `final_charges` decimal(14,4) DEFAULT 0.0000,
  `material_used_gm` decimal(14,4) DEFAULT 0.0000,
  `karigar_id` bigint(20) unsigned DEFAULT NULL,
  `expected_date` varchar(191) DEFAULT NULL,
  `actual_date` varchar(191) DEFAULT NULL,
  `status` varchar(191) DEFAULT 'Received',
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `repair_no` (`repair_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  KEY `karigar_id` (`karigar_id`),
  KEY `idx_repairs_tenant_branch` (`tenant_id`,`branch_id`),
  CONSTRAINT `repairs_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `repairs_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `repairs_ibfk_3` FOREIGN KEY (`karigar_id`) REFERENCES `karigars` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `repairs`
--

LOCK TABLES `repairs` WRITE;
/*!40000 ALTER TABLE `repairs` DISABLE KEYS */;
/*!40000 ALTER TABLE `repairs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `role_permissions`
--

DROP TABLE IF EXISTS `role_permissions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `role_permissions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `role_id` bigint(20) unsigned NOT NULL,
  `permission_id` bigint(20) unsigned NOT NULL,
  `granted_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `role_id` (`role_id`,`permission_id`),
  KEY `permission_id` (`permission_id`),
  CONSTRAINT `role_permissions_ibfk_1` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `role_permissions_ibfk_2` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=22 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `role_permissions`
--

LOCK TABLES `role_permissions` WRITE;
/*!40000 ALTER TABLE `role_permissions` DISABLE KEYS */;
INSERT INTO `role_permissions` VALUES
(1,1,1,'2026-11-20 09:18:47'),
(2,1,2,'2026-11-20 09:18:47'),
(3,1,3,'2026-11-20 09:18:47'),
(4,1,4,'2026-11-20 09:18:47'),
(5,1,5,'2026-11-20 09:18:47'),
(6,1,6,'2026-11-20 09:18:47'),
(7,1,7,'2026-11-20 09:18:47'),
(8,2,1,'2026-11-20 09:18:47'),
(9,2,2,'2026-11-20 09:18:47'),
(10,2,3,'2026-11-20 09:18:47'),
(11,2,5,'2026-11-20 09:18:47'),
(12,2,6,'2026-11-20 09:18:47'),
(13,2,7,'2026-11-20 09:18:47'),
(14,3,1,'2026-11-20 09:18:47'),
(15,3,2,'2026-11-20 09:18:47'),
(16,3,6,'2026-11-20 09:18:47'),
(17,4,1,'2026-11-20 09:18:47'),
(18,4,2,'2026-11-20 09:18:47'),
(19,4,3,'2026-11-20 09:18:47'),
(20,4,6,'2026-11-20 09:18:47'),
(21,4,7,'2026-11-20 09:18:47');
/*!40000 ALTER TABLE `role_permissions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `description` text DEFAULT NULL,
  `permissions_json` text NOT NULL,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `idx_roles_tenant` (`tenant_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES
(1,'OWNER','Owner / Managing Director','Full ERP access including approvals, rates, accounting, and profit analysis','[\"view\",\"create\",\"update\",\"delete\",\"approve\",\"print\",\"export\"]',1),
(2,'BRANCH_MGR','Branch Manager','Branch operations, inventory transfers, rate updates, and discount approvals','[\"view\",\"create\",\"update\",\"approve\",\"print\",\"export\"]',1),
(3,'SALES_EXEC','Sales Executive','POS billing, quotations, customer lookup, and repair intake','[\"view\",\"create\",\"print\"]',1),
(4,'ACCOUNTANT','Chartered Accountant','Double-entry ledger, GST registers, trial balance, and expense audit','[\"view\",\"create\",\"update\",\"print\",\"export\"]',1);
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_invoice_items`
--

DROP TABLE IF EXISTS `sales_invoice_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_invoice_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `invoice_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned DEFAULT NULL,
  `ornament_code` varchar(191) NOT NULL,
  `ornament_name` varchar(191) NOT NULL,
  `category_name` varchar(191) DEFAULT NULL,
  `hsn_code` varchar(191) DEFAULT '7113',
  `metal_name` varchar(191) NOT NULL,
  `purity_name` varchar(191) NOT NULL,
  `huid` varchar(191) DEFAULT NULL,
  `gross_weight` decimal(14,4) NOT NULL,
  `stone_weight` decimal(14,4) DEFAULT 0.0000,
  `net_weight` decimal(14,4) NOT NULL,
  `quantity` decimal(14,4) DEFAULT 1.0000,
  `locked_rate_per_gm` decimal(14,4) NOT NULL,
  `metal_value` decimal(14,4) NOT NULL,
  `making_charge` decimal(14,4) DEFAULT 0.0000,
  `wastage_percent` decimal(14,4) DEFAULT 0.0000,
  `wastage_charge` decimal(14,4) DEFAULT 0.0000,
  `stone_value` decimal(14,4) DEFAULT 0.0000,
  `hallmark_charge` decimal(14,4) DEFAULT 0.0000,
  `other_charges` decimal(14,4) DEFAULT 0.0000,
  `discount_amount` decimal(14,4) DEFAULT 0.0000,
  `taxable_value` decimal(14,4) NOT NULL,
  `gst_rate` decimal(14,4) DEFAULT 3.0000,
  `gst_amount` decimal(14,4) NOT NULL,
  `line_total` decimal(14,4) NOT NULL,
  `cost_price` decimal(14,4) DEFAULT 0.0000,
  `gross_profit` decimal(14,4) DEFAULT 0.0000,
  `is_non_stock` tinyint(1) DEFAULT 0,
  `item_source_type` varchar(64) DEFAULT 'Stock',
  `remarks` text DEFAULT NULL,
  `order_status` varchar(64) DEFAULT NULL,
  `linked_ornament_id` bigint(20) unsigned DEFAULT NULL,
  `stock_deducted` tinyint(1) DEFAULT 1,
  `stock_linked_at` datetime DEFAULT NULL,
  `size` varchar(64) DEFAULT NULL,
  `making_per_gm` decimal(14,4) NOT NULL DEFAULT 0.0000,
  `rate_source_basis` varchar(64) DEFAULT NULL,
  `rate_source_provider` varchar(120) DEFAULT NULL,
  `rate_source_timestamp` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `invoice_id` (`invoice_id`),
  KEY `ornament_id` (`ornament_id`),
  KEY `linked_ornament_id` (`linked_ornament_id`),
  CONSTRAINT `sales_invoice_items_ibfk_1` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`) ON DELETE CASCADE,
  CONSTRAINT `sales_invoice_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`),
  CONSTRAINT `sales_invoice_items_ibfk_3` FOREIGN KEY (`linked_ornament_id`) REFERENCES `ornaments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_invoice_items`
--

LOCK TABLES `sales_invoice_items` WRITE;
/*!40000 ALTER TABLE `sales_invoice_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `sales_invoice_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_invoices`
--

DROP TABLE IF EXISTS `sales_invoices`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_invoices` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `invoice_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `quotation_id` bigint(20) unsigned DEFAULT NULL,
  `invoice_date` varchar(191) NOT NULL,
  `salesperson_id` bigint(20) unsigned DEFAULT NULL,
  `calc_method` varchar(191) DEFAULT 'METHOD_A',
  `taxable_amount` decimal(14,4) DEFAULT 0.0000,
  `discount_amount` decimal(14,4) DEFAULT 0.0000,
  `cgst_amount` decimal(14,4) DEFAULT 0.0000,
  `sgst_amount` decimal(14,4) DEFAULT 0.0000,
  `igst_amount` decimal(14,4) DEFAULT 0.0000,
  `gst_amount` decimal(14,4) DEFAULT 0.0000,
  `old_gold_adjustment` decimal(14,4) DEFAULT 0.0000,
  `saving_adjustment` decimal(14,4) DEFAULT 0.0000,
  `advance_adjustment` decimal(14,4) DEFAULT 0.0000,
  `round_off` decimal(14,4) DEFAULT 0.0000,
  `total_amount` decimal(14,4) NOT NULL,
  `paid_amount` decimal(14,4) DEFAULT 0.0000,
  `balance_amount` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Finalized',
  `reprint_count` int(11) DEFAULT 0,
  `remarks` text DEFAULT NULL,
  `cancellation_reason` varchar(191) DEFAULT NULL,
  `cancelled_by` varchar(191) DEFAULT NULL,
  `offline_client_id` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `rate_source_basis` varchar(64) DEFAULT NULL,
  `rate_source_provider` varchar(120) DEFAULT NULL,
  `rate_source_timestamp` datetime DEFAULT NULL,
  `rate_source_synced_at` datetime DEFAULT NULL,
  `rate_source_market_basis` varchar(64) DEFAULT NULL,
  `rate_locked_at` datetime DEFAULT NULL,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `invoice_no` (`invoice_no`),
  UNIQUE KEY `offline_client_id` (`offline_client_id`),
  KEY `branch_id` (`branch_id`),
  KEY `quotation_id` (`quotation_id`),
  KEY `salesperson_id` (`salesperson_id`),
  KEY `idx_invoices_date` (`invoice_date`),
  KEY `idx_invoices_customer` (`customer_id`),
  KEY `idx_sales_inv_tenant_branch_date` (`tenant_id`,`branch_id`,`invoice_date`),
  CONSTRAINT `sales_invoices_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `sales_invoices_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `sales_invoices_ibfk_3` FOREIGN KEY (`quotation_id`) REFERENCES `quotations` (`id`),
  CONSTRAINT `sales_invoices_ibfk_4` FOREIGN KEY (`salesperson_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_invoices`
--

LOCK TABLES `sales_invoices` WRITE;
/*!40000 ALTER TABLE `sales_invoices` DISABLE KEYS */;
/*!40000 ALTER TABLE `sales_invoices` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_order_items`
--

DROP TABLE IF EXISTS `sales_order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_order_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned DEFAULT NULL,
  `description` text NOT NULL,
  `quantity` decimal(14,4) DEFAULT 1.0000,
  `estimated_weight` decimal(14,4) DEFAULT 0.0000,
  `estimated_amount` decimal(14,4) DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  KEY `order_id` (`order_id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `sales_order_items_ibfk_1` FOREIGN KEY (`order_id`) REFERENCES `sales_orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `sales_order_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_order_items`
--

LOCK TABLES `sales_order_items` WRITE;
/*!40000 ALTER TABLE `sales_order_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `sales_order_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_orders`
--

DROP TABLE IF EXISTS `sales_orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_orders` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `order_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `quotation_id` bigint(20) unsigned DEFAULT NULL,
  `order_date` varchar(191) NOT NULL,
  `delivery_date` varchar(191) DEFAULT NULL,
  `total_amount` decimal(14,4) DEFAULT 0.0000,
  `advance_paid` decimal(14,4) DEFAULT 0.0000,
  `status` varchar(191) DEFAULT 'Confirmed',
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `order_no` (`order_no`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  KEY `quotation_id` (`quotation_id`),
  CONSTRAINT `sales_orders_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `sales_orders_ibfk_2` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  CONSTRAINT `sales_orders_ibfk_3` FOREIGN KEY (`quotation_id`) REFERENCES `quotations` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_orders`
--

LOCK TABLES `sales_orders` WRITE;
/*!40000 ALTER TABLE `sales_orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `sales_orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_return_items`
--

DROP TABLE IF EXISTS `sales_return_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_return_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `return_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned DEFAULT NULL,
  `ornament_name` varchar(191) NOT NULL,
  `net_weight` decimal(14,4) DEFAULT 0.0000,
  `refund_amount` decimal(14,4) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `return_id` (`return_id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `sales_return_items_ibfk_1` FOREIGN KEY (`return_id`) REFERENCES `sales_returns` (`id`) ON DELETE CASCADE,
  CONSTRAINT `sales_return_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_return_items`
--

LOCK TABLES `sales_return_items` WRITE;
/*!40000 ALTER TABLE `sales_return_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `sales_return_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `sales_returns`
--

DROP TABLE IF EXISTS `sales_returns`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `sales_returns` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `return_no` varchar(191) NOT NULL,
  `invoice_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `customer_id` bigint(20) unsigned NOT NULL,
  `return_date` varchar(191) NOT NULL,
  `return_amount` decimal(14,4) NOT NULL,
  `reason` varchar(191) DEFAULT NULL,
  `refund_mode` varchar(191) DEFAULT 'Credit Note',
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `return_no` (`return_no`),
  KEY `invoice_id` (`invoice_id`),
  KEY `branch_id` (`branch_id`),
  KEY `customer_id` (`customer_id`),
  CONSTRAINT `sales_returns_ibfk_1` FOREIGN KEY (`invoice_id`) REFERENCES `sales_invoices` (`id`),
  CONSTRAINT `sales_returns_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `sales_returns_ibfk_3` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `sales_returns`
--

LOCK TABLES `sales_returns` WRITE;
/*!40000 ALTER TABLE `sales_returns` DISABLE KEYS */;
/*!40000 ALTER TABLE `sales_returns` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `schema_migrations`
--

DROP TABLE IF EXISTS `schema_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `schema_migrations` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `version` varchar(64) NOT NULL,
  `name` varchar(191) NOT NULL,
  `checksum` varchar(64) NOT NULL,
  `applied_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `version` (`version`),
  UNIQUE KEY `name` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=27 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `schema_migrations`
--

LOCK TABLES `schema_migrations` WRITE;
/*!40000 ALTER TABLE `schema_migrations` DISABLE KEYS */;
INSERT INTO `schema_migrations` VALUES
(1,'001','001_initial_136_tables','6c6b1ac5e726b3e2','2026-12-09 18:09:07'),
(2,'002','002_rate_data_source','mysql-002','2026-12-09 18:09:07'),
(5,'003','003_jamnagar_live_rates','mysql-003','2026-12-09 18:09:07'),
(7,'004','004_jamnagar_verified_market_rate','mysql-004','2026-12-09 18:09:07'),
(9,'005','005_live_market_movement_and_timestamps','mysql-005','2026-12-09 18:09:07'),
(11,'006','006_non_stock_billing_and_customer_savings','75ec774dc028d53c','2026-12-09 18:09:07'),
(12,'007','007_ornament_and_pos_bill_columns','c96efee3df2d525d','2026-12-09 18:09:07'),
(13,'008','008_savings_jewellery_orders','cjo008additive01','2026-12-09 18:09:07'),
(15,'009','009_bansi_jewellers_and_demo_cap','mysql-009','2026-12-09 18:09:07'),
(18,'010','010_customer_aadhaar_part1','678b01f76e680a24','2026-12-21 19:28:42'),
(19,'011','011_part2a_updates','3b24f1c8c5a989be','2026-12-21 19:28:42'),
(20,'012','012_part2b_updates','b1b6b42e2dda2205','2026-12-21 19:28:42'),
(21,'014','014_chandi_bazar_and_ankitbhai_soni','b840be02f948e7b7','2026-12-21 19:28:42'),
(22,'015','015_rate_history_audit_metadata','b6e93fbe2a80cc8e','2026-12-21 19:28:42'),
(23,'016','016_pos_making_per_gm_and_nonstock_fields','716b98f3690fa31f','2026-12-21 19:28:42'),
(24,'017','017_nonstock_gst_rate_and_schema_guard','49da45ea74c48ca9','2026-12-21 19:28:42'),
(25,'018','018_sqlite_parity_mysql84','d514df2371fe710e','2026-12-23 13:02:25'),
(26,'019','019_multitenant_saas_foundation','aa93b94ed703e310','2026-12-23 13:02:27');
/*!40000 ALTER TABLE `schema_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `scheme_installments`
--

DROP TABLE IF EXISTS `scheme_installments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `scheme_installments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `enrollment_id` bigint(20) unsigned NOT NULL,
  `installment_no` bigint(20) unsigned NOT NULL,
  `due_date` varchar(191) NOT NULL,
  `paid_date` varchar(191) DEFAULT NULL,
  `amount` decimal(14,4) NOT NULL,
  `payment_mode` varchar(191) DEFAULT NULL,
  `status` varchar(191) DEFAULT 'Due',
  PRIMARY KEY (`id`),
  KEY `enrollment_id` (`enrollment_id`),
  CONSTRAINT `scheme_installments_ibfk_1` FOREIGN KEY (`enrollment_id`) REFERENCES `customer_schemes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `scheme_installments`
--

LOCK TABLES `scheme_installments` WRITE;
/*!40000 ALTER TABLE `scheme_installments` DISABLE KEYS */;
/*!40000 ALTER TABLE `scheme_installments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `scheme_maturity`
--

DROP TABLE IF EXISTS `scheme_maturity`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `scheme_maturity` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `enrollment_id` bigint(20) unsigned NOT NULL,
  `maturity_date` varchar(191) NOT NULL,
  `principal_paid` decimal(14,4) NOT NULL,
  `bonus_amount` decimal(14,4) NOT NULL,
  `total_maturity_value` decimal(14,4) NOT NULL,
  `redemption_mode` varchar(191) DEFAULT 'Advance Credit',
  `redeemed_at` varchar(191) DEFAULT NULL,
  `processed_by` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `enrollment_id` (`enrollment_id`),
  CONSTRAINT `scheme_maturity_ibfk_1` FOREIGN KEY (`enrollment_id`) REFERENCES `customer_schemes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `scheme_maturity`
--

LOCK TABLES `scheme_maturity` WRITE;
/*!40000 ALTER TABLE `scheme_maturity` DISABLE KEYS */;
/*!40000 ALTER TABLE `scheme_maturity` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `scheme_payments`
--

DROP TABLE IF EXISTS `scheme_payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `scheme_payments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `enrollment_id` bigint(20) unsigned NOT NULL,
  `installment_id` bigint(20) unsigned DEFAULT NULL,
  `payment_id` bigint(20) unsigned DEFAULT NULL,
  `payment_date` varchar(191) NOT NULL,
  `payment_mode` varchar(191) NOT NULL,
  `amount` decimal(14,4) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `enrollment_id` (`enrollment_id`),
  KEY `installment_id` (`installment_id`),
  KEY `payment_id` (`payment_id`),
  CONSTRAINT `scheme_payments_ibfk_1` FOREIGN KEY (`enrollment_id`) REFERENCES `customer_schemes` (`id`) ON DELETE CASCADE,
  CONSTRAINT `scheme_payments_ibfk_2` FOREIGN KEY (`installment_id`) REFERENCES `scheme_installments` (`id`),
  CONSTRAINT `scheme_payments_ibfk_3` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `scheme_payments`
--

LOCK TABLES `scheme_payments` WRITE;
/*!40000 ALTER TABLE `scheme_payments` DISABLE KEYS */;
/*!40000 ALTER TABLE `scheme_payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `scheme_rules`
--

DROP TABLE IF EXISTS `scheme_rules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `scheme_rules` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `scheme_id` bigint(20) unsigned NOT NULL,
  `rule_name` varchar(191) NOT NULL,
  `min_installments` bigint(20) unsigned DEFAULT 11,
  `grace_days` bigint(20) unsigned DEFAULT 7,
  `early_closure_bonus_pct` decimal(14,4) DEFAULT 0.0000,
  `making_discount_pct` decimal(14,4) DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  KEY `scheme_id` (`scheme_id`),
  CONSTRAINT `scheme_rules_ibfk_1` FOREIGN KEY (`scheme_id`) REFERENCES `schemes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `scheme_rules`
--

LOCK TABLES `scheme_rules` WRITE;
/*!40000 ALTER TABLE `scheme_rules` DISABLE KEYS */;
/*!40000 ALTER TABLE `scheme_rules` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `schemes`
--

DROP TABLE IF EXISTS `schemes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `schemes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `scheme_code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `duration_months` bigint(20) unsigned NOT NULL,
  `min_monthly_amount` decimal(14,4) NOT NULL,
  `bonus_percent` decimal(14,4) NOT NULL,
  `bonus_description` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `scheme_code` (`scheme_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `schemes`
--

LOCK TABLES `schemes` WRITE;
/*!40000 ALTER TABLE `schemes` DISABLE KEYS */;
/*!40000 ALTER TABLE `schemes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `settings`
--

DROP TABLE IF EXISTS `settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `settings` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `setting_key` varchar(191) NOT NULL,
  `setting_group` varchar(191) NOT NULL,
  `setting_value` varchar(191) NOT NULL,
  `updated_by` varchar(191) DEFAULT 'System',
  `updated_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `setting_key` (`setting_key`)
) ENGINE=InnoDB AUTO_INCREMENT=28 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `settings`
--

LOCK TABLES `settings` WRITE;
/*!40000 ALTER TABLE `settings` DISABLE KEYS */;
INSERT INTO `settings` VALUES
(1,'live_rate_provider','Rates','auto','System','2026-12-09 18:09:07'),
(2,'live_rate_cache_ttl_sec','Rates','30','System','2026-12-09 18:09:07'),
(3,'jamnagar_market_location','Rates','Jamnagar, Gujarat, India','System','2026-12-09 18:09:07'),
(4,'jamnagar_gold_24k_adjustment_per_gm','Rates','0','System','2026-12-09 18:09:07'),
(5,'jamnagar_silver_999_adjustment_per_gm','Rates','0','System','2026-12-09 18:09:07'),
(6,'jamnagar_includes_import_duty','Rates','0','System','2026-12-09 18:09:07'),
(7,'jamnagar_includes_gst','Rates','0','System','2026-12-09 18:09:07'),
(8,'jamnagar_rate_basis_note','Rates','International Spot INR Equivalent (before Customs Duty & 3% GST unless local adjustment is configured)','System','2026-12-09 18:09:07'),
(9,'jamnagar_market_mode','Rates','spot_adjusted','System','2026-12-09 18:09:07'),
(10,'jamnagar_verified_gold_24k_per_gm','Rates','','System','2026-12-09 18:09:07'),
(11,'jamnagar_verified_silver_999_per_gm','Rates','','System','2026-12-09 18:09:07'),
(12,'jamnagar_verified_by','Rates','','System','2026-12-09 18:09:07'),
(13,'jamnagar_verified_updated_at','Rates','','System','2026-12-09 18:09:07'),
(14,'auto_publish_live_rates_to_showroom','Rates','0','Migration011','2026-12-21 19:28:42'),
(15,'auto_publish_respect_manual_rates','Rates','1','System','2026-12-09 18:09:09'),
(23,'invoice_next_number','Invoice','1','System','2026-12-19 13:53:48');
/*!40000 ALTER TABLE `settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_adjustment_items`
--

DROP TABLE IF EXISTS `stock_adjustment_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_adjustment_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `adjustment_id` bigint(20) unsigned NOT NULL,
  `item_ref_id` bigint(20) unsigned DEFAULT NULL,
  `item_name` varchar(191) NOT NULL,
  `qty_delta` decimal(14,4) DEFAULT 0.0000,
  `weight_delta` decimal(14,4) DEFAULT 0.0000,
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `adjustment_id` (`adjustment_id`),
  CONSTRAINT `stock_adjustment_items_ibfk_1` FOREIGN KEY (`adjustment_id`) REFERENCES `stock_adjustments` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_adjustment_items`
--

LOCK TABLES `stock_adjustment_items` WRITE;
/*!40000 ALTER TABLE `stock_adjustment_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_adjustment_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_adjustments`
--

DROP TABLE IF EXISTS `stock_adjustments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_adjustments` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `adjustment_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `adjustment_date` varchar(191) NOT NULL,
  `layer_type` varchar(191) NOT NULL,
  `reason` varchar(191) NOT NULL,
  `status` varchar(191) DEFAULT 'Posted',
  `created_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `adjustment_no` (`adjustment_no`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `stock_adjustments_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_adjustments`
--

LOCK TABLES `stock_adjustments` WRITE;
/*!40000 ALTER TABLE `stock_adjustments` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_adjustments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_audits`
--

DROP TABLE IF EXISTS `stock_audits`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_audits` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `audit_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `audit_date` varchar(191) NOT NULL,
  `metal_id` bigint(20) unsigned NOT NULL,
  `system_weight` decimal(14,4) NOT NULL,
  `physical_weight` decimal(14,4) NOT NULL,
  `variance_weight` decimal(14,4) NOT NULL,
  `variance_value` decimal(14,4) NOT NULL,
  `status` varchar(191) DEFAULT 'Pending Approval',
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) NOT NULL,
  `approved_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `audit_no` (`audit_no`),
  KEY `branch_id` (`branch_id`),
  KEY `metal_id` (`metal_id`),
  CONSTRAINT `stock_audits_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `stock_audits_ibfk_2` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_audits`
--

LOCK TABLES `stock_audits` WRITE;
/*!40000 ALTER TABLE `stock_audits` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_audits` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_balances`
--

DROP TABLE IF EXISTS `stock_balances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_balances` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` bigint(20) unsigned NOT NULL,
  `warehouse_id` bigint(20) unsigned DEFAULT NULL,
  `layer_type` varchar(191) NOT NULL,
  `item_code` varchar(191) NOT NULL,
  `item_name` varchar(191) NOT NULL,
  `qty_balance` decimal(14,4) DEFAULT 0.0000,
  `weight_balance_gm` decimal(14,4) DEFAULT 0.0000,
  `valuation_amount` decimal(14,4) DEFAULT 0.0000,
  `updated_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `branch_id` (`branch_id`,`layer_type`,`item_code`),
  KEY `warehouse_id` (`warehouse_id`),
  CONSTRAINT `stock_balances_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `stock_balances_ibfk_2` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_balances`
--

LOCK TABLES `stock_balances` WRITE;
/*!40000 ALTER TABLE `stock_balances` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_balances` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_count_items`
--

DROP TABLE IF EXISTS `stock_count_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_count_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `count_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned DEFAULT NULL,
  `item_code` varchar(191) NOT NULL,
  `system_weight` decimal(14,4) DEFAULT 0.0000,
  `physical_weight` decimal(14,4) DEFAULT 0.0000,
  `variance_weight` decimal(14,4) DEFAULT 0.0000,
  PRIMARY KEY (`id`),
  KEY `count_id` (`count_id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `stock_count_items_ibfk_1` FOREIGN KEY (`count_id`) REFERENCES `stock_counts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `stock_count_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_count_items`
--

LOCK TABLES `stock_count_items` WRITE;
/*!40000 ALTER TABLE `stock_count_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_count_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_counts`
--

DROP TABLE IF EXISTS `stock_counts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_counts` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `count_no` varchar(191) NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `count_date` varchar(191) NOT NULL,
  `layer_type` varchar(191) DEFAULT 'Piece',
  `status` varchar(191) DEFAULT 'Completed',
  `counted_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `count_no` (`count_no`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `stock_counts_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_counts`
--

LOCK TABLES `stock_counts` WRITE;
/*!40000 ALTER TABLE `stock_counts` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_counts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_transactions`
--

DROP TABLE IF EXISTS `stock_transactions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_transactions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` bigint(20) unsigned NOT NULL,
  `layer_type` varchar(191) NOT NULL,
  `item_ref_id` bigint(20) unsigned DEFAULT NULL,
  `item_name` varchar(191) NOT NULL,
  `txn_type` varchar(191) NOT NULL,
  `qty_delta` decimal(14,4) DEFAULT 0.0000,
  `weight_delta` decimal(14,4) DEFAULT 0.0000,
  `fine_weight_delta` decimal(14,4) DEFAULT 0.0000,
  `value_delta` decimal(14,4) DEFAULT 0.0000,
  `reference_type` varchar(191) DEFAULT NULL,
  `reference_id` varchar(191) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_by` varchar(191) DEFAULT 'System',
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_stock_txns_branch` (`branch_id`,`created_at`),
  KEY `idx_stock_txns_tenant_branch` (`tenant_id`,`branch_id`),
  CONSTRAINT `stock_transactions_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_transactions`
--

LOCK TABLES `stock_transactions` WRITE;
/*!40000 ALTER TABLE `stock_transactions` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_transactions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_transfer_items`
--

DROP TABLE IF EXISTS `stock_transfer_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_transfer_items` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `transfer_id` bigint(20) unsigned NOT NULL,
  `ornament_id` bigint(20) unsigned NOT NULL,
  `ornament_code` varchar(191) NOT NULL,
  `ornament_name` varchar(191) NOT NULL,
  `gross_weight` decimal(14,4) NOT NULL,
  `net_weight` decimal(14,4) NOT NULL,
  `value` decimal(14,4) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `transfer_id` (`transfer_id`),
  KEY `ornament_id` (`ornament_id`),
  CONSTRAINT `stock_transfer_items_ibfk_1` FOREIGN KEY (`transfer_id`) REFERENCES `stock_transfers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `stock_transfer_items_ibfk_2` FOREIGN KEY (`ornament_id`) REFERENCES `ornaments` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_transfer_items`
--

LOCK TABLES `stock_transfer_items` WRITE;
/*!40000 ALTER TABLE `stock_transfer_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_transfer_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_transfers`
--

DROP TABLE IF EXISTS `stock_transfers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_transfers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `transfer_no` varchar(191) NOT NULL,
  `from_branch_id` bigint(20) unsigned NOT NULL,
  `to_branch_id` bigint(20) unsigned NOT NULL,
  `status` varchar(191) DEFAULT 'Requested',
  `total_items` bigint(20) unsigned DEFAULT 0,
  `total_weight` decimal(14,4) DEFAULT 0.0000,
  `total_value` decimal(14,4) DEFAULT 0.0000,
  `requested_by` varchar(191) NOT NULL,
  `approved_by` varchar(191) DEFAULT NULL,
  `dispatched_at` varchar(191) DEFAULT NULL,
  `received_at` varchar(191) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `transfer_no` (`transfer_no`),
  KEY `from_branch_id` (`from_branch_id`),
  KEY `to_branch_id` (`to_branch_id`),
  KEY `idx_stock_transfers_tenant` (`tenant_id`),
  CONSTRAINT `stock_transfers_ibfk_1` FOREIGN KEY (`from_branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `stock_transfers_ibfk_2` FOREIGN KEY (`to_branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_transfers`
--

LOCK TABLES `stock_transfers` WRITE;
/*!40000 ALTER TABLE `stock_transfers` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_transfers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stock_variances`
--

DROP TABLE IF EXISTS `stock_variances`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stock_variances` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `audit_id` bigint(20) unsigned DEFAULT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `metal_id` bigint(20) unsigned DEFAULT NULL,
  `variance_weight` decimal(14,4) NOT NULL,
  `variance_value` decimal(14,4) NOT NULL,
  `resolution_status` varchar(191) DEFAULT 'Pending',
  `resolved_by` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `audit_id` (`audit_id`),
  KEY `branch_id` (`branch_id`),
  KEY `metal_id` (`metal_id`),
  CONSTRAINT `stock_variances_ibfk_1` FOREIGN KEY (`audit_id`) REFERENCES `stock_audits` (`id`) ON DELETE CASCADE,
  CONSTRAINT `stock_variances_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `stock_variances_ibfk_3` FOREIGN KEY (`metal_id`) REFERENCES `metals` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stock_variances`
--

LOCK TABLES `stock_variances` WRITE;
/*!40000 ALTER TABLE `stock_variances` DISABLE KEYS */;
/*!40000 ALTER TABLE `stock_variances` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stone_color_master`
--

DROP TABLE IF EXISTS `stone_color_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stone_color_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `grade_tier` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stone_color_master`
--

LOCK TABLES `stone_color_master` WRITE;
/*!40000 ALTER TABLE `stone_color_master` DISABLE KEYS */;
INSERT INTO `stone_color_master` VALUES
(1,'EF','E-F Colorless','Top White',1),
(2,'GH','G-H Near Colorless','Fine White',1),
(3,'ZAMB','Vivid Emerald Green','Gem Grade',1),
(4,'PIGN','Pigeon Blood Red','Gem Grade',1);
/*!40000 ALTER TABLE `stone_color_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stone_grade_master`
--

DROP TABLE IF EXISTS `stone_grade_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stone_grade_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `clarity_scale` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stone_grade_master`
--

LOCK TABLES `stone_grade_master` WRITE;
/*!40000 ALTER TABLE `stone_grade_master` DISABLE KEYS */;
INSERT INTO `stone_grade_master` VALUES
(1,'VVS1','VVS1-IF','GIA Loupe Clean',1),
(2,'VS1','VS1-VS2','Eye Clean',1),
(3,'SI1','SI1','Commercial Fine',1),
(4,'AAA','AAA Natural','Coloured Stone Top',1);
/*!40000 ALTER TABLE `stone_grade_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stone_inventory`
--

DROP TABLE IF EXISTS `stone_inventory`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stone_inventory` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` bigint(20) unsigned NOT NULL,
  `warehouse_id` bigint(20) unsigned DEFAULT NULL,
  `stone_id` bigint(20) unsigned NOT NULL,
  `lot_code` varchar(191) NOT NULL,
  `quantity_pcs` bigint(20) unsigned DEFAULT 0,
  `weight_ct` decimal(14,4) DEFAULT 0.0000,
  `avg_rate` decimal(14,4) DEFAULT 0.0000,
  `total_value` decimal(14,4) DEFAULT 0.0000,
  `updated_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `lot_code` (`lot_code`),
  KEY `branch_id` (`branch_id`),
  KEY `warehouse_id` (`warehouse_id`),
  KEY `stone_id` (`stone_id`),
  CONSTRAINT `stone_inventory_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `stone_inventory_ibfk_2` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`),
  CONSTRAINT `stone_inventory_ibfk_3` FOREIGN KEY (`stone_id`) REFERENCES `stones` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stone_inventory`
--

LOCK TABLES `stone_inventory` WRITE;
/*!40000 ALTER TABLE `stone_inventory` DISABLE KEYS */;
/*!40000 ALTER TABLE `stone_inventory` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stone_master`
--

DROP TABLE IF EXISTS `stone_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stone_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `shape` varchar(191) DEFAULT NULL,
  `color` varchar(191) DEFAULT NULL,
  `grade` varchar(191) DEFAULT NULL,
  `unit` varchar(191) DEFAULT 'ct',
  `default_rate` decimal(14,4) DEFAULT 0.0000,
  `image_url` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stone_master`
--

LOCK TABLES `stone_master` WRITE;
/*!40000 ALTER TABLE `stone_master` DISABLE KEYS */;
INSERT INTO `stone_master` VALUES
(1,'STN-DIA','Natural Diamond','Round Brilliant','E-F','VVS1','ct',68000.0000,NULL,1,'2026-11-20 09:18:47'),
(2,'STN-EMR','Zambian Emerald','Oval Cabochon','Vivid Green','AAA','ct',14500.0000,NULL,1,'2026-11-20 09:18:47'),
(3,'STN-RBY','Burmese Ruby','Cushion','Pigeon Blood','AAA','ct',18000.0000,NULL,1,'2026-11-20 09:18:47'),
(4,'STN-PRL','Basra Freshwater Pearl','Drop','Ivory Lustre','AA+','ct',1200.0000,NULL,1,'2026-11-20 09:18:47');
/*!40000 ALTER TABLE `stone_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stone_shape_master`
--

DROP TABLE IF EXISTS `stone_shape_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stone_shape_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `description` text DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stone_shape_master`
--

LOCK TABLES `stone_shape_master` WRITE;
/*!40000 ALTER TABLE `stone_shape_master` DISABLE KEYS */;
INSERT INTO `stone_shape_master` VALUES
(1,'RND','Round Brilliant',NULL,1),
(2,'OVL','Oval',NULL,1),
(3,'PRN','Princess',NULL,1),
(4,'EMR','Emerald Cut',NULL,1),
(5,'CAB','Cabochon',NULL,1);
/*!40000 ALTER TABLE `stone_shape_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `stones`
--

DROP TABLE IF EXISTS `stones`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `stones` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `shape` varchar(191) DEFAULT NULL,
  `color` varchar(191) DEFAULT NULL,
  `grade` varchar(191) DEFAULT NULL,
  `unit` varchar(191) DEFAULT 'ct',
  `default_rate` decimal(14,4) NOT NULL,
  `image_url` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `stones`
--

LOCK TABLES `stones` WRITE;
/*!40000 ALTER TABLE `stones` DISABLE KEYS */;
INSERT INTO `stones` VALUES
(1,'STN-DIA','Natural Diamond','Round Brilliant','E-F','VVS1','ct',68000.0000,NULL,1),
(2,'STN-EMR','Zambian Emerald','Oval Cabochon','Vivid Green','AAA','ct',14500.0000,NULL,1),
(3,'STN-RBY','Burmese Ruby','Cushion','Pigeon Blood','AAA','ct',18000.0000,NULL,1),
(4,'STN-PRL','Basra Freshwater Pearl','Drop','Ivory Lustre','AA+','ct',1200.0000,NULL,1);
/*!40000 ALTER TABLE `stones` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `subcategories`
--

DROP TABLE IF EXISTS `subcategories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `subcategories` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `category_id` bigint(20) unsigned NOT NULL,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `image_url` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `category_id` (`category_id`),
  CONSTRAINT `subcategories_ibfk_1` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `subcategories`
--

LOCK TABLES `subcategories` WRITE;
/*!40000 ALTER TABLE `subcategories` DISABLE KEYS */;
INSERT INTO `subcategories` VALUES
(1,1,'CHK','Heritage Chokers',NULL,1),
(2,2,'SOL','Diamond Solitaires',NULL,1),
(3,3,'JAD','Jadau Kadas',NULL,1),
(4,4,'JHM','Filigree Jhumkas',NULL,1);
/*!40000 ALTER TABLE `subcategories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `subcategory_master`
--

DROP TABLE IF EXISTS `subcategory_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `subcategory_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `category_id` bigint(20) unsigned NOT NULL,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `image_url` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `category_id` (`category_id`),
  CONSTRAINT `subcategory_master_ibfk_1` FOREIGN KEY (`category_id`) REFERENCES `category_master` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `subcategory_master`
--

LOCK TABLES `subcategory_master` WRITE;
/*!40000 ALTER TABLE `subcategory_master` DISABLE KEYS */;
INSERT INTO `subcategory_master` VALUES
(1,1,'CHK','Heritage Chokers',NULL,1,'2026-11-20 09:18:47'),
(2,2,'SOL','Diamond Solitaires',NULL,1,'2026-11-20 09:18:47'),
(3,3,'JAD','Jadau Kadas',NULL,1,'2026-11-20 09:18:47'),
(4,4,'JHM','Filigree Jhumkas',NULL,1,'2026-11-20 09:18:47');
/*!40000 ALTER TABLE `subcategory_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `supplier_addresses`
--

DROP TABLE IF EXISTS `supplier_addresses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplier_addresses` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `supplier_id` bigint(20) unsigned NOT NULL,
  `address_type` varchar(191) DEFAULT 'Registered Office',
  `address_line1` varchar(191) NOT NULL,
  `city` varchar(191) DEFAULT NULL,
  `state` varchar(191) DEFAULT NULL,
  `pincode` varchar(191) DEFAULT NULL,
  `is_default` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `supplier_id` (`supplier_id`),
  CONSTRAINT `supplier_addresses_ibfk_1` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_addresses`
--

LOCK TABLES `supplier_addresses` WRITE;
/*!40000 ALTER TABLE `supplier_addresses` DISABLE KEYS */;
/*!40000 ALTER TABLE `supplier_addresses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `supplier_documents`
--

DROP TABLE IF EXISTS `supplier_documents`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplier_documents` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `supplier_id` bigint(20) unsigned NOT NULL,
  `doc_type` varchar(191) NOT NULL,
  `doc_number` varchar(191) DEFAULT NULL,
  `file_path` varchar(191) NOT NULL,
  `verified_status` varchar(191) DEFAULT 'Verified',
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `supplier_id` (`supplier_id`),
  CONSTRAINT `supplier_documents_ibfk_1` FOREIGN KEY (`supplier_id`) REFERENCES `suppliers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_documents`
--

LOCK TABLES `supplier_documents` WRITE;
/*!40000 ALTER TABLE `supplier_documents` DISABLE KEYS */;
/*!40000 ALTER TABLE `supplier_documents` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `suppliers`
--

DROP TABLE IF EXISTS `suppliers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `suppliers` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `supplier_code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `contact_person` varchar(191) DEFAULT NULL,
  `mobile` varchar(191) NOT NULL,
  `email` varchar(191) DEFAULT NULL,
  `gstin` varchar(191) DEFAULT NULL,
  `pan` varchar(191) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `city` varchar(191) DEFAULT NULL,
  `state` varchar(191) DEFAULT NULL,
  `payable_balance` decimal(14,4) DEFAULT 0.0000,
  `metal_payable_gm` decimal(14,4) DEFAULT 0.0000,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `supplier_code` (`supplier_code`),
  KEY `idx_suppliers_tenant` (`tenant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `suppliers`
--

LOCK TABLES `suppliers` WRITE;
/*!40000 ALTER TABLE `suppliers` DISABLE KEYS */;
/*!40000 ALTER TABLE `suppliers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `system_settings`
--

DROP TABLE IF EXISTS `system_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `system_settings` (
  `setting_key` varchar(191) NOT NULL,
  `setting_group` varchar(191) NOT NULL,
  `setting_value` varchar(191) NOT NULL,
  `updated_by` varchar(191) DEFAULT 'System',
  `updated_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `system_settings`
--

LOCK TABLES `system_settings` WRITE;
/*!40000 ALTER TABLE `system_settings` DISABLE KEYS */;
INSERT INTO `system_settings` VALUES
('audit_trail_retention_days','Security','3650','System','2026-11-19 17:20:47'),
('auto_backup_schedule','Backup','Daily 23:30 IST','System','2026-11-19 17:20:47'),
('auto_publish_live_rates_to_showroom','Rates','0','Migration011','2026-12-21 19:28:42'),
('auto_publish_respect_manual_rates','Rates','1','System','2026-12-09 18:09:09'),
('currency_symbol','General','₹','System','2026-11-19 17:20:47'),
('date_format','General','DD MMM YYYY','System','2026-11-19 17:20:47'),
('default_calc_method','Rates','METHOD_A','System','2026-11-19 17:20:47'),
('default_gst_rate','GST','3','System','2026-11-19 17:20:47'),
('default_making_per_gm','Rates','850','System','2026-11-19 17:20:47'),
('default_wastage_percent','Rates','2.5','System','2026-11-19 17:20:47'),
('gst_pricing_mode','GST','exclusive','System','2026-11-19 17:20:47'),
('hallmark_charge_per_piece','Rates','45','System','2026-11-19 17:20:47'),
('invoice_next_number','Invoice','1','System','2026-12-19 13:53:48'),
('invoice_padding','Invoice','3','Migration011','2026-12-21 19:28:42'),
('invoice_prefix','Invoice','INV-2026-','System','2026-11-19 17:20:47'),
('jamnagar_gold_24k_adjustment_per_gm','Rates','0','System','2026-12-09 18:09:07'),
('jamnagar_includes_gst','Rates','0','System','2026-12-09 18:09:07'),
('jamnagar_includes_import_duty','Rates','0','System','2026-12-09 18:09:07'),
('jamnagar_market_location','Rates','Jamnagar, Gujarat, India','System','2026-12-09 18:09:07'),
('jamnagar_market_mode','Rates','spot_adjusted','System','2026-12-09 18:09:07'),
('jamnagar_rate_basis_note','Rates','International Spot INR Equivalent (before Customs Duty & 3% GST unless local adjustment is configured)','System','2026-12-09 18:09:07'),
('jamnagar_silver_999_adjustment_per_gm','Rates','0','System','2026-12-09 18:09:07'),
('jamnagar_verified_by','Rates','','System','2026-12-09 18:09:07'),
('jamnagar_verified_gold_24k_per_gm','Rates','','System','2026-12-09 18:09:07'),
('jamnagar_verified_silver_999_per_gm','Rates','','System','2026-12-09 18:09:07'),
('jamnagar_verified_updated_at','Rates','','System','2026-12-09 18:09:07'),
('live_rate_cache_ttl_sec','Rates','30','System','2026-12-09 18:09:07'),
('live_rate_provider','Rates','auto','System','2026-12-09 18:09:07'),
('max_discount_percent','Rates','5.0','System','2026-11-19 17:20:47');
/*!40000 ALTER TABLE `system_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `tax_configs`
--

DROP TABLE IF EXISTS `tax_configs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tax_configs` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(191) NOT NULL,
  `tax_type` varchar(191) NOT NULL,
  `hsn_code` varchar(191) NOT NULL,
  `cgst_rate` decimal(14,4) NOT NULL,
  `sgst_rate` decimal(14,4) NOT NULL,
  `igst_rate` decimal(14,4) NOT NULL,
  `cess_rate` decimal(14,4) DEFAULT 0.0000,
  `effective_from` varchar(191) NOT NULL,
  `effective_to` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tax_configs`
--

LOCK TABLES `tax_configs` WRITE;
/*!40000 ALTER TABLE `tax_configs` DISABLE KEYS */;
INSERT INTO `tax_configs` VALUES
(1,'GST 3% Jewellery','GST','7113',1.5000,1.5000,3.0000,0.0000,'2020-04-01',NULL,1),
(2,'GST 5% Job Work & Repair','GST','9988',2.5000,2.5000,5.0000,0.0000,'2020-04-01',NULL,1);
/*!40000 ALTER TABLE `tax_configs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `tax_master`
--

DROP TABLE IF EXISTS `tax_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tax_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `tax_code` varchar(191) NOT NULL,
  `tax_name` varchar(191) NOT NULL,
  `hsn_code` varchar(191) NOT NULL,
  `cgst_rate` decimal(14,4) NOT NULL,
  `sgst_rate` decimal(14,4) NOT NULL,
  `igst_rate` decimal(14,4) NOT NULL,
  `cess_rate` decimal(14,4) DEFAULT 0.0000,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `tax_code` (`tax_code`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tax_master`
--

LOCK TABLES `tax_master` WRITE;
/*!40000 ALTER TABLE `tax_master` DISABLE KEYS */;
INSERT INTO `tax_master` VALUES
(1,'TAX-1','GST 3% Jewellery','7113',1.5000,1.5000,3.0000,0.0000,1),
(2,'TAX-2','GST 5% Job Work & Repair','9988',2.5000,2.5000,5.0000,0.0000,1);
/*!40000 ALTER TABLE `tax_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `tenant_subscriptions`
--

DROP TABLE IF EXISTS `tenant_subscriptions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tenant_subscriptions` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `tenant_id` bigint(20) unsigned NOT NULL,
  `plan_code` varchar(64) NOT NULL DEFAULT 'enterprise',
  `max_branches` int(10) unsigned NOT NULL DEFAULT 5,
  `max_users` int(10) unsigned NOT NULL DEFAULT 25,
  `billing_cycle` enum('monthly','annual','custom') NOT NULL DEFAULT 'annual',
  `status` enum('trial','active','past_due','cancelled') NOT NULL DEFAULT 'active',
  `starts_at` datetime NOT NULL DEFAULT current_timestamp(),
  `renews_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_tsub_tenant` (`tenant_id`),
  KEY `idx_tsub_status` (`status`),
  CONSTRAINT `fk_tsub_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tenant_subscriptions`
--

LOCK TABLES `tenant_subscriptions` WRITE;
/*!40000 ALTER TABLE `tenant_subscriptions` DISABLE KEYS */;
INSERT INTO `tenant_subscriptions` VALUES
(1,1,'founding-owner',5,50,'annual','active','2026-12-23 13:02:26',NULL,'2026-12-23 13:02:26','2026-12-23 13:02:26');
/*!40000 ALTER TABLE `tenant_subscriptions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `tenants`
--

DROP TABLE IF EXISTS `tenants`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tenants` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `tenant_code` varchar(64) NOT NULL,
  `business_name` varchar(200) NOT NULL,
  `legal_name` varchar(200) DEFAULT NULL,
  `gstin` varchar(20) DEFAULT NULL,
  `timezone` varchar(64) NOT NULL DEFAULT 'Asia/Kolkata',
  `currency_code` varchar(8) NOT NULL DEFAULT 'INR',
  `status` enum('trial','active','suspended','cancelled') NOT NULL DEFAULT 'active',
  `max_branches` int(10) unsigned NOT NULL DEFAULT 5,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tenants_code` (`tenant_code`),
  KEY `idx_tenants_status` (`status`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `tenants`
--

LOCK TABLES `tenants` WRITE;
/*!40000 ALTER TABLE `tenants` DISABLE KEYS */;
INSERT INTO `tenants` VALUES
(1,'BANSI-JMN','Bansi Jewellers','Bansi Jewellers',NULL,'Asia/Kolkata','INR','active',5,'2026-12-23 13:02:26','2026-12-23 13:02:26');
/*!40000 ALTER TABLE `tenants` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `unit_master`
--

DROP TABLE IF EXISTS `unit_master`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `unit_master` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `symbol` varchar(191) NOT NULL,
  `description` text DEFAULT NULL,
  `image_url` varchar(191) DEFAULT NULL,
  `conversion_factor` decimal(14,4) DEFAULT 1.0000,
  `is_active` bigint(20) unsigned DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `unit_master`
--

LOCK TABLES `unit_master` WRITE;
/*!40000 ALTER TABLE `unit_master` DISABLE KEYS */;
INSERT INTO `unit_master` VALUES
(1,'GM','Grams','g','Standard metric weight for precious metals',NULL,1.0000,1),
(2,'CT','Carats','ct','Gemstone & diamond weight (1 ct = 0.200 gm)',NULL,0.2000,1),
(3,'KG','Kilograms','kg','Bulk silver & refinery bullion',NULL,1000.0000,1),
(4,'PCS','Pieces','pcs','Unit piece count for finished ornaments',NULL,1.0000,1);
/*!40000 ALTER TABLE `unit_master` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_branches`
--

DROP TABLE IF EXISTS `user_branches`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_branches` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `is_default` bigint(20) unsigned DEFAULT 0,
  `assigned_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`,`branch_id`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `user_branches_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `user_branches_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_branches`
--

LOCK TABLES `user_branches` WRITE;
/*!40000 ALTER TABLE `user_branches` DISABLE KEYS */;
INSERT INTO `user_branches` VALUES
(1,1,1,1,'2026-11-20 09:18:47'),
(4,2,1,1,'2026-11-20 09:18:47'),
(5,3,1,1,'2026-11-20 09:18:47'),
(6,4,1,1,'2026-11-20 09:18:47');
/*!40000 ALTER TABLE `user_branches` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_roles`
--

DROP TABLE IF EXISTS `user_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_roles` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` bigint(20) unsigned NOT NULL,
  `role_id` bigint(20) unsigned NOT NULL,
  `is_primary` bigint(20) unsigned DEFAULT 1,
  `assigned_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `user_id` (`user_id`,`role_id`),
  KEY `role_id` (`role_id`),
  CONSTRAINT `user_roles_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `user_roles_ibfk_2` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_roles`
--

LOCK TABLES `user_roles` WRITE;
/*!40000 ALTER TABLE `user_roles` DISABLE KEYS */;
INSERT INTO `user_roles` VALUES
(1,1,1,1,'2026-11-20 09:18:47'),
(2,2,2,1,'2026-11-20 09:18:47'),
(3,3,3,1,'2026-11-20 09:18:47'),
(4,4,4,1,'2026-11-20 09:18:47');
/*!40000 ALTER TABLE `user_roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `company_id` bigint(20) unsigned NOT NULL,
  `branch_id` bigint(20) unsigned NOT NULL,
  `role_id` bigint(20) unsigned NOT NULL,
  `username` varchar(191) NOT NULL,
  `email` varchar(191) NOT NULL,
  `full_name` varchar(191) NOT NULL,
  `password_hash` varchar(191) NOT NULL,
  `phone` varchar(191) DEFAULT NULL,
  `is_active` bigint(20) unsigned DEFAULT 1,
  `last_login_at` varchar(191) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `is_super_admin` tinyint(1) NOT NULL DEFAULT 0,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `email` (`email`),
  KEY `company_id` (`company_id`),
  KEY `branch_id` (`branch_id`),
  KEY `role_id` (`role_id`),
  KEY `idx_users_tenant` (`tenant_id`),
  CONSTRAINT `users_ibfk_1` FOREIGN KEY (`company_id`) REFERENCES `companies` (`id`),
  CONSTRAINT `users_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`),
  CONSTRAINT `users_ibfk_3` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES
(1,1,1,1,'ankitbhai.soni','owner@jewelflow.in','Ankitbhai Soni','$2b$10$U57ZezkU2b85jQ.tlZiwBeQNZ0mowqw0eP0gDjD4iZCbPP8.UPDbO','+91 97120 50447',1,'2026-12-23 13:57:29','2026-11-19 17:20:47',0,1),
(2,1,1,2,'kavita.patel','manager@jewelflow.in','Kavita Patel','$2b$10$lNoPR94B5ex1vYYOIaEYqemRg7Q3zWdA0LKYEELDctqjGvk/Ont4W','+91 98250 44321',1,NULL,'2026-11-19 17:20:47',0,1),
(3,1,1,3,'ankit.sales','sales@jewelflow.in','Ankitbhai Soni','$2b$10$lNoPR94B5ex1vYYOIaEYqemRg7Q3zWdA0LKYEELDctqjGvk/Ont4W','+91 98252 43727',1,NULL,'2026-11-19 17:20:47',0,1),
(4,1,1,4,'ankit.accounts','accountant@jewelflow.in','Ankitbhai Soni','$2b$10$lNoPR94B5ex1vYYOIaEYqemRg7Q3zWdA0LKYEELDctqjGvk/Ont4W','+91 97120 50447',1,NULL,'2026-11-19 17:20:47',0,1);
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warehouse_locations`
--

DROP TABLE IF EXISTS `warehouse_locations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `warehouse_locations` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `warehouse_id` bigint(20) unsigned NOT NULL,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `rack_no` varchar(191) DEFAULT NULL,
  `tray_no` varchar(191) DEFAULT NULL,
  `security_zone` varchar(191) DEFAULT 'Vault-A',
  `is_active` bigint(20) unsigned DEFAULT 1,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `warehouse_id` (`warehouse_id`),
  CONSTRAINT `warehouse_locations_ibfk_1` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warehouse_locations`
--

LOCK TABLES `warehouse_locations` WRITE;
/*!40000 ALTER TABLE `warehouse_locations` DISABLE KEYS */;
INSERT INTO `warehouse_locations` VALUES
(1,1,'WH-JMN-01-LOC1','Jamnagar Main Vault Tray A1','R-01','T-01','Zone-A High Security',1,'2026-11-20 09:18:47'),
(2,1,'WH-JMN-01-LOC2','Jamnagar Main Vault Bullion Locker','R-02','T-04','Bullion Locker',1,'2026-11-20 09:18:47');
/*!40000 ALTER TABLE `warehouse_locations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `warehouses`
--

DROP TABLE IF EXISTS `warehouses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `warehouses` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `branch_id` bigint(20) unsigned NOT NULL,
  `code` varchar(191) NOT NULL,
  `name` varchar(191) NOT NULL,
  `location_type` varchar(191) DEFAULT 'Showroom Vault',
  `is_active` bigint(20) unsigned DEFAULT 1,
  `tenant_id` bigint(20) unsigned NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  KEY `branch_id` (`branch_id`),
  KEY `idx_warehouses_tenant_branch` (`tenant_id`,`branch_id`),
  CONSTRAINT `warehouses_ibfk_1` FOREIGN KEY (`branch_id`) REFERENCES `branches` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `warehouses`
--

LOCK TABLES `warehouses` WRITE;
/*!40000 ALTER TABLE `warehouses` DISABLE KEYS */;
INSERT INTO `warehouses` VALUES
(1,1,'WH-JMN-01','Jamnagar Main Vault','High Security Vault',1,1);
/*!40000 ALTER TABLE `warehouses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'newjewel'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-23 14:44:51

-- MySQL dump 10.13  Distrib 8.0.40, for Win64 (x86_64)
--
-- Host: caboose.proxy.rlwy.net    Database: railway
-- ------------------------------------------------------
-- Server version	8.4.13

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `announcement`
--

DROP TABLE IF EXISTS `announcement`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `announcement` (
  `announcement_id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(200) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_general_ci,
  `image` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `date_posted` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`announcement_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `announcement`
--

LOCK TABLES `announcement` WRITE;
/*!40000 ALTER TABLE `announcement` DISABLE KEYS */;
INSERT INTO `announcement` VALUES (1,'Welcome to Barangay 415 Zone 12','Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.','BarangayIcon.jpg','2026-03-12 16:00:00'),(2,'Breaking News','Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.','wp1814553.jpg','2026-03-12 16:00:00'),(3,'Happy New Year','Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.','wp1814553_1.jpg','2026-03-12 16:00:00'),(4,'Happy Fiesta','Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat. Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur. Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.','BarangayIcon_1.jpg','2026-07-07 16:00:00');
/*!40000 ALTER TABLE `announcement` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `brgy_info`
--

DROP TABLE IF EXISTS `brgy_info`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `brgy_info` (
  `info_id` int NOT NULL AUTO_INCREMENT,
  `brgy_name` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `mission` text COLLATE utf8mb4_general_ci,
  `vision` text COLLATE utf8mb4_general_ci,
  `brgy_logo` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `about` text COLLATE utf8mb4_general_ci,
  `color_scheme` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `date_altered` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`info_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `brgy_info`
--

LOCK TABLES `brgy_info` WRITE;
/*!40000 ALTER TABLE `brgy_info` DISABLE KEYS */;
INSERT INTO `brgy_info` VALUES (1,'Barangay 415, Zone 42','To provide efficient and accountable public service that                   empowers residents and promotes community development through                   inclusive governance and collaborative partnerships.','A progressive and sustainable Barangay 415 where residents enjoy                   improved quality of life, equal opportunities, and a strong                   sense of unity in a safe and clean environment.','BarangayIcon.png','Barangay 415 is dedicated to providing efficient public service, maintaining peace and order, and building a prosperous community for all residents in Sampaloc, Manila. Established with a rich heritage of community collaboration, we strive to leverage digital tools to enhance administrative transparency, security, and public welfare.','#10b981','2026-10-15 05:51:44');
/*!40000 ALTER TABLE `brgy_info` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `file`
--

DROP TABLE IF EXISTS `file`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `file` (
  `file_id` int NOT NULL AUTO_INCREMENT,
  `file_name` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `file_type` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `date_upload` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`file_id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `file`
--

LOCK TABLES `file` WRITE;
/*!40000 ALTER TABLE `file` DISABLE KEYS */;
INSERT INTO `file` VALUES (2,'BarangayIcon.pdf','pdf','2026-03-11 09:19:09');
/*!40000 ALTER TABLE `file` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `footer`
--

DROP TABLE IF EXISTS `footer`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `footer` (
  `footer_id` int NOT NULL AUTO_INCREMENT,
  `info_id` int NOT NULL,
  `email` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `tp_number` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `phone_number` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `facebook_link` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `instagram_link` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `x_link` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `address` text COLLATE utf8mb4_general_ci,
  PRIMARY KEY (`footer_id`),
  KEY `fk_footer_brgy_info` (`info_id`),
  CONSTRAINT `fk_footer_brgy_info` FOREIGN KEY (`info_id`) REFERENCES `brgy_info` (`info_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `footer`
--

LOCK TABLES `footer` WRITE;
/*!40000 ALTER TABLE `footer` DISABLE KEYS */;
/*!40000 ALTER TABLE `footer` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `household`
--

DROP TABLE IF EXISTS `household`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `household` (
  `household_id` int NOT NULL AUTO_INCREMENT,
  `house_number` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `street_number` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `barangay` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `household_members` int DEFAULT NULL,
  `head_family` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  PRIMARY KEY (`household_id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `household`
--

LOCK TABLES `household` WRITE;
/*!40000 ALTER TABLE `household` DISABLE KEYS */;
INSERT INTO `household` VALUES (1,'67','890','Barangay 415 Zone 42',5,'John Doe'),(2,'68','890','Barangay 415 Zone 42',4,'Jane Doe'),(3,'69','890','Barangay 415 Zone 42',3,'Joy Doe'),(4,'70','890','Barangay 415 Zone 42',5,'Josie Doe'),(5,'71','891','Barangay 415 Zone 42',2,'James Doe'),(6,'72','891','Barangay 415 Zone 42',4,'Julia Doe'),(7,'73','892','Barangay 415 Zone 42',3,'Jackson Doe'),(8,'74','892','Barangay 415 Zone 42',6,'Jessica Doe'),(9,'75','893','Barangay 415 Zone 42',2,'Jonathan Doe'),(10,'76','893','Barangay 415 Zone 42',4,'Jasmine Doe');
/*!40000 ALTER TABLE `household` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `message`
--

DROP TABLE IF EXISTS `message`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `message` (
  `message_id` int NOT NULL AUTO_INCREMENT,
  `user_id` int DEFAULT NULL,
  `message` varchar(200) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `attachment` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `message_type` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `message_urgency` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `date_posted` datetime DEFAULT CURRENT_TIMESTAMP,
  `status` enum('pending','solved','','') COLLATE utf8mb4_general_ci DEFAULT 'pending',
  PRIMARY KEY (`message_id`),
  KEY `user_id` (`user_id`),
  CONSTRAINT `message_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `user_account` (`user_id`)
) ENGINE=InnoDB AUTO_INCREMENT=118 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `message`
--

LOCK TABLES `message` WRITE;
/*!40000 ALTER TABLE `message` DISABLE KEYS */;
INSERT INTO `message` VALUES (1,1,'Danger!! A house is on fire',NULL,'complaint','High','2026-04-16 22:44:02','solved'),(2,1,'Help me!! there\'s a thief in the church',NULL,'complaint','High','2026-04-16 23:14:25','solved'),(3,1,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'complaint','High','2026-04-22 00:09:32','solved'),(6,1,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-22 18:18:48','solved'),(7,1,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'complaint','High','2026-04-22 18:34:43','solved'),(8,1,'Help me!! there\'s a thief in the church',NULL,'complaint','High','2026-04-22 18:46:07','solved'),(9,1,'Help me!! there\'s a thief in the church',NULL,'concerns','High','2026-04-22 18:46:52','solved'),(10,1,'Help me!! there\'s a thief in the church',NULL,'concerns','High','2026-04-22 18:49:31','solved'),(11,1,'Help me!! there\'s a thief in the church',NULL,'concerns','High','2026-04-22 18:54:38','solved'),(12,1,'Help me!! there\'s a thief in the church',NULL,'concerns','High','2026-04-22 18:55:52','solved'),(13,1,'Help me!! there\'s a thief in the church',NULL,'concerns','High','2026-04-22 19:03:57','solved'),(14,1,'Help me!! there\'s a thief in the church',NULL,'concerns','High','2026-04-22 19:23:07','solved'),(15,2,'may utang ang kapitbahay ko po',NULL,'concerns','Medium','2026-04-24 00:03:34','solved'),(17,2,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-25 22:05:19','solved'),(18,2,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-25 22:07:19','solved'),(19,2,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-25 22:14:58','solved'),(20,2,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-25 22:16:31','solved'),(21,2,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-25 22:22:38','solved'),(24,2,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-25 22:54:01','solved'),(25,2,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-25 22:54:52','solved'),(26,2,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-28 23:33:06','solved'),(28,2,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'complaint','High','2026-04-28 23:39:38','solved'),(29,2,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-28 23:41:14','solved'),(30,3,'May nahuli po akong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-04-28 23:41:55','solved'),(47,2,'May nahuli po akong gwapong magnanakaw sa kanto patawag po ng pulis',NULL,'complaint','High','2026-06-14 20:25:35','solved'),(48,2,'May nahuli po akong gwapong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-06-14 20:26:03','solved'),(50,2,'may utang ang kapitbahay ko po',NULL,'complaint','Medium','2026-06-23 23:36:28','solved'),(52,1,'May nahuli po akong gwapong magnanakaw sa kanto patawag po ng pulis',NULL,'complaint','High','2026-06-30 00:09:40','solved'),(54,1,'May nahuli po akong gwapong magnanakaw sa kanto patawag po ng pulis',NULL,'concerns','High','2026-06-30 00:12:52','solved'),(70,5,'May nahuli po akong gwapong magnanakaw sa kanto patawag po ng pulis',NULL,'complaint','High','2026-07-11 23:34:51','solved'),(98,6,'Saklolo may namatay po sa simbahan',NULL,'concerns','Low','2026-07-20 10:42:47','pending'),(99,6,'Saklolo may namatay po sa simbahan',NULL,'concerns','High','2026-07-20 11:02:12','pending'),(100,6,'may namatay po na lasingero sa may kalsada',NULL,'concerns','High','2026-07-20 11:05:07','pending'),(101,6,'may utang po si Joseph na hindi pa binabayaran',NULL,'complaint','Low','2026-07-20 11:14:34','pending'),(102,2,'may utang po si Joseph na hindi pa binabayaran',NULL,'complaint','Low','2026-07-29 14:00:12','pending'),(105,1,'Tulong masakit tiyan ko po \n',NULL,'concerns','Low','2026-09-07 11:04:11','pending'),(106,1,'Tulong masakit tiyan ko po \n',NULL,'concerns','Low','2026-09-07 11:04:19','solved'),(107,1,'may namatay po na lasingero sa may kalsada',NULL,'concerns','High','2026-10-23 16:49:41','pending'),(108,6,'may namatay po na lasingero sa may kalsada',NULL,'concerns','High','2026-10-23 16:50:52','pending'),(109,7,'may namatay po na lasingero sa may kalsada',NULL,'concerns','High','2026-10-23 17:15:03','pending'),(110,7,'may namatay po na lasingero sa may kalsada',NULL,'complaint','High','2026-10-23 20:20:34','pending'),(111,1,'Madami pong basura sa kalsada po\n',NULL,'complaint','Low','2026-11-05 23:08:14','solved'),(112,1,'Si Destro may utang na hindi pa binabayaran sakin',NULL,'complaint','Low','2026-11-06 00:39:02','pending'),(113,1,'may namatay po na lasingero sa may kalsada',NULL,'concerns','High','2026-11-21 08:28:46','pending'),(114,1,'may namatay po na lasingero sa may kalsada',NULL,'concerns','High','2026-11-21 08:42:06','pending'),(115,1,'may namatay po na lasingero sa may kalsada',NULL,'complaint','High','2026-11-21 10:39:05','pending'),(116,1,'may namatay po na lasingero sa may kalsada',NULL,'complaint','High','2026-11-21 13:52:45','pending'),(117,1,'may namatay po na lasingero sa may kalsada',NULL,'complaint','High','2026-11-21 14:07:18','pending');
/*!40000 ALTER TABLE `message` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `official`
--

DROP TABLE IF EXISTS `official`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `official` (
  `official_id` int NOT NULL AUTO_INCREMENT,
  `official_account_id` int DEFAULT NULL,
  `first_name` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `middle_name` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `last_name` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `position` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `dob` date DEFAULT NULL,
  `address` text COLLATE utf8mb4_general_ci,
  `image` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `phone_number` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `email` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `date_created` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`official_id`),
  KEY `official_account_id` (`official_account_id`),
  CONSTRAINT `official_ibfk_1` FOREIGN KEY (`official_account_id`) REFERENCES `official_account` (`official_account_id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `official`
--

LOCK TABLES `official` WRITE;
/*!40000 ALTER TABLE `official` DISABLE KEYS */;
INSERT INTO `official` VALUES (1,2,'Emmanuel','M','Leonor','Barangay Captain','1969-02-05','Somewhere, Manila, Philippines','CHAIRMAN_EMMANUEL_M__LEONOR_1.jpg','0000000000','johnDoe@gmail.com','2026-02-24 18:30:00'),(2,1,'Joanna Marie','J','Sangco','Secretary','2026-05-17','Somewhere, Manila, Philippines','SEC__JOANNA_MARIE_J__SANGCO_1.jpg','0000000000','johnDoe@gmail.com','2026-02-24 18:30:00'),(3,3,'Erwin','S','Pata','Kagawad','2026-05-17','Somewhere,Manila,Philippines','1__KAG__ERWIN_S__PATA_1.jpg','00000000000','jakeDoe@gmail.com','2026-02-24 18:30:00'),(4,13,'Niño Ferdinand','L','Zamora','Kagawad','2026-05-17','Somewhere,Manila,Philippines','2__KAG__NI__O_FERDINAND_L__ZAMORA_1.jpg','00000000000','jakeDoe@gmail.com','2026-02-24 18:30:00'),(5,9,'Ceasar','Jay','Bautista','Kagawad','2026-05-17','Somewhere,Manila,Philippines','3__KAG__CEASAR_J__BAUTISTA_1.jpg','00000000000','jakeDoe@gmail.com','2026-02-24 18:30:00'),(6,10,'Antonio','C','Estrada','Kagawad','2026-05-17','Somewhere,Manila,Philippines','4__KAG__ANTONIO_C__ESTRADA_1.jpg','00000000000','jakeDoe@gmail.com','2026-02-24 18:30:00'),(7,11,'Joseph','M','Ferer','Kagawad','2026-05-17','Somewhere,Manila,Philippines','5__JOSEPH_M__FERRER_1.jpg','00000000000','jakeDoe@gmail.com','2026-02-24 18:30:00'),(8,12,'Bernard John','R','Leonor','Kagawad','2026-05-17','Somewhere,Manila,Philippines','6__KAG__BERNARD_JOHN_R__LEONOR_1.jpg','00000000000','jakeDoe@gmail.com','2026-02-24 18:30:00'),(9,8,'Leah','A','Tiu','Kagawad','2026-05-17','Somewhere,Manila,Philippines','7__KAG__LEAH_A_TIU_1.jpg','00000000000','jakeDoe@gmail.com','2026-02-24 18:30:00'),(10,14,'Roger','P','Villanueva','Treasurer','2026-05-17','Somewhere, Manila, Philippines','TREAS__ROGER_P__VILLANUEVA.jpg','0000000000','johnDoe@gmail.com','2026-02-24 18:30:00');
/*!40000 ALTER TABLE `official` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `official_account`
--

DROP TABLE IF EXISTS `official_account`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `official_account` (
  `official_account_id` int NOT NULL AUTO_INCREMENT,
  `username` varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  `password` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `account_type` enum('Admin','Staff') COLLATE utf8mb4_general_ci NOT NULL,
  `can_add` tinyint(1) DEFAULT '0',
  `can_edit` tinyint(1) DEFAULT '0',
  `can_delete` tinyint(1) DEFAULT '0',
  `password_changed` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`official_account_id`),
  UNIQUE KEY `username` (`username`)
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `official_account`
--

LOCK TABLES `official_account` WRITE;
/*!40000 ALTER TABLE `official_account` DISABLE KEYS */;
INSERT INTO `official_account` VALUES (1,'B415Z42001','$2b$10$mgG15VdIOS0t56RxsFR.8eLd1ihcDgN5Jbb0srkUE6ybuJCCvFI7C','Admin',1,1,1,0),(2,'B415Z42002','$2b$10$pBw2plFwHEb8kVy341e5GeCHjUTFYysTX44ZCBkbrWEWyRIg5DEEK','Admin',1,1,1,1),(3,'B415Z42003','$2b$10$hu4vPw5ai8jmnkMytjb4XukyproyyDSAaq9X94nXrEeSHqrNufn4a','Staff',1,1,0,0),(8,'B415Z42004','$2b$10$pVJrKQjQvlgbRtpKSTZcEO.6knsSm7bA8St6iQ9Fygy3pkyapbHCC','Staff',0,0,0,0),(9,'B415Z42005','$2b$10$6.WWL5ZoDB7NyVUocPhCIu8MZaMfT7lrCVpwQWdhwuh8YjLVFVrna','Staff',1,1,0,0),(10,'B415Z42006','$2b$10$BWARjmv33w1mlLWmNuf1d.T3EgZpTJKq5FAi8AcPVfIaieggItY06','Staff',1,0,1,0),(11,'B415Z42007','$2b$10$MWpiFye7hxR7S5MsLZPkK.onSz1IsYQj4vWVELllXYF.JYaIxzDxS','Staff',0,1,1,0),(12,'B415Z42008','$2b$10$HUjn3vDEmp5I7uyAH8UudeRkZFp/M/8cdUyF6faojl5d5uBy7rrxy','Staff',1,1,1,0),(13,'B415Z42009','$2b$10$zURRuoVnwGHk6sDqatrFDu9YfnUC5zI2E6m3ZNeVs8YlNurugVP/m','Staff',0,0,0,0),(14,'B415Z42010','$2b$10$HWTelfAIw3PAZgqY5WJFmOwZR8MMQqZcMrJvEQiZjatkGyslyxRTu','Staff',1,1,0,0);
/*!40000 ALTER TABLE `official_account` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `port`
--

DROP TABLE IF EXISTS `port`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `port` (
  `port_id` int NOT NULL AUTO_INCREMENT,
  `port_number` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  PRIMARY KEY (`port_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `port`
--

LOCK TABLES `port` WRITE;
/*!40000 ALTER TABLE `port` DISABLE KEYS */;
INSERT INTO `port` VALUES (1,'192.168.1.16');
/*!40000 ALTER TABLE `port` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `report`
--

DROP TABLE IF EXISTS `report`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `report` (
  `report_id` int NOT NULL AUTO_INCREMENT,
  `official_id` int NOT NULL,
  `message_id` int DEFAULT NULL,
  `report` text COLLATE utf8mb4_general_ci NOT NULL,
  `attachment` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `date_created` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`report_id`),
  KEY `fk_report_official` (`official_id`),
  KEY `fk_report_message` (`message_id`),
  CONSTRAINT `fk_report_message` FOREIGN KEY (`message_id`) REFERENCES `message` (`message_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_report_official` FOREIGN KEY (`official_id`) REFERENCES `official` (`official_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `report`
--

LOCK TABLES `report` WRITE;
/*!40000 ALTER TABLE `report` DISABLE KEYS */;
INSERT INTO `report` VALUES (1,2,105,'Pinainom na po ng loperamide',NULL,'2026-09-08 15:01:43'),(2,2,112,'Binayaran na ni Destro yung utang nya',NULL,'2026-11-05 16:40:13');
/*!40000 ALTER TABLE `report` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `resident`
--

DROP TABLE IF EXISTS `resident`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `resident` (
  `resident_id` int NOT NULL AUTO_INCREMENT,
  `user_id` int DEFAULT NULL,
  `household_id` int DEFAULT NULL,
  `first_name` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `middle_name` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `last_name` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `gender` enum('Male','Female','Other') COLLATE utf8mb4_general_ci NOT NULL,
  `dob` date DEFAULT NULL,
  `address` text COLLATE utf8mb4_general_ci,
  `phone_number` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `email` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `image` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  PRIMARY KEY (`resident_id`),
  KEY `user_id` (`user_id`),
  KEY `household_id` (`household_id`),
  CONSTRAINT `resident_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `user_account` (`user_id`),
  CONSTRAINT `resident_ibfk_2` FOREIGN KEY (`household_id`) REFERENCES `household` (`household_id`)
) ENGINE=InnoDB AUTO_INCREMENT=36 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `resident`
--

LOCK TABLES `resident` WRITE;
/*!40000 ALTER TABLE `resident` DISABLE KEYS */;
INSERT INTO `resident` VALUES (1,1,1,'John','The','Doe','Male','1990-12-03','Somewhere, Manila, Philippines','0000000000','johnDoe@gmail.com',NULL),(2,2,1,'Jane','The','Doe','Female','2026-03-24','Somewhere, Manila, Philippines','0000000000','janeDoe@gmail.com',NULL),(3,4,1,'Joshua','The','Doe','Male','1999-05-31','Somewhere, Manila. Philippines','000000000','joshuaDoe@gmail.com',NULL),(4,5,1,'Josie','The','Doe','Female','2026-07-21','Somewhere, Manila. Philippines','0000000000','josieDoe@gmail.com',NULL),(5,NULL,NULL,'James','The','Doe','Male','1988-04-12','Somewhere, Manila, Philippines','0000000000','jamesDoe@gmail.com',NULL),(6,NULL,NULL,'Julia','The','Doe','Female','1992-11-23','Somewhere, Manila, Philippines','0000000000','juliaDoe@gmail.com',NULL),(7,NULL,NULL,'Jackson','The','Doe','Male','1995-07-08','Somewhere, Manila, Philippines','0000000000','jacksonDoe@gmail.com',NULL),(8,NULL,NULL,'Jessica','The','Doe','Female','2001-02-14','Somewhere, Manila, Philippines','0000000000','jessicaDoe@gmail.com',NULL),(9,NULL,NULL,'Jonathan','The','Doe','Other','2003-09-29','Somewhere, Manila, Philippines','0000000000','jonathanDoe@gmail.com',NULL),(10,NULL,NULL,'Jasmine','The','Doe','Female','2006-05-17','Somewhere, Manila, Philippines','0000000000','jasmineDoe@gmail.com',NULL),(11,NULL,NULL,'Joseph','The','Doe','Male','2010-12-05','Somewhere, Manila, Philippines','0000000000','josephDoe@gmail.com',NULL),(12,NULL,NULL,'Joy','The','Doe','Female','2014-08-19','Somewhere, Manila, Philippines','0000000000','joyDoe@gmail.com',NULL),(13,NULL,NULL,'Jacob','The','Doe','Male','2017-03-11','Somewhere, Manila, Philippines','0000000000','jacobDoe@gmail.com',NULL),(14,NULL,NULL,'Jenna','The','Doe','Female','2020-10-29','Somewhere, Manila, Philippines','0000000000','jennaDoe@gmail.com',NULL),(15,NULL,NULL,'Jonah','The','Doe','Male','2023-01-15','Somewhere, Manila, Philippines','0000000000','jonahDoe@gmail.com',NULL),(16,NULL,NULL,'Jasper','The','Doe','Male','0000-00-00','Somewhere, Manila, Philippines','9170001111','jasperDoe@gmail.com',NULL),(17,NULL,NULL,'Jada','The','Doe','Female','0000-00-00','Somewhere, Manila, Philippines','9170002222','jadaDoe@gmail.com',NULL),(18,NULL,NULL,'Julian','The','Doe','Male','0000-00-00','Somewhere, Manila, Philippines','9170003333','julianDoe@gmail.com',NULL),(19,NULL,NULL,'Jocelyn','The','Doe','Female','0000-00-00','Somewhere, Manila, Philippines','9170004444','jocelynDoe@gmail.com',NULL),(20,7,NULL,'Jared','The','Doe','Male','0000-00-00','Somewhere, Manila, Philippines','1000000000','jaredDoe@gmail.com',NULL),(21,NULL,NULL,'Juliet','The','Doe','Female','0000-00-00','Somewhere, Manila, Philippines','9170006666','julietDoe@gmail.com',NULL),(22,NULL,NULL,'Jace','The','Doe','Male','0000-00-00','Somewhere, Manila, Philippines','9170007777','jaceDoe@gmail.com',NULL),(23,NULL,NULL,'Jade','The','Doe','Female','0007-07-05','Somewhere, Manila, Philippines','9170008888','jadeDoe@gmail.com',NULL),(24,NULL,NULL,'Joaquin','The','Doe','Male','0000-00-00','Somewhere, Manila, Philippines','9170009999','joaquinDoe@gmail.com',NULL),(25,NULL,NULL,'Jillian','The','Doe','Female','0000-00-00','Somewhere, Manila, Philippines','9170000000','jillianDoe@gmail.com',NULL);
/*!40000 ALTER TABLE `resident` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_account`
--

DROP TABLE IF EXISTS `user_account`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_account` (
  `user_id` int NOT NULL AUTO_INCREMENT,
  `first_name` varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  `last_name` varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  `email` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `contact` varchar(15) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `password` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `status` enum('pending','verified') COLLATE utf8mb4_general_ci DEFAULT 'pending',
  `resident_id` int DEFAULT NULL,
  `type` enum('resident','visitor','','') COLLATE utf8mb4_general_ci DEFAULT 'resident',
  `date_created` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `email` (`email`),
  KEY `fk_user_resident` (`resident_id`),
  CONSTRAINT `fk_user_resident` FOREIGN KEY (`resident_id`) REFERENCES `resident` (`resident_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_account`
--

LOCK TABLES `user_account` WRITE;
/*!40000 ALTER TABLE `user_account` DISABLE KEYS */;
INSERT INTO `user_account` VALUES (1,'John','Doe','johnDoe@gmail.com','000000000','$2b$10$Gy9KXTIJYe64AxaaNV2S6.uF/9tWviiJ.tm5mncUweTjHu/e7RCzq','verified',1,'resident','2026-04-16 07:42:00'),(2,'Jane','Doe','janeDoe@gmail.com','000000000','$2b$10$JXBqIHUvrhyHlI83fgqiEeximD3PJ8gui1gvPc8m8RntLIEf4jRTS','verified',2,'resident','2026-04-23 14:01:43'),(3,'Jake','Doe','jakeDoe@gmail.com','000000000','$2b$10$LPsgIa7lC15otyFfqBYU1uLIqqCLWWmJY2qlE2q1.Jx47qiMWVoZe','pending',NULL,'visitor','2026-04-23 15:43:01'),(4,'Joshua','Doe','joshuaDoe@gmail.com','000000000','$2b$10$azKus8Unvl1xjGqg68nF2OjOYWYFfSLmLy8SXXuVazF2gj6YjI92O','pending',3,'resident','2026-07-04 10:20:16'),(5,'Josie','Doe','josieDoe@gmail.com','000000000','$2b$10$VItDz/kOPCR0M7zNmhQXwuI3BCWO8ky20e/VUP9f/JFcVeCYE7fLW','verified',4,'resident','2026-07-04 10:24:02'),(6,'Jacob','Doe','jacobDoe@gmail.com','000000000','$2b$10$5cVguDho2lgIWmYJodq70.JwRYPNifI42BI4vuSFfuKJ54keUlliC','verified',NULL,'resident','2026-07-14 05:45:28'),(7,'Jared','Doe','jaredDoe@gmail.com','1000000000','$2b$10$8ZiASvtVctBJq1n6RXSLaejfhrDb3FKVjvNNvZzh847qyE0c5J11G','verified',20,'resident','2026-10-23 09:13:29');
/*!40000 ALTER TABLE `user_account` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'railway'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-06 16:44:56

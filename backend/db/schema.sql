-- This module's own tables. No migrations, ever - this file is the single
-- source of truth for this module's schema, edited directly (same rule as
-- mff-core's own App_backend/install/schema.sql). Every table MUST be
-- prefixed with module.manifest.json's tablePrefix ("bookings_").
--
-- Imported by mff-core into this module's own database (mff_module_bookings) at
-- Install/Update time. People and equipment live in core's database, so there
-- are no foreign keys to them.

-- A booking of one piece of equipment. Times are UTC. The two names are kept for
-- history: an account or a piece of equipment may later be deleted. A cancelled
-- booking keeps its row. kind 'unavailable' is a period when staff made the
-- equipment unavailable (reason: Maintenance, Training, ...); user_id is then
-- the member of staff who made it.
CREATE TABLE IF NOT EXISTS bookings_bookings (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  equipment_key VARCHAR(64) NOT NULL,
  equipment_name VARCHAR(255) NOT NULL,
  kind VARCHAR(16) NOT NULL DEFAULT 'booking',
  reason VARCHAR(32) NULL,
  user_id BIGINT NOT NULL,
  user_name VARCHAR(255) NOT NULL,
  created_by BIGINT NOT NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NOT NULL,
  note VARCHAR(500) NULL,
  project_id BIGINT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  cancelled_at DATETIME NULL,
  cancelled_by BIGINT NULL,
  KEY idx_equipment_time (equipment_key, starts_at),
  KEY idx_user_time (user_id, starts_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One row per piece of equipment ever booked, locked while a booking is written
-- so that two bookings can never overlap.
CREATE TABLE IF NOT EXISTS bookings_equipment_locks (
  equipment_key VARCHAR(64) NOT NULL PRIMARY KEY
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

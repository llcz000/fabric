CREATE TABLE IF NOT EXISTS miniapp_themes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(80) NOT NULL,
  cover_asset_id CHAR(36) NOT NULL,
  sort_order INT UNSIGNED NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  KEY miniapp_theme_order (is_active, sort_order, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_exhibits (
  card_id BIGINT UNSIGNED PRIMARY KEY,
  theme_id BIGINT UNSIGNED NOT NULL,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  featured_order INT UNSIGNED NOT NULL DEFAULT 0,
  CONSTRAINT miniapp_exhibit_card FOREIGN KEY (card_id) REFERENCES sample_cards(id),
  CONSTRAINT miniapp_exhibit_theme FOREIGN KEY (theme_id) REFERENCES miniapp_themes(id),
  KEY miniapp_exhibit_theme_order (theme_id, card_id),
  KEY miniapp_featured_order (featured, featured_order, card_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_settings (
  id TINYINT UNSIGNED PRIMARY KEY,
  featured_limit SMALLINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_featured_colors (
  card_id BIGINT UNSIGNED PRIMARY KEY,
  product_id BIGINT UNSIGNED NOT NULL,
  CONSTRAINT miniapp_featured_color_card FOREIGN KEY (card_id) REFERENCES miniapp_exhibits(card_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_theme_text (
  theme_id BIGINT UNSIGNED PRIMARY KEY,
  description VARCHAR(160) NOT NULL,
  managed_cover_id VARCHAR(36) NOT NULL,
  CONSTRAINT miniapp_theme_text_theme FOREIGN KEY (theme_id) REFERENCES miniapp_themes(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_spotlights (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  config JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_spotlight_selection (
  id TINYINT UNSIGNED PRIMARY KEY,
  spotlight_id BIGINT UNSIGNED NULL,
  CONSTRAINT miniapp_spotlight_chosen FOREIGN KEY (spotlight_id) REFERENCES miniapp_spotlights(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_accounts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  openid_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  profile JSON NULL,
  customer_id BIGINT UNSIGNED NULL,
  contact_id VARCHAR(64) NULL,
  confirmed_key CHAR(64) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_orders (
  session_id BIGINT UNSIGNED PRIMARY KEY,
  account_id BIGINT UNSIGNED NOT NULL,
  request_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  submission_hash CHAR(64) NOT NULL,
  contact JSON NOT NULL,
  selection JSON NOT NULL,
  needs_match BOOLEAN NOT NULL DEFAULT TRUE,
  started_at DATETIME NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  CONSTRAINT miniapp_order_session FOREIGN KEY (session_id) REFERENCES customer_sample_sessions(id),
  CONSTRAINT miniapp_order_account FOREIGN KEY (account_id) REFERENCES miniapp_accounts(id),
  UNIQUE KEY miniapp_order_request (account_id, request_id),
  KEY miniapp_order_todo (started_at, session_id),
  KEY miniapp_order_history (account_id, session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_company_contact (
  id TINYINT UNSIGNED PRIMARY KEY,
  contact_name VARCHAR(50) NOT NULL DEFAULT '',
  mobile VARCHAR(24) NOT NULL DEFAULT '',
  wechat VARCHAR(80) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_company_intro (
  id TINYINT UNSIGNED PRIMARY KEY,
  introduction VARCHAR(600) NOT NULL DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

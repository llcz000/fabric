CREATE TABLE IF NOT EXISTS miniapp_pattern_themes (
  master_id BIGINT UNSIGNED PRIMARY KEY,
  theme_id BIGINT UNSIGNED NOT NULL,
  CONSTRAINT miniapp_pattern_theme_master FOREIGN KEY (master_id) REFERENCES pattern_masters(id) ON DELETE CASCADE,
  CONSTRAINT miniapp_pattern_theme_theme FOREIGN KEY (theme_id) REFERENCES miniapp_themes(id),
  KEY miniapp_pattern_theme_order (theme_id, master_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS miniapp_featured_products (
  product_id BIGINT UNSIGNED PRIMARY KEY,
  featured_order INT UNSIGNED NOT NULL,
  CONSTRAINT miniapp_featured_product FOREIGN KEY (product_id) REFERENCES v2_products(id) ON DELETE CASCADE,
  KEY miniapp_featured_product_order (featured_order, product_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

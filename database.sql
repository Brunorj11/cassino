-- ============================================================================
-- AurumPlay — Banco de Dados MySQL (Compatível com phpMyAdmin / MySQL 8.0+ / MariaDB)
-- Modo 100% Demonstrativo (Créditos Virtuais sem valor monetário)
-- ============================================================================

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
SET time_zone = "+00:00";

-- Nota para hospedagem cPanel: crie o banco pelo painel do cPanel,
-- selecione-o no phpMyAdmin e importe este arquivo diretamente.
-- (Se estiver rodando localmente sem banco pré-criado, descomente as 2 linhas abaixo)
-- CREATE DATABASE IF NOT EXISTS `aurumplay_demo` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
-- USE `aurumplay_demo`;

-- ----------------------------------------------------------------------------
-- 1. users (Autenticação e papel RBAC)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `uid` VARCHAR(64) NOT NULL,
  `email` VARCHAR(160) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('player', 'affiliate', 'agent', 'admin') NOT NULL DEFAULT 'player',
  `status` ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  `referral_code` VARCHAR(24) NOT NULL,
  `referred_by_code` VARCHAR(24) NULL DEFAULT NULL,
  `referred_by_uid` VARCHAR(64) NULL DEFAULT NULL,
  `email_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `verification_token_hash` VARCHAR(64) NULL DEFAULT NULL,
  `reset_token_hash` VARCHAR(64) NULL DEFAULT NULL,
  `reset_token_expires_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_uid` (`uid`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_referral_code` (`referral_code`),
  KEY `idx_users_referred_by_uid` (`referred_by_uid`),
  KEY `idx_users_role_status` (`role`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 2. profiles (Dados de perfil do usuário)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `profiles` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `display_name` VARCHAR(80) NOT NULL,
  `phone` VARCHAR(30) NULL DEFAULT NULL,
  `avatar_url` VARCHAR(255) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_profiles_user_uid` (`user_uid`),
  CONSTRAINT `fk_profiles_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 3. user_sessions (Controle de sessões e tokens Bearer)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user_sessions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `session_id` VARCHAR(64) NOT NULL,
  `user_uid` VARCHAR(64) NOT NULL,
  `token_hash` VARCHAR(64) NOT NULL,
  `device_label` VARCHAR(100) NOT NULL,
  `browser_info` VARCHAR(160) NULL DEFAULT NULL,
  `ip_address` VARCHAR(45) NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `expires_at` DATETIME NOT NULL,
  `last_active_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sessions_session_id` (`session_id`),
  UNIQUE KEY `uq_sessions_token_hash` (`token_hash`),
  KEY `idx_sessions_user_active` (`user_uid`, `is_active`),
  CONSTRAINT `fk_sessions_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 4. agents (Hierarquia de agentes e subagentes)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `agents` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `display_name` VARCHAR(80) NOT NULL,
  `code` VARCHAR(24) NOT NULL,
  `tier` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `parent_agent_uid` VARCHAR(64) NULL DEFAULT NULL,
  `total_referrals` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_subagents` INT UNSIGNED NOT NULL DEFAULT 0,
  `visits_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `conversion_rate` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `virtual_commission_earned` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `status` ENUM('active', 'paused') NOT NULL DEFAULT 'active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_agents_user_uid` (`user_uid`),
  UNIQUE KEY `uq_agents_code` (`code`),
  KEY `idx_agents_parent` (`parent_agent_uid`),
  CONSTRAINT `fk_agents_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 5. affiliates (Registro individual de afiliados)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `affiliates` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `code` VARCHAR(24) NOT NULL,
  `tier` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `total_clicks` INT UNSIGNED NOT NULL DEFAULT 0,
  `total_signups` INT UNSIGNED NOT NULL DEFAULT 0,
  `virtual_earned` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `status` ENUM('active', 'paused') NOT NULL DEFAULT 'active',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_affiliates_user_uid` (`user_uid`),
  UNIQUE KEY `uq_affiliates_code` (`code`),
  CONSTRAINT `fk_affiliates_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 6. referrals (Rastreamento de usuários indicados)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `referrals` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `referrer_uid` VARCHAR(64) NOT NULL,
  `referrer_code` VARCHAR(24) NOT NULL,
  `referred_uid` VARCHAR(64) NOT NULL,
  `referred_name` VARCHAR(80) NOT NULL,
  `level` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `status` ENUM('registered', 'active') NOT NULL DEFAULT 'active',
  `virtual_bonus_awarded` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_referrals_referred` (`referred_uid`),
  KEY `idx_referrals_referrer` (`referrer_uid`, `created_at`),
  CONSTRAINT `fk_referrals_referrer` FOREIGN KEY (`referrer_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE,
  CONSTRAINT `fk_referrals_referred` FOREIGN KEY (`referred_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 7. referral_clicks (Estatísticas de visitas via ?ref= / ?pid=)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `referral_clicks` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(24) NOT NULL,
  `referrer_uid` VARCHAR(64) NULL DEFAULT NULL,
  `source_page` VARCHAR(64) NOT NULL DEFAULT 'lobby',
  `ip_hash` VARCHAR(64) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_clicks_code` (`code`, `created_at`),
  KEY `idx_clicks_referrer` (`referrer_uid`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 8. game_categories (Categorias do catálogo demonstrativo)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `game_categories` (
  `id` VARCHAR(40) NOT NULL,
  `slug` VARCHAR(40) NOT NULL,
  `name` VARCHAR(60) NOT NULL,
  `icon_name` VARCHAR(40) NOT NULL DEFAULT 'Sparkles',
  `sort_order` INT NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_categories_slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 9. games (Catálogo de jogos demonstrativos)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `games` (
  `id` VARCHAR(80) NOT NULL,
  `slug` VARCHAR(80) NOT NULL,
  `title` VARCHAR(80) NOT NULL,
  `subtitle` VARCHAR(140) NULL DEFAULT NULL,
  `category_slug` VARCHAR(40) NOT NULL,
  `engine_type` ENUM('slots', 'cards', 'roulette', 'mines', 'crash', 'dice') NOT NULL,
  `thumbnail_url` VARCHAR(300) NULL DEFAULT NULL,
  `accent_theme` ENUM('gold', 'blue', 'crimson', 'emerald') NOT NULL DEFAULT 'gold',
  `is_popular` TINYINT(1) NOT NULL DEFAULT 0,
  `is_new` TINYINT(1) NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `min_demo_bet` DECIMAL(12,2) NOT NULL DEFAULT 50.00,
  `max_demo_bet` DECIMAL(12,2) NOT NULL DEFAULT 5000.00,
  `rtp_demo` DECIMAL(5,2) NOT NULL DEFAULT 96.50,
  `provider_id` VARCHAR(40) NULL DEFAULT NULL,
  `external_game_code` VARCHAR(80) NULL DEFAULT NULL,
  `launch_mode` ENUM('local_demo', 'provider_iframe') NOT NULL DEFAULT 'local_demo',
  `sort_order` INT NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_games_slug` (`slug`),
  KEY `idx_games_category_active` (`category_slug`, `is_active`, `sort_order`),
  KEY `idx_games_provider` (`provider_id`, `external_game_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 10. game_sessions (Histórico de partidas demonstrativas)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `game_sessions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `game_id` VARCHAR(80) NOT NULL,
  `game_title` VARCHAR(80) NOT NULL,
  `category_slug` VARCHAR(40) NOT NULL,
  `bet_amount` DECIMAL(14,2) NOT NULL,
  `win_amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `multiplier` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `outcome` ENUM('win', 'loss', 'push') NOT NULL,
  `summary` VARCHAR(160) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_gs_user_created` (`user_uid`, `created_at`),
  CONSTRAINT `fk_gs_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 11. virtual_wallets (Carteiras de créditos virtuais sem valor monetário)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `virtual_wallets` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `balance` DECIMAL(16,2) NOT NULL DEFAULT 10000.00,
  `total_earned` DECIMAL(16,2) NOT NULL DEFAULT 10000.00,
  `total_wagered` DECIMAL(16,2) NOT NULL DEFAULT 0.00,
  `rollover_target` DECIMAL(16,2) NOT NULL DEFAULT 0.00,
  `rollover_progress` DECIMAL(16,2) NOT NULL DEFAULT 0.00,
  `last_daily_claim_at` DATE NULL DEFAULT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_wallets_user_uid` (`user_uid`),
  CONSTRAINT `fk_wallets_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 12. virtual_transactions (Extrato imutável de créditos virtuais)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `virtual_transactions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `type` ENUM('welcome_bonus', 'daily_reload', 'game_bet', 'game_win', 'referral_bonus', 'admin_adjust', 'pix_credit', 'deposit_bonus', 'cpa_commission', 'promo_bonus') NOT NULL,
  `amount` DECIMAL(14,2) NOT NULL,
  `balance_after` DECIMAL(16,2) NOT NULL,
  `description` VARCHAR(200) NOT NULL,
  `game_id` VARCHAR(80) NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_vt_user_created` (`user_uid`, `created_at`),
  CONSTRAINT `fk_vt_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 13. notifications (Comunicados e avisos da plataforma)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `notifications` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(100) NOT NULL,
  `message` VARCHAR(400) NOT NULL,
  `target_uid` VARCHAR(128) NOT NULL DEFAULT 'ALL',
  `category` ENUM('promo', 'system', 'agency') NOT NULL DEFAULT 'promo',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notif_target_active` (`target_uid`, `is_active`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 14. banners (Banners do carrossel principal)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `banners` (
  `id` VARCHAR(80) NOT NULL,
  `title` VARCHAR(100) NOT NULL,
  `subtitle` VARCHAR(200) NOT NULL,
  `cta_label` VARCHAR(40) NOT NULL,
  `target_view` ENUM('lobby', 'games', 'agency', 'wallet', 'ranking', 'promo') NOT NULL DEFAULT 'games',
  `image_url` VARCHAR(300) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 15. admin_users (Administradores autorizados)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `admin_users` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `email` VARCHAR(160) NOT NULL,
  `admin_role` ENUM('super_admin', 'admin', 'moderator') NOT NULL DEFAULT 'admin',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admin_uid` (`user_uid`),
  UNIQUE KEY `uq_admin_email` (`email`),
  CONSTRAINT `fk_admin_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 16. permissions (Matriz de permissões por função)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `permissions` (
  `role_id` ENUM('player', 'affiliate', 'agent', 'admin') NOT NULL,
  `label` VARCHAR(60) NOT NULL,
  `can_manage_users` TINYINT(1) NOT NULL DEFAULT 0,
  `can_manage_agents` TINYINT(1) NOT NULL DEFAULT 0,
  `can_manage_games` TINYINT(1) NOT NULL DEFAULT 0,
  `can_manage_banners` TINYINT(1) NOT NULL DEFAULT 0,
  `can_view_audit_logs` TINYINT(1) NOT NULL DEFAULT 0,
  `can_edit_settings` TINYINT(1) NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`role_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 17. audit_logs (Logs administrativos imutáveis)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `actor_uid` VARCHAR(64) NOT NULL,
  `actor_email` VARCHAR(160) NOT NULL,
  `action` VARCHAR(80) NOT NULL,
  `target_type` VARCHAR(60) NOT NULL,
  `target_id` VARCHAR(128) NOT NULL,
  `details` VARCHAR(300) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_created` (`created_at`),
  KEY `idx_audit_actor` (`actor_uid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 18. platform_settings (Configurações globais da plataforma)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `platform_settings` (
  `setting_key` VARCHAR(40) NOT NULL,
  `platform_name` VARCHAR(60) NOT NULL DEFAULT 'AurumPlay',
  `welcome_bonus_credits` DECIMAL(12,2) NOT NULL DEFAULT 10000.00,
  `daily_reload_credits` DECIMAL(12,2) NOT NULL DEFAULT 5000.00,
  `maintenance_mode` TINYINT(1) NOT NULL DEFAULT 0,
  `demo_mode_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `global_rtp_percent` DECIMAL(5,2) NOT NULL DEFAULT 96.50,
  `rollover_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `rollover_multiplier` DECIMAL(5,2) NOT NULL DEFAULT 2.00,
  `deposit_bonus_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `first_deposit_bonus_percent` DECIMAL(5,2) NOT NULL DEFAULT 100.00,
  `reload_deposit_bonus_percent` DECIMAL(5,2) NOT NULL DEFAULT 25.00,
  `deposit_bonus_max_credits` DECIMAL(14,2) NOT NULL DEFAULT 50000.00,
  `cpa_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `cpa_min_deposit` DECIMAL(12,2) NOT NULL DEFAULT 20.00,
  `cpa_n1_amount` DECIMAL(12,2) NOT NULL DEFAULT 20.00,
  `cpa_n2_amount` DECIMAL(12,2) NOT NULL DEFAULT 8.00,
  `cpa_n3_amount` DECIMAL(12,2) NOT NULL DEFAULT 4.00,
  `fb_tracking_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `fb_pixel_id` VARCHAR(64) NULL DEFAULT NULL,
  `fb_capi_token_enc` TEXT NULL DEFAULT NULL,
  `fb_test_event_code` VARCHAR(64) NULL DEFAULT NULL,
  `active_theme` VARCHAR(40) NOT NULL DEFAULT 'aurum-obsidian',
  `support_email` VARCHAR(160) NOT NULL DEFAULT 'suporte@aurumplay.demo',
  `announcement_ticker` VARCHAR(240) NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 19. support_tickets (Chamados de atendimento e suporte)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `support_tickets` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `user_email` VARCHAR(160) NOT NULL,
  `subject` VARCHAR(120) NOT NULL,
  `message` TEXT NOT NULL,
  `status` ENUM('open', 'resolved') NOT NULL DEFAULT 'open',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tickets_user` (`user_uid`, `created_at`),
  CONSTRAINT `fk_tickets_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 20. leaderboard (Ranking público de jogadores sem exposição de PII)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `leaderboard` (
  `user_uid` VARCHAR(64) NOT NULL,
  `display_name` VARCHAR(80) NOT NULL,
  `virtual_score` DECIMAL(16,2) NOT NULL DEFAULT 10000.00,
  `games_played` INT UNSIGNED NOT NULL DEFAULT 0,
  `biggest_multiplier` DECIMAL(8,2) NOT NULL DEFAULT 1.00,
  `tier` ENUM('Bronze', 'Prata', 'Ouro', 'Safira', 'Imperial') NOT NULL DEFAULT 'Bronze',
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_uid`),
  KEY `idx_leaderboard_score` (`virtual_score` DESC),
  CONSTRAINT `fk_leaderboard_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- Dados iniciais do catálogo, banners, permissões e configurações
-- ============================================================================

INSERT IGNORE INTO `platform_settings`
(`setting_key`, `platform_name`, `welcome_bonus_credits`, `daily_reload_credits`, `maintenance_mode`, `support_email`, `announcement_ticker`)
VALUES
('global', 'AurumPlay', 10000.00, 5000.00, 0, 'suporte@aurumplay.demo', 'Modo 100% Demonstrativo ativo · Novos usuários recebem 10.000 CR virtuais sem valor monetário · Programa de Agentes Nível 3 ativo');

INSERT IGNORE INTO `permissions`
(`role_id`, `label`, `can_manage_users`, `can_manage_agents`, `can_manage_games`, `can_manage_banners`, `can_view_audit_logs`, `can_edit_settings`)
VALUES
('player', 'Jogador Demo', 0, 0, 0, 0, 0, 0),
('affiliate', 'Afiliado', 0, 0, 0, 0, 0, 0),
('agent', 'Agente Parceiro', 0, 1, 0, 0, 0, 0),
('admin', 'Administrador Master', 1, 1, 1, 1, 1, 1);

INSERT IGNORE INTO `game_categories` (`id`, `slug`, `name`, `icon_name`, `sort_order`, `is_active`) VALUES
('cat-popular', 'popular', 'Populares', 'Flame', 1, 1),
('cat-slots', 'slots', 'Slots Demo', 'Sparkles', 2, 1),
('cat-cards', 'cards', 'Cartas', 'Spade', 3, 1),
('cat-roulette', 'roulette', 'Roleta', 'Disc', 4, 1),
('cat-strategy', 'strategy', 'Estratégia', 'Grid', 5, 1),
('cat-casual', 'casual', 'Casuais', 'Zap', 6, 1);

INSERT IGNORE INTO `games`
(`id`, `slug`, `title`, `subtitle`, `category_slug`, `engine_type`, `thumbnail_url`, `accent_theme`, `is_popular`, `is_new`, `is_active`, `min_demo_bet`, `max_demo_bet`, `rtp_demo`, `sort_order`)
VALUES
('game-dragao-imperial', 'dragao-imperial', 'Dragão Imperial', 'Slots 3x3 com multiplicadores safira e giros bônus', 'slots', 'slots', '/src/assets/images/game_slots_imperial_1796427674897.jpg', 'gold', 1, 0, 1, 50, 5000, 96.80, 1),
('game-roleta-ouro', 'roleta-europeia-ouro', 'Roleta Europeia Ouro', 'Mesa clássica de 37 casas com fichas virtuais', 'roulette', 'roulette', '/src/assets/images/game_roulette_gold_1796427674992.jpg', 'gold', 1, 1, 1, 50, 10000, 97.30, 2),
('game-blackjack-clube', 'blackjack-21-clube', 'Blackjack 21 Clube', 'Partidas rápidas contra o dealer em mesa VIP', 'cards', 'cards', '/src/assets/images/game_cards_club_1796427675120.jpg', 'blue', 1, 0, 1, 100, 10000, 98.10, 3),
('game-minas-taticas', 'campo-minado-tatico', 'Minas Safira 5x5', 'Escolha diamantes e multiplique seus créditos', 'strategy', 'mines', '/src/assets/images/game_strategy_mines_1796427674945.jpg', 'blue', 1, 1, 1, 50, 5000, 97.00, 4),
('game-crash-estelar', 'crash-estelar', 'Crash Estelar', 'Retire antes da queda com multiplicador progressivo', 'casual', 'crash', NULL, 'blue', 1, 1, 1, 50, 5000, 96.50, 5),
('game-dados-relampago', 'dados-relampago', 'Dados Relâmpago', 'Ajuste sua probabilidade e role em tempo real', 'casual', 'dice', NULL, 'gold', 0, 1, 1, 25, 5000, 98.00, 6),
('game-fenix-real', 'fenix-real-slots', 'Fênix Real 777', 'Símbolos imperiais com bônus triplo de linha', 'slots', 'slots', NULL, 'crimson', 1, 0, 1, 50, 5000, 96.40, 7),
('game-templo-jade', 'templo-de-jade', 'Templo de Jade', 'Edição clássica oriental de rolos sincronizados', 'slots', 'slots', NULL, 'emerald', 0, 0, 1, 50, 3000, 96.20, 8),
('game-bacara-nobre', 'bacara-nobre', 'Bacará Nobre', 'Cartas demonstrativas de alta velocidade', 'cards', 'cards', NULL, 'gold', 0, 0, 1, 100, 8000, 98.40, 9),
('game-torre-multiplicadora', 'torre-multiplicadora', 'Torre Estratégica', 'Escale níveis táticos com risco controlado', 'strategy', 'mines', NULL, 'gold', 0, 1, 1, 50, 4000, 97.10, 10),
('game-roleta-safira', 'roleta-relampago-safira', 'Roleta Safira Turbo', 'Giros instantâneos e leitura rápida de cores', 'roulette', 'roulette', NULL, 'blue', 0, 0, 1, 50, 5000, 97.30, 11),
('game-holdem-treino', 'poker-holdem-treino', 'Club 21 Hold’em', 'Treino de decisão rápida com créditos virtuais', 'cards', 'cards', NULL, 'blue', 0, 1, 1, 100, 5000, 97.60, 12);

INSERT IGNORE INTO `banners` (`id`, `title`, `subtitle`, `cta_label`, `target_view`, `image_url`, `is_active`, `sort_order`) VALUES
('banner-welcome', 'Arena AurumPlay — 10.000 Créditos Virtuais', 'Explore slots demonstrativos, roleta, cartas e estratégia em ambiente 100% gratuito e sem valor monetário.', 'Explorar Catálogo', 'games', '/src/assets/images/hero_imperial_vault_1796427673914.jpg', 1, 1),
('banner-agency', 'Centro de Agentes & Afiliados Nível 3', 'Gere seu link exclusivo (?ref=), acompanhe cliques, conversões e gerencie sua rede de subagentes em tempo real.', 'Abrir Painel de Agente', 'agency', '/src/assets/images/hero_agency_network_1796427674254.jpg', 1, 2);

INSERT IGNORE INTO `notifications` (`id`, `title`, `message`, `target_uid`, `category`, `is_active`) VALUES
(1, 'Programa de Agentes Nível 3 Ativo', 'Compartilhe seu link exclusivo (?ref=CODIGO) e acompanhe cliques, cadastros e subagentes no Painel do Agente.', 'ALL', 'agency', 1),
(2, 'Recarga Diária Gratuita de 5.000 CR', 'Acesse sua Carteira Virtual diariamente para renovar seus créditos demonstrativos sem valor monetário.', 'ALL', 'promo', 1);

-- ----------------------------------------------------------------------------
-- 21. payment_gateways (Configuração e credenciais criptografadas dos Gateways PIX)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `payment_gateways` (
  `id` VARCHAR(40) NOT NULL,
  `name` VARCHAR(60) NOT NULL,
  `provider_type` VARCHAR(30) NOT NULL DEFAULT 'pix',
  `environment` ENUM('sandbox', 'production') NOT NULL DEFAULT 'sandbox',
  `is_active` TINYINT(1) NOT NULL DEFAULT 0,
  `is_default` TINYINT(1) NOT NULL DEFAULT 0,
  `priority_order` INT NOT NULL DEFAULT 1,
  `min_amount` DECIMAL(12,2) NOT NULL DEFAULT 10.00,
  `max_amount` DECIMAL(12,2) NOT NULL DEFAULT 50000.00,
  `fee_percent` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `api_base_url` VARCHAR(255) NOT NULL,
  `client_id_enc` TEXT NULL DEFAULT NULL,
  `client_secret_enc` TEXT NULL DEFAULT NULL,
  `api_key_enc` TEXT NULL DEFAULT NULL,
  `webhook_secret_enc` TEXT NULL DEFAULT NULL,
  `extra_config_json` TEXT NULL DEFAULT NULL,
  `last_tested_at` DATETIME NULL DEFAULT NULL,
  `last_test_status` VARCHAR(120) NULL DEFAULT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_gateways_active` (`is_active`, `is_default`, `priority_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 22. payment_orders (Pedidos PIX e transações processadas pelos gateways)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `payment_orders` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_uid` VARCHAR(64) NOT NULL,
  `user_uid` VARCHAR(64) NOT NULL,
  `gateway_id` VARCHAR(40) NOT NULL,
  `external_tx_id` VARCHAR(128) NULL DEFAULT NULL,
  `order_type` ENUM('cash_in', 'cash_out') NOT NULL DEFAULT 'cash_in',
  `amount` DECIMAL(14,2) NOT NULL,
  `credits_amount` DECIMAL(14,2) NOT NULL,
  `bonus_credits` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `is_first_deposit` TINYINT(1) NOT NULL DEFAULT 0,
  `pix_copy_paste` TEXT NULL DEFAULT NULL,
  `pix_qr_base64` MEDIUMTEXT NULL DEFAULT NULL,
  `status` ENUM('pending', 'paid', 'failed', 'expired') NOT NULL DEFAULT 'pending',
  `environment` ENUM('sandbox', 'production') NOT NULL DEFAULT 'sandbox',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `paid_at` DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_po_order_uid` (`order_uid`),
  KEY `idx_po_user_created` (`user_uid`, `created_at`),
  KEY `idx_po_external_tx` (`gateway_id`, `external_tx_id`),
  CONSTRAINT `fk_po_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE,
  CONSTRAINT `fk_po_gateway` FOREIGN KEY (`gateway_id`) REFERENCES `payment_gateways` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `payment_gateways`
(`id`, `name`, `provider_type`, `environment`, `is_active`, `is_default`, `priority_order`, `min_amount`, `max_amount`, `fee_percent`, `api_base_url`)
VALUES
('suitpay', 'SuitPay', 'pix', 'sandbox', 0, 1, 1, 10.00, 50000.00, 0.00, 'https://ws.suitpay.app/api/v1'),
('paggue', 'Paggue', 'pix', 'sandbox', 0, 0, 2, 10.00, 50000.00, 0.00, 'https://ms.paggue.io/cashin/api'),
('digitopay', 'DigitoPay', 'pix', 'sandbox', 0, 0, 3, 10.00, 50000.00, 0.00, 'https://api.digitopayoficial.com.br/api'),
('ezzepay', 'EzzePay', 'pix', 'sandbox', 0, 0, 4, 10.00, 50000.00, 0.00, 'https://api.ezzebank.com/v2'),
('pixup', 'PixUp', 'pix', 'sandbox', 0, 0, 5, 10.00, 50000.00, 0.00, 'https://api.pixupbr.com/v2'),
('bspay', 'BSPay', 'pix', 'sandbox', 0, 0, 6, 10.00, 50000.00, 0.00, 'https://api.bspay.co/v2'),
('volut', 'Volut', 'pix', 'sandbox', 0, 0, 7, 10.00, 50000.00, 0.00, 'https://api.volut.com.br/v1'),
('expfypay', 'ExpfyPay', 'pix', 'sandbox', 0, 0, 8, 10.00, 50000.00, 0.00, 'https://pro.expfypay.com/api/v1'),
('forceonepay', 'Force One Pay', 'pix', 'sandbox', 0, 0, 9, 10.00, 50000.00, 0.00, 'https://api.forceonepay.com/v1');

-- ----------------------------------------------------------------------------
-- 23. game_providers (Credenciais criptografadas dos Fornecedores de API de Jogos)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `game_providers` (
  `id` VARCHAR(40) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `protocol_type` VARCHAR(40) NOT NULL DEFAULT 'seamless_rest',
  `environment` ENUM('sandbox', 'production') NOT NULL DEFAULT 'sandbox',
  `is_active` TINYINT(1) NOT NULL DEFAULT 0,
  `priority_order` INT NOT NULL DEFAULT 1,
  `rtp_override` DECIMAL(5,2) NOT NULL DEFAULT 96.50,
  `ggr_fee_percent` DECIMAL(5,2) NOT NULL DEFAULT 7.50,
  `api_base_url` VARCHAR(255) NOT NULL,
  `launch_endpoint` VARCHAR(160) NOT NULL DEFAULT '/game/launch',
  `games_list_endpoint` VARCHAR(160) NOT NULL DEFAULT '/games/list',
  `agent_code_enc` TEXT NULL DEFAULT NULL,
  `agent_token_enc` TEXT NULL DEFAULT NULL,
  `secret_key_enc` TEXT NULL DEFAULT NULL,
  `callback_token_enc` TEXT NULL DEFAULT NULL,
  `extra_config_json` TEXT NULL DEFAULT NULL,
  `last_synced_at` DATETIME NULL DEFAULT NULL,
  `last_sync_status` VARCHAR(140) NULL DEFAULT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_gp_active` (`is_active`, `priority_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 24. provider_sessions (Sessões de lançamento externo via API de fornecedores)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `provider_sessions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `session_token` VARCHAR(64) NOT NULL,
  `user_uid` VARCHAR(64) NOT NULL,
  `provider_id` VARCHAR(40) NOT NULL,
  `game_id` VARCHAR(80) NOT NULL,
  `external_game_code` VARCHAR(80) NOT NULL,
  `launch_url` TEXT NULL DEFAULT NULL,
  `environment` ENUM('sandbox', 'production') NOT NULL DEFAULT 'sandbox',
  `status` ENUM('open', 'closed') NOT NULL DEFAULT 'open',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ps_token` (`session_token`),
  KEY `idx_ps_user` (`user_uid`, `created_at`),
  CONSTRAINT `fk_ps_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE,
  CONSTRAINT `fk_ps_provider` FOREIGN KEY (`provider_id`) REFERENCES `game_providers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `game_providers`
(`id`, `name`, `protocol_type`, `environment`, `is_active`, `priority_order`, `rtp_override`, `api_base_url`, `launch_endpoint`, `games_list_endpoint`)
VALUES
('fiverplay', 'FiverPlay / PG Soft API', 'fiverplay', 'sandbox', 0, 1, 96.80, 'https://api.fiverplay.com/api/v1', '/game_launch', '/game_list'),
('playfiver', 'PlayFiver / iGameWin', 'playfiver', 'sandbox', 0, 2, 96.50, 'https://api.playfiver.com/api/v2', '/game/launch', '/games'),
('pragmatic', 'Pragmatic Play Seamless', 'seamless_rest', 'sandbox', 0, 3, 96.50, 'https://api.prerelease-env.biz/IntegrationService/v3/http/CasinoGameAPI', '/game/url', '/getCasinoGames'),
('spribe', 'Spribe / Aviator Turbo', 'seamless_rest', 'sandbox', 0, 4, 97.00, 'https://api.spribe.io/v1', '/games/launch', '/games/catalog'),
('evolution', 'Evolution Live Casino', 'seamless_rest', 'sandbox', 0, 5, 97.30, 'https://api.evolution.com/ua/v1', '/session', '/tables'),
('jili_cq9', 'JILI & CQ9 Oriental Slots', 'seamless_rest', 'sandbox', 0, 6, 96.60, 'https://api.jlfafafa2.com/api1', '/singleWallet/LoginWithoutRedirect', '/GetGameList'),
('slotegrator', 'Slotegrator / SoftSwiss Hub', 'aggregator_hmac', 'sandbox', 0, 7, 96.40, 'https://gis.slotegrator.com/api/index.php/v1', '/games/init', '/games'),
('custom_api', 'API Externa Personalizada', 'custom', 'sandbox', 0, 8, 96.50, 'https://api.seudominio-fornecedor.com/v1', '/game/launch', '/games');

-- ----------------------------------------------------------------------------
-- 25. cpa_commissions (Registro de comissões CPA N1, N2 e N3 pagas aos agentes)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `cpa_commissions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `agent_uid` VARCHAR(64) NOT NULL,
  `source_user_uid` VARCHAR(64) NOT NULL,
  `order_uid` VARCHAR(64) NOT NULL,
  `level` TINYINT UNSIGNED NOT NULL,
  `deposit_amount` DECIMAL(14,2) NOT NULL,
  `commission_amount` DECIMAL(14,2) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cpa_agent` (`agent_uid`, `level`, `created_at`),
  KEY `idx_cpa_order` (`order_uid`),
  CONSTRAINT `fk_cpa_agent` FOREIGN KEY (`agent_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE,
  CONSTRAINT `fk_cpa_source` FOREIGN KEY (`source_user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 26. roulette_config (Configuração da Roleta Chinesa de Convite e Saque)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `roulette_config` (
  `config_key` VARCHAR(40) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `title` VARCHAR(100) NOT NULL DEFAULT 'Roleta da Fortuna R$ 100',
  `subtitle` VARCHAR(200) NOT NULL DEFAULT 'Gire grátis e convide amigos para completar os 100% e resgatar seu bônus.',
  `currency_label` VARCHAR(12) NOT NULL DEFAULT 'R$',
  `target_amount` DECIMAL(12,2) NOT NULL DEFAULT 100.00,
  `reward_credits` DECIMAL(14,2) NOT NULL DEFAULT 10000.00,
  `initial_min_amount` DECIMAL(12,2) NOT NULL DEFAULT 93.50,
  `initial_max_amount` DECIMAL(12,2) NOT NULL DEFAULT 96.80,
  `invite_help_min` DECIMAL(12,2) NOT NULL DEFAULT 1.20,
  `invite_help_max` DECIMAL(12,2) NOT NULL DEFAULT 3.50,
  `share_boost_amount` DECIMAL(12,2) NOT NULL DEFAULT 1.50,
  `free_spins_per_cycle` INT UNSIGNED NOT NULL DEFAULT 3,
  `cycle_hours` INT UNSIGNED NOT NULL DEFAULT 24,
  `rollover_multiplier` DECIMAL(5,2) NOT NULL DEFAULT 2.00,
  `require_approval` TINYINT(1) NOT NULL DEFAULT 0,
  `slices_json` TEXT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`config_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 27. roulette_cycles (Ciclos individuais dos jogadores na Roleta)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `roulette_cycles` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `status` ENUM('in_progress', 'ready_to_claim', 'claimed', 'expired') NOT NULL DEFAULT 'in_progress',
  `target_amount` DECIMAL(12,2) NOT NULL DEFAULT 100.00,
  `current_amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `spins_left` INT UNSIGNED NOT NULL DEFAULT 3,
  `share_boost_used` TINYINT(1) NOT NULL DEFAULT 0,
  `invites_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `expires_at` DATETIME NOT NULL,
  `claimed_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_rc_user_status` (`user_uid`, `status`, `expires_at`),
  CONSTRAINT `fk_rc_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 28. roulette_helpers (Histórico de giros, compartilhamentos e amigos convidados)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `roulette_helpers` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `cycle_id` BIGINT UNSIGNED NOT NULL,
  `helper_uid` VARCHAR(64) NULL DEFAULT NULL,
  `helper_name` VARCHAR(80) NOT NULL,
  `amount_added` DECIMAL(12,2) NOT NULL,
  `source` ENUM('spin', 'share', 'referral_signup') NOT NULL DEFAULT 'spin',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_rh_cycle` (`cycle_id`, `created_at`),
  CONSTRAINT `fk_rh_cycle` FOREIGN KEY (`cycle_id`) REFERENCES `roulette_cycles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 29. promo_events (Eventos promocionais configuráveis no Admin)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `promo_events` (
  `id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(100) NOT NULL,
  `subtitle` VARCHAR(160) NOT NULL,
  `description` VARCHAR(400) NOT NULL,
  `badge_text` VARCHAR(40) NOT NULL DEFAULT 'EVENTO VIP',
  `reward_credits` DECIMAL(14,2) NOT NULL DEFAULT 1000.00,
  `min_deposit` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `target_action` ENUM('roulette', 'deposit', 'agency', 'claim') NOT NULL DEFAULT 'claim',
  `starts_at` DATETIME NULL DEFAULT NULL,
  `ends_at` DATETIME NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 30. promo_tasks (Tarefas diárias e missões de progresso)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `promo_tasks` (
  `id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(100) NOT NULL,
  `description` VARCHAR(260) NOT NULL,
  `task_type` ENUM('daily_checkin', 'invite_friends', 'wager_volume', 'play_rounds', 'first_deposit') NOT NULL DEFAULT 'daily_checkin',
  `target_value` DECIMAL(14,2) NOT NULL DEFAULT 1.00,
  `reward_credits` DECIMAL(14,2) NOT NULL DEFAULT 500.00,
  `is_daily` TINYINT(1) NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 31. vip_tiers (Níveis VIP, bônus de subida e % de Rebate configuráveis)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `vip_tiers` (
  `level` TINYINT UNSIGNED NOT NULL,
  `name` VARCHAR(60) NOT NULL,
  `min_wagered` DECIMAL(16,2) NOT NULL DEFAULT 0.00,
  `level_up_bonus` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `rebate_percent` DECIMAL(5,2) NOT NULL DEFAULT 0.30,
  `weekly_bonus` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `color_hex` VARCHAR(16) NOT NULL DEFAULT '#D4AF37',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`level`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 32. promo_redeem_codes (Códigos de resgate criados no Admin)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `promo_redeem_codes` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code` VARCHAR(40) NOT NULL,
  `title` VARCHAR(100) NOT NULL,
  `reward_credits` DECIMAL(14,2) NOT NULL DEFAULT 1000.00,
  `max_uses` INT UNSIGNED NOT NULL DEFAULT 500,
  `used_count` INT UNSIGNED NOT NULL DEFAULT 0,
  `expires_at` DATETIME NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_prc_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 33. promo_claims (Histórico e fila de bônus pendentes / resgatados)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `promo_claims` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `source_type` ENUM('roulette', 'event', 'task', 'rebate', 'vip', 'redeem_code', 'mining') NOT NULL,
  `source_ref_id` VARCHAR(80) NOT NULL,
  `title` VARCHAR(120) NOT NULL,
  `amount_credits` DECIMAL(14,2) NOT NULL,
  `rebate_wagered_snapshot` DECIMAL(16,2) NOT NULL DEFAULT 0.00,
  `status` ENUM('pending', 'claimed', 'rejected') NOT NULL DEFAULT 'claimed',
  `claimed_at` DATETIME NULL DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_pclaims_user_type` (`user_uid`, `source_type`, `status`, `created_at`),
  CONSTRAINT `fk_pclaims_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `roulette_config`
(`config_key`, `is_active`, `title`, `subtitle`, `currency_label`, `target_amount`, `reward_credits`, `initial_min_amount`, `initial_max_amount`, `invite_help_min`, `invite_help_max`, `share_boost_amount`, `free_spins_per_cycle`, `cycle_hours`, `rollover_multiplier`, `require_approval`, `slices_json`)
VALUES
('global', 1, 'Roleta da Fortuna R$ 100', 'Gire grátis e convide amigos pelo seu link exclusivo para completar 100% e resgatar!', 'R$', 100.00, 10000.00, 93.50, 96.80, 1.20, 3.50, 1.50, 3, 24, 2.00, 0, '[{"label":"R$ 100","value":100,"color":"#DC2626"},{"label":"R$ 50","value":50,"color":"#D97706"},{"label":"R$ 20","value":20,"color":"#1D4ED8"},{"label":"Bônus +5","value":5,"color":"#7C3AED"},{"label":"R$ 95","value":95,"color":"#B91C1C"},{"label":"R$ 10","value":10,"color":"#047857"},{"label":"Giro +1","value":1,"color":"#B45309"},{"label":"R$ 25","value":25,"color":"#0F172A"}]');

INSERT IGNORE INTO `vip_tiers`
(`level`, `name`, `min_wagered`, `level_up_bonus`, `rebate_percent`, `weekly_bonus`, `color_hex`, `is_active`)
VALUES
(1, 'VIP 1 · Bronze Imperial', 0.00, 200.00, 0.30, 100.00, '#94A3B8', 1),
(2, 'VIP 2 · Prata Nobre', 5000.00, 500.00, 0.50, 250.00, '#CBD5E1', 1),
(3, 'VIP 3 · Ouro Dragão', 20000.00, 1200.00, 0.70, 500.00, '#F59E0B', 1),
(4, 'VIP 4 · Safira Real', 60000.00, 2500.00, 0.90, 1000.00, '#3B82F6', 1),
(5, 'VIP 5 · Rubi Fortuna', 150000.00, 5000.00, 1.10, 2000.00, '#EF4444', 1),
(6, 'VIP 6 · Esmeralda Elite', 350000.00, 10000.00, 1.30, 4000.00, '#10B981', 1),
(7, 'VIP 7 · Diamante Negro', 750000.00, 20000.00, 1.50, 8000.00, '#A855F7', 1),
(8, 'VIP 8 · Imperador Supremo', 1500000.00, 50000.00, 1.80, 15000.00, '#FACC15', 1);

INSERT IGNORE INTO `promo_events`
(`id`, `title`, `subtitle`, `description`, `badge_text`, `reward_credits`, `min_deposit`, `target_action`, `is_active`, `sort_order`)
VALUES
('evt-roleta-100', 'Roleta da Fortuna R$ 100 (Convide & Saque)', 'Gire a roleta chinesa, chegue perto de R$ 100 e convide amigos para desbloquear!', 'Cada amigo cadastrado pelo seu link de convite ajuda a completar o medidor da roleta até 100% para resgate imediato na carteira.', 'ROLETA', 10000.00, 0.00, 'roulette', 1, 1),
('evt-first-deposit', 'Super Bônus de 1º Depósito 100%', 'Dobre sua recarga inicial via PIX instantâneo até 50.000 CR', 'Faça seu primeiro depósito PIX e receba automaticamente até 100% de bônus extra direto na carteira com acompanhamento de rollover.', 'PIX +100%', 5000.00, 20.00, 'deposit', 1, 2),
('evt-cpa-milionario', 'Programa Agente Milionário CPA N1/N2/N3', 'Ganhe comissões em 3 níveis por cada novo depositante indicado', 'Compartilhe seu link exclusivo (?ref=) e receba CPA Nível 1, Nível 2 e Nível 3 creditado automaticamente na carteira.', 'CPA 3 NÍVEIS', 2000.00, 0.00, 'agency', 1, 3),
('evt-bonus-boas-vindas', 'Pacote Especial de Boas-Vindas', 'Resgate único promocional para novos membros verificados', 'Ative seu pacote promocional de boas-vindas direto na aba de Promoções sem burocracia.', 'GRÁTIS', 1000.00, 0.00, 'claim', 1, 4);

INSERT IGNORE INTO `promo_tasks`
(`id`, `title`, `description`, `task_type`, `target_value`, `reward_credits`, `is_daily`, `is_active`, `sort_order`)
VALUES
('task-checkin-diario', 'Check-in Diário da Sorte', 'Entre na plataforma hoje e garanta sua recompensa diária instantânea.', 'daily_checkin', 1.00, 300.00, 1, 1, 1),
('task-jogar-5', 'Jogar 5 Rodadas em Qualquer Jogo', 'Complete 5 partidas hoje nos slots, roleta, crash, minas ou cartas.', 'play_rounds', 5.00, 600.00, 1, 1, 2),
('task-apostar-2k', 'Volume Diário de 2.000 CR', 'Movimente pelo menos 2.000 CR acumulados em apostas nos jogos.', 'wager_volume', 2000.00, 1200.00, 1, 1, 3),
('task-convidar-1', 'Convidar 1 Amigo Ativo', 'Traga 1 amigo novo pelo seu link de indicação (?ref=).', 'invite_friends', 1.00, 1500.00, 0, 1, 4),
('task-primeiro-pix', 'Missão Primeiro Depósito PIX', 'Conclua seu primeiro depósito via PIX para liberar este prêmio extra.', 'first_deposit', 1.00, 2500.00, 0, 1, 5);

INSERT IGNORE INTO `promo_redeem_codes`
(`code`, `title`, `reward_credits`, `max_uses`, `used_count`, `is_active`)
VALUES
('AURUM100', 'Código Oficial de Lançamento', 1000.00, 1000, 0, 1),
('VIP777', 'Presente Especial Clube VIP', 2500.00, 500, 0, 1);

-- ----------------------------------------------------------------------------
-- 34. promo_popups (Popups de avisos e banners promocionais com regras de exibição)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `promo_popups` (
  `id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(120) NOT NULL,
  `subtitle` VARCHAR(180) NULL DEFAULT NULL,
  `message` VARCHAR(600) NOT NULL,
  `image_url` VARCHAR(300) NULL DEFAULT NULL,
  `popup_type` ENUM('notice', 'promo_banner') NOT NULL DEFAULT 'promo_banner',
  `cta_label` VARCHAR(40) NOT NULL DEFAULT 'Participar Agora',
  `target_view` ENUM('lobby', 'games', 'promo', 'agency', 'wallet', 'roulette') NOT NULL DEFAULT 'promo',
  `display_trigger` ENUM('on_enter', 'once_per_day', 'after_login', 'every_visit') NOT NULL DEFAULT 'once_per_day',
  `delay_seconds` INT UNSIGNED NOT NULL DEFAULT 1,
  `target_audience` ENUM('all', 'guests', 'logged_in') NOT NULL DEFAULT 'all',
  `starts_at` DATETIME NULL DEFAULT NULL,
  `ends_at` DATETIME NULL DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `priority_order` INT NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `promo_popups`
(`id`, `title`, `subtitle`, `message`, `image_url`, `popup_type`, `cta_label`, `target_view`, `display_trigger`, `delay_seconds`, `target_audience`, `is_active`, `priority_order`)
VALUES
('pop-welcome-roulette', 'Roleta da Fortuna & Bônus 100% no 1º PIX', 'Gire grátis e convide amigos para completar R$ 100', 'Aproveite nossa Roleta da Fortuna com giros gratuitos e receba até 100% de bônus extra na sua primeira recarga via PIX instantâneo.', '/src/assets/images/hero_imperial_vault_1796427673914.jpg', 'promo_banner', 'Abrir Roleta Agora', 'roulette', 'once_per_day', 1, 'all', 1, 1);

-- ----------------------------------------------------------------------------
-- 35. mining_config (Bônus de Mineração Programada 2026 - Horários e Regras)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mining_config` (
  `config_key` VARCHAR(40) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `title` VARCHAR(100) NOT NULL DEFAULT 'Mineração Dourada 2026',
  `subtitle` VARCHAR(200) NOT NULL DEFAULT 'Entre nos horários programados para minerar envelopes e créditos grátis na hora!',
  `schedule_times_json` TEXT NOT NULL,
  `window_duration_minutes` INT UNSIGNED NOT NULL DEFAULT 30,
  `min_reward_credits` DECIMAL(14,2) NOT NULL DEFAULT 150.00,
  `max_reward_credits` DECIMAL(14,2) NOT NULL DEFAULT 1200.00,
  `daily_claim_limit` INT UNSIGNED NOT NULL DEFAULT 4,
  `min_deposit_required` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  `min_vip_level` TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `rollover_multiplier` DECIMAL(5,2) NOT NULL DEFAULT 1.00,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`config_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- 36. mining_claims (Registro único por usuário, data e horário minerado)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `mining_claims` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_uid` VARCHAR(64) NOT NULL,
  `slot_date` DATE NOT NULL,
  `slot_time` VARCHAR(8) NOT NULL,
  `reward_credits` DECIMAL(14,2) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mining_user_slot` (`user_uid`, `slot_date`, `slot_time`),
  KEY `idx_mc_created` (`created_at`),
  CONSTRAINT `fk_mc_user` FOREIGN KEY (`user_uid`) REFERENCES `users` (`uid`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `mining_config`
(`config_key`, `is_active`, `title`, `subtitle`, `schedule_times_json`, `window_duration_minutes`, `min_reward_credits`, `max_reward_credits`, `daily_claim_limit`, `min_deposit_required`, `min_vip_level`, `rollover_multiplier`)
VALUES
('global', 1, 'Mineração Dourada 2026', 'Participe nos horários programados pelo administrador e minere créditos bônus instantaneamente!', '["09:00","12:00","15:00","18:00","20:00","22:00"]', 30, 150.00, 1200.00, 4, 0.00, 1, 1.00);







<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/gateways_crypto.php';
require_once __DIR__ . '/providers_bridge.php';
require_once __DIR__ . '/operations_engine.php';
require_once __DIR__ . '/promotions_engine.php';
sendCorsHeaders();

$pdo = getDb();
$admin = requireAdmin();
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($action === 'dashboard' && $method === 'GET') {
    $usersRows = $pdo->query(
        'SELECT u.uid, u.email, u.role, u.status, u.referral_code, u.referred_by_code, u.referred_by_uid,
                u.email_verified, u.created_at, u.updated_at, p.display_name, p.phone
         FROM users u
         LEFT JOIN profiles p ON p.user_uid = u.uid
         ORDER BY u.created_at DESC
         LIMIT 100'
    )->fetchAll();
    $users = array_map('formatUserProfile', $usersRows);

    $agents = array_map(static function ($a) {
        $a['tier'] = (int)$a['tier'];
        $a['totalReferrals'] = (int)$a['totalReferrals'];
        $a['totalSubagents'] = (int)$a['totalSubagents'];
        $a['visitsCount'] = (int)$a['visitsCount'];
        $a['conversionRate'] = (float)$a['conversionRate'];
        $a['virtualCommissionEarned'] = (float)$a['virtualCommissionEarned'];
        return $a;
    }, $pdo->query(
        'SELECT user_uid AS uid, display_name AS displayName, code, tier, parent_agent_uid AS parentAgentUid,
                total_referrals AS totalReferrals, total_subagents AS totalSubagents, visits_count AS visitsCount,
                conversion_rate AS conversionRate, virtual_commission_earned AS virtualCommissionEarned, status
         FROM agents
         ORDER BY total_referrals DESC
         LIMIT 100'
    )->fetchAll());

    $games = array_map(static function ($g) {
        $g['isPopular'] = (bool)$g['isPopular'];
        $g['isNew'] = (bool)$g['isNew'];
        $g['isActive'] = (bool)$g['isActive'];
        $g['minDemoBet'] = (float)$g['minDemoBet'];
        $g['maxDemoBet'] = (float)$g['maxDemoBet'];
        $g['rtpDemo'] = (float)$g['rtpDemo'];
        $g['sortOrder'] = (int)$g['sortOrder'];
        return $g;
    }, $pdo->query(
        'SELECT id, slug, title, subtitle, category_slug AS categorySlug, engine_type AS engineType,
                thumbnail_url AS thumbnailUrl, accent_theme AS accentTheme, is_popular AS isPopular,
                is_new AS isNew, is_active AS isActive, min_demo_bet AS minDemoBet, max_demo_bet AS maxDemoBet,
                rtp_demo AS rtpDemo, provider_id AS providerId, external_game_code AS externalGameCode,
                launch_mode AS launchMode, sort_order AS sortOrder
         FROM games ORDER BY sort_order ASC'
    )->fetchAll());

    $categories = array_map(static function ($c) {
        $c['sortOrder'] = (int)$c['sortOrder'];
        $c['isActive'] = (bool)$c['isActive'];
        return $c;
    }, $pdo->query(
        'SELECT id, slug, name, icon_name AS iconName, sort_order AS sortOrder, is_active AS isActive FROM game_categories ORDER BY sort_order ASC'
    )->fetchAll());

    $banners = array_map(static function ($b) {
        $b['isActive'] = (bool)$b['isActive'];
        $b['sortOrder'] = (int)$b['sortOrder'];
        return $b;
    }, $pdo->query(
        'SELECT id, title, subtitle, cta_label AS ctaLabel, target_view AS targetView, image_url AS imageUrl, is_active AS isActive, sort_order AS sortOrder FROM banners ORDER BY sort_order ASC'
    )->fetchAll());

    $permissions = array_map(static function ($p) {
        $p['canManageUsers'] = (bool)$p['canManageUsers'];
        $p['canManageAgents'] = (bool)$p['canManageAgents'];
        $p['canManageGames'] = (bool)$p['canManageGames'];
        $p['canManageBanners'] = (bool)$p['canManageBanners'];
        $p['canViewAuditLogs'] = (bool)$p['canViewAuditLogs'];
        $p['canEditSettings'] = (bool)$p['canEditSettings'];
        return $p;
    }, $pdo->query(
        'SELECT role_id AS roleId, label, can_manage_users AS canManageUsers, can_manage_agents AS canManageAgents,
                can_manage_games AS canManageGames, can_manage_banners AS canManageBanners,
                can_view_audit_logs AS canViewAuditLogs, can_edit_settings AS canEditSettings
         FROM permissions'
    )->fetchAll());

    $auditLogs = array_map(static function ($l) {
        $l['id'] = (string)$l['id'];
        return $l;
    }, $pdo->query(
        'SELECT id, actor_uid AS actorUid, actor_email AS actorEmail, action, target_type AS targetType,
                target_id AS targetId, details, created_at AS createdAt
         FROM audit_logs ORDER BY created_at DESC LIMIT 60'
    )->fetchAll());

    $notifications = array_map(static function ($n) {
        $n['id'] = (string)$n['id'];
        $n['isActive'] = (bool)$n['isActive'];
        return $n;
    }, $pdo->query(
        'SELECT id, title, message, target_uid AS targetUid, category, is_active AS isActive, created_at AS createdAt
         FROM notifications ORDER BY created_at DESC LIMIT 40'
    )->fetchAll());

    $tickets = array_map(static function ($t) {
        $t['id'] = (string)$t['id'];
        return $t;
    }, $pdo->query(
        'SELECT id, user_uid AS uid, user_email AS userEmail, subject, message, status, created_at AS createdAt
         FROM support_tickets ORDER BY created_at DESC LIMIT 40'
    )->fetchAll());

    $sRow = $pdo->query('SELECT * FROM platform_settings WHERE setting_key = "global" LIMIT 1')->fetch();
    $settings = formatSettingsForAdmin($sRow ?: null);

    $gatewaysRows = $pdo->query(
        'SELECT * FROM payment_gateways ORDER BY priority_order ASC, name ASC'
    )->fetchAll();
    $gateways = array_map('formatGatewayForAdmin', $gatewaysRows);

    $providersRows = $pdo->query(
        'SELECT * FROM game_providers ORDER BY priority_order ASC, name ASC'
    )->fetchAll();
    $providers = array_map('formatProviderForAdmin', $providersRows);

    // Métricas completas da operação para a tela principal do painel
    $totalUsersCount = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    $newUsersTodayCount = (int)$pdo->query('SELECT COUNT(*) FROM users WHERE DATE(created_at) = CURDATE()')->fetchColumn();
    $totalAgentsCount = (int)$pdo->query('SELECT COUNT(*) FROM agents')->fetchColumn();
    $totalClicksCount = (int)$pdo->query('SELECT COALESCE(SUM(visits_count), 0) FROM agents')->fetchColumn();
    $activeGamesCount = (int)$pdo->query('SELECT COUNT(*) FROM games WHERE is_active = 1')->fetchColumn();
    $activeGatewaysCount = (int)$pdo->query('SELECT COUNT(*) FROM payment_gateways WHERE is_active = 1')->fetchColumn();
    $activeProvidersCount = (int)$pdo->query('SELECT COUNT(*) FROM game_providers WHERE is_active = 1')->fetchColumn();

    $pixRow = $pdo->query(
        'SELECT
            COALESCE(SUM(CASE WHEN status = "paid" THEN amount ELSE 0 END), 0) AS paid_amount,
            COALESCE(SUM(CASE WHEN status = "paid" THEN bonus_credits ELSE 0 END), 0) AS bonus_credits_total,
            SUM(CASE WHEN status = "paid" THEN 1 ELSE 0 END) AS paid_count,
            SUM(CASE WHEN status = "pending" THEN 1 ELSE 0 END) AS pending_count,
            COUNT(DISTINCT CASE WHEN status = "paid" THEN user_uid END) AS unique_depositors
         FROM payment_orders'
    )->fetch();

    $depositsTotalAmount = (float)($pixRow['paid_amount'] ?? 0);
    $totalDepositBonusesCredits = (float)($pixRow['bonus_credits_total'] ?? 0);
    $depositsPaidCount = (int)($pixRow['paid_count'] ?? 0);
    $depositsPendingCount = (int)($pixRow['pending_count'] ?? 0);
    $uniqueDepositors = (int)($pixRow['unique_depositors'] ?? 0);

    $totalPixOrders = $depositsPaidCount + $depositsPendingCount;
    $conversionRatePercent = $totalPixOrders > 0 ? round(($depositsPaidCount / $totalPixOrders) * 100, 1) : 0.0;
    $userToDepositRatePercent = $totalUsersCount > 0 ? round(($uniqueDepositors / $totalUsersCount) * 100, 1) : 0.0;

    $gameAgg = $pdo->query(
        'SELECT COALESCE(SUM(bet_amount), 0) AS wagered, COALESCE(SUM(win_amount), 0) AS won
         FROM game_sessions'
    )->fetch();
    $totalWagered = (float)($gameAgg['wagered'] ?? 0);
    $totalPrizesPaid = (float)($gameAgg['won'] ?? 0);
    $grossGgr = round($totalWagered - $totalPrizesPaid, 2);
    $realRtpPercent = $totalWagered > 0 ? round(($totalPrizesPaid / $totalWagered) * 100, 2) : 0.0;

    $avgProviderGgrFeePercent = (float)($pdo->query(
        'SELECT COALESCE(AVG(ggr_fee_percent), 7.5) FROM game_providers WHERE is_active = 1'
    )->fetchColumn() ?: 7.5);
    if ($activeProvidersCount === 0) {
        $avgProviderGgrFeePercent = (float)($pdo->query(
            'SELECT COALESCE(AVG(ggr_fee_percent), 7.5) FROM game_providers'
        )->fetchColumn() ?: 7.5);
    }
    $estimatedProviderCost = $grossGgr > 0 ? round($grossGgr * ($avgProviderGgrFeePercent / 100), 2) : 0.0;
    $estimatedNetGgr = round($grossGgr - $estimatedProviderCost, 2);

    $cpaAgg = $pdo->query(
        'SELECT
            COALESCE(SUM(commission_amount), 0) AS total_cpa,
            COALESCE(SUM(CASE WHEN level = 1 THEN commission_amount ELSE 0 END), 0) AS n1_amount,
            SUM(CASE WHEN level = 1 THEN 1 ELSE 0 END) AS n1_count,
            COALESCE(SUM(CASE WHEN level = 2 THEN commission_amount ELSE 0 END), 0) AS n2_amount,
            SUM(CASE WHEN level = 2 THEN 1 ELSE 0 END) AS n2_count,
            COALESCE(SUM(CASE WHEN level = 3 THEN commission_amount ELSE 0 END), 0) AS n3_amount,
            SUM(CASE WHEN level = 3 THEN 1 ELSE 0 END) AS n3_count
         FROM cpa_commissions'
    )->fetch();

    $totalCpaPaidAmount = (float)($cpaAgg['total_cpa'] ?? 0);

    $rollAgg = $pdo->query(
        'SELECT COALESCE(SUM(rollover_target), 0) AS rt, COALESCE(SUM(rollover_progress), 0) AS rp
         FROM virtual_wallets'
    )->fetch();

    $onlineUsersCount = (int)$pdo->query(
        'SELECT COUNT(DISTINCT user_uid) FROM user_sessions WHERE is_active = 1 AND last_active_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)'
    )->fetchColumn();

    $bettorsAgg = $pdo->query(
        'SELECT
            COUNT(DISTINCT user_uid) AS total_bettors,
            COUNT(*) AS total_rounds,
            COUNT(DISTINCT CASE WHEN DATE(created_at) = CURDATE() THEN user_uid END) AS bettors_today,
            SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END) AS rounds_today,
            COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN bet_amount ELSE 0 END), 0) AS wagered_today,
            COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN win_amount ELSE 0 END), 0) AS prizes_today
         FROM game_sessions'
    )->fetch();

    $todayPixRow = $pdo->query(
        'SELECT
            COALESCE(SUM(CASE WHEN order_type = "cash_in" AND status = "paid" AND DATE(paid_at) = CURDATE() THEN amount ELSE 0 END), 0) AS dep_today_amt,
            SUM(CASE WHEN order_type = "cash_in" AND status = "paid" AND DATE(paid_at) = CURDATE() THEN 1 ELSE 0 END) AS dep_today_cnt,
            SUM(CASE WHEN order_type = "cash_out" AND status = "pending" THEN 1 ELSE 0 END) AS wd_pending_cnt,
            COALESCE(SUM(CASE WHEN order_type = "cash_out" AND status = "paid" THEN amount ELSE 0 END), 0) AS wd_paid_amt
         FROM payment_orders'
    )->fetch();

    $wageredToday = (float)($bettorsAgg['wagered_today'] ?? 0);
    $prizesToday = (float)($bettorsAgg['prizes_today'] ?? 0);
    $ggrToday = round($wageredToday - $prizesToday, 2);

    $activePopupsCount = (int)$pdo->query('SELECT COUNT(*) FROM promo_popups WHERE is_active = 1')->fetchColumn();
    $activeRouletteCyclesCount = (int)$pdo->query('SELECT COUNT(*) FROM roulette_cycles WHERE status IN ("in_progress", "ready_to_claim")')->fetchColumn();
    $totalPromoCreditsClaimed = (float)$pdo->query('SELECT COALESCE(SUM(amount_credits), 0) FROM promo_claims WHERE status = "claimed"')->fetchColumn();

    $withdrawalsPaidAmount = (float)($todayPixRow['wd_paid_amt'] ?? 0);

    $metrics = [
        'totalUsers' => $totalUsersCount,
        'newUsersToday' => $newUsersTodayCount,
        'onlineUsersCount' => $onlineUsersCount,
        'activeBettorsTotal' => (int)($bettorsAgg['total_bettors'] ?? 0),
        'activeBettorsToday' => (int)($bettorsAgg['bettors_today'] ?? 0),
        'roundsTotal' => (int)($bettorsAgg['total_rounds'] ?? 0),
        'roundsToday' => (int)($bettorsAgg['rounds_today'] ?? 0),
        'totalAgents' => $totalAgentsCount,
        'totalClicks' => $totalClicksCount,
        'activeGames' => $activeGamesCount,
        'activeGatewaysCount' => $activeGatewaysCount,
        'activeProvidersCount' => $activeProvidersCount,
        'activePopupsCount' => $activePopupsCount,
        'activeRouletteCyclesCount' => $activeRouletteCyclesCount,
        'totalPromoCreditsClaimed' => $totalPromoCreditsClaimed,
        'depositsTotalAmount' => $depositsTotalAmount,
        'depositsTodayAmount' => (float)($todayPixRow['dep_today_amt'] ?? 0),
        'depositsTodayCount' => (int)($todayPixRow['dep_today_cnt'] ?? 0),
        'withdrawalsPendingCount' => (int)($todayPixRow['wd_pending_cnt'] ?? 0),
        'withdrawalsPaidAmount' => $withdrawalsPaidAmount,
        'depositsPaidCount' => $depositsPaidCount,
        'depositsPendingCount' => $depositsPendingCount,
        'uniqueDepositors' => $uniqueDepositors,
        'conversionRatePercent' => $conversionRatePercent,
        'userToDepositRatePercent' => $userToDepositRatePercent,
        'totalWagered' => $totalWagered,
        'totalPrizesPaid' => $totalPrizesPaid,
        'wageredToday' => $wageredToday,
        'prizesPaidToday' => $prizesToday,
        'ggrToday' => $ggrToday,
        'grossGgr' => $grossGgr,
        'realRtpPercent' => $realRtpPercent,
        'avgProviderGgrFeePercent' => round($avgProviderGgrFeePercent, 2),
        'estimatedProviderCost' => $estimatedProviderCost,
        'estimatedNetGgr' => $estimatedNetGgr,
        'totalDepositBonusesCredits' => $totalDepositBonusesCredits,
        'totalCpaPaidAmount' => $totalCpaPaidAmount,
        'cpaByLevel' => [
            'n1Amount' => (float)($cpaAgg['n1_amount'] ?? 0),
            'n1Count' => (int)($cpaAgg['n1_count'] ?? 0),
            'n2Amount' => (float)($cpaAgg['n2_amount'] ?? 0),
            'n2Count' => (int)($cpaAgg['n2_count'] ?? 0),
            'n3Amount' => (float)($cpaAgg['n3_amount'] ?? 0),
            'n3Count' => (int)($cpaAgg['n3_count'] ?? 0),
        ],
        'totalRolloverTarget' => (float)($rollAgg['rt'] ?? 0),
        'totalRolloverProgress' => (float)($rollAgg['rp'] ?? 0),
        'netCashFlowBrl' => round($depositsTotalAmount - $withdrawalsPaidAmount - $totalCpaPaidAmount, 2),
        'serverTimestamp' => date('Y-m-d H:i:s'),
    ];

    // Feed de operações recentes em tempo real (depósitos + apostas + resgates)
    $liveFeed = [];
    $recentOrders = $pdo->query(
        'SELECT o.order_uid, o.amount, o.status, o.gateway_id, o.created_at, p.display_name
         FROM payment_orders o
         LEFT JOIN profiles p ON p.user_uid = o.user_uid
         ORDER BY o.id DESC LIMIT 6'
    )->fetchAll();
    foreach ($recentOrders as $ord) {
        $liveFeed[] = [
            'id' => 'ord_' . $ord['order_uid'],
            'kind' => 'pix',
            'actor' => (string)($ord['display_name'] ?? 'Jogador'),
            'title' => sprintf('PIX R$ %.2f (%s · %s)', (float)$ord['amount'], $ord['gateway_id'], $ord['status']),
            'value' => (float)$ord['amount'],
            'createdAt' => (string)$ord['created_at'],
        ];
    }

    $recentBets = $pdo->query(
        'SELECT gs.id, gs.game_title, gs.bet_amount, gs.win_amount, gs.outcome, gs.created_at, p.display_name
         FROM game_sessions gs
         LEFT JOIN profiles p ON p.user_uid = gs.user_uid
         ORDER BY gs.id DESC LIMIT 6'
    )->fetchAll();
    foreach ($recentBets as $gb) {
        $liveFeed[] = [
            'id' => 'bet_' . $gb['id'],
            'kind' => 'bet',
            'actor' => (string)($gb['display_name'] ?? 'Apostador'),
            'title' => sprintf('%s · Aposta %.0f CR → Retorno %.0f CR', $gb['game_title'], (float)$gb['bet_amount'], (float)$gb['win_amount']),
            'value' => (float)$gb['bet_amount'],
            'createdAt' => (string)$gb['created_at'],
        ];
    }

    usort($liveFeed, static fn($a, $b) => strcmp($b['createdAt'], $a['createdAt']));
    $liveFeed = array_slice($liveFeed, 0, 12);

    $rouletteConfig = getRouletteConfig($pdo);

    $promoEvents = array_map(static function ($e) {
        return [
            'id' => (string)$e['id'],
            'title' => (string)$e['title'],
            'subtitle' => (string)$e['subtitle'],
            'description' => (string)$e['description'],
            'badgeText' => (string)$e['badge_text'],
            'rewardCredits' => (float)$e['reward_credits'],
            'minDeposit' => (float)$e['min_deposit'],
            'targetAction' => (string)$e['target_action'],
            'isActive' => (bool)$e['is_active'],
            'sortOrder' => (int)$e['sort_order'],
        ];
    }, $pdo->query('SELECT * FROM promo_events ORDER BY sort_order ASC, id ASC')->fetchAll());

    $promoTasks = array_map(static function ($t) {
        return [
            'id' => (string)$t['id'],
            'title' => (string)$t['title'],
            'description' => (string)$t['description'],
            'taskType' => (string)$t['task_type'],
            'targetValue' => (float)$t['target_value'],
            'rewardCredits' => (float)$t['reward_credits'],
            'isDaily' => (bool)$t['is_daily'],
            'isActive' => (bool)$t['is_active'],
            'sortOrder' => (int)$t['sort_order'],
        ];
    }, $pdo->query('SELECT * FROM promo_tasks ORDER BY sort_order ASC, id ASC')->fetchAll());

    $vipTiers = array_map(static function ($v) {
        return [
            'level' => (int)$v['level'],
            'name' => (string)$v['name'],
            'minWagered' => (float)$v['min_wagered'],
            'levelUpBonus' => (float)$v['level_up_bonus'],
            'rebatePercent' => (float)$v['rebate_percent'],
            'weeklyBonus' => (float)$v['weekly_bonus'],
            'colorHex' => (string)$v['color_hex'],
            'isActive' => (bool)$v['is_active'],
        ];
    }, $pdo->query('SELECT * FROM vip_tiers ORDER BY level ASC')->fetchAll());

    $promoCodes = array_map(static function ($c) {
        return [
            'id' => (string)$c['id'],
            'code' => (string)$c['code'],
            'title' => (string)$c['title'],
            'rewardCredits' => (float)$c['reward_credits'],
            'maxUses' => (int)$c['max_uses'],
            'usedCount' => (int)$c['used_count'],
            'expiresAt' => $c['expires_at'] ?: null,
            'isActive' => (bool)$c['is_active'],
            'createdAt' => (string)$c['created_at'],
        ];
    }, $pdo->query('SELECT * FROM promo_redeem_codes ORDER BY id DESC LIMIT 100')->fetchAll());

    $pendingPromoClaims = array_map(static function ($pc) {
        return [
            'id' => (string)$pc['id'],
            'userUid' => (string)$pc['user_uid'],
            'userName' => (string)($pc['display_name'] ?? $pc['user_uid']),
            'userEmail' => (string)($pc['email'] ?? ''),
            'sourceType' => (string)$pc['source_type'],
            'sourceRefId' => (string)$pc['source_ref_id'],
            'title' => (string)$pc['title'],
            'amountCredits' => (float)$pc['amount_credits'],
            'status' => (string)$pc['status'],
            'claimedAt' => $pc['claimed_at'] ?: null,
            'createdAt' => (string)$pc['created_at'],
        ];
    }, $pdo->query(
        'SELECT c.*, p.display_name, u.email
         FROM promo_claims c
         LEFT JOIN profiles p ON p.user_uid = c.user_uid
         LEFT JOIN users u ON u.uid = c.user_uid
         ORDER BY FIELD(c.status, "pending", "claimed", "rejected"), c.id DESC
         LIMIT 60'
    )->fetchAll());

    jsonResponse([
        'users' => $users,
        'agents' => $agents,
        'games' => $games,
        'categories' => $categories,
        'banners' => $banners,
        'permissions' => $permissions,
        'auditLogs' => $auditLogs,
        'notifications' => $notifications,
        'tickets' => $tickets,
        'settings' => $settings,
        'gateways' => $gateways,
        'providers' => $providers,
        'metrics' => $metrics,
        'rouletteConfig' => $rouletteConfig,
        'promoEvents' => $promoEvents,
        'promoTasks' => $promoTasks,
        'vipTiers' => $vipTiers,
        'promoCodes' => $promoCodes,
        'pendingPromoClaims' => $pendingPromoClaims,
        'popups' => array_map(static function ($p) {
            return [
                'id' => (string)$p['id'],
                'title' => (string)$p['title'],
                'subtitle' => (string)($p['subtitle'] ?? ''),
                'message' => (string)$p['message'],
                'imageUrl' => (string)($p['image_url'] ?? ''),
                'popupType' => (string)$p['popup_type'],
                'ctaLabel' => (string)$p['cta_label'],
                'targetView' => (string)$p['target_view'],
                'displayTrigger' => (string)$p['display_trigger'],
                'delaySeconds' => (int)$p['delay_seconds'],
                'targetAudience' => (string)$p['target_audience'],
                'startsAt' => $p['starts_at'] ?: null,
                'endsAt' => $p['ends_at'] ?: null,
                'isActive' => (bool)$p['is_active'],
                'priorityOrder' => (int)$p['priority_order'],
            ];
        }, $pdo->query('SELECT * FROM promo_popups ORDER BY priority_order ASC, updated_at DESC')->fetchAll()),
        'liveFeed' => $liveFeed,
        'miningConfig' => getMiningConfig($pdo),
    ]);
}

if ($action === 'update_user' && $method === 'POST') {
    $input = getJsonInput();
    $targetUid = trim((string)($input['targetUid'] ?? ''));
    $role = (string)($input['role'] ?? 'player');
    $status = (string)($input['status'] ?? 'active');

    if (!in_array($role, ['player', 'affiliate', 'agent', 'admin'], true) || !in_array($status, ['active', 'suspended'], true)) {
        jsonError('Função ou status inválido.');
    }

    $pdo->prepare('UPDATE users SET role = :role, status = :status WHERE uid = :uid')
        ->execute([':role' => $role, ':status' => $status, ':uid' => $targetUid]);

    if ($role === 'admin') {
        $uStmt = $pdo->prepare('SELECT email FROM users WHERE uid = :uid LIMIT 1');
        $uStmt->execute([':uid' => $targetUid]);
        $email = $uStmt->fetchColumn();
        if ($email) {
            $pdo->prepare('INSERT IGNORE INTO admin_users (user_uid, email, admin_role) VALUES (:uid, :email, "admin")')
                ->execute([':uid' => $targetUid, ':email' => $email]);
        }
    }

    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'UPDATE_USER_ROLE', 'users', $targetUid, "Alterou cargo para {$role} e status para {$status}");
    jsonResponse(['ok' => true]);
}

if ($action === 'adjust_credits' && $method === 'POST') {
    $input = getJsonInput();
    $targetUid = trim((string)($input['targetUid'] ?? ''));
    $delta = round((float)($input['deltaAmount'] ?? 0), 2);

    $pdo->beginTransaction();
    try {
        $wStmt = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uid FOR UPDATE');
        $wStmt->execute([':uid' => $targetUid]);
        $w = $wStmt->fetch();
        if (!$w) {
            $pdo->rollBack();
            jsonError('Carteira não encontrada.', 404);
        }
        $nextBal = max(0, round((float)$w['balance'] + $delta, 2));
        $nextEarned = round((float)$w['total_earned'] + max(0, $delta), 2);

        $pdo->prepare('UPDATE virtual_wallets SET balance = :bal, total_earned = :te WHERE user_uid = :uid')
            ->execute([':bal' => $nextBal, ':te' => $nextEarned, ':uid' => $targetUid]);

        $pdo->prepare(
            'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description)
             VALUES (:uid, "admin_adjust", :amt, :bal, :desc)'
        )->execute([
            ':uid' => $targetUid,
            ':amt' => $delta,
            ':bal' => $nextBal,
            ':desc' => sprintf('Ajuste administrativo de créditos demo (%+.0f CR)', $delta),
        ]);

        writeAuditLog($pdo, $admin['uid'], $admin['email'], 'ADJUST_CREDITS', 'virtual_wallets', $targetUid, "Ajuste de {$delta} CR (Novo saldo: {$nextBal} CR)");
        $pdo->commit();
        jsonResponse(['ok' => true, 'balance' => $nextBal]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao ajustar créditos: ' . $e->getMessage(), 500);
    }
}

if ($action === 'save_game' && $method === 'POST') {
    $g = getJsonInput();
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($g['id'] ?? ('game_' . time())));
    $providerId = !empty($g['providerId']) ? preg_replace('/[^a-z0-9_-]/', '', strtolower((string)$g['providerId'])) : null;
    $externalCode = !empty($g['externalGameCode']) ? substr(trim((string)$g['externalGameCode']), 0, 80) : null;
    $launchMode = ($providerId && ($g['launchMode'] ?? '') === 'provider_iframe') ? 'provider_iframe' : 'local_demo';

    $pdo->prepare(
        'INSERT INTO games (id, slug, title, subtitle, category_slug, engine_type, thumbnail_url, accent_theme, is_popular, is_new, is_active, min_demo_bet, max_demo_bet, rtp_demo, provider_id, external_game_code, launch_mode, sort_order)
         VALUES (:id, :slug, :title, :sub, :cat, :eng, :thumb, :theme, :pop, :new, :act, :minb, :maxb, :rtp, :pid, :gcode, :lmode, :ord)
         ON DUPLICATE KEY UPDATE title = VALUES(title), subtitle = VALUES(subtitle), category_slug = VALUES(category_slug),
                                 engine_type = VALUES(engine_type), is_popular = VALUES(is_popular), is_active = VALUES(is_active),
                                 min_demo_bet = VALUES(min_demo_bet), max_demo_bet = VALUES(max_demo_bet), rtp_demo = VALUES(rtp_demo),
                                 provider_id = VALUES(provider_id), external_game_code = VALUES(external_game_code), launch_mode = VALUES(launch_mode)'
    )->execute([
        ':id' => substr($id, 0, 80),
        ':slug' => substr((string)($g['slug'] ?? $id), 0, 80),
        ':title' => substr((string)($g['title'] ?? 'Novo Jogo'), 0, 80),
        ':sub' => substr((string)($g['subtitle'] ?? ''), 0, 140),
        ':cat' => substr((string)($g['categorySlug'] ?? 'slots'), 0, 40),
        ':eng' => in_array($g['engineType'] ?? 'slots', ['slots', 'cards', 'roulette', 'mines', 'crash', 'dice'], true) ? $g['engineType'] : 'slots',
        ':thumb' => !empty($g['thumbnailUrl']) ? substr((string)$g['thumbnailUrl'], 0, 300) : null,
        ':theme' => in_array($g['accentTheme'] ?? 'gold', ['gold', 'blue', 'crimson', 'emerald'], true) ? $g['accentTheme'] : 'gold',
        ':pop' => !empty($g['isPopular']) ? 1 : 0,
        ':new' => !empty($g['isNew']) ? 1 : 0,
        ':act' => isset($g['isActive']) ? ($g['isActive'] ? 1 : 0) : 1,
        ':minb' => (float)($g['minDemoBet'] ?? 50),
        ':maxb' => (float)($g['maxDemoBet'] ?? 5000),
        ':rtp' => (float)($g['rtpDemo'] ?? 96.5),
        ':pid' => $providerId ? substr($providerId, 0, 40) : null,
        ':gcode' => $externalCode,
        ':lmode' => $launchMode,
        ':ord' => (int)($g['sortOrder'] ?? 1),
    ]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SAVE_GAME', 'games', $id, 'Salvou jogo ' . ($g['title'] ?? $id));
    jsonResponse(['ok' => true]);
}

if ($action === 'delete_game' && $method === 'POST') {
    $input = getJsonInput();
    $gameId = trim((string)($input['gameId'] ?? ''));
    $pdo->prepare('DELETE FROM games WHERE id = :id')->execute([':id' => $gameId]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'DELETE_GAME', 'games', $gameId, 'Removeu jogo ' . $gameId);
    jsonResponse(['ok' => true]);
}

if ($action === 'save_category' && $method === 'POST') {
    $c = getJsonInput();
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($c['id'] ?? ('cat_' . time())));
    $pdo->prepare(
        'INSERT INTO game_categories (id, slug, name, icon_name, sort_order, is_active)
         VALUES (:id, :slug, :name, :icon, :ord, :act)
         ON DUPLICATE KEY UPDATE name = VALUES(name), sort_order = VALUES(sort_order), is_active = VALUES(is_active)'
    )->execute([
        ':id' => substr($id, 0, 40),
        ':slug' => substr((string)($c['slug'] ?? $id), 0, 40),
        ':name' => substr((string)($c['name'] ?? 'Categoria'), 0, 60),
        ':icon' => substr((string)($c['iconName'] ?? 'Sparkles'), 0, 40),
        ':ord' => (int)($c['sortOrder'] ?? 1),
        ':act' => !empty($c['isActive']) ? 1 : 0,
    ]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SAVE_CATEGORY', 'game_categories', $id, 'Salvou categoria ' . ($c['name'] ?? $id));
    jsonResponse(['ok' => true]);
}

if ($action === 'save_banner' && $method === 'POST') {
    $b = getJsonInput();
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($b['id'] ?? ('ban_' . time())));
    $pdo->prepare(
        'INSERT INTO banners (id, title, subtitle, cta_label, target_view, image_url, is_active, sort_order)
         VALUES (:id, :title, :sub, :cta, :tview, :img, :act, :ord)
         ON DUPLICATE KEY UPDATE title = VALUES(title), subtitle = VALUES(subtitle), cta_label = VALUES(cta_label),
                                 target_view = VALUES(target_view), image_url = VALUES(image_url),
                                 is_active = VALUES(is_active), sort_order = VALUES(sort_order)'
    )->execute([
        ':id' => substr($id, 0, 80),
        ':title' => substr((string)($b['title'] ?? 'Banner'), 0, 100),
        ':sub' => substr((string)($b['subtitle'] ?? ''), 0, 200),
        ':cta' => substr((string)($b['ctaLabel'] ?? 'Explorar'), 0, 40),
        ':tview' => in_array($b['targetView'] ?? 'games', ['lobby', 'games', 'promo', 'agency', 'wallet', 'ranking'], true) ? $b['targetView'] : 'games',
        ':img' => substr((string)($b['imageUrl'] ?? ''), 0, 300),
        ':act' => !empty($b['isActive']) ? 1 : 0,
        ':ord' => (int)($b['sortOrder'] ?? 1),
    ]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SAVE_BANNER', 'banners', $id, 'Salvou banner ' . ($b['title'] ?? $id));
    jsonResponse(['ok' => true]);
}

if ($action === 'delete_banner' && $method === 'POST') {
    $input = getJsonInput();
    $id = trim((string)($input['id'] ?? ''));
    $pdo->prepare('DELETE FROM banners WHERE id = :id')->execute([':id' => $id]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'DELETE_BANNER', 'banners', $id, 'Removeu banner ' . $id);
    jsonResponse(['ok' => true]);
}

if ($action === 'save_popup' && $method === 'POST') {
    $p = getJsonInput();
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($p['id'] ?? ('pop_' . time())));
    $popupType = ($p['popupType'] ?? 'promo_banner') === 'notice' ? 'notice' : 'promo_banner';
    $targetView = in_array($p['targetView'] ?? 'promo', ['lobby', 'games', 'promo', 'agency', 'wallet', 'roulette'], true)
        ? (string)$p['targetView']
        : 'promo';
    $trigger = in_array($p['displayTrigger'] ?? 'once_per_day', ['on_enter', 'once_per_day', 'after_login', 'every_visit'], true)
        ? (string)$p['displayTrigger']
        : 'once_per_day';
    $audience = in_array($p['targetAudience'] ?? 'all', ['all', 'guests', 'logged_in'], true)
        ? (string)$p['targetAudience']
        : 'all';

    $startsAt = !empty($p['startsAt']) ? str_replace('T', ' ', substr((string)$p['startsAt'], 0, 19)) : null;
    $endsAt = !empty($p['endsAt']) ? str_replace('T', ' ', substr((string)$p['endsAt'], 0, 19)) : null;

    $pdo->prepare(
        'INSERT INTO promo_popups
         (id, title, subtitle, message, image_url, popup_type, cta_label, target_view, display_trigger, delay_seconds, target_audience, starts_at, ends_at, is_active, priority_order)
         VALUES (:id, :title, :sub, :msg, :img, :ptype, :cta, :tview, :trig, :delay, :aud, :sa, :ea, :act, :prio)
         ON DUPLICATE KEY UPDATE
          title = VALUES(title), subtitle = VALUES(subtitle), message = VALUES(message),
          image_url = VALUES(image_url), popup_type = VALUES(popup_type), cta_label = VALUES(cta_label),
          target_view = VALUES(target_view), display_trigger = VALUES(display_trigger),
          delay_seconds = VALUES(delay_seconds), target_audience = VALUES(target_audience),
          starts_at = VALUES(starts_at), ends_at = VALUES(ends_at),
          is_active = VALUES(is_active), priority_order = VALUES(priority_order)'
    )->execute([
        ':id' => substr($id, 0, 64),
        ':title' => substr((string)($p['title'] ?? 'Aviso Promocional'), 0, 120),
        ':sub' => substr((string)($p['subtitle'] ?? ''), 0, 180),
        ':msg' => substr((string)($p['message'] ?? ''), 0, 600),
        ':img' => !empty($p['imageUrl']) ? substr((string)$p['imageUrl'], 0, 300) : null,
        ':ptype' => $popupType,
        ':cta' => substr((string)($p['ctaLabel'] ?? 'Abrir Promoção'), 0, 40),
        ':tview' => $targetView,
        ':trig' => $trigger,
        ':delay' => max(0, min(60, (int)($p['delaySeconds'] ?? 1))),
        ':aud' => $audience,
        ':sa' => $startsAt,
        ':ea' => $endsAt,
        ':act' => isset($p['isActive']) ? (!empty($p['isActive']) ? 1 : 0) : 1,
        ':prio' => max(1, min(99, (int)($p['priorityOrder'] ?? 1))),
    ]);

    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SAVE_POPUP', 'promo_popups', $id, "Configurou popup ({$trigger}) " . ($p['title'] ?? $id));
    jsonResponse(['ok' => true]);
}

if ($action === 'delete_popup' && $method === 'POST') {
    $input = getJsonInput();
    $id = trim((string)($input['id'] ?? ''));
    $pdo->prepare('DELETE FROM promo_popups WHERE id = :id')->execute([':id' => $id]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'DELETE_POPUP', 'promo_popups', $id, 'Removeu popup ' . $id);
    jsonResponse(['ok' => true]);
}

if ($action === 'save_theme' && $method === 'POST') {
    $input = getJsonInput();
    $themeId = preg_replace('/[^a-z0-9-]/', '', strtolower(trim((string)($input['themeId'] ?? 'aurum-obsidian'))));
    $allowedThemes = [
        'aurum-obsidian', 'crimson-dragon', 'jade-emperor', 'sapphire-palace',
        'neon-macau', 'fortunetiger-red', 'cyber-shanghai', 'royal-bronze',
        'emerald-fortune', 'ruby-phoenix', 'midnight-violet', 'carbon-gold',
    ];
    if (!in_array($themeId, $allowedThemes, true)) {
        jsonError('Tema inválido.');
    }
    $pdo->prepare('UPDATE platform_settings SET active_theme = :theme WHERE setting_key = "global"')
        ->execute([':theme' => $themeId]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'CHANGE_THEME', 'platform_settings', 'global', 'Alterou tema visual da plataforma para ' . $themeId);
    jsonResponse(['ok' => true, 'activeTheme' => $themeId]);
}

if ($action === 'publish_notification' && $method === 'POST') {
    $n = getJsonInput();
    $cat = in_array($n['category'] ?? 'promo', ['promo', 'system', 'agency'], true) ? $n['category'] : 'promo';
    $pdo->prepare(
        'INSERT INTO notifications (title, message, target_uid, category, is_active) VALUES (:title, :msg, "ALL", :cat, 1)'
    )->execute([
        ':title' => substr((string)($n['title'] ?? 'Aviso'), 0, 100),
        ':msg' => substr((string)($n['message'] ?? ''), 0, 400),
        ':cat' => $cat,
    ]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'PUBLISH_NOTIFICATION', 'notifications', 'ALL', 'Publicou aviso global: ' . ($n['title'] ?? ''));
    jsonResponse(['ok' => true]);
}

if ($action === 'save_permission' && $method === 'POST') {
    $p = getJsonInput();
    $roleId = (string)($p['roleId'] ?? '');
    if (!in_array($roleId, ['player', 'affiliate', 'agent', 'admin'], true)) {
        jsonError('Função inválida.');
    }
    $pdo->prepare(
        'UPDATE permissions SET can_manage_users = :u, can_manage_agents = :a, can_manage_games = :g,
                                can_manage_banners = :b, can_view_audit_logs = :l, can_edit_settings = :s
         WHERE role_id = :rid'
    )->execute([
        ':u' => !empty($p['canManageUsers']) ? 1 : 0,
        ':a' => !empty($p['canManageAgents']) ? 1 : 0,
        ':g' => !empty($p['canManageGames']) ? 1 : 0,
        ':b' => !empty($p['canManageBanners']) ? 1 : 0,
        ':l' => !empty($p['canViewAuditLogs']) ? 1 : 0,
        ':s' => !empty($p['canEditSettings']) ? 1 : 0,
        ':rid' => $roleId,
    ]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'UPDATE_PERMISSIONS', 'permissions', $roleId, "Atualizou permissões de {$roleId}");
    jsonResponse(['ok' => true]);
}

if ($action === 'save_settings' && $method === 'POST') {
    $s = getJsonInput();
    $existing = $pdo->query('SELECT * FROM platform_settings WHERE setting_key = "global" LIMIT 1')->fetch();

    $fbCapiEnc = $existing['fb_capi_token_enc'] ?? null;
    if (!empty($s['clearFbCapiToken'])) {
        $fbCapiEnc = null;
    } elseif (isset($s['fbCapiToken']) && trim((string)$s['fbCapiToken']) !== '' && !isMaskedSecretPlaceholder((string)$s['fbCapiToken'])) {
        $fbCapiEnc = encryptGatewaySecret(trim((string)$s['fbCapiToken']));
    }

    $globalRtp = min(99.5, max(70.0, round((float)($s['globalRtpPercent'] ?? ($existing['global_rtp_percent'] ?? 96.5)), 2)));
    $rolloverMult = min(20.0, max(0.5, round((float)($s['rolloverMultiplier'] ?? ($existing['rollover_multiplier'] ?? 2.0)), 2)));
    $firstDepPct = min(500.0, max(0.0, round((float)($s['firstDepositBonusPercent'] ?? ($existing['first_deposit_bonus_percent'] ?? 100.0)), 2)));
    $reloadDepPct = min(300.0, max(0.0, round((float)($s['reloadDepositBonusPercent'] ?? ($existing['reload_deposit_bonus_percent'] ?? 25.0)), 2)));
    $bonusMaxCap = max(0.0, round((float)($s['depositBonusMaxCredits'] ?? ($existing['deposit_bonus_max_credits'] ?? 50000.0)), 2));

    $cpaMinDep = max(1.0, round((float)($s['cpaMinDeposit'] ?? ($existing['cpa_min_deposit'] ?? 20.0)), 2));
    $cpaN1 = max(0.0, round((float)($s['cpaN1Amount'] ?? ($existing['cpa_n1_amount'] ?? 20.0)), 2));
    $cpaN2 = max(0.0, round((float)($s['cpaN2Amount'] ?? ($existing['cpa_n2_amount'] ?? 8.0)), 2));
    $cpaN3 = max(0.0, round((float)($s['cpaN3Amount'] ?? ($existing['cpa_n3_amount'] ?? 4.0)), 2));

    $fbPixelId = preg_replace('/[^0-9]/', '', (string)($s['fbPixelId'] ?? ($existing['fb_pixel_id'] ?? '')));
    $fbTestCode = substr(trim((string)($s['fbTestEventCode'] ?? ($existing['fb_test_event_code'] ?? ''))), 0, 60);
    $activeTheme = preg_replace('/[^a-z0-9-]/', '', strtolower((string)($s['activeTheme'] ?? ($existing['active_theme'] ?? 'aurum-obsidian')))) ?: 'aurum-obsidian';

    $pdo->prepare(
        'UPDATE platform_settings
         SET platform_name = :pname,
             welcome_bonus_credits = :wb,
             daily_reload_credits = :dr,
             maintenance_mode = :mm,
             demo_mode_enabled = :demo,
             global_rtp_percent = :rtp,
             rollover_enabled = :ren,
             rollover_multiplier = :rmult,
             deposit_bonus_enabled = :dben,
             first_deposit_bonus_percent = :fdbp,
             reload_deposit_bonus_percent = :rdbp,
             deposit_bonus_max_credits = :dbmax,
             cpa_enabled = :cpaen,
             cpa_min_deposit = :cpamin,
             cpa_n1_amount = :cpan1,
             cpa_n2_amount = :cpan2,
             cpa_n3_amount = :cpan3,
             fb_tracking_enabled = :fb_en,
             fb_pixel_id = :fb_pix,
             fb_capi_token_enc = :fb_tok,
             fb_test_event_code = :fb_test,
             active_theme = :theme,
             support_email = :se,
             announcement_ticker = :at
         WHERE setting_key = "global"'
    )->execute([
        ':pname' => substr((string)($s['platformName'] ?? ($existing['platform_name'] ?? 'AurumPlay')), 0, 60),
        ':wb' => (float)($s['welcomeBonusCredits'] ?? ($existing['welcome_bonus_credits'] ?? 10000)),
        ':dr' => (float)($s['dailyReloadCredits'] ?? ($existing['daily_reload_credits'] ?? 5000)),
        ':mm' => isset($s['maintenanceMode']) ? (!empty($s['maintenanceMode']) ? 1 : 0) : (int)($existing['maintenance_mode'] ?? 0),
        ':demo' => isset($s['demoModeEnabled']) ? (!empty($s['demoModeEnabled']) ? 1 : 0) : (int)($existing['demo_mode_enabled'] ?? 1),
        ':rtp' => $globalRtp,
        ':ren' => isset($s['rolloverEnabled']) ? (!empty($s['rolloverEnabled']) ? 1 : 0) : (int)($existing['rollover_enabled'] ?? 1),
        ':rmult' => $rolloverMult,
        ':dben' => isset($s['depositBonusEnabled']) ? (!empty($s['depositBonusEnabled']) ? 1 : 0) : (int)($existing['deposit_bonus_enabled'] ?? 1),
        ':fdbp' => $firstDepPct,
        ':rdbp' => $reloadDepPct,
        ':dbmax' => $bonusMaxCap,
        ':cpaen' => isset($s['cpaEnabled']) ? (!empty($s['cpaEnabled']) ? 1 : 0) : (int)($existing['cpa_enabled'] ?? 1),
        ':cpamin' => $cpaMinDep,
        ':cpan1' => $cpaN1,
        ':cpan2' => $cpaN2,
        ':cpan3' => $cpaN3,
        ':fb_en' => isset($s['fbTrackingEnabled']) ? (!empty($s['fbTrackingEnabled']) ? 1 : 0) : (int)($existing['fb_tracking_enabled'] ?? 0),
        ':fb_pix' => substr($fbPixelId, 0, 40),
        ':fb_tok' => $fbCapiEnc,
        ':fb_test' => $fbTestCode,
        ':theme' => substr($activeTheme, 0, 40),
        ':se' => substr((string)($s['supportEmail'] ?? ($existing['support_email'] ?? '')), 0, 160),
        ':at' => substr((string)($s['announcementTicker'] ?? ($existing['announcement_ticker'] ?? '')), 0, 240),
    ]);

    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'UPDATE_SETTINGS', 'platform_settings', 'global', "Atualizou parâmetros operacionais (RTP {$globalRtp}%, Rollover {$rolloverMult}x, CPA N1 R$ {$cpaN1})");
    $freshRow = $pdo->query('SELECT * FROM platform_settings WHERE setting_key = "global" LIMIT 1')->fetch();
    jsonResponse(['ok' => true, 'settings' => formatSettingsForAdmin($freshRow ?: null)]);
}

if ($action === 'resolve_ticket' && $method === 'POST') {
    $input = getJsonInput();
    $ticketId = (int)($input['ticketId'] ?? 0);
    $pdo->prepare('UPDATE support_tickets SET status = "resolved" WHERE id = :id')->execute([':id' => $ticketId]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'RESOLVE_TICKET', 'support_tickets', (string)$ticketId, 'Resolveu chamado #' . $ticketId);
    jsonResponse(['ok' => true]);
}

if ($action === 'sync_catalog' && $method === 'POST') {
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SYNC_DEFAULT_CATALOG', 'catalog', 'global', 'Verificou integridade do catálogo MySQL');
    jsonResponse(['ok' => true]);
}

if ($action === 'gateways' && $method === 'GET') {
    $rows = $pdo->query('SELECT * FROM payment_gateways ORDER BY priority_order ASC, name ASC')->fetchAll();
    jsonResponse(['gateways' => array_map('formatGatewayForAdmin', $rows)]);
}

if ($action === 'save_gateway' && $method === 'POST') {
    $g = getJsonInput();
    $gatewayId = preg_replace('/[^a-z0-9_-]/', '', strtolower(trim((string)($g['id'] ?? ''))));
    $allowedIds = ['suitpay', 'paggue', 'digitopay', 'ezzepay', 'pixup', 'bspay', 'volut', 'expfypay', 'forceonepay'];
    if (!in_array($gatewayId, $allowedIds, true)) {
        jsonError('Gateway PIX desconhecido.');
    }

    $stmt = $pdo->prepare('SELECT * FROM payment_gateways WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $gatewayId]);
    $existing = $stmt->fetch();
    if (!$existing) {
        jsonError('Registro do gateway não encontrado no banco. Importe o database.sql atualizado.', 404);
    }

    $environment = ($g['environment'] ?? $existing['environment']) === 'production' ? 'production' : 'sandbox';
    $isActive = !empty($g['isActive']) ? 1 : 0;
    $isDefault = !empty($g['isDefault']) ? 1 : 0;
    $minAmount = max(1, round((float)($g['minAmount'] ?? $existing['min_amount']), 2));
    $maxAmount = max($minAmount, round((float)($g['maxAmount'] ?? $existing['max_amount']), 2));
    $feePercent = min(50, max(0, round((float)($g['feePercent'] ?? $existing['fee_percent']), 2)));
    $priorityOrder = max(1, min(99, (int)($g['priorityOrder'] ?? $existing['priority_order'])));

    $apiBaseUrl = trim((string)($g['apiBaseUrl'] ?? $existing['api_base_url']));
    if (!filter_var($apiBaseUrl, FILTER_VALIDATE_URL)) {
        jsonError('URL base da API inválida.');
    }

    $newClientIdEnc = $existing['client_id_enc'];
    if (isset($g['clientId']) && !isMaskedSecretPlaceholder((string)$g['clientId'])) {
        $newClientIdEnc = encryptGatewaySecret((string)$g['clientId']);
    }

    $newClientSecretEnc = $existing['client_secret_enc'];
    if (isset($g['clientSecret']) && !isMaskedSecretPlaceholder((string)$g['clientSecret'])) {
        $newClientSecretEnc = encryptGatewaySecret((string)$g['clientSecret']);
    }

    $newApiKeyEnc = $existing['api_key_enc'];
    if (isset($g['apiKey']) && !isMaskedSecretPlaceholder((string)$g['apiKey'])) {
        $newApiKeyEnc = encryptGatewaySecret((string)$g['apiKey']);
    }

    $newWebhookSecretEnc = $existing['webhook_secret_enc'];
    if (isset($g['webhookSecret']) && !isMaskedSecretPlaceholder((string)$g['webhookSecret'])) {
        $newWebhookSecretEnc = encryptGatewaySecret((string)$g['webhookSecret']);
    }

    $pixKeyOrAccount = substr(trim((string)($g['pixKeyOrAccount'] ?? '')), 0, 140);
    $extraJson = json_encode(['pixKeyOrAccount' => $pixKeyOrAccount], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    $candidateRow = array_merge($existing, [
        'client_id_enc' => $newClientIdEnc,
        'client_secret_enc' => $newClientSecretEnc,
        'api_key_enc' => $newApiKeyEnc,
        'webhook_secret_enc' => $newWebhookSecretEnc,
    ]);

    if ($isActive === 1 && $environment === 'production' && !hasRequiredGatewayCredentials($candidateRow)) {
        jsonError('Preencha as credenciais obrigatórias antes de ativar este gateway em modo Produção.');
    }

    $pdo->beginTransaction();
    try {
        if ($isDefault === 1) {
            $pdo->exec('UPDATE payment_gateways SET is_default = 0');
        }

        $upd = $pdo->prepare(
            'UPDATE payment_gateways
             SET environment = :env,
                 is_active = :act,
                 is_default = :def,
                 priority_order = :prio,
                 min_amount = :min_a,
                 max_amount = :max_a,
                 fee_percent = :fee,
                 api_base_url = :url,
                 client_id_enc = :cid,
                 client_secret_enc = :csec,
                 api_key_enc = :akey,
                 webhook_secret_enc = :wsec,
                 extra_config_json = :extra
             WHERE id = :id'
        );
        $upd->execute([
            ':env' => $environment,
            ':act' => $isActive,
            ':def' => $isDefault,
            ':prio' => $priorityOrder,
            ':min_a' => $minAmount,
            ':max_a' => $maxAmount,
            ':fee' => $feePercent,
            ':url' => substr($apiBaseUrl, 0, 255),
            ':cid' => $newClientIdEnc,
            ':csec' => $newClientSecretEnc,
            ':akey' => $newApiKeyEnc,
            ':wsec' => $newWebhookSecretEnc,
            ':extra' => $extraJson,
            ':id' => $gatewayId,
        ]);

        writeAuditLog(
            $pdo,
            $admin['uid'],
            $admin['email'],
            'SAVE_GATEWAY',
            'payment_gateways',
            $gatewayId,
            "Configurou {$existing['name']} ({$environment}, ativo=" . ($isActive ? 'sim' : 'não') . ($isDefault ? ', padrão' : '') . ')'
        );
        $pdo->commit();

        $fresh = $pdo->prepare('SELECT * FROM payment_gateways WHERE id = :id LIMIT 1');
        $fresh->execute([':id' => $gatewayId]);
        $row = $fresh->fetch();
        jsonResponse(['ok' => true, 'gateway' => $row ? formatGatewayForAdmin($row) : null]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao salvar gateway: ' . $e->getMessage(), 500);
    }
}

if ($action === 'toggle_gateway' && $method === 'POST') {
    $input = getJsonInput();
    $gatewayId = preg_replace('/[^a-z0-9_-]/', '', strtolower(trim((string)($input['gatewayId'] ?? ''))));
    $stmt = $pdo->prepare('SELECT * FROM payment_gateways WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $gatewayId]);
    $row = $stmt->fetch();
    if (!$row) {
        jsonError('Gateway não encontrado.', 404);
    }

    $setDefault = !empty($input['setDefault']);
    $isActive = array_key_exists('isActive', $input) ? (!empty($input['isActive']) ? 1 : 0) : (int)$row['is_active'];

    if ($isActive === 1 && $row['environment'] === 'production' && !hasRequiredGatewayCredentials($row)) {
        jsonError('Configure as credenciais obrigatórias antes de ativar em Produção.');
    }

    $pdo->beginTransaction();
    try {
        if ($setDefault) {
            $pdo->exec('UPDATE payment_gateways SET is_default = 0');
            $pdo->prepare('UPDATE payment_gateways SET is_default = 1, is_active = :act WHERE id = :id')
                ->execute([':act' => max($isActive, 1), ':id' => $gatewayId]);
            writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SET_DEFAULT_GATEWAY', 'payment_gateways', $gatewayId, "Definiu {$row['name']} como gateway PIX padrão");
        } else {
            $pdo->prepare('UPDATE payment_gateways SET is_active = :act WHERE id = :id')
                ->execute([':act' => $isActive, ':id' => $gatewayId]);
            writeAuditLog($pdo, $admin['uid'], $admin['email'], 'TOGGLE_GATEWAY', 'payment_gateways', $gatewayId, ($isActive ? 'Ativou' : 'Desativou') . " gateway {$row['name']}");
        }
        $pdo->commit();
        jsonResponse(['ok' => true]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao atualizar status do gateway.', 500);
    }
}

if ($action === 'test_gateway' && $method === 'POST') {
    $input = getJsonInput();
    $gatewayId = preg_replace('/[^a-z0-9_-]/', '', strtolower(trim((string)($input['gatewayId'] ?? ''))));
    $stmt = $pdo->prepare('SELECT * FROM payment_gateways WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $gatewayId]);
    $row = $stmt->fetch();
    if (!$row) {
        jsonError('Gateway não encontrado.', 404);
    }

    $result = testGatewayConnection($row);
    $pdo->prepare('UPDATE payment_gateways SET last_tested_at = NOW(), last_test_status = :st WHERE id = :id')
        ->execute([':st' => substr($result['message'], 0, 120), ':id' => $gatewayId]);

    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'TEST_GATEWAY', 'payment_gateways', $gatewayId, $result['message']);
    jsonResponse([
        'ok' => $result['ok'],
        'message' => $result['message'],
    ]);
}

if ($action === 'providers' && $method === 'GET') {
    $rows = $pdo->query('SELECT * FROM game_providers ORDER BY priority_order ASC, name ASC')->fetchAll();
    jsonResponse(['providers' => array_map('formatProviderForAdmin', $rows)]);
}

if ($action === 'save_provider' && $method === 'POST') {
    $p = getJsonInput();
    $providerId = preg_replace('/[^a-z0-9_-]/', '', strtolower(trim((string)($p['id'] ?? ''))));
    if (!in_array($providerId, getAllowedGameProviderIds(), true)) {
        jsonError('Fornecedor de jogos desconhecido.');
    }

    $stmt = $pdo->prepare('SELECT * FROM game_providers WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $providerId]);
    $existing = $stmt->fetch();
    if (!$existing) {
        jsonError('Fornecedor não encontrado no banco. Importe o database.sql atualizado.', 404);
    }

    $environment = ($p['environment'] ?? $existing['environment']) === 'production' ? 'production' : 'sandbox';
    $isActive = !empty($p['isActive']) ? 1 : 0;
    $rtpOverride = min(99.5, max(70, round((float)($p['rtpOverride'] ?? $existing['rtp_override']), 2)));
    $ggrFeePercent = min(10.0, max(5.0, round((float)($p['ggrFeePercent'] ?? ($existing['ggr_fee_percent'] ?? 7.5)), 2)));
    $priorityOrder = max(1, min(99, (int)($p['priorityOrder'] ?? $existing['priority_order'])));

    try {
        $apiBaseUrl = validateSafeExternalEndpoint((string)($p['apiBaseUrl'] ?? $existing['api_base_url']));
    } catch (Throwable $e) {
        jsonError($e->getMessage(), 400);
    }

    $launchEndpoint = normalizeEndpointPath((string)($p['launchEndpoint'] ?? $existing['launch_endpoint']), '/game/launch');
    $gamesListEndpoint = normalizeEndpointPath((string)($p['gamesListEndpoint'] ?? $existing['games_list_endpoint']), '/games');

    $newAgentCodeEnc = $existing['agent_code_enc'];
    if (isset($p['agentCode']) && !isMaskedSecretPlaceholder((string)$p['agentCode'])) {
        $newAgentCodeEnc = encryptGatewaySecret((string)$p['agentCode']);
    }

    $newAgentTokenEnc = $existing['agent_token_enc'];
    if (isset($p['agentToken']) && !isMaskedSecretPlaceholder((string)$p['agentToken'])) {
        $newAgentTokenEnc = encryptGatewaySecret((string)$p['agentToken']);
    }

    $newSecretKeyEnc = $existing['secret_key_enc'];
    if (isset($p['secretKey']) && !isMaskedSecretPlaceholder((string)$p['secretKey'])) {
        $newSecretKeyEnc = encryptGatewaySecret((string)$p['secretKey']);
    }

    $newCallbackTokenEnc = $existing['callback_token_enc'];
    if (isset($p['callbackToken']) && !isMaskedSecretPlaceholder((string)$p['callbackToken'])) {
        $newCallbackTokenEnc = encryptGatewaySecret((string)$p['callbackToken']);
    }

    $currency = strtoupper(substr(preg_replace('/[^A-Za-z]/', '', (string)($p['operatorCurrency'] ?? 'BRL')), 0, 5)) ?: 'BRL';
    $extraJson = json_encode(['currency' => $currency], JSON_UNESCAPED_SLASHES);

    $candidate = array_merge($existing, [
        'agent_code_enc' => $newAgentCodeEnc,
        'agent_token_enc' => $newAgentTokenEnc,
        'secret_key_enc' => $newSecretKeyEnc,
        'callback_token_enc' => $newCallbackTokenEnc,
    ]);

    if ($isActive === 1 && $environment === 'production' && !hasRequiredProviderCredentials($candidate)) {
        jsonError('Informe as credenciais obrigatórias antes de ativar este fornecedor em Produção.');
    }

    $pdo->prepare(
        'UPDATE game_providers
         SET environment = :env,
             is_active = :act,
             priority_order = :prio,
             rtp_override = :rtp,
             ggr_fee_percent = :ggr,
             api_base_url = :url,
             launch_endpoint = :lep,
             games_list_endpoint = :gep,
             agent_code_enc = :acode,
             agent_token_enc = :atoken,
             secret_key_enc = :skey,
             callback_token_enc = :ctoken,
             extra_config_json = :extra
         WHERE id = :id'
    )->execute([
        ':env' => $environment,
        ':act' => $isActive,
        ':prio' => $priorityOrder,
        ':rtp' => $rtpOverride,
        ':ggr' => $ggrFeePercent,
        ':url' => $apiBaseUrl,
        ':lep' => $launchEndpoint,
        ':gep' => $gamesListEndpoint,
        ':acode' => $newAgentCodeEnc,
        ':atoken' => $newAgentTokenEnc,
        ':skey' => $newSecretKeyEnc,
        ':ctoken' => $newCallbackTokenEnc,
        ':extra' => $extraJson,
        ':id' => $providerId,
    ]);

    writeAuditLog(
        $pdo,
        $admin['uid'],
        $admin['email'],
        'SAVE_GAME_PROVIDER',
        'game_providers',
        $providerId,
        "Configurou {$existing['name']} ({$environment}, ativo=" . ($isActive ? 'sim' : 'não') . ')'
    );

    $fresh = $pdo->prepare('SELECT * FROM game_providers WHERE id = :id LIMIT 1');
    $fresh->execute([':id' => $providerId]);
    $row = $fresh->fetch();
    jsonResponse(['ok' => true, 'provider' => $row ? formatProviderForAdmin($row) : null]);
}

if ($action === 'toggle_provider' && $method === 'POST') {
    $input = getJsonInput();
    $providerId = preg_replace('/[^a-z0-9_-]/', '', strtolower(trim((string)($input['providerId'] ?? ''))));
    $stmt = $pdo->prepare('SELECT * FROM game_providers WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $providerId]);
    $row = $stmt->fetch();
    if (!$row) {
        jsonError('Fornecedor não encontrado.', 404);
    }

    $isActive = !empty($input['isActive']) ? 1 : 0;
    if ($isActive === 1 && $row['environment'] === 'production' && !hasRequiredProviderCredentials($row)) {
        jsonError('Configure as credenciais obrigatórias antes de ativar em Produção.');
    }

    $pdo->prepare('UPDATE game_providers SET is_active = :act WHERE id = :id')
        ->execute([':act' => $isActive, ':id' => $providerId]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'TOGGLE_GAME_PROVIDER', 'game_providers', $providerId, ($isActive ? 'Ativou' : 'Desativou') . " {$row['name']}");
    jsonResponse(['ok' => true]);
}

if ($action === 'test_provider' && $method === 'POST') {
    $input = getJsonInput();
    $providerId = preg_replace('/[^a-z0-9_-]/', '', strtolower(trim((string)($input['providerId'] ?? ''))));
    $stmt = $pdo->prepare('SELECT * FROM game_providers WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $providerId]);
    $row = $stmt->fetch();
    if (!$row) {
        jsonError('Fornecedor não encontrado.', 404);
    }

    $result = testGameProviderConnection($row);
    $pdo->prepare('UPDATE game_providers SET last_synced_at = NOW(), last_sync_status = :st WHERE id = :id')
        ->execute([':st' => substr($result['message'], 0, 140), ':id' => $providerId]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'TEST_GAME_PROVIDER', 'game_providers', $providerId, $result['message']);
    jsonResponse(['ok' => $result['ok'], 'message' => $result['message']]);
}

if ($action === 'sync_provider_games' && $method === 'POST') {
    $input = getJsonInput();
    $providerId = preg_replace('/[^a-z0-9_-]/', '', strtolower(trim((string)($input['providerId'] ?? ''))));
    $stmt = $pdo->prepare('SELECT * FROM game_providers WHERE id = :id LIMIT 1');
    $stmt->execute([':id' => $providerId]);
    $row = $stmt->fetch();
    if (!$row) {
        jsonError('Fornecedor não encontrado.', 404);
    }

    try {
        $syncRes = syncProviderGamesCatalog($row, $pdo);
        $msg = "Sincronizados {$syncRes['count']} jogos de {$row['name']}";
        $pdo->prepare('UPDATE game_providers SET is_active = 1, last_synced_at = NOW(), last_sync_status = :st WHERE id = :id')
            ->execute([':st' => substr($msg, 0, 140), ':id' => $providerId]);
        writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SYNC_PROVIDER_GAMES', 'game_providers', $providerId, $msg);
        jsonResponse(['ok' => true, 'count' => $syncRes['count'], 'message' => $msg]);
    } catch (Throwable $e) {
        jsonError($e->getMessage(), 400);
    }
}

if ($action === 'save_roulette_config' && $method === 'POST') {
    $r = getJsonInput();
    $slices = is_array($r['slices'] ?? null) ? $r['slices'] : getDefaultRouletteSlices();
    $cleanSlices = [];
    foreach (array_slice($slices, 0, 12) as $sl) {
        $cleanSlices[] = [
            'label' => substr((string)($sl['label'] ?? 'Prêmio'), 0, 24),
            'value' => round((float)($sl['value'] ?? 10), 2),
            'color' => preg_match('/^#[0-9A-Fa-f]{6}$/', (string)($sl['color'] ?? '')) ? (string)$sl['color'] : '#DC2626',
        ];
    }
    if (count($cleanSlices) < 4) {
        $cleanSlices = getDefaultRouletteSlices();
    }

    $target = max(10.0, round((float)($r['targetAmount'] ?? 100), 2));
    $initMin = min($target - 1.0, max(1.0, round((float)($r['initialMinAmount'] ?? 93.5), 2)));
    $initMax = min($target - 0.5, max($initMin, round((float)($r['initialMaxAmount'] ?? 96.8), 2)));
    $helpMin = max(0.10, round((float)($r['inviteHelpMin'] ?? 1.2), 2));
    $helpMax = max($helpMin, round((float)($r['inviteHelpMax'] ?? 3.5), 2));

    $pdo->prepare(
        'INSERT INTO roulette_config
         (config_key, is_active, title, subtitle, currency_label, target_amount, reward_credits,
          initial_min_amount, initial_max_amount, invite_help_min, invite_help_max, share_boost_amount,
          free_spins_per_cycle, cycle_hours, rollover_multiplier, require_approval, slices_json)
         VALUES ("global", :act, :title, :sub, :curr, :tgt, :rew, :imin, :imax, :hmin, :hmax, :sboost, :spins, :hrs, :roll, :req, :slices)
         ON DUPLICATE KEY UPDATE
          is_active = VALUES(is_active), title = VALUES(title), subtitle = VALUES(subtitle),
          currency_label = VALUES(currency_label), target_amount = VALUES(target_amount),
          reward_credits = VALUES(reward_credits), initial_min_amount = VALUES(initial_min_amount),
          initial_max_amount = VALUES(initial_max_amount), invite_help_min = VALUES(invite_help_min),
          invite_help_max = VALUES(invite_help_max), share_boost_amount = VALUES(share_boost_amount),
          free_spins_per_cycle = VALUES(free_spins_per_cycle), cycle_hours = VALUES(cycle_hours),
          rollover_multiplier = VALUES(rollover_multiplier), require_approval = VALUES(require_approval),
          slices_json = VALUES(slices_json)'
    )->execute([
        ':act' => !empty($r['isActive']) ? 1 : 0,
        ':title' => substr((string)($r['title'] ?? 'Roleta da Fortuna R$ 100'), 0, 100),
        ':sub' => substr((string)($r['subtitle'] ?? ''), 0, 200),
        ':curr' => substr((string)($r['currencyLabel'] ?? 'R$'), 0, 12),
        ':tgt' => $target,
        ':rew' => max(100.0, round((float)($r['rewardCredits'] ?? 10000), 2)),
        ':imin' => $initMin,
        ':imax' => $initMax,
        ':hmin' => $helpMin,
        ':hmax' => $helpMax,
        ':sboost' => max(0.10, round((float)($r['shareBoostAmount'] ?? 1.5), 2)),
        ':spins' => max(1, min(20, (int)($r['freeSpinsPerCycle'] ?? 3))),
        ':hrs' => max(1, min(720, (int)($r['cycleHours'] ?? 24))),
        ':roll' => max(0.0, min(30.0, round((float)($r['rolloverMultiplier'] ?? 2.0), 2))),
        ':req' => !empty($r['requireApproval']) ? 1 : 0,
        ':slices' => json_encode($cleanSlices, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
    ]);

    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SAVE_ROULETTE_CONFIG', 'roulette_config', 'global', 'Atualizou configuração da Roleta da Fortuna');
    jsonResponse(['ok' => true, 'rouletteConfig' => getRouletteConfig($pdo)]);
}

if ($action === 'save_promo_event' && $method === 'POST') {
    $e = getJsonInput();
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($e['id'] ?? ('evt-' . time())));
    $targetAction = in_array($e['targetAction'] ?? 'claim', ['roulette', 'deposit', 'agency', 'claim'], true)
        ? (string)$e['targetAction']
        : 'claim';

    $pdo->prepare(
        'INSERT INTO promo_events (id, title, subtitle, description, badge_text, reward_credits, min_deposit, target_action, is_active, sort_order)
         VALUES (:id, :title, :sub, :desc, :badge, :rew, :mdep, :act, :isact, :ord)
         ON DUPLICATE KEY UPDATE
          title = VALUES(title), subtitle = VALUES(subtitle), description = VALUES(description),
          badge_text = VALUES(badge_text), reward_credits = VALUES(reward_credits),
          min_deposit = VALUES(min_deposit), target_action = VALUES(target_action),
          is_active = VALUES(is_active), sort_order = VALUES(sort_order)'
    )->execute([
        ':id' => substr($id, 0, 64),
        ':title' => substr((string)($e['title'] ?? 'Novo Evento'), 0, 100),
        ':sub' => substr((string)($e['subtitle'] ?? ''), 0, 160),
        ':desc' => substr((string)($e['description'] ?? ''), 0, 400),
        ':badge' => substr((string)($e['badgeText'] ?? 'EVENTO'), 0, 40),
        ':rew' => max(0.0, round((float)($e['rewardCredits'] ?? 1000), 2)),
        ':mdep' => max(0.0, round((float)($e['minDeposit'] ?? 0), 2)),
        ':act' => $targetAction,
        ':isact' => isset($e['isActive']) ? (!empty($e['isActive']) ? 1 : 0) : 1,
        ':ord' => (int)($e['sortOrder'] ?? 1),
    ]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SAVE_PROMO_EVENT', 'promo_events', $id, 'Salvou evento ' . ($e['title'] ?? $id));
    jsonResponse(['ok' => true]);
}

if ($action === 'delete_promo_event' && $method === 'POST') {
    $input = getJsonInput();
    $id = trim((string)($input['id'] ?? ''));
    $pdo->prepare('DELETE FROM promo_events WHERE id = :id')->execute([':id' => $id]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'DELETE_PROMO_EVENT', 'promo_events', $id, 'Removeu evento ' . $id);
    jsonResponse(['ok' => true]);
}

if ($action === 'save_promo_task' && $method === 'POST') {
    $t = getJsonInput();
    $id = preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($t['id'] ?? ('task-' . time())));
    $allowedTypes = ['daily_checkin', 'invite_friends', 'wager_volume', 'play_rounds', 'first_deposit'];
    $taskType = in_array($t['taskType'] ?? 'daily_checkin', $allowedTypes, true) ? (string)$t['taskType'] : 'daily_checkin';

    $pdo->prepare(
        'INSERT INTO promo_tasks (id, title, description, task_type, target_value, reward_credits, is_daily, is_active, sort_order)
         VALUES (:id, :title, :desc, :ttype, :tval, :rew, :daily, :act, :ord)
         ON DUPLICATE KEY UPDATE
          title = VALUES(title), description = VALUES(description), task_type = VALUES(task_type),
          target_value = VALUES(target_value), reward_credits = VALUES(reward_credits),
          is_daily = VALUES(is_daily), is_active = VALUES(is_active), sort_order = VALUES(sort_order)'
    )->execute([
        ':id' => substr($id, 0, 64),
        ':title' => substr((string)($t['title'] ?? 'Nova Tarefa'), 0, 100),
        ':desc' => substr((string)($t['description'] ?? ''), 0, 260),
        ':ttype' => $taskType,
        ':tval' => max(1.0, round((float)($t['targetValue'] ?? 1), 2)),
        ':rew' => max(10.0, round((float)($t['rewardCredits'] ?? 500), 2)),
        ':daily' => !empty($t['isDaily']) ? 1 : 0,
        ':act' => isset($t['isActive']) ? (!empty($t['isActive']) ? 1 : 0) : 1,
        ':ord' => (int)($t['sortOrder'] ?? 1),
    ]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SAVE_PROMO_TASK', 'promo_tasks', $id, 'Salvou tarefa ' . ($t['title'] ?? $id));
    jsonResponse(['ok' => true]);
}

if ($action === 'delete_promo_task' && $method === 'POST') {
    $input = getJsonInput();
    $id = trim((string)($input['id'] ?? ''));
    $pdo->prepare('DELETE FROM promo_tasks WHERE id = :id')->execute([':id' => $id]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'DELETE_PROMO_TASK', 'promo_tasks', $id, 'Removeu tarefa ' . $id);
    jsonResponse(['ok' => true]);
}

if ($action === 'save_vip_tier' && $method === 'POST') {
    $v = getJsonInput();
    $level = max(1, min(20, (int)($v['level'] ?? 1)));
    $color = preg_match('/^#[0-9A-Fa-f]{6}$/', (string)($v['colorHex'] ?? '')) ? (string)$v['colorHex'] : '#D4AF37';

    $pdo->prepare(
        'INSERT INTO vip_tiers (level, name, min_wagered, level_up_bonus, rebate_percent, weekly_bonus, color_hex, is_active)
         VALUES (:lvl, :name, :minw, :lbonus, :reb, :wbonus, :col, :act)
         ON DUPLICATE KEY UPDATE
          name = VALUES(name), min_wagered = VALUES(min_wagered), level_up_bonus = VALUES(level_up_bonus),
          rebate_percent = VALUES(rebate_percent), weekly_bonus = VALUES(weekly_bonus),
          color_hex = VALUES(color_hex), is_active = VALUES(is_active)'
    )->execute([
        ':lvl' => $level,
        ':name' => substr((string)($v['name'] ?? "VIP {$level}"), 0, 60),
        ':minw' => max(0.0, round((float)($v['minWagered'] ?? 0), 2)),
        ':lbonus' => max(0.0, round((float)($v['levelUpBonus'] ?? 0), 2)),
        ':reb' => min(15.0, max(0.0, round((float)($v['rebatePercent'] ?? 0.5), 2))),
        ':wbonus' => max(0.0, round((float)($v['weeklyBonus'] ?? 0), 2)),
        ':col' => $color,
        ':act' => isset($v['isActive']) ? (!empty($v['isActive']) ? 1 : 0) : 1,
    ]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SAVE_VIP_TIER', 'vip_tiers', (string)$level, "Atualizou VIP {$level}");
    jsonResponse(['ok' => true]);
}

if ($action === 'save_promo_code' && $method === 'POST') {
    $c = getJsonInput();
    $code = strtoupper(preg_replace('/[^A-Z0-9_-]/', '', trim((string)($c['code'] ?? ''))));
    if (strlen($code) < 3) {
        jsonError('Código deve ter pelo menos 3 caracteres.');
    }
    $expiresAt = !empty($c['expiresAt']) ? substr((string)$c['expiresAt'], 0, 19) : null;

    $pdo->prepare(
        'INSERT INTO promo_redeem_codes (code, title, reward_credits, max_uses, expires_at, is_active)
         VALUES (:code, :title, :rew, :maxu, :exp, :act)
         ON DUPLICATE KEY UPDATE
          title = VALUES(title), reward_credits = VALUES(reward_credits),
          max_uses = VALUES(max_uses), expires_at = VALUES(expires_at), is_active = VALUES(is_active)'
    )->execute([
        ':code' => substr($code, 0, 40),
        ':title' => substr((string)($c['title'] ?? 'Código Promocional'), 0, 100),
        ':rew' => max(10.0, round((float)($c['rewardCredits'] ?? 1000), 2)),
        ':maxu' => max(1, (int)($c['maxUses'] ?? 500)),
        ':exp' => $expiresAt,
        ':act' => isset($c['isActive']) ? (!empty($c['isActive']) ? 1 : 0) : 1,
    ]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SAVE_PROMO_CODE', 'promo_redeem_codes', $code, "Configurou código {$code}");
    jsonResponse(['ok' => true]);
}

if ($action === 'delete_promo_code' && $method === 'POST') {
    $input = getJsonInput();
    $id = (int)($input['id'] ?? 0);
    $pdo->prepare('DELETE FROM promo_redeem_codes WHERE id = :id')->execute([':id' => $id]);
    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'DELETE_PROMO_CODE', 'promo_redeem_codes', (string)$id, 'Removeu código promocional #' . $id);
    jsonResponse(['ok' => true]);
}

if ($action === 'resolve_promo_claim' && $method === 'POST') {
    $input = getJsonInput();
    $claimId = (int)($input['claimId'] ?? 0);
    $decision = ($input['decision'] ?? '') === 'approve' ? 'approve' : 'reject';

    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare('SELECT * FROM promo_claims WHERE id = :id FOR UPDATE');
        $stmt->execute([':id' => $claimId]);
        $claim = $stmt->fetch();
        if (!$claim) {
            $pdo->rollBack();
            jsonError('Solicitação não encontrada.', 404);
        }
        if ($claim['status'] !== 'pending') {
            $pdo->rollBack();
            jsonError('Este bônus já foi processado.');
        }

        if ($decision === 'approve') {
            $pdo->prepare('UPDATE promo_claims SET status = "claimed", claimed_at = NOW() WHERE id = :id')
                ->execute([':id' => $claimId]);
            creditUserPromoWallet($pdo, $claim['user_uid'], (float)$claim['amount_credits'], 'Aprovação Admin · ' . $claim['title']);
            writeAuditLog($pdo, $admin['uid'], $admin['email'], 'APPROVE_PROMO_CLAIM', 'promo_claims', (string)$claimId, 'Aprovou bônus pendente #' . $claimId);
        } else {
            $pdo->prepare('UPDATE promo_claims SET status = "rejected" WHERE id = :id')
                ->execute([':id' => $claimId]);
            writeAuditLog($pdo, $admin['uid'], $admin['email'], 'REJECT_PROMO_CLAIM', 'promo_claims', (string)$claimId, 'Rejeitou bônus pendente #' . $claimId);
        }

        $pdo->commit();
        jsonResponse(['ok' => true]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError($e->getMessage(), 400);
    }
}

if ($action === 'save_mining_config' && $method === 'POST') {
    $m = getJsonInput();
    $times = sanitizeMiningTimes($m['scheduleTimes'] ?? getDefaultMiningTimes());
    $minRew = max(1.0, round((float)($m['minRewardCredits'] ?? 150), 2));
    $maxRew = max($minRew, round((float)($m['maxRewardCredits'] ?? 1200), 2));
    $duration = max(1, min(240, (int)($m['windowDurationMinutes'] ?? 30)));
    $dailyLim = max(1, min(24, (int)($m['dailyClaimLimit'] ?? 4)));
    $minDep = max(0.0, round((float)($m['minDepositRequired'] ?? 0), 2));
    $minVip = max(1, min(20, (int)($m['minVipLevel'] ?? 1)));
    $rollover = max(0.0, min(30.0, round((float)($m['rolloverMultiplier'] ?? 1.0), 2)));

    $pdo->prepare(
        'INSERT INTO mining_config
         (config_key, is_active, title, subtitle, schedule_times_json, window_duration_minutes,
          min_reward_credits, max_reward_credits, daily_claim_limit, min_deposit_required, min_vip_level, rollover_multiplier)
         VALUES ("global", :act, :title, :sub, :times, :dur, :minr, :maxr, :dlim, :mdep, :mvip, :roll)
         ON DUPLICATE KEY UPDATE
          is_active = VALUES(is_active), title = VALUES(title), subtitle = VALUES(subtitle),
          schedule_times_json = VALUES(schedule_times_json), window_duration_minutes = VALUES(window_duration_minutes),
          min_reward_credits = VALUES(min_reward_credits), max_reward_credits = VALUES(max_reward_credits),
          daily_claim_limit = VALUES(daily_claim_limit), min_deposit_required = VALUES(min_deposit_required),
          min_vip_level = VALUES(min_vip_level), rollover_multiplier = VALUES(rollover_multiplier)'
    )->execute([
        ':act' => !empty($m['isActive']) ? 1 : 0,
        ':title' => substr((string)($m['title'] ?? 'Mineração Dourada 2026'), 0, 100),
        ':sub' => substr((string)($m['subtitle'] ?? ''), 0, 200),
        ':times' => json_encode($times, JSON_UNESCAPED_UNICODE),
        ':dur' => $duration,
        ':minr' => $minRew,
        ':maxr' => $maxRew,
        ':dlim' => $dailyLim,
        ':mdep' => $minDep,
        ':mvip' => $minVip,
        ':roll' => $rollover,
    ]);

    writeAuditLog($pdo, $admin['uid'], $admin['email'], 'SAVE_MINING_CONFIG', 'mining_config', 'global', 'Programou mineração (' . implode(',', $times) . " · {$duration}m)");
    jsonResponse(['ok' => true, 'miningConfig' => getMiningConfig($pdo)]);
}

jsonError('Ação administrativa inválida.', 404);


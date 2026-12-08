<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/operations_engine.php';
sendCorsHeaders();

$pdo = getDb();
$action = $_GET['action'] ?? 'all';

if ($action === 'leaderboard') {
    $rows = $pdo->query(
        'SELECT user_uid AS uid, display_name AS displayName, virtual_score AS virtualScore,
                games_played AS gamesPlayed, biggest_multiplier AS biggestMultiplier, tier, updated_at AS updatedAt
         FROM leaderboard
         ORDER BY virtual_score DESC
         LIMIT 30'
    )->fetchAll();

    $entries = array_map(static function ($r) {
        $r['virtualScore'] = (float)$r['virtualScore'];
        $r['gamesPlayed'] = (int)$r['gamesPlayed'];
        $r['biggestMultiplier'] = (float)$r['biggestMultiplier'];
        return $r;
    }, $rows);

    jsonResponse(['entries' => $entries]);
}

$gamesRows = $pdo->query(
    'SELECT id, slug, title, subtitle, category_slug AS categorySlug, engine_type AS engineType,
            thumbnail_url AS thumbnailUrl, accent_theme AS accentTheme,
            is_popular AS isPopular, is_new AS isNew, is_active AS isActive,
            min_demo_bet AS minDemoBet, max_demo_bet AS maxDemoBet, rtp_demo AS rtpDemo,
            provider_id AS providerId, external_game_code AS externalGameCode, launch_mode AS launchMode,
            sort_order AS sortOrder, updated_at AS updatedAt
     FROM games
     ORDER BY sort_order ASC'
)->fetchAll();

$games = array_map(static function ($g) {
    $g['isPopular'] = (bool)$g['isPopular'];
    $g['isNew'] = (bool)$g['isNew'];
    $g['isActive'] = (bool)$g['isActive'];
    $g['minDemoBet'] = (float)$g['minDemoBet'];
    $g['maxDemoBet'] = (float)$g['maxDemoBet'];
    $g['rtpDemo'] = (float)$g['rtpDemo'];
    $g['sortOrder'] = (int)$g['sortOrder'];
    return $g;
}, $gamesRows);

$catsRows = $pdo->query(
    'SELECT id, slug, name, icon_name AS iconName, sort_order AS sortOrder, is_active AS isActive
     FROM game_categories
     ORDER BY sort_order ASC'
)->fetchAll();

$categories = array_map(static function ($c) {
    $c['sortOrder'] = (int)$c['sortOrder'];
    $c['isActive'] = (bool)$c['isActive'];
    return $c;
}, $catsRows);

$bannersRows = $pdo->query(
    'SELECT id, title, subtitle, cta_label AS ctaLabel, target_view AS targetView,
            image_url AS imageUrl, is_active AS isActive, sort_order AS sortOrder, updated_at AS updatedAt
     FROM banners
     ORDER BY sort_order ASC'
)->fetchAll();

$banners = array_map(static function ($b) {
    $b['isActive'] = (bool)$b['isActive'];
    $b['sortOrder'] = (int)$b['sortOrder'];
    return $b;
}, $bannersRows);

$sRow = $pdo->query('SELECT * FROM platform_settings WHERE setting_key = "global" LIMIT 1')->fetch();
$settings = formatSettingsForPublic($sRow ?: null);

$notifRows = $pdo->query(
    'SELECT id, title, message, target_uid AS targetUid, category, is_active AS isActive, created_at AS createdAt
     FROM notifications
     WHERE target_uid = "ALL" AND is_active = 1
     ORDER BY created_at DESC
     LIMIT 15'
)->fetchAll();

$notifications = array_map(static function ($n) {
    $n['id'] = (string)$n['id'];
    $n['isActive'] = (bool)$n['isActive'];
    return $n;
}, $notifRows);

$popups = [];
try {
    $popRows = $pdo->query(
        'SELECT * FROM promo_popups WHERE is_active = 1 ORDER BY priority_order ASC, updated_at DESC LIMIT 20'
    )->fetchAll();
    foreach ($popRows as $p) {
        $popups[] = [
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
    }
} catch (Throwable) {
    $popups = [];
}

jsonResponse([
    'games' => $games,
    'categories' => $categories,
    'banners' => $banners,
    'settings' => $settings,
    'notifications' => $notifications,
    'popups' => $popups,
]);


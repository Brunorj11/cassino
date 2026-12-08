<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
sendCorsHeaders();

$pdo = getDb();
$action = $_GET['action'] ?? 'dashboard';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($action === 'track_click' && $method === 'POST') {
    $input = getJsonInput();
    $code = strtoupper(preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($input['code'] ?? '')));
    $sourcePage = substr(trim((string)($input['sourcePage'] ?? 'lobby')), 0, 64);

    if (strlen($code) < 3) {
        jsonResponse(['tracked' => false]);
    }

    $stmt = $pdo->prepare('SELECT uid FROM users WHERE referral_code = :code LIMIT 1');
    $stmt->execute([':code' => $code]);
    $row = $stmt->fetch();
    $referrerUid = $row ? $row['uid'] : null;

    $ipHash = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? 'anon');
    $pdo->prepare(
        'INSERT INTO referral_clicks (code, referrer_uid, source_page, ip_hash) VALUES (:code, :ruid, :spage, :iphash)'
    )->execute([
        ':code' => substr($code, 0, 24),
        ':ruid' => $referrerUid,
        ':spage' => $sourcePage ?: 'lobby',
        ':iphash' => $ipHash,
    ]);

    jsonResponse(['tracked' => true]);
}

if ($action === 'dashboard' && $method === 'GET') {
    $user = requireAuth();
    $uid = $user['uid'];

    $refStmt = $pdo->prepare(
        'SELECT id, referrer_uid AS referrerUid, referrer_code AS referrerCode, referred_uid AS referredUid,
                referred_name AS referredName, level, status, virtual_bonus_awarded AS virtualBonusAwarded, created_at AS createdAt
         FROM referrals
         WHERE referrer_uid = :uid
         ORDER BY created_at DESC
         LIMIT 100'
    );
    $refStmt->execute([':uid' => $uid]);
    $referrals = array_map(static function ($r) {
        $r['id'] = (string)$r['id'];
        $r['level'] = (int)$r['level'];
        $r['virtualBonusAwarded'] = (float)$r['virtualBonusAwarded'];
        return $r;
    }, $refStmt->fetchAll());

    $clicksStmt = $pdo->prepare('SELECT COUNT(*) FROM referral_clicks WHERE referrer_uid = :uid OR code = :code');
    $clicksStmt->execute([':uid' => $uid, ':code' => $user['referral_code']]);
    $clicksCount = (int)$clicksStmt->fetchColumn();

    $subStmt = $pdo->prepare(
        'SELECT user_uid AS uid, display_name AS displayName, code, tier, parent_agent_uid AS parentAgentUid,
                total_referrals AS totalReferrals, total_subagents AS totalSubagents, visits_count AS visitsCount,
                conversion_rate AS conversionRate, virtual_commission_earned AS virtualCommissionEarned, status
         FROM agents
         WHERE parent_agent_uid = :uid
         LIMIT 50'
    );
    $subStmt->execute([':uid' => $uid]);
    $subagents = array_map(static function ($s) {
        $s['tier'] = (int)$s['tier'];
        $s['totalReferrals'] = (int)$s['totalReferrals'];
        $s['totalSubagents'] = (int)$s['totalSubagents'];
        $s['visitsCount'] = (int)$s['visitsCount'];
        $s['conversionRate'] = (float)$s['conversionRate'];
        $s['virtualCommissionEarned'] = (float)$s['virtualCommissionEarned'];
        return $s;
    }, $subStmt->fetchAll());

    $totalRefs = count($referrals);
    $totalSubs = count($subagents);
    $convRate = $clicksCount > 0 ? min(100, round(($totalRefs / $clicksCount) * 100, 1)) : 0.0;
    $commission = array_reduce($referrals, static fn($acc, $r) => $acc + $r['virtualBonusAwarded'], 0.0);

    $pdo->prepare(
        'INSERT INTO agents (user_uid, display_name, code, tier, parent_agent_uid, total_referrals, total_subagents, visits_count, conversion_rate, virtual_commission_earned, status)
         VALUES (:uid, :name, :code, 1, :parent, :tref, :tsub, :vis, :conv, :comm, "active")
         ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), total_referrals = VALUES(total_referrals),
                                 total_subagents = VALUES(total_subagents), visits_count = VALUES(visits_count),
                                 conversion_rate = VALUES(conversion_rate), virtual_commission_earned = VALUES(virtual_commission_earned)'
    )->execute([
        ':uid' => $uid,
        ':name' => substr($user['display_name'] ?? 'Agente', 0, 80),
        ':code' => $user['referral_code'],
        ':parent' => $user['referred_by_uid'] ?: null,
        ':tref' => $totalRefs,
        ':tsub' => $totalSubs,
        ':vis' => $clicksCount,
        ':conv' => $convRate,
        ':comm' => $commission,
    ]);

    $pdo->prepare(
        'INSERT INTO affiliates (user_uid, code, tier, total_clicks, total_signups, virtual_earned, status)
         VALUES (:uid, :code, 1, :clicks, :signups, :earned, "active")
         ON DUPLICATE KEY UPDATE total_clicks = VALUES(total_clicks), total_signups = VALUES(total_signups), virtual_earned = VALUES(virtual_earned)'
    )->execute([
        ':uid' => $uid,
        ':code' => $user['referral_code'],
        ':clicks' => $clicksCount,
        ':signups' => $totalRefs,
        ':earned' => $commission,
    ]);

    jsonResponse([
        'agent' => [
            'uid' => $uid,
            'displayName' => $user['display_name'] ?? 'Agente',
            'code' => $user['referral_code'],
            'tier' => 1,
            'parentAgentUid' => $user['referred_by_uid'] ?: '',
            'totalReferrals' => $totalRefs,
            'totalSubagents' => $totalSubs,
            'visitsCount' => $clicksCount,
            'conversionRate' => $convRate,
            'virtualCommissionEarned' => $commission,
            'status' => 'active',
        ],
        'referrals' => $referrals,
        'subagents' => $subagents,
        'clicksCount' => $clicksCount,
    ]);
}

jsonError('Ação de agência inválida.', 404);

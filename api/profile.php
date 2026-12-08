<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
sendCorsHeaders();

$pdo = getDb();
$user = requireAuth();
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($action === 'update' && ($method === 'POST' || $method === 'PUT')) {
    $input = getJsonInput();
    $displayName = trim((string)($input['displayName'] ?? ''));
    $phone = trim((string)($input['phone'] ?? ''));

    if (strlen($displayName) < 2) {
        jsonError('Informe um nome válido.');
    }

    $pdo->prepare('UPDATE profiles SET display_name = :name, phone = :phone WHERE user_uid = :uid')
        ->execute([
            ':name' => substr($displayName, 0, 80),
            ':phone' => $phone !== '' ? substr($phone, 0, 30) : null,
            ':uid' => $user['uid'],
        ]);

    $pdo->prepare('UPDATE leaderboard SET display_name = :name WHERE user_uid = :uid')
        ->execute([':name' => substr($displayName, 0, 80), ':uid' => $user['uid']]);

    jsonResponse(['ok' => true]);
}

if ($action === 'sessions' && $method === 'GET') {
    $stmt = $pdo->prepare(
        'SELECT session_id AS id, user_uid AS uid, device_label AS deviceLabel, browser_info AS browserInfo,
                is_active AS isActive, last_active_at AS lastActiveAt, created_at AS createdAt
         FROM user_sessions
         WHERE user_uid = :uid
         ORDER BY last_active_at DESC
         LIMIT 15'
    );
    $stmt->execute([':uid' => $user['uid']]);
    $rows = array_map(static function ($r) {
        $r['isActive'] = (bool)$r['isActive'];
        return $r;
    }, $stmt->fetchAll());
    jsonResponse(['sessions' => $rows]);
}

if ($action === 'revoke_session' && $method === 'POST') {
    $input = getJsonInput();
    $sessionId = trim((string)($input['sessionId'] ?? ''));
    $pdo->prepare('UPDATE user_sessions SET is_active = 0 WHERE session_id = :sid AND user_uid = :uid')
        ->execute([':sid' => $sessionId, ':uid' => $user['uid']]);
    jsonResponse(['ok' => true]);
}

jsonError('Ação de perfil inválida.', 404);

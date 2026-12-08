<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

function extractBearerToken(): ?string
{
    $header = $_SERVER['HTTP_AUTHORIZATION']
        ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
        ?? '';

    if ($header === '' && function_exists('apache_request_headers')) {
        $headers = apache_request_headers();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                if (strtolower((string)$k) === 'authorization') {
                    $header = (string)$v;
                    break;
                }
            }
        }
    }

    if (preg_match('/^Bearer\s+(.+)$/i', trim($header), $m)) {
        return trim($m[1]);
    }
    return null;
}

function createSignedToken(string $uid, string $sessionId, int $ttlSeconds = 604800): string
{
    $payload = json_encode([
        'uid' => $uid,
        'sid' => $sessionId,
        'exp' => time() + $ttlSeconds,
    ], JSON_UNESCAPED_SLASHES);

    $b64 = rtrim(strtr(base64_encode((string)$payload), '+/', '-_'), '=');
    $sig = hash_hmac('sha256', $b64, getJwtSecret(), true);
    $sigB64 = rtrim(strtr(base64_encode($sig), '+/', '-_'), '=');
    return $b64 . '.' . $sigB64;
}

function verifySignedToken(string $token): ?array
{
    $parts = explode('.', $token);
    if (count($parts) !== 2) {
        return null;
    }
    [$b64, $sigB64] = $parts;
    $expectedSig = rtrim(strtr(base64_encode(hash_hmac('sha256', $b64, getJwtSecret(), true)), '+/', '-_'), '=');
    if (!hash_equals($expectedSig, $sigB64)) {
        return null;
    }
    $decoded = base64_decode(strtr($b64, '-_', '+/'), true);
    if ($decoded === false) {
        return null;
    }
    $data = json_decode($decoded, true);
    if (!is_array($data) || empty($data['uid']) || empty($data['sid']) || empty($data['exp'])) {
        return null;
    }
    if ((int)$data['exp'] < time()) {
        return null;
    }
    return $data;
}

function getAuthenticatedUser(): ?array
{
    $token = extractBearerToken();
    if ($token === null) {
        return null;
    }
    $claims = verifySignedToken($token);
    if ($claims === null) {
        return null;
    }

    $pdo = getDb();
    $tokenHash = hash('sha256', $token);

    $stmt = $pdo->prepare(
        'SELECT u.uid, u.email, u.role, u.status, u.referral_code, u.referred_by_code, u.referred_by_uid,
                u.email_verified, u.created_at, u.updated_at,
                p.display_name, p.phone, s.session_id
         FROM user_sessions s
         INNER JOIN users u ON u.uid = s.user_uid
         LEFT JOIN profiles p ON p.user_uid = u.uid
         WHERE s.session_id = :sid
           AND s.user_uid = :uid
           AND s.token_hash = :thash
           AND s.is_active = 1
           AND s.expires_at > NOW()
         LIMIT 1'
    );
    $stmt->execute([
        ':sid' => $claims['sid'],
        ':uid' => $claims['uid'],
        ':thash' => $tokenHash,
    ]);
    $user = $stmt->fetch();
    if (!$user || $user['status'] !== 'active') {
        return null;
    }

    $upd = $pdo->prepare('UPDATE user_sessions SET last_active_at = NOW() WHERE session_id = :sid');
    $upd->execute([':sid' => $claims['sid']]);

    return $user;
}

function requireAuth(): array
{
    $user = getAuthenticatedUser();
    if ($user === null) {
        jsonError('Não autorizado. Faça login para continuar.', 401);
    }
    return $user;
}

function requireAdmin(): array
{
    $user = requireAuth();
    $pdo = getDb();
    $stmt = $pdo->prepare('SELECT id FROM admin_users WHERE user_uid = :uid LIMIT 1');
    $stmt->execute([':uid' => $user['uid']]);
    $isInAdminTable = (bool)$stmt->fetch();

    if ($user['role'] !== 'admin' && !$isInAdminTable) {
        jsonError('Acesso restrito a administradores.', 403);
    }
    return $user;
}

function formatUserProfile(array $row): array
{
    return [
        'uid' => $row['uid'],
        'displayName' => $row['display_name'] ?? 'Jogador',
        'email' => $row['email'],
        'phone' => $row['phone'] ?? '',
        'role' => $row['role'],
        'status' => $row['status'],
        'referralCode' => $row['referral_code'],
        'referredByCode' => $row['referred_by_code'] ?? '',
        'referredByUid' => $row['referred_by_uid'] ?? '',
        'emailVerified' => (bool)$row['email_verified'],
        'createdAt' => $row['created_at'],
        'updatedAt' => $row['updated_at'],
    ];
}

function formatWallet(array $row): array
{
    return [
        'uid' => $row['user_uid'],
        'balance' => (float)$row['balance'],
        'totalEarned' => (float)$row['total_earned'],
        'totalWagered' => (float)$row['total_wagered'],
        'rolloverTarget' => isset($row['rollover_target']) ? (float)$row['rollover_target'] : 0.0,
        'rolloverProgress' => isset($row['rollover_progress']) ? (float)$row['rollover_progress'] : 0.0,
        'lastDailyClaimAt' => $row['last_daily_claim_at'] ?? '',
        'updatedAt' => $row['updated_at'],
    ];
}

function writeAuditLog(PDO $pdo, string $actorUid, string $actorEmail, string $action, string $targetType, string $targetId, string $details): void
{
    $stmt = $pdo->prepare(
        'INSERT INTO audit_logs (actor_uid, actor_email, action, target_type, target_id, details)
         VALUES (:auid, :aemail, :act, :ttype, :tid, :det)'
    );
    $stmt->execute([
        ':auid' => substr($actorUid, 0, 64),
        ':aemail' => substr($actorEmail, 0, 160),
        ':act' => substr($action, 0, 80),
        ':ttype' => substr($targetType, 0, 60),
        ':tid' => substr($targetId, 0, 128),
        ':det' => substr($details, 0, 300),
    ]);
}

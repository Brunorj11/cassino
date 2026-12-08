<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/operations_engine.php';
require_once __DIR__ . '/promotions_engine.php';
sendCorsHeaders();

$pdo = getDb();
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function fetchProfileAndWallet(PDO $pdo, string $uid): array
{
    $uStmt = $pdo->prepare(
        'SELECT u.*, p.display_name, p.phone
         FROM users u
         LEFT JOIN profiles p ON p.user_uid = u.uid
         WHERE u.uid = :uid LIMIT 1'
    );
    $uStmt->execute([':uid' => $uid]);
    $uRow = $uStmt->fetch();

    $wStmt = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uid LIMIT 1');
    $wStmt->execute([':uid' => $uid]);
    $wRow = $wStmt->fetch();

    return [
        'profile' => $uRow ? formatUserProfile($uRow) : null,
        'wallet' => $wRow ? formatWallet($wRow) : null,
    ];
}

function issueUserSession(PDO $pdo, string $uid, string $deviceLabel, string $browserInfo): string
{
    $sessionId = generateUid('sess');
    $token = createSignedToken($uid, $sessionId);
    $tokenHash = hash('sha256', $token);
    $ip = $_SERVER['REMOTE_ADDR'] ?? '';

    $stmt = $pdo->prepare(
        'INSERT INTO user_sessions (session_id, user_uid, token_hash, device_label, browser_info, ip_address, is_active, expires_at)
         VALUES (:sid, :uid, :thash, :dlabel, :binfo, :ip, 1, DATE_ADD(NOW(), INTERVAL 7 DAY))'
    );
    $stmt->execute([
        ':sid' => $sessionId,
        ':uid' => $uid,
        ':thash' => $tokenHash,
        ':dlabel' => substr($deviceLabel ?: 'Navegador Web', 0, 100),
        ':binfo' => substr($browserInfo, 0, 160),
        ':ip' => substr($ip, 0, 45),
    ]);

    return $token;
}

if ($action === 'admin_bootstrap_status' && $method === 'GET') {
    $count = (int)$pdo->query('SELECT COUNT(*) FROM admin_users')->fetchColumn();
    jsonResponse(['claimed' => $count > 0]);
}

if ($action === 'admin_bootstrap_claim' && $method === 'POST') {
    $input = getJsonInput();
    $displayName = trim((string)($input['displayName'] ?? 'Administrador Master'));
    $email = strtolower(trim((string)($input['email'] ?? '')));
    $password = (string)($input['password'] ?? '');

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonError('Informe um e-mail válido.');
    }
    if (strlen($password) < 8) {
        jsonError('A senha do administrador deve ter pelo menos 8 caracteres.');
    }

    $pdo->beginTransaction();
    try {
        $existingAdmins = (int)$pdo->query('SELECT COUNT(*) FROM admin_users FOR UPDATE')->fetchColumn();
        if ($existingAdmins > 0) {
            $pdo->rollBack();
            jsonError('O Administrador Master já foi configurado.', 403);
        }

        $uid = generateUid('adm');
        $refCode = generateReferralCode($displayName, $uid);
        $hash = password_hash($password, PASSWORD_DEFAULT);

        $pdo->prepare(
            'INSERT INTO users (uid, email, password_hash, role, status, referral_code, email_verified)
             VALUES (:uid, :email, :hash, "admin", "active", :ref, 1)'
        )->execute([':uid' => $uid, ':email' => $email, ':hash' => $hash, ':ref' => $refCode]);

        $pdo->prepare(
            'INSERT INTO profiles (user_uid, display_name) VALUES (:uid, :name)'
        )->execute([':uid' => $uid, ':name' => substr($displayName, 0, 80)]);

        $pdo->prepare(
            'INSERT INTO admin_users (user_uid, email, admin_role) VALUES (:uid, :email, "super_admin")'
        )->execute([':uid' => $uid, ':email' => $email]);

        $pdo->prepare(
            'INSERT INTO virtual_wallets (user_uid, balance, total_earned, total_wagered) VALUES (:uid, 10000, 10000, 0)'
        )->execute([':uid' => $uid]);

        $pdo->prepare(
            'INSERT INTO leaderboard (user_uid, display_name, virtual_score, games_played, biggest_multiplier, tier)
             VALUES (:uid, :name, 10000, 0, 1.00, "Bronze")'
        )->execute([':uid' => $uid, ':name' => substr($displayName, 0, 80)]);

        writeAuditLog($pdo, $uid, $email, 'CLAIM_SUPER_ADMIN', 'admin_users', $uid, 'Primeiro Administrador Master configurado');
        $pdo->commit();

        $token = issueUserSession($pdo, $uid, (string)($input['deviceLabel'] ?? 'Web'), (string)($input['browserInfo'] ?? ''));
        $data = fetchProfileAndWallet($pdo, $uid);
        jsonResponse(['token' => $token, 'profile' => $data['profile'], 'wallet' => $data['wallet']], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao configurar administrador: ' . $e->getMessage(), 500);
    }
}

if ($action === 'register' && $method === 'POST') {
    $input = getJsonInput();
    $displayName = trim((string)($input['displayName'] ?? ''));
    $email = strtolower(trim((string)($input['email'] ?? '')));
    $phone = trim((string)($input['phone'] ?? ''));
    $password = (string)($input['password'] ?? '');
    $referredByCode = strtoupper(preg_replace('/[^a-zA-Z0-9_-]/', '', (string)($input['referredByCode'] ?? '')));

    if (strlen($displayName) < 2) {
        jsonError('Informe seu nome completo.');
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonError('Informe um endereço de e-mail válido.');
    }
    if (strlen($password) < 6) {
        jsonError('A senha deve ter pelo menos 6 caracteres.');
    }

    $chk = $pdo->prepare('SELECT uid FROM users WHERE email = :email LIMIT 1');
    $chk->execute([':email' => $email]);
    if ($chk->fetch()) {
        jsonError('Este e-mail já está cadastrado.', 409);
    }

    $settingsStmt = $pdo->query('SELECT welcome_bonus_credits FROM platform_settings WHERE setting_key = "global" LIMIT 1');
    $welcomeBonus = (float)($settingsStmt->fetchColumn() ?: 10000);

    $uid = generateUid('usr');
    $refCode = generateReferralCode($displayName, $uid);
    $passwordHash = password_hash($password, PASSWORD_DEFAULT);

    $referrerUid = null;
    if ($referredByCode !== '' && $referredByCode !== $refCode) {
        $refStmt = $pdo->prepare('SELECT uid FROM users WHERE referral_code = :code LIMIT 1');
        $refStmt->execute([':code' => $referredByCode]);
        $r = $refStmt->fetch();
        if ($r) {
            $referrerUid = $r['uid'];
        }
    }

    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            'INSERT INTO users (uid, email, password_hash, role, status, referral_code, referred_by_code, referred_by_uid, email_verified)
             VALUES (:uid, :email, :hash, "player", "active", :rcode, :rbcode, :rbuid, 1)'
        )->execute([
            ':uid' => $uid,
            ':email' => substr($email, 0, 160),
            ':hash' => $passwordHash,
            ':rcode' => $refCode,
            ':rbcode' => $referredByCode !== '' ? substr($referredByCode, 0, 24) : null,
            ':rbuid' => $referrerUid,
        ]);

        $pdo->prepare(
            'INSERT INTO profiles (user_uid, display_name, phone) VALUES (:uid, :name, :phone)'
        )->execute([
            ':uid' => $uid,
            ':name' => substr($displayName, 0, 80),
            ':phone' => $phone !== '' ? substr($phone, 0, 30) : null,
        ]);

        $pdo->prepare(
            'INSERT INTO virtual_wallets (user_uid, balance, total_earned, total_wagered) VALUES (:uid, :bal, :earned, 0)'
        )->execute([':uid' => $uid, ':bal' => $welcomeBonus, ':earned' => $welcomeBonus]);

        $pdo->prepare(
            'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description)
             VALUES (:uid, "welcome_bonus", :amt, :bal, "Bônus inicial de boas-vindas (Créditos Demo)")'
        )->execute([':uid' => $uid, ':amt' => $welcomeBonus, ':bal' => $welcomeBonus]);

        $pdo->prepare(
            'INSERT INTO leaderboard (user_uid, display_name, virtual_score, games_played, biggest_multiplier, tier)
             VALUES (:uid, :name, :score, 0, 1.00, :tier)'
        )->execute([
            ':uid' => $uid,
            ':name' => substr($displayName, 0, 80),
            ':score' => $welcomeBonus,
            ':tier' => computeLeaderboardTier($welcomeBonus),
        ]);

        if ($referrerUid !== null) {
            $pdo->prepare(
                'INSERT INTO referrals (referrer_uid, referrer_code, referred_uid, referred_name, level, status, virtual_bonus_awarded)
                 VALUES (:ruid, :rcode, :duid, :dname, 1, "active", 500)'
            )->execute([
                ':ruid' => $referrerUid,
                ':rcode' => $referredByCode,
                ':duid' => $uid,
                ':dname' => substr($displayName, 0, 80),
            ]);

            applyReferralBoostToReferrerRoulette($pdo, $referrerUid, $uid, $displayName);
        }

        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao criar conta: ' . $e->getMessage(), 500);
    }

    $token = issueUserSession($pdo, $uid, (string)($input['deviceLabel'] ?? 'Web'), (string)($input['browserInfo'] ?? ''));
    $data = fetchProfileAndWallet($pdo, $uid);
    sendMetaCapiEvent($pdo, 'CompleteRegistration', [
        'uid' => $uid,
        'email' => $email,
        'phone' => $phone,
        'eventId' => 'reg_' . $uid,
    ]);
    jsonResponse(['token' => $token, 'profile' => $data['profile'], 'wallet' => $data['wallet']], 201);
}

if ($action === 'login' && $method === 'POST') {
    $input = getJsonInput();
    $email = strtolower(trim((string)($input['email'] ?? '')));
    $password = (string)($input['password'] ?? '');

    if ($email === '' || $password === '') {
        jsonError('Informe e-mail e senha.');
    }

    $stmt = $pdo->prepare('SELECT uid, password_hash, status FROM users WHERE email = :email LIMIT 1');
    $stmt->execute([':email' => $email]);
    $user = $stmt->fetch();

    if (!$user || !password_verify($password, $user['password_hash'])) {
        jsonError('E-mail ou senha inválidos.', 401);
    }
    if ($user['status'] !== 'active') {
        jsonError('Esta conta está suspensa. Contate o suporte.', 403);
    }

    $token = issueUserSession($pdo, $user['uid'], (string)($input['deviceLabel'] ?? 'Web'), (string)($input['browserInfo'] ?? ''));
    $data = fetchProfileAndWallet($pdo, $user['uid']);
    jsonResponse(['token' => $token, 'profile' => $data['profile'], 'wallet' => $data['wallet']]);
}

if ($action === 'me' && $method === 'GET') {
    $user = requireAuth();
    $data = fetchProfileAndWallet($pdo, $user['uid']);
    jsonResponse($data);
}

if ($action === 'logout' && $method === 'POST') {
    $user = requireAuth();
    $pdo->prepare('UPDATE user_sessions SET is_active = 0 WHERE session_id = :sid')->execute([':sid' => $user['session_id']]);
    jsonResponse(['ok' => true]);
}

if ($action === 'request_reset' && $method === 'POST') {
    $input = getJsonInput();
    $email = strtolower(trim((string)($input['email'] ?? '')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonError('Informe um e-mail válido.');
    }
    $resetToken = bin2hex(random_bytes(16));
    $pdo->prepare(
        'UPDATE users SET reset_token_hash = :rhash, reset_token_expires_at = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE email = :email'
    )->execute([':rhash' => hash('sha256', $resetToken), ':email' => $email]);

    jsonResponse(['message' => 'Se o e-mail estiver cadastrado, as instruções de recuperação foram registradas.']);
}

if ($action === 'verify_email' && $method === 'POST') {
    $user = requireAuth();
    $pdo->prepare('UPDATE users SET email_verified = 1 WHERE uid = :uid')->execute([':uid' => $user['uid']]);
    jsonResponse(['emailVerified' => true]);
}

jsonError('Ação de autenticação inválida.', 404);

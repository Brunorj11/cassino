<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/providers_bridge.php';
sendCorsHeaders();

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    jsonError('Método não permitido.', 405);
}

$providerId = preg_replace('/[^a-z0-9_-]/', '', strtolower(trim((string)($_GET['provider'] ?? ''))));
if ($providerId === '') {
    jsonError('Provedor não especificado.', 400);
}

$pdo = getDb();
$pStmt = $pdo->prepare('SELECT * FROM game_providers WHERE id = :id LIMIT 1');
$pStmt->execute([':id' => $providerId]);
$provider = $pStmt->fetch();
if (!$provider || !(bool)$provider['is_active']) {
    jsonError('Provedor inexistente ou inativo.', 404);
}

$rawBody = file_get_contents('php://input') ?: '';
$payload = json_decode($rawBody, true);
if (!is_array($payload)) {
    jsonError('JSON inválido no callback.', 400);
}

// Autenticação do callback via callback_token_enc ou secret_key_enc
$expectedToken = decryptGatewaySecret($provider['callback_token_enc'] ?? null);
if ($expectedToken === '') {
    $expectedToken = decryptGatewaySecret($provider['secret_key_enc'] ?? null);
}

if ($expectedToken !== '') {
    $provided = (string)(
        $_SERVER['HTTP_X_CALLBACK_TOKEN']
        ?? $_SERVER['HTTP_X_SIGNATURE']
        ?? $_SERVER['HTTP_AUTHORIZATION']
        ?? $payload['agent_secret']
        ?? $payload['secret_key']
        ?? ''
    );
    if (str_starts_with(strtolower($provided), 'bearer ')) {
        $provided = substr($provided, 7);
    }

    $hmac = hash_hmac('sha256', $rawBody, $expectedToken);
    $okDirect = $provided !== '' && hash_equals($expectedToken, trim($provided));
    $okHmac = $provided !== '' && hash_equals($hmac, strtolower(trim($provided)));

    if (!$okDirect && !$okHmac) {
        jsonError('Token/assinatura do fornecedor inválida.', 401);
    }
}

$methodName = strtolower((string)($payload['method'] ?? $payload['action'] ?? 'user_balance'));
$userCode = trim((string)($payload['user_code'] ?? $payload['user_id'] ?? $payload['player_id'] ?? ''));

if ($userCode === '') {
    jsonError('user_code ausente no callback.', 400);
}

if ($methodName === 'user_balance' || $methodName === 'balance') {
    $wStmt = $pdo->prepare('SELECT balance FROM virtual_wallets WHERE user_uid = :uid LIMIT 1');
    $wStmt->execute([':uid' => $userCode]);
    $bal = $wStmt->fetchColumn();
    if ($bal === false) {
        jsonError('Usuário não encontrado.', 404);
    }
    jsonResponse([
        'status' => 1,
        'user_balance' => (float)$bal,
        'balance' => (float)$bal,
    ]);
}

if (in_array($methodName, ['transaction', 'bet_win', 'game_callback', 'debit_credit'], true)) {
    $bet = max(0, round((float)($payload['bet'] ?? $payload['bet_money'] ?? $payload['debit'] ?? 0), 2));
    $win = max(0, round((float)($payload['win'] ?? $payload['win_money'] ?? $payload['credit'] ?? 0), 2));
    $gameCode = substr(trim((string)($payload['game_code'] ?? 'api_game')), 0, 80);

    $pdo->beginTransaction();
    try {
        $wStmt = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uid FOR UPDATE');
        $wStmt->execute([':uid' => $userCode]);
        $wallet = $wStmt->fetch();
        if (!$wallet) {
            $pdo->rollBack();
            jsonError('Carteira do jogador não encontrada.', 404);
        }

        $current = (float)$wallet['balance'];
        if ($current < $bet) {
            $pdo->rollBack();
            jsonResponse(['status' => 0, 'msg' => 'INSUFFICIENT_USER_FUNDS', 'user_balance' => $current], 400);
        }

        $sRow = $pdo->query('SELECT rollover_enabled FROM platform_settings WHERE setting_key = "global" LIMIT 1')->fetch();
        $rolloverEnabled = $sRow ? (bool)$sRow['rollover_enabled'] : true;

        $afterBet = round($current - $bet, 2);
        $nextBal = max(0, round($afterBet + $win, 2));
        $nextWagered = round((float)$wallet['total_wagered'] + $bet, 2);
        $nextEarned = round((float)$wallet['total_earned'] + $win, 2);
        $currentTarget = (float)($wallet['rollover_target'] ?? 0);
        $currentProgress = (float)($wallet['rollover_progress'] ?? 0);
        $nextRolloverProgress = ($rolloverEnabled && $currentTarget > 0 && $bet > 0)
            ? min($currentTarget, round($currentProgress + $bet, 2))
            : $currentProgress;

        $pdo->prepare(
            'UPDATE virtual_wallets
             SET balance = :bal, total_wagered = :tw, total_earned = :te, rollover_progress = :rp
             WHERE user_uid = :uid'
        )->execute([
            ':bal' => $nextBal,
            ':tw' => $nextWagered,
            ':te' => $nextEarned,
            ':rp' => $nextRolloverProgress,
            ':uid' => $userCode,
        ]);

        if ($bet > 0 || $win > 0) {
            $mult = $bet > 0 ? round($win / $bet, 2) : 0.0;
            $outcome = $win > $bet ? 'win' : ($win === $bet && $bet > 0 ? 'push' : 'loss');
            $pdo->prepare(
                'INSERT INTO game_sessions (user_uid, game_id, game_title, category_slug, bet_amount, win_amount, multiplier, outcome, summary)
                 VALUES (:uid, :gid, :gtitle, "slots", :bet, :win, :mult, :out, :sum)'
            )->execute([
                ':uid' => $userCode,
                ':gid' => substr("prov_{$providerId}_{$gameCode}", 0, 80),
                ':gtitle' => substr("{$provider['name']} · {$gameCode}", 0, 80),
                ':bet' => $bet,
                ':win' => $win,
                ':mult' => $mult,
                ':out' => $outcome,
                ':sum' => substr("Seamless API ({$provider['name']})", 0, 160),
            ]);
        }

        if ($bet > 0) {
            $pdo->prepare(
                'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description, game_id)
                 VALUES (:uid, "game_bet", :amt, :ba, :desc, :gid)'
            )->execute([
                ':uid' => $userCode,
                ':amt' => -$bet,
                ':ba' => $afterBet,
                ':desc' => substr("API {$provider['name']}: {$gameCode}", 0, 200),
                ':gid' => $gameCode,
            ]);
        }

        if ($win > 0) {
            $pdo->prepare(
                'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description, game_id)
                 VALUES (:uid, "game_win", :amt, :ba, :desc, :gid)'
            )->execute([
                ':uid' => $userCode,
                ':amt' => $win,
                ':ba' => $nextBal,
                ':desc' => substr("Prêmio API {$provider['name']}: {$gameCode}", 0, 200),
                ':gid' => $gameCode,
            ]);
        }

        $pdo->commit();
        jsonResponse([
            'status' => 1,
            'user_balance' => $nextBal,
            'balance' => $nextBal,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao processar transação Seamless: ' . $e->getMessage(), 500);
    }
}

jsonError('Método Seamless não suportado.', 400);

<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/providers_bridge.php';
sendCorsHeaders();

$pdo = getDb();
$user = requireAuth();
$action = $_GET['action'] ?? 'history';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($action === 'history' && $method === 'GET') {
    $stmt = $pdo->prepare(
        'SELECT id, user_uid AS uid, game_id AS gameId, game_title AS gameTitle, category_slug AS categorySlug,
                bet_amount AS betAmount, win_amount AS winAmount, multiplier, outcome, summary, created_at AS createdAt
         FROM game_sessions
         WHERE user_uid = :uid
         ORDER BY created_at DESC
         LIMIT 40'
    );
    $stmt->execute([':uid' => $user['uid']]);
    $sessions = array_map(static function ($r) {
        $r['id'] = (string)$r['id'];
        $r['betAmount'] = (float)$r['betAmount'];
        $r['winAmount'] = (float)$r['winAmount'];
        $r['multiplier'] = (float)$r['multiplier'];
        return $r;
    }, $stmt->fetchAll());
    jsonResponse(['sessions' => $sessions]);
}

if ($action === 'play_round' && $method === 'POST') {
    $input = getJsonInput();
    $gameId = trim((string)($input['gameId'] ?? ''));
    $gameTitle = trim((string)($input['gameTitle'] ?? ''));
    $categorySlug = trim((string)($input['categorySlug'] ?? 'slots'));
    $betAmount = round((float)($input['betAmount'] ?? 0), 2);
    $winAmount = round((float)($input['winAmount'] ?? 0), 2);
    $multiplier = round((float)($input['multiplier'] ?? 0), 2);
    $outcome = (string)($input['outcome'] ?? 'loss');
    $summary = trim((string)($input['summary'] ?? ''));

    if ($gameId === '' || $gameTitle === '' || $betAmount <= 0 || $winAmount < 0) {
        jsonError('Dados inválidos da rodada demonstrativa.');
    }
    if (!in_array($outcome, ['win', 'loss', 'push'], true)) {
        $outcome = 'loss';
    }

    $pdo->beginTransaction();
    try {
        $wStmt = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uid FOR UPDATE');
        $wStmt->execute([':uid' => $user['uid']]);
        $wallet = $wStmt->fetch();
        if (!$wallet) {
            $pdo->rollBack();
            jsonError('Carteira virtual não encontrada.', 404);
        }

        $currentBalance = (float)$wallet['balance'];
        if ($currentBalance < $betAmount) {
            $pdo->rollBack();
            jsonError('Saldo de créditos virtuais insuficiente.', 400);
        }

        $sRow = $pdo->query('SELECT rollover_enabled FROM platform_settings WHERE setting_key = "global" LIMIT 1')->fetch();
        $rolloverEnabled = $sRow ? (bool)$sRow['rollover_enabled'] : true;

        $afterBet = max(0, round($currentBalance - $betAmount, 2));
        $newBalance = max(0, round($afterBet + $winAmount, 2));
        $newTotalWagered = round((float)$wallet['total_wagered'] + $betAmount, 2);
        $newTotalEarned = round((float)$wallet['total_earned'] + $winAmount, 2);

        $currentTarget = (float)($wallet['rollover_target'] ?? 0);
        $currentProgress = (float)($wallet['rollover_progress'] ?? 0);
        $newRolloverProgress = ($rolloverEnabled && $currentTarget > 0)
            ? min($currentTarget, round($currentProgress + $betAmount, 2))
            : $currentProgress;

        $pdo->prepare(
            'UPDATE virtual_wallets
             SET balance = :bal, total_wagered = :tw, total_earned = :te, rollover_progress = :rp
             WHERE user_uid = :uid'
        )->execute([
            ':bal' => $newBalance,
            ':tw' => $newTotalWagered,
            ':te' => $newTotalEarned,
            ':rp' => $newRolloverProgress,
            ':uid' => $user['uid'],
        ]);

        $pdo->prepare(
            'INSERT INTO game_sessions (user_uid, game_id, game_title, category_slug, bet_amount, win_amount, multiplier, outcome, summary)
             VALUES (:uid, :gid, :gtitle, :cslug, :bet, :win, :mult, :out, :sum)'
        )->execute([
            ':uid' => $user['uid'],
            ':gid' => substr($gameId, 0, 80),
            ':gtitle' => substr($gameTitle, 0, 80),
            ':cslug' => substr($categorySlug, 0, 40),
            ':bet' => $betAmount,
            ':win' => $winAmount,
            ':mult' => $multiplier,
            ':out' => $outcome,
            ':sum' => substr($summary, 0, 160),
        ]);

        $pdo->prepare(
            'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description, game_id)
             VALUES (:uid, "game_bet", :amt, :bafter, :desc, :gid)'
        )->execute([
            ':uid' => $user['uid'],
            ':amt' => -$betAmount,
            ':bafter' => $afterBet,
            ':desc' => substr('Partida demo: ' . $gameTitle, 0, 200),
            ':gid' => substr($gameId, 0, 80),
        ]);

        if ($winAmount > 0) {
            $pdo->prepare(
                'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description, game_id)
                 VALUES (:uid, "game_win", :amt, :bafter, :desc, :gid)'
            )->execute([
                ':uid' => $user['uid'],
                ':amt' => $winAmount,
                ':bafter' => $newBalance,
                ':desc' => substr(sprintf('Prêmio demo (%.2fx): %s', $multiplier, $gameTitle), 0, 200),
                ':gid' => substr($gameId, 0, 80),
            ]);
        }

        // Atualiza leaderboard
        $lbStmt = $pdo->prepare('SELECT games_played, biggest_multiplier FROM leaderboard WHERE user_uid = :uid LIMIT 1');
        $lbStmt->execute([':uid' => $user['uid']]);
        $lb = $lbStmt->fetch();
        $played = $lb ? ((int)$lb['games_played'] + 1) : 1;
        $maxMult = $lb ? max((float)$lb['biggest_multiplier'], $multiplier) : max(1.0, $multiplier);
        $tier = computeLeaderboardTier($newBalance);

        $pdo->prepare(
            'INSERT INTO leaderboard (user_uid, display_name, virtual_score, games_played, biggest_multiplier, tier)
             VALUES (:uid, :name, :score, :played, :mult, :tier)
             ON DUPLICATE KEY UPDATE display_name = VALUES(display_name), virtual_score = VALUES(virtual_score),
                                     games_played = VALUES(games_played), biggest_multiplier = VALUES(biggest_multiplier), tier = VALUES(tier)'
        )->execute([
            ':uid' => $user['uid'],
            ':name' => substr($user['display_name'] ?? 'Jogador', 0, 80),
            ':score' => $newBalance,
            ':played' => $played,
            ':mult' => $maxMult,
            ':tier' => $tier,
        ]);

        $pdo->commit();

        $freshWallet = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uid LIMIT 1');
        $freshWallet->execute([':uid' => $user['uid']]);
        jsonResponse(['wallet' => formatWallet($freshWallet->fetch())]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao registrar rodada: ' . $e->getMessage(), 500);
    }
}

if ($action === 'launch_provider_game' && $method === 'POST') {
    $input = getJsonInput();
    $gameId = trim((string)($input['gameId'] ?? ''));
    if ($gameId === '') {
        jsonError('Jogo não informado.');
    }

    $gStmt = $pdo->prepare('SELECT * FROM games WHERE id = :id AND is_active = 1 LIMIT 1');
    $gStmt->execute([':id' => $gameId]);
    $game = $gStmt->fetch();
    if (!$game || empty($game['provider_id'])) {
        jsonError('Jogo não está vinculado a nenhum provedor externo.', 400);
    }

    $pStmt = $pdo->prepare('SELECT * FROM game_providers WHERE id = :pid LIMIT 1');
    $pStmt->execute([':pid' => $game['provider_id']]);
    $provider = $pStmt->fetch();
    if (!$provider || !(bool)$provider['is_active']) {
        jsonError('O provedor de API deste jogo está desativado no painel administrativo.', 400);
    }

    $wStmt = $pdo->prepare('SELECT balance FROM virtual_wallets WHERE user_uid = :uid LIMIT 1');
    $wStmt->execute([':uid' => $user['uid']]);
    $balance = (float)($wStmt->fetchColumn() ?: 0);

    try {
        $launch = launchExternalProviderGame($provider, $game, $user, $balance);
        $pdo->prepare(
            'INSERT INTO provider_sessions (session_token, user_uid, provider_id, game_id, external_game_code, launch_url, environment, status)
             VALUES (:tok, :uid, :pid, :gid, :gcode, :url, :env, "open")'
        )->execute([
            ':tok' => $launch['sessionToken'],
            ':uid' => $user['uid'],
            ':pid' => $provider['id'],
            ':gid' => $game['id'],
            ':gcode' => $launch['externalGameCode'],
            ':url' => $launch['launchUrl'],
            ':env' => $provider['environment'],
        ]);
        jsonResponse($launch);
    } catch (Throwable $e) {
        jsonError('Erro ao iniciar jogo no provedor: ' . $e->getMessage(), 502);
    }
}

jsonError('Ação inválida.', 404);

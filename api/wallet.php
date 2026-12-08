<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
sendCorsHeaders();

$pdo = getDb();
$user = requireAuth();
$action = $_GET['action'] ?? 'transactions';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($action === 'transactions' && $method === 'GET') {
    $stmt = $pdo->prepare(
        'SELECT id, user_uid AS uid, type, amount, balance_after AS balanceAfter, description, game_id AS gameId, created_at AS createdAt
         FROM virtual_transactions
         WHERE user_uid = :uid
         ORDER BY created_at DESC
         LIMIT 50'
    );
    $stmt->execute([':uid' => $user['uid']]);
    $txs = array_map(static function ($r) {
        $r['id'] = (string)$r['id'];
        $r['amount'] = (float)$r['amount'];
        $r['balanceAfter'] = (float)$r['balanceAfter'];
        return $r;
    }, $stmt->fetchAll());
    jsonResponse(['transactions' => $txs]);
}

if ($action === 'daily_reload' && $method === 'POST') {
    $today = date('Y-m-d');
    $settingsStmt = $pdo->query('SELECT daily_reload_credits FROM platform_settings WHERE setting_key = "global" LIMIT 1');
    $reloadAmount = (float)($settingsStmt->fetchColumn() ?: 5000);

    $pdo->beginTransaction();
    try {
        $wStmt = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uid FOR UPDATE');
        $wStmt->execute([':uid' => $user['uid']]);
        $wallet = $wStmt->fetch();
        if (!$wallet) {
            $pdo->rollBack();
            jsonError('Carteira não encontrada.', 404);
        }
        if ($wallet['last_daily_claim_at'] === $today) {
            $pdo->rollBack();
            jsonError('Recarga demonstrativa diária já resgatada hoje.', 400);
        }

        $newBalance = round((float)$wallet['balance'] + $reloadAmount, 2);
        $newEarned = round((float)$wallet['total_earned'] + $reloadAmount, 2);

        $pdo->prepare(
            'UPDATE virtual_wallets SET balance = :bal, total_earned = :earned, last_daily_claim_at = :today WHERE user_uid = :uid'
        )->execute([
            ':bal' => $newBalance,
            ':earned' => $newEarned,
            ':today' => $today,
            ':uid' => $user['uid'],
        ]);

        $pdo->prepare(
            'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description)
             VALUES (:uid, "daily_reload", :amt, :bal, "Recarga diária gratuita de créditos virtuais")'
        )->execute([':uid' => $user['uid'], ':amt' => $reloadAmount, ':bal' => $newBalance]);

        $pdo->commit();

        $fresh = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uid LIMIT 1');
        $fresh->execute([':uid' => $user['uid']]);
        jsonResponse(['wallet' => formatWallet($fresh->fetch())]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao resgatar recarga diária: ' . $e->getMessage(), 500);
    }
}

jsonError('Ação de carteira inválida.', 404);

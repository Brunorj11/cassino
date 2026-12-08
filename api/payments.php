<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/gateways_crypto.php';
require_once __DIR__ . '/operations_engine.php';
sendCorsHeaders();

$pdo = getDb();
$user = requireAuth();
$action = $_GET['action'] ?? 'overview';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function formatPaymentOrder(array $row): array
{
    return [
        'orderUid' => (string)$row['order_uid'],
        'gatewayId' => (string)$row['gateway_id'],
        'gatewayName' => (string)($row['gateway_name'] ?? $row['gateway_id']),
        'externalTxId' => $row['external_tx_id'] ?? null,
        'orderType' => (string)$row['order_type'],
        'amount' => (float)$row['amount'],
        'creditsAmount' => (float)$row['credits_amount'],
        'bonusCredits' => isset($row['bonus_credits']) ? (float)$row['bonus_credits'] : 0.0,
        'isFirstDeposit' => isset($row['is_first_deposit']) ? (bool)$row['is_first_deposit'] : false,
        'pixCopyPaste' => $row['pix_copy_paste'] ?? '',
        'pixQrBase64' => $row['pix_qr_base64'] ?? null,
        'status' => (string)$row['status'],
        'environment' => (string)$row['environment'],
        'createdAt' => (string)$row['created_at'],
        'paidAt' => $row['paid_at'] ?? null,
    ];
}

if (($action === 'overview' || $action === 'active_gateways') && $method === 'GET') {
    $gwRows = $pdo->query(
        'SELECT id, name, environment, is_default, min_amount, max_amount, fee_percent
         FROM payment_gateways
         WHERE is_active = 1
         ORDER BY is_default DESC, priority_order ASC, name ASC'
    )->fetchAll();

    $gateways = array_map(static function ($g) {
        return [
            'id' => (string)$g['id'],
            'name' => (string)$g['name'],
            'environment' => (string)$g['environment'],
            'isDefault' => (bool)$g['is_default'],
            'minAmount' => (float)$g['min_amount'],
            'maxAmount' => (float)$g['max_amount'],
            'feePercent' => (float)$g['fee_percent'],
        ];
    }, $gwRows);

    $oStmt = $pdo->prepare(
        'SELECT po.*, pg.name AS gateway_name
         FROM payment_orders po
         LEFT JOIN payment_gateways pg ON pg.id = po.gateway_id
         WHERE po.user_uid = :uid
         ORDER BY po.created_at DESC
         LIMIT 15'
    );
    $oStmt->execute([':uid' => $user['uid']]);
    $orders = array_map('formatPaymentOrder', $oStmt->fetchAll());

    jsonResponse([
        'activeGateways' => $gateways,
        'orders' => $orders,
    ]);
}

if ($action === 'create_order' && $method === 'POST') {
    $input = getJsonInput();
    $requestedGw = preg_replace('/[^a-z0-9_-]/', '', strtolower(trim((string)($input['gatewayId'] ?? ''))));
    $amount = round((float)($input['amount'] ?? 0), 2);

    if ($requestedGw !== '') {
        $stmt = $pdo->prepare('SELECT * FROM payment_gateways WHERE id = :id AND is_active = 1 LIMIT 1');
        $stmt->execute([':id' => $requestedGw]);
        $gateway = $stmt->fetch();
    } else {
        $gateway = $pdo->query(
            'SELECT * FROM payment_gateways WHERE is_active = 1 ORDER BY is_default DESC, priority_order ASC LIMIT 1'
        )->fetch();
    }

    if (!$gateway) {
        jsonError('Nenhum gateway PIX ativo no momento. Peça ao administrador para ativar um gateway.', 400);
    }

    $minAmount = (float)$gateway['min_amount'];
    $maxAmount = (float)$gateway['max_amount'];
    if ($amount < $minAmount || $amount > $maxAmount) {
        jsonError("Valor fora dos limites do gateway ({$minAmount} a {$maxAmount}).", 400);
    }

    $orderUid = 'PIX_' . strtoupper(bin2hex(random_bytes(6)));
    $creditsAmount = round($amount * 100, 2); // R$ 1,00 = 100 CR virtuais

    try {
        $charge = dispatchGatewayPixCharge($gateway, [
            'orderUid' => $orderUid,
            'amount' => $amount,
            'payerName' => $user['display_name'] ?? 'Usuario',
            'payerEmail' => $user['email'],
        ]);
    } catch (Throwable $e) {
        jsonError('Falha ao gerar cobrança PIX: ' . $e->getMessage(), 502);
    }

    $ins = $pdo->prepare(
        'INSERT INTO payment_orders (order_uid, user_uid, gateway_id, external_tx_id, order_type, amount, credits_amount, pix_copy_paste, pix_qr_base64, status, environment)
         VALUES (:ouid, :uuid, :gid, :etx, "cash_in", :amt, :camt, :emv, :qr64, "pending", :env)'
    );
    $ins->execute([
        ':ouid' => $orderUid,
        ':uuid' => $user['uid'],
        ':gid' => $gateway['id'],
        ':etx' => $charge['externalTxId'],
        ':amt' => $amount,
        ':camt' => $creditsAmount,
        ':emv' => $charge['pixCopyPaste'],
        ':qr64' => $charge['pixQrBase64'],
        ':env' => $gateway['environment'],
    ]);

    $sel = $pdo->prepare(
        'SELECT po.*, pg.name AS gateway_name FROM payment_orders po LEFT JOIN payment_gateways pg ON pg.id = po.gateway_id WHERE po.order_uid = :ouid LIMIT 1'
    );
    $sel->execute([':ouid' => $orderUid]);
    $orderRow = $sel->fetch();

    jsonResponse([
        'order' => $orderRow ? formatPaymentOrder($orderRow) : null,
    ], 201);
}

if ($action === 'simulate_paid' && $method === 'POST') {
    $input = getJsonInput();
    $orderUid = trim((string)($input['orderUid'] ?? ''));

    $pdo->beginTransaction();
    try {
        $oStmt = $pdo->prepare('SELECT * FROM payment_orders WHERE order_uid = :ouid AND user_uid = :uuid FOR UPDATE');
        $oStmt->execute([':ouid' => $orderUid, ':uuid' => $user['uid']]);
        $order = $oStmt->fetch();

        if (!$order) {
            $pdo->rollBack();
            jsonError('Pedido PIX não encontrado.', 404);
        }
        if ($order['environment'] !== 'sandbox') {
            $pdo->rollBack();
            jsonError('Confirmação simulada permitida apenas para pedidos em modo Sandbox.', 403);
        }
        if ($order['status'] === 'paid') {
            $pdo->rollBack();
            jsonError('Este pedido já foi liquidado.');
        }

        $wStmt = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uuid FOR UPDATE');
        $wStmt->execute([':uuid' => $user['uid']]);
        $wallet = $wStmt->fetch();
        if (!$wallet) {
            $pdo->rollBack();
            jsonError('Carteira não encontrada.', 404);
        }

        $settlement = settleDepositWithBonusRolloverAndCpa(
            $pdo,
            $order,
            $wallet,
            sprintf('Recarga Sandbox (%s)', strtoupper((string)$order['gateway_id']))
        );

        $pdo->commit();

        sendMetaCapiEvent($pdo, 'Purchase', [
            'uid' => $user['uid'],
            'email' => $user['email'],
            'phone' => $user['phone'] ?? '',
            'value' => (float)$order['amount'],
            'eventId' => 'pix_' . $order['order_uid'],
            'contentName' => 'Recarga PIX Sandbox',
        ]);

        $freshWallet = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uuid LIMIT 1');
        $freshWallet->execute([':uuid' => $user['uid']]);
        $wRow = $freshWallet->fetch();

        jsonResponse([
            'ok' => true,
            'wallet' => $wRow ? formatWallet($wRow) : null,
            'settlement' => $settlement,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao liquidar pedido sandbox: ' . $e->getMessage(), 500);
    }
}

jsonError('Ação de pagamento inválida.', 404);

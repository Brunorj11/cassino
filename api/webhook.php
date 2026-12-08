<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/gateways_crypto.php';
require_once __DIR__ . '/operations_engine.php';
sendCorsHeaders();

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    jsonError('Método não permitido.', 405);
}

$gatewayId = preg_replace('/[^a-z0-9_-]/', '', strtolower(trim((string)($_GET['gateway'] ?? ''))));
if ($gatewayId === '') {
    jsonError('Gateway não informado na URL do webhook.', 400);
}

$pdo = getDb();
$gwStmt = $pdo->prepare('SELECT * FROM payment_gateways WHERE id = :id LIMIT 1');
$gwStmt->execute([':id' => $gatewayId]);
$gateway = $gwStmt->fetch();
if (!$gateway) {
    jsonError('Gateway desconhecido.', 404);
}

$rawBody = file_get_contents('php://input') ?: '';
$payload = json_decode($rawBody, true);
if (!is_array($payload)) {
    jsonError('Payload JSON inválido.', 400);
}

// Verificação obrigatória de segredo do webhook caso configurado no painel admin
$expectedSecret = decryptGatewaySecret($gateway['webhook_secret_enc'] ?? null);
if ($expectedSecret !== '') {
    $providedSecret = $_SERVER['HTTP_X_WEBHOOK_SECRET']
        ?? $_SERVER['HTTP_X_SIGNATURE']
        ?? $_SERVER['HTTP_AUTHORIZATION']
        ?? (string)($_GET['token'] ?? '');

    if (str_starts_with(strtolower($providedSecret), 'bearer ')) {
        $providedSecret = substr($providedSecret, 7);
    }

    $hmacHex = hash_hmac('sha256', $rawBody, $expectedSecret);
    $matchesDirect = $providedSecret !== '' && hash_equals($expectedSecret, trim($providedSecret));
    $matchesHmac = $providedSecret !== '' && hash_equals($hmacHex, strtolower(trim($providedSecret)));

    if (!$matchesDirect && !$matchesHmac) {
        jsonError('Assinatura de webhook inválida.', 401);
    }
}

// Normaliza campos comuns entre os 9 provedores (SuitPay, Paggue, DigitoPay, EzzePay, PixUp, BSPay, Volut, ExpfyPay, Force One Pay)
$dataNode = is_array($payload['data'] ?? null) ? $payload['data'] : $payload;
$rawStatus = strtoupper((string)($dataNode['status'] ?? $payload['status'] ?? $payload['event'] ?? ''));
$isPaidEvent = in_array($rawStatus, [
    'PAID', 'PAID_OUT', 'COMPLETED', 'CONFIRMED', 'APPROVED', 'SETTLED', 'SUCCESS',
    'PAYMENT.CONFIRMED', 'PIX_PAID', 'TRANSACTION_PAID',
], true);

if (!$isPaidEvent) {
    jsonResponse(['received' => true, 'ignored' => true, 'status' => $rawStatus]);
}

$externalTxId = trim((string)(
    $dataNode['idTransaction']
    ?? $dataNode['transaction_id']
    ?? $dataNode['transactionId']
    ?? $dataNode['txid']
    ?? $dataNode['hash']
    ?? $dataNode['id']
    ?? ''
));

$orderUid = trim((string)(
    $dataNode['requestNumber']
    ?? $dataNode['external_id']
    ?? $dataNode['idempotencyKey']
    ?? $payload['external_id']
    ?? ''
));

if ($externalTxId === '' && $orderUid === '') {
    jsonError('Identificador da transação ausente no webhook.', 400);
}

$pdo->beginTransaction();
try {
    if ($orderUid !== '') {
        $oStmt = $pdo->prepare('SELECT * FROM payment_orders WHERE gateway_id = :gid AND order_uid = :ouid LIMIT 1 FOR UPDATE');
        $oStmt->execute([':gid' => $gatewayId, ':ouid' => $orderUid]);
    } else {
        $oStmt = $pdo->prepare('SELECT * FROM payment_orders WHERE gateway_id = :gid AND external_tx_id = :etx LIMIT 1 FOR UPDATE');
        $oStmt->execute([':gid' => $gatewayId, ':etx' => $externalTxId]);
    }
    $order = $oStmt->fetch();

    if (!$order) {
        $pdo->rollBack();
        jsonError('Pedido correspondente não encontrado.', 404);
    }

    if ($order['status'] === 'paid') {
        $pdo->commit();
        jsonResponse(['ok' => true, 'alreadyProcessed' => true]);
    }

    $wStmt = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uuid FOR UPDATE');
    $wStmt->execute([':uuid' => $order['user_uid']]);
    $wallet = $wStmt->fetch();
    if (!$wallet) {
        $pdo->rollBack();
        jsonError('Carteira do usuário não encontrada.', 404);
    }

    $settlement = settleDepositWithBonusRolloverAndCpa(
        $pdo,
        $order,
        $wallet,
        sprintf('Webhook PIX (%s)', strtoupper($gatewayId))
    );

    $pdo->commit();

    $uInfoStmt = $pdo->prepare('SELECT u.email, p.phone FROM users u LEFT JOIN profiles p ON p.user_uid = u.uid WHERE u.uid = :uid LIMIT 1');
    $uInfoStmt->execute([':uid' => $order['user_uid']]);
    $uInfo = $uInfoStmt->fetch();
    sendMetaCapiEvent($pdo, 'Purchase', [
        'uid' => $order['user_uid'],
        'email' => $uInfo['email'] ?? '',
        'phone' => $uInfo['phone'] ?? '',
        'value' => (float)$order['amount'],
        'eventId' => 'pix_' . $order['order_uid'],
        'contentName' => 'Recarga PIX Confirmada',
    ]);

    jsonResponse(['ok' => true, 'orderUid' => $order['order_uid'], 'settlement' => $settlement]);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    jsonError('Erro ao processar webhook: ' . $e->getMessage(), 500);
}

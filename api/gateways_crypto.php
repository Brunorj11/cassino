<?php
declare(strict_types=1);

require_once __DIR__ . '/config.php';

function getGatewayEncryptionKey(): string
{
    $customKey = envValue('GATEWAY_ENCRYPTION_KEY', '');
    $source = $customKey !== '' ? $customKey : getJwtSecret();
    return hash('sha256', $source . '|aurum_gateway_aes256', true);
}

function encryptGatewaySecret(?string $plaintext): ?string
{
    if ($plaintext === null) {
        return null;
    }
    $trimmed = trim($plaintext);
    if ($trimmed === '') {
        return null;
    }

    $key = getGatewayEncryptionKey();
    $iv = random_bytes(12);
    $tag = '';
    $ciphertext = openssl_encrypt($trimmed, 'aes-256-gcm', $key, OPENSSL_RAW_DATA, $iv, $tag);
    if ($ciphertext === false || strlen($tag) !== 16) {
        throw new RuntimeException('Falha ao criptografar credencial do gateway.');
    }
    return 'v1:' . base64_encode($iv . $tag . $ciphertext);
}

function decryptGatewaySecret(?string $blob): string
{
    if ($blob === null || trim($blob) === '' || !str_starts_with($blob, 'v1:')) {
        return '';
    }
    $raw = base64_decode(substr($blob, 3), true);
    if ($raw === false || strlen($raw) < 29) {
        return '';
    }
    $iv = substr($raw, 0, 12);
    $tag = substr($raw, 12, 16);
    $ciphertext = substr($raw, 28);

    $plain = openssl_decrypt($ciphertext, 'aes-256-gcm', getGatewayEncryptionKey(), OPENSSL_RAW_DATA, $iv, $tag);
    return $plain === false ? '' : $plain;
}

function isMaskedSecretPlaceholder(?string $value): bool
{
    if ($value === null) {
        return true;
    }
    $trimmed = trim($value);
    return $trimmed === '' || str_contains($trimmed, '••••');
}

function maskEncryptedSecret(?string $blob): array
{
    $plain = decryptGatewaySecret($blob);
    if ($plain === '') {
        return ['has' => false, 'masked' => ''];
    }
    $len = strlen($plain);
    $suffix = $len > 4 ? substr($plain, -4) : str_repeat('*', $len);
    return ['has' => true, 'masked' => '••••••••' . $suffix];
}

function getGatewayRegistryMeta(): array
{
    return [
        'suitpay' => [
            'requiresClientId' => true,
            'requiresClientSecret' => true,
            'requiresApiKey' => false,
            'docSummary' => 'Autenticação via headers ci (Client ID) e cs (Client Secret).',
        ],
        'paggue' => [
            'requiresClientId' => true,
            'requiresClientSecret' => true,
            'requiresApiKey' => false,
            'docSummary' => 'OAuth2 com Client Key e Client Secret para geração de PIX.',
        ],
        'digitopay' => [
            'requiresClientId' => true,
            'requiresClientSecret' => true,
            'requiresApiKey' => false,
            'docSummary' => 'Token JWT obtido via /token/api com Client ID e Client Secret.',
        ],
        'ezzepay' => [
            'requiresClientId' => true,
            'requiresClientSecret' => true,
            'requiresApiKey' => false,
            'docSummary' => 'OAuth2 Basic Auth (/oauth/token) com Client ID e Client Secret.',
        ],
        'pixup' => [
            'requiresClientId' => true,
            'requiresClientSecret' => true,
            'requiresApiKey' => false,
            'docSummary' => 'OAuth2 Basic Auth (/oauth/token) com Client ID e Client Secret.',
        ],
        'bspay' => [
            'requiresClientId' => true,
            'requiresClientSecret' => true,
            'requiresApiKey' => false,
            'docSummary' => 'OAuth2 Basic Auth (/oauth/token) com Client ID e Client Secret.',
        ],
        'volut' => [
            'requiresClientId' => false,
            'requiresClientSecret' => false,
            'requiresApiKey' => true,
            'docSummary' => 'Autenticação Bearer Token (API Key) + Webhook Secret.',
        ],
        'expfypay' => [
            'requiresClientId' => true,
            'requiresClientSecret' => false,
            'requiresApiKey' => true,
            'docSummary' => 'Headers X-Public-Key (Public Key) e X-Secret-Key (Secret Key).',
        ],
        'forceonepay' => [
            'requiresClientId' => false,
            'requiresClientSecret' => false,
            'requiresApiKey' => true,
            'docSummary' => 'Autenticação Bearer API Key + assinatura HMAC no Webhook.',
        ],
    ];
}

function hasRequiredGatewayCredentials(array $row): bool
{
    $metaMap = getGatewayRegistryMeta();
    $meta = $metaMap[$row['id']] ?? ['requiresClientId' => true, 'requiresClientSecret' => true, 'requiresApiKey' => false];

    $hasClientId = decryptGatewaySecret($row['client_id_enc'] ?? null) !== '';
    $hasClientSecret = decryptGatewaySecret($row['client_secret_enc'] ?? null) !== '';
    $hasApiKey = decryptGatewaySecret($row['api_key_enc'] ?? null) !== '';

    if ($meta['requiresClientId'] && !$hasClientId) return false;
    if ($meta['requiresClientSecret'] && !$hasClientSecret) return false;
    if ($meta['requiresApiKey'] && !$hasApiKey) return false;
    return true;
}

function formatGatewayForAdmin(array $row): array
{
    $cid = maskEncryptedSecret($row['client_id_enc'] ?? null);
    $csec = maskEncryptedSecret($row['client_secret_enc'] ?? null);
    $akey = maskEncryptedSecret($row['api_key_enc'] ?? null);
    $wsec = maskEncryptedSecret($row['webhook_secret_enc'] ?? null);

    $extra = [];
    if (!empty($row['extra_config_json'])) {
        $decoded = json_decode((string)$row['extra_config_json'], true);
        if (is_array($decoded)) {
            $extra = $decoded;
        }
    }

    return [
        'id' => (string)$row['id'],
        'name' => (string)$row['name'],
        'providerType' => (string)$row['provider_type'],
        'environment' => (string)$row['environment'],
        'isActive' => (bool)$row['is_active'],
        'isDefault' => (bool)$row['is_default'],
        'priorityOrder' => (int)$row['priority_order'],
        'minAmount' => (float)$row['min_amount'],
        'maxAmount' => (float)$row['max_amount'],
        'feePercent' => (float)$row['fee_percent'],
        'apiBaseUrl' => (string)$row['api_base_url'],
        'hasClientId' => $cid['has'],
        'clientIdMasked' => $cid['masked'],
        'hasClientSecret' => $csec['has'],
        'clientSecretMasked' => $csec['masked'],
        'hasApiKey' => $akey['has'],
        'apiKeyMasked' => $akey['masked'],
        'hasWebhookSecret' => $wsec['has'],
        'webhookSecretMasked' => $wsec['masked'],
        'hasRequiredCredentials' => hasRequiredGatewayCredentials($row),
        'pixKeyOrAccount' => (string)($extra['pixKeyOrAccount'] ?? ''),
        'lastTestedAt' => $row['last_tested_at'] ?? null,
        'lastTestStatus' => $row['last_test_status'] ?? null,
        'updatedAt' => $row['updated_at'] ?? null,
    ];
}

function crc16Ccitt(string $payload): string
{
    $crc = 0xFFFF;
    $len = strlen($payload);
    for ($i = 0; $i < $len; $i++) {
        $crc ^= (ord($payload[$i]) << 8);
        for ($j = 0; $j < 8; $j++) {
            if (($crc & 0x8000) !== 0) {
                $crc = (($crc << 1) ^ 0x1021) & 0xFFFF;
            } else {
                $crc = ($crc << 1) & 0xFFFF;
            }
        }
    }
    return strtoupper(str_pad(dechex($crc), 4, '0', STR_PAD_LEFT));
}

function buildSandboxPixEmvCode(string $gatewayName, string $orderUid, float $amount): string
{
    $merchant = substr(preg_replace('/[^A-Za-z0-9 ]/', '', strtoupper($gatewayName . ' AURUM')), 0, 22) ?: 'AURUMPLAY DEMO';
    $amountStr = number_format($amount, 2, '.', '');
    $gui = '0014BR.GOV.BCB.PIX01' . str_pad((string)strlen($orderUid), 2, '0', STR_PAD_LEFT) . $orderUid;
    $f26 = '26' . str_pad((string)strlen($gui), 2, '0', STR_PAD_LEFT) . $gui;
    $f54 = '54' . str_pad((string)strlen($amountStr), 2, '0', STR_PAD_LEFT) . $amountStr;
    $f59 = '59' . str_pad((string)strlen($merchant), 2, '0', STR_PAD_LEFT) . $merchant;
    $body = '000201' . $f26 . '520400005303986' . $f54 . '5802BR' . $f59 . '6009SAO PAULO62070503***6304';
    return $body . crc16Ccitt($body);
}

function httpJsonRequest(string $method, string $url, array $headers, ?array $jsonBody = null, ?string $rawBody = null): array
{
    if (!function_exists('curl_init')) {
        throw new RuntimeException('Extensão cURL do PHP não habilitada neste servidor.');
    }

    $ch = curl_init($url);
    $curlHeaders = $headers;
    $payloadStr = null;

    if ($jsonBody !== null) {
        $payloadStr = json_encode($jsonBody, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        $curlHeaders[] = 'Content-Type: application/json';
    } elseif ($rawBody !== null) {
        $payloadStr = $rawBody;
    }

    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CUSTOMREQUEST => strtoupper($method),
        CURLOPT_HTTPHEADER => $curlHeaders,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
    ]);

    if ($payloadStr !== null) {
        curl_setopt($ch, CURLOPT_POSTFIELDS, $payloadStr);
    }

    $rawResponse = curl_exec($ch);
    $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $curlErr = curl_error($ch);
    curl_close($ch);

    if ($rawResponse === false) {
        throw new RuntimeException('Falha na comunicação TLS com o gateway: ' . ($curlErr ?: 'Erro desconhecido'));
    }

    $decoded = json_decode((string)$rawResponse, true);
    return [
        'status' => $httpCode,
        'body' => is_array($decoded) ? $decoded : ['raw' => (string)$rawResponse],
    ];
}

function obtainOAuthToken(string $tokenUrl, string $clientId, string $clientSecret, bool $basicAuth = true): string
{
    $headers = ['Accept: application/json'];
    if ($basicAuth) {
        $headers[] = 'Authorization: Basic ' . base64_encode($clientId . ':' . $clientSecret);
        $headers[] = 'Content-Type: application/x-www-form-urlencoded';
        $res = httpJsonRequest('POST', $tokenUrl, $headers, null, 'grant_type=client_credentials');
    } else {
        $res = httpJsonRequest('POST', $tokenUrl, $headers, [
            'clientId' => $clientId,
            'clientSecret' => $clientSecret,
            'client_id' => $clientId,
            'client_secret' => $clientSecret,
        ]);
    }

    $token = $res['body']['access_token'] ?? $res['body']['token'] ?? $res['body']['data']['access_token'] ?? '';
    if ($res['status'] >= 400 || !is_string($token) || $token === '') {
        $errMsg = (string)($res['body']['message'] ?? $res['body']['error'] ?? 'Credenciais rejeitadas pelo provedor.');
        throw new RuntimeException("Erro OAuth ({$res['status']}): {$errMsg}");
    }
    return $token;
}

function testGatewayConnection(array $gatewayRow): array
{
    $id = (string)$gatewayRow['id'];
    $baseUrl = rtrim((string)$gatewayRow['api_base_url'], '/');
    $env = (string)$gatewayRow['environment'];
    $hasCreds = hasRequiredGatewayCredentials($gatewayRow);

    if ($env === 'sandbox') {
        $msg = $hasCreds
            ? 'Sandbox validado · Credenciais criptografadas e simulador EMV prontos'
            : 'Sandbox ativo em modo simulado (preencha as credenciais antes de ir para Produção)';
        return ['ok' => true, 'message' => $msg];
    }

    if (!$hasCreds) {
        return ['ok' => false, 'message' => 'Credenciais obrigatórias ausentes para o modo Produção.'];
    }

    $clientId = decryptGatewaySecret($gatewayRow['client_id_enc'] ?? null);
    $clientSecret = decryptGatewaySecret($gatewayRow['client_secret_enc'] ?? null);
    $apiKey = decryptGatewaySecret($gatewayRow['api_key_enc'] ?? null);

    try {
        switch ($id) {
            case 'ezzepay':
            case 'pixup':
            case 'bspay':
                obtainOAuthToken($baseUrl . '/oauth/token', $clientId, $clientSecret, true);
                return ['ok' => true, 'message' => 'Produção OK · Token OAuth2 obtido com sucesso'];
            case 'digitopay':
                obtainOAuthToken($baseUrl . '/token/api', $clientId, $clientSecret, false);
                return ['ok' => true, 'message' => 'Produção OK · Handshake DigitoPay validado'];
            case 'paggue':
                obtainOAuthToken($baseUrl . '/auth/login', $clientId, $clientSecret, false);
                return ['ok' => true, 'message' => 'Produção OK · Sessão Paggue validada'];
            case 'suitpay':
                $res = httpJsonRequest('GET', $baseUrl . '/gateway/consult-transactions', [
                    'Accept: application/json',
                    'ci: ' . $clientId,
                    'cs: ' . $clientSecret,
                ]);
                if ($res['status'] === 401 || $res['status'] === 403) {
                    return ['ok' => false, 'message' => "SuitPay recusou ci/cs (HTTP {$res['status']})."];
                }
                return ['ok' => true, 'message' => "Produção OK · SuitPay respondeu HTTP {$res['status']}"];
            case 'expfypay':
                $res = httpJsonRequest('GET', $baseUrl . '/balance', [
                    'Accept: application/json',
                    'X-Public-Key: ' . $clientId,
                    'X-Secret-Key: ' . $apiKey,
                ]);
                if ($res['status'] === 401 || $res['status'] === 403) {
                    return ['ok' => false, 'message' => "ExpfyPay recusou chaves (HTTP {$res['status']})."];
                }
                return ['ok' => true, 'message' => "Produção OK · ExpfyPay respondeu HTTP {$res['status']}"];
            default:
                $res = httpJsonRequest('GET', $baseUrl, [
                    'Accept: application/json',
                    'Authorization: Bearer ' . ($apiKey !== '' ? $apiKey : $clientSecret),
                ]);
                if ($res['status'] === 401 || $res['status'] === 403) {
                    return ['ok' => false, 'message' => "Gateway recusou token (HTTP {$res['status']})."];
                }
                return ['ok' => true, 'message' => "Produção OK · Endpoint respondeu HTTP {$res['status']}"];
        }
    } catch (Throwable $e) {
        return ['ok' => false, 'message' => substr($e->getMessage(), 0, 118)];
    }
}

function buildWebhookUrlForGateway(string $gatewayId): string
{
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/api/admin.php')), '/');
    return "{$scheme}://{$host}{$scriptDir}/webhook.php?gateway=" . urlencode($gatewayId);
}

function dispatchGatewayPixCharge(array $gatewayRow, array $orderParams): array
{
    $id = (string)$gatewayRow['id'];
    $name = (string)$gatewayRow['name'];
    $env = (string)$gatewayRow['environment'];
    $baseUrl = rtrim((string)$gatewayRow['api_base_url'], '/');
    $orderUid = (string)$orderParams['orderUid'];
    $amount = (float)$orderParams['amount'];
    $payerName = (string)($orderParams['payerName'] ?? 'Usuario AurumPlay');
    $payerEmail = (string)($orderParams['payerEmail'] ?? 'usuario@aurumplay.demo');
    $webhookUrl = buildWebhookUrlForGateway($id);

    if ($env === 'sandbox') {
        return [
            'externalTxId' => 'SBX_' . strtoupper($id) . '_' . bin2hex(random_bytes(5)),
            'pixCopyPaste' => buildSandboxPixEmvCode($name, $orderUid, $amount),
            'pixQrBase64' => null,
        ];
    }

    if (!hasRequiredGatewayCredentials($gatewayRow)) {
        throw new RuntimeException("Gateway {$name} sem credenciais de produção configuradas.");
    }

    $clientId = decryptGatewaySecret($gatewayRow['client_id_enc'] ?? null);
    $clientSecret = decryptGatewaySecret($gatewayRow['client_secret_enc'] ?? null);
    $apiKey = decryptGatewaySecret($gatewayRow['api_key_enc'] ?? null);

    switch ($id) {
        case 'suitpay': {
            $res = httpJsonRequest('POST', $baseUrl . '/gateway/request-qrcode', [
                'Accept: application/json',
                'ci: ' . $clientId,
                'cs: ' . $clientSecret,
            ], [
                'requestNumber' => $orderUid,
                'dueDate' => date('Y-m-d', strtotime('+1 day')),
                'amount' => $amount,
                'callbackUrl' => $webhookUrl,
                'client' => ['name' => $payerName, 'email' => $payerEmail],
            ]);
            if ($res['status'] >= 400) {
                throw new RuntimeException('SuitPay erro HTTP ' . $res['status']);
            }
            $b = $res['body'];
            return [
                'externalTxId' => (string)($b['idTransaction'] ?? $orderUid),
                'pixCopyPaste' => (string)($b['paymentCode'] ?? ''),
                'pixQrBase64' => isset($b['paymentCodeBase64']) ? (string)$b['paymentCodeBase64'] : null,
            ];
        }
        case 'paggue': {
            $token = obtainOAuthToken($baseUrl . '/auth/login', $clientId, $clientSecret, false);
            $res = httpJsonRequest('POST', $baseUrl . '/payment/pix', [
                'Accept: application/json',
                'Authorization: Bearer ' . $token,
            ], [
                'payer_name' => $payerName,
                'amount' => (int)round($amount * 100),
                'external_id' => $orderUid,
                'description' => 'Recarga AurumPlay ' . $orderUid,
                'webhook_url' => $webhookUrl,
            ]);
            if ($res['status'] >= 400) {
                throw new RuntimeException('Paggue erro HTTP ' . $res['status']);
            }
            $b = $res['body'];
            return [
                'externalTxId' => (string)($b['hash'] ?? $b['id'] ?? $orderUid),
                'pixCopyPaste' => (string)($b['payment'] ?? $b['emv'] ?? ''),
                'pixQrBase64' => null,
            ];
        }
        case 'digitopay': {
            $token = obtainOAuthToken($baseUrl . '/token/api', $clientId, $clientSecret, false);
            $res = httpJsonRequest('POST', $baseUrl . '/deposit', [
                'Accept: application/json',
                'Authorization: Bearer ' . $token,
            ], [
                'dueDate' => date('c', strtotime('+1 day')),
                'paymentOptions' => ['PIX'],
                'person' => ['name' => $payerName, 'email' => $payerEmail],
                'value' => $amount,
                'callbackUrl' => $webhookUrl,
                'idempotencyKey' => $orderUid,
            ]);
            if ($res['status'] >= 400) {
                throw new RuntimeException('DigitoPay erro HTTP ' . $res['status']);
            }
            $b = $res['body'];
            return [
                'externalTxId' => (string)($b['id'] ?? $orderUid),
                'pixCopyPaste' => (string)($b['pixCopiaECola'] ?? $b['qrCode'] ?? ''),
                'pixQrBase64' => null,
            ];
        }
        case 'ezzepay':
        case 'pixup':
        case 'bspay': {
            $token = obtainOAuthToken($baseUrl . '/oauth/token', $clientId, $clientSecret, true);
            $res = httpJsonRequest('POST', $baseUrl . '/pix/qrcode', [
                'Accept: application/json',
                'Authorization: Bearer ' . $token,
            ], [
                'amount' => $amount,
                'external_id' => $orderUid,
                'postbackUrl' => $webhookUrl,
                'payerQuestion' => 'Recarga AurumPlay ' . $orderUid,
                'payer' => ['name' => $payerName, 'email' => $payerEmail],
            ]);
            if ($res['status'] >= 400) {
                throw new RuntimeException("{$name} erro HTTP " . $res['status']);
            }
            $b = $res['body'];
            return [
                'externalTxId' => (string)($b['transactionId'] ?? $b['id'] ?? $orderUid),
                'pixCopyPaste' => (string)($b['qrcode'] ?? $b['emv'] ?? $b['pixCopiaECola'] ?? ''),
                'pixQrBase64' => null,
            ];
        }
        case 'expfypay': {
            $res = httpJsonRequest('POST', $baseUrl . '/payments', [
                'Accept: application/json',
                'X-Public-Key: ' . $clientId,
                'X-Secret-Key: ' . $apiKey,
            ], [
                'amount' => $amount,
                'description' => 'Recarga AurumPlay ' . $orderUid,
                'customer' => ['name' => $payerName, 'email' => $payerEmail],
                'external_id' => $orderUid,
                'callback_url' => $webhookUrl,
            ]);
            if ($res['status'] >= 400) {
                throw new RuntimeException('ExpfyPay erro HTTP ' . $res['status']);
            }
            $b = $res['body']['data'] ?? $res['body'];
            return [
                'externalTxId' => (string)($b['transaction_id'] ?? $b['id'] ?? $orderUid),
                'pixCopyPaste' => (string)($b['qr_code'] ?? $b['pix_code'] ?? ''),
                'pixQrBase64' => null,
            ];
        }
        case 'volut':
        case 'forceonepay':
        default: {
            $endpoint = $id === 'volut' ? '/pix/cash-in' : '/pix/charge';
            $res = httpJsonRequest('POST', $baseUrl . $endpoint, [
                'Accept: application/json',
                'Authorization: Bearer ' . $apiKey,
            ], [
                'amount' => $amount,
                'external_id' => $orderUid,
                'webhook_url' => $webhookUrl,
                'customer' => ['name' => $payerName, 'email' => $payerEmail],
            ]);
            if ($res['status'] >= 400) {
                throw new RuntimeException("{$name} erro HTTP " . $res['status']);
            }
            $b = $res['body']['data'] ?? $res['body'];
            return [
                'externalTxId' => (string)($b['txid'] ?? $b['id'] ?? $orderUid),
                'pixCopyPaste' => (string)($b['qr_code'] ?? $b['emv'] ?? $b['pix_copy_paste'] ?? ''),
                'pixQrBase64' => null,
            ];
        }
    }
}

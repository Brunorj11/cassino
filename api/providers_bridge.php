<?php
declare(strict_types=1);

require_once __DIR__ . '/gateways_crypto.php';

function getAllowedGameProviderIds(): array
{
    return [
        'fiverplay',
        'playfiver',
        'pragmatic',
        'spribe',
        'evolution',
        'jili_cq9',
        'slotegrator',
        'custom_api',
    ];
}

function validateSafeExternalEndpoint(string $url): string
{
    $trimmed = trim($url);
    $parts = parse_url($trimmed);
    if (!$parts || empty($parts['scheme']) || empty($parts['host'])) {
        throw new RuntimeException('URL da API do fornecedor inválida.');
    }

    $scheme = strtolower((string)$parts['scheme']);
    if (!in_array($scheme, ['https', 'http'], true)) {
        throw new RuntimeException('Somente protocolos HTTPS/HTTP são permitidos para integração de API.');
    }

    $host = strtolower((string)$parts['host']);
    if ($host === 'localhost' || str_ends_with($host, '.local') || str_ends_with($host, '.internal')) {
        throw new RuntimeException('Host interno não permitido na URL do fornecedor.');
    }

    if (filter_var($host, FILTER_VALIDATE_IP)) {
        $isPublic = filter_var(
            $host,
            FILTER_VALIDATE_IP,
            FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE
        );
        if ($isPublic === false) {
            throw new RuntimeException('Endereços IP privados ou reservados não são permitidos.');
        }
    }

    return substr($trimmed, 0, 255);
}

function normalizeEndpointPath(string $path, string $fallback): string
{
    $clean = trim($path);
    if ($clean === '') {
        return $fallback;
    }
    if (!str_starts_with($clean, '/')) {
        $clean = '/' . $clean;
    }
    return substr(preg_replace('/[^a-zA-Z0-9_\/.-]/', '', $clean) ?: $fallback, 0, 160);
}

function hasRequiredProviderCredentials(array $row): bool
{
    $id = (string)$row['id'];
    $hasCode = decryptGatewaySecret($row['agent_code_enc'] ?? null) !== '';
    $hasToken = decryptGatewaySecret($row['agent_token_enc'] ?? null) !== '';
    $hasSecret = decryptGatewaySecret($row['secret_key_enc'] ?? null) !== '';

    return match ($id) {
        'playfiver' => $hasToken && $hasSecret,
        'pragmatic', 'jili_cq9', 'slotegrator' => $hasCode && $hasSecret,
        'fiverplay', 'evolution' => $hasCode && $hasToken,
        'spribe', 'custom_api' => ($hasCode && ($hasToken || $hasSecret)) || ($hasToken && $hasSecret),
        default => $hasCode && ($hasToken || $hasSecret),
    };
}

function formatProviderForAdmin(array $row): array
{
    $code = maskEncryptedSecret($row['agent_code_enc'] ?? null);
    $token = maskEncryptedSecret($row['agent_token_enc'] ?? null);
    $secret = maskEncryptedSecret($row['secret_key_enc'] ?? null);
    $cb = maskEncryptedSecret($row['callback_token_enc'] ?? null);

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
        'protocolType' => (string)$row['protocol_type'],
        'environment' => (string)$row['environment'],
        'isActive' => (bool)$row['is_active'],
        'priorityOrder' => (int)$row['priority_order'],
        'rtpOverride' => (float)$row['rtp_override'],
        'ggrFeePercent' => isset($row['ggr_fee_percent']) ? (float)$row['ggr_fee_percent'] : 7.5,
        'apiBaseUrl' => (string)$row['api_base_url'],
        'launchEndpoint' => (string)$row['launch_endpoint'],
        'gamesListEndpoint' => (string)$row['games_list_endpoint'],
        'hasAgentCode' => $code['has'],
        'agentCodeMasked' => $code['masked'],
        'hasAgentToken' => $token['has'],
        'agentTokenMasked' => $token['masked'],
        'hasSecretKey' => $secret['has'],
        'secretKeyMasked' => $secret['masked'],
        'hasCallbackToken' => $cb['has'],
        'callbackTokenMasked' => $cb['masked'],
        'hasRequiredCredentials' => hasRequiredProviderCredentials($row),
        'operatorCurrency' => (string)($extra['currency'] ?? 'BRL'),
        'lastSyncedAt' => $row['last_synced_at'] ?? null,
        'lastSyncStatus' => $row['last_sync_status'] ?? null,
        'updatedAt' => $row['updated_at'] ?? null,
    ];
}

function buildProviderCallbackUrl(string $providerId): string
{
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scriptDir = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/api/admin.php')), '/');
    return "{$scheme}://{$host}{$scriptDir}/provider_callback.php?provider=" . urlencode($providerId);
}

function testGameProviderConnection(array $row): array
{
    $env = (string)$row['environment'];
    $hasCreds = hasRequiredProviderCredentials($row);

    if ($env === 'sandbox') {
        $msg = $hasCreds
            ? 'Sandbox validado · Credenciais criptografadas e Seamless Callback prontos'
            : 'Sandbox ativo · Modo simulador pronto (informe as chaves antes de ir para Produção)';
        return ['ok' => true, 'message' => $msg];
    }

    if (!$hasCreds) {
        return ['ok' => false, 'message' => 'Credenciais obrigatórias ausentes para testar em Produção.'];
    }

    try {
        $baseUrl = rtrim(validateSafeExternalEndpoint((string)$row['api_base_url']), '/');
        $listPath = normalizeEndpointPath((string)$row['games_list_endpoint'], '/games');
        $agentCode = decryptGatewaySecret($row['agent_code_enc'] ?? null);
        $agentToken = decryptGatewaySecret($row['agent_token_enc'] ?? null);
        $secretKey = decryptGatewaySecret($row['secret_key_enc'] ?? null);

        $headers = ['Accept: application/json'];
        if ($agentToken !== '') {
            $headers[] = 'Authorization: Bearer ' . $agentToken;
        }

        if ($row['id'] === 'fiverplay' || $row['id'] === 'playfiver') {
            $res = httpJsonRequest('POST', $baseUrl . $listPath, $headers, [
                'method' => 'game_list',
                'agent_code' => $agentCode,
                'agent_token' => $agentToken,
                'secret_key' => $secretKey,
            ]);
        } else {
            if ($secretKey !== '' && $agentCode !== '') {
                $nonce = bin2hex(random_bytes(8));
                $ts = (string)time();
                $headers[] = 'X-Merchant-Id: ' . $agentCode;
                $headers[] = 'X-Timestamp: ' . $ts;
                $headers[] = 'X-Nonce: ' . $nonce;
                $headers[] = 'X-Sign: ' . hash_hmac('sha256', $agentCode . ':' . $ts . ':' . $nonce, $secretKey);
            }
            $res = httpJsonRequest('GET', $baseUrl . $listPath, $headers);
        }

        if ($res['status'] === 401 || $res['status'] === 403) {
            return ['ok' => false, 'message' => "Fornecedor recusou autenticação (HTTP {$res['status']})."];
        }
        if ($res['status'] >= 500) {
            return ['ok' => false, 'message' => "Servidor do fornecedor retornou HTTP {$res['status']}."];
        }
        return ['ok' => true, 'message' => "Produção OK · Fornecedor respondeu HTTP {$res['status']}"];
    } catch (Throwable $e) {
        return ['ok' => false, 'message' => substr($e->getMessage(), 0, 130)];
    }
}

function getSandboxCatalogSeedByProvider(string $providerId): array
{
    return match ($providerId) {
        'fiverplay' => [
            ['code' => 'fortune-tiger', 'title' => 'Fortune Tiger (PG)', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'gold'],
            ['code' => 'fortune-ox', 'title' => 'Fortune Ox (PG)', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'crimson'],
            ['code' => 'fortune-rabbit', 'title' => 'Fortune Rabbit (PG)', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'gold'],
            ['code' => 'dragon-hatch', 'title' => 'Dragon Hatch 2 (PG)', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'emerald'],
        ],
        'playfiver' => [
            ['code' => 'pg-fortune-mouse', 'title' => 'Fortune Mouse (PlayFiver)', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'gold'],
            ['code' => 'pp-gates-olympus', 'title' => 'Gates of Olympus', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'blue'],
            ['code' => 'pp-sweet-bonanza', 'title' => 'Sweet Bonanza', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'crimson'],
        ],
        'pragmatic' => [
            ['code' => 'vs20olympgate', 'title' => 'Gates of Olympus 1000', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'blue'],
            ['code' => 'vs20fruitswx', 'title' => 'Sugar Rush 1000', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'crimson'],
            ['code' => 'vswaysdogs', 'title' => 'The Dog House Megaways', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'gold'],
        ],
        'spribe' => [
            ['code' => 'aviator', 'title' => 'Aviator Oficial (Spribe)', 'cat' => 'casual', 'eng' => 'crash', 'theme' => 'crimson'],
            ['code' => 'mines-spribe', 'title' => 'Mines Turbo (Spribe)', 'cat' => 'strategy', 'eng' => 'mines', 'theme' => 'blue'],
            ['code' => 'dice-spribe', 'title' => 'Dice Pro (Spribe)', 'cat' => 'casual', 'eng' => 'dice', 'theme' => 'emerald'],
        ],
        'evolution' => [
            ['code' => 'evo-lightning-roulette', 'title' => 'Lightning Roulette Live', 'cat' => 'roulette', 'eng' => 'roulette', 'theme' => 'gold'],
            ['code' => 'evo-vip-blackjack', 'title' => 'VIP Blackjack Live', 'cat' => 'cards', 'eng' => 'cards', 'theme' => 'blue'],
        ],
        'jili_cq9' => [
            ['code' => 'jili-golden-empire', 'title' => 'Golden Empire (JILI)', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'gold'],
            ['code' => 'cq9-jump-high', 'title' => 'Jump High 2 (CQ9)', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'emerald'],
        ],
        'slotegrator' => [
            ['code' => 'sg-royal-crown', 'title' => 'Royal Crown Hub', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'gold'],
            ['code' => 'sg-european-wheel', 'title' => 'European Studio Wheel', 'cat' => 'roulette', 'eng' => 'roulette', 'theme' => 'blue'],
        ],
        default => [
            ['code' => 'custom-arena-slot', 'title' => 'Arena Externa API', 'cat' => 'slots', 'eng' => 'slots', 'theme' => 'blue'],
            ['code' => 'custom-turbo-crash', 'title' => 'Turbo Crash API', 'cat' => 'casual', 'eng' => 'crash', 'theme' => 'gold'],
        ],
    };
}

function syncProviderGamesCatalog(array $providerRow, PDO $pdo): array
{
    $providerId = (string)$providerRow['id'];
    $env = (string)$providerRow['environment'];
    $rtp = (float)($providerRow['rtp_override'] ?? 96.5);

    $importedList = [];

    if ($env === 'sandbox') {
        $importedList = getSandboxCatalogSeedByProvider($providerId);
    } else {
        if (!hasRequiredProviderCredentials($providerRow)) {
            throw new RuntimeException('Preencha as credenciais do fornecedor antes de sincronizar em Produção.');
        }

        $baseUrl = rtrim(validateSafeExternalEndpoint((string)$providerRow['api_base_url']), '/');
        $listPath = normalizeEndpointPath((string)$providerRow['games_list_endpoint'], '/games');
        $agentCode = decryptGatewaySecret($providerRow['agent_code_enc'] ?? null);
        $agentToken = decryptGatewaySecret($providerRow['agent_token_enc'] ?? null);
        $secretKey = decryptGatewaySecret($providerRow['secret_key_enc'] ?? null);

        $headers = ['Accept: application/json'];
        if ($agentToken !== '') {
            $headers[] = 'Authorization: Bearer ' . $agentToken;
        }

        if ($providerId === 'fiverplay' || $providerId === 'playfiver') {
            $res = httpJsonRequest('POST', $baseUrl . $listPath, $headers, [
                'method' => 'game_list',
                'agent_code' => $agentCode,
                'agent_token' => $agentToken,
                'secret_key' => $secretKey,
            ]);
        } else {
            $res = httpJsonRequest('GET', $baseUrl . $listPath, $headers);
        }

        if ($res['status'] >= 400) {
            throw new RuntimeException("Falha ao consultar lista de jogos (HTTP {$res['status']}).");
        }

        $rawItems = $res['body']['games']
            ?? $res['body']['data']
            ?? $res['body']['list']
            ?? $res['body']['items']
            ?? [];

        if (!is_array($rawItems) || count($rawItems) === 0) {
            throw new RuntimeException('API respondeu sem itens no campo games/data.');
        }

        foreach (array_slice($rawItems, 0, 40) as $item) {
            if (!is_array($item)) continue;
            $code = trim((string)($item['game_code'] ?? $item['code'] ?? $item['id'] ?? $item['uuid'] ?? ''));
            $title = trim((string)($item['game_name'] ?? $item['name'] ?? $item['title'] ?? ''));
            if ($code === '' || $title === '') continue;

            $rawType = strtolower((string)($item['type'] ?? $item['category'] ?? 'slots'));
            $cat = match (true) {
                str_contains($rawType, 'roul') => 'roulette',
                str_contains($rawType, 'card') || str_contains($rawType, 'black') || str_contains($rawType, 'live') => 'cards',
                str_contains($rawType, 'crash') || str_contains($rawType, 'aviator') => 'casual',
                str_contains($rawType, 'mine') => 'strategy',
                default => 'slots',
            };
            $eng = match ($cat) {
                'roulette' => 'roulette',
                'cards' => 'cards',
                'strategy' => 'mines',
                'casual' => 'crash',
                default => 'slots',
            };
            $importedList[] = [
                'code' => substr($code, 0, 80),
                'title' => substr($title, 0, 80),
                'cat' => $cat,
                'eng' => $eng,
                'theme' => 'gold',
                'thumb' => isset($item['banner']) ? substr((string)$item['banner'], 0, 300) : (isset($item['image']) ? substr((string)$item['image'], 0, 300) : null),
            ];
        }
    }

    if (count($importedList) === 0) {
        throw new RuntimeException('Nenhum jogo válido encontrado para sincronizar.');
    }

    $upsert = $pdo->prepare(
        'INSERT INTO games (id, slug, title, subtitle, category_slug, engine_type, thumbnail_url, accent_theme, is_popular, is_new, is_active, min_demo_bet, max_demo_bet, rtp_demo, provider_id, external_game_code, launch_mode, sort_order)
         VALUES (:id, :slug, :title, :sub, :cat, :eng, :thumb, :theme, 1, 1, 1, 50, 5000, :rtp, :pid, :gcode, "provider_iframe", :ord)
         ON DUPLICATE KEY UPDATE title = VALUES(title), subtitle = VALUES(subtitle), category_slug = VALUES(category_slug),
                                 engine_type = VALUES(engine_type), thumbnail_url = COALESCE(VALUES(thumbnail_url), thumbnail_url),
                                 provider_id = VALUES(provider_id), external_game_code = VALUES(external_game_code),
                                 launch_mode = "provider_iframe", is_active = 1'
    );

    $count = 0;
    foreach ($importedList as $idx => $g) {
        $safeCode = preg_replace('/[^a-zA-Z0-9_-]/', '-', strtolower($g['code'])) ?: ('g' . $idx);
        $gameId = substr("prov_{$providerId}_{$safeCode}", 0, 80);
        $slug = substr("{$providerId}-{$safeCode}", 0, 80);
        $thumb = isset($g['thumb']) && is_string($g['thumb']) && str_starts_with($g['thumb'], 'https://') ? $g['thumb'] : null;

        $upsert->execute([
            ':id' => $gameId,
            ':slug' => $slug,
            ':title' => $g['title'],
            ':sub' => substr('Integrado via ' . $providerRow['name'] . ' (' . $g['code'] . ')', 0, 140),
            ':cat' => $g['cat'],
            ':eng' => $g['eng'],
            ':thumb' => $thumb,
            ':theme' => $g['theme'],
            ':rtp' => $rtp,
            ':pid' => $providerId,
            ':gcode' => $g['code'],
            ':ord' => 100 + $idx,
        ]);
        $count++;
    }

    return ['count' => $count];
}

function launchExternalProviderGame(array $providerRow, array $gameRow, array $userRow, float $balance): array
{
    $env = (string)$providerRow['environment'];
    $providerId = (string)$providerRow['id'];
    $gameCode = (string)($gameRow['external_game_code'] ?: $gameRow['slug']);
    $sessionToken = 'PS_' . bin2hex(random_bytes(12));

    if ($env === 'sandbox') {
        return [
            'sessionToken' => $sessionToken,
            'launchUrl' => null,
            'isSandbox' => true,
            'providerId' => $providerId,
            'providerName' => (string)$providerRow['name'],
            'externalGameCode' => $gameCode,
            'message' => 'Sessão Sandbox iniciada via API ' . $providerRow['name'] . ' · Código: ' . $gameCode,
        ];
    }

    if (!hasRequiredProviderCredentials($providerRow)) {
        throw new RuntimeException('Provedor em Produção sem credenciais configuradas.');
    }

    $baseUrl = rtrim(validateSafeExternalEndpoint((string)$providerRow['api_base_url']), '/');
    $launchPath = normalizeEndpointPath((string)$providerRow['launch_endpoint'], '/game/launch');
    $agentCode = decryptGatewaySecret($providerRow['agent_code_enc'] ?? null);
    $agentToken = decryptGatewaySecret($providerRow['agent_token_enc'] ?? null);
    $secretKey = decryptGatewaySecret($providerRow['secret_key_enc'] ?? null);

    $headers = ['Accept: application/json'];
    if ($agentToken !== '') {
        $headers[] = 'Authorization: Bearer ' . $agentToken;
    }

    $payload = [
        'method' => 'game_launch',
        'agent_code' => $agentCode,
        'agent_token' => $agentToken,
        'secret_key' => $secretKey,
        'user_code' => $userRow['uid'],
        'user_balance' => round($balance, 2),
        'game_code' => $gameCode,
        'provider_code' => strtoupper($providerId),
        'lang' => 'pt',
        'callback_url' => buildProviderCallbackUrl($providerId),
    ];

    $res = httpJsonRequest('POST', $baseUrl . $launchPath, $headers, $payload);
    if ($res['status'] >= 400) {
        throw new RuntimeException("Fornecedor {$providerRow['name']} retornou HTTP {$res['status']} ao iniciar jogo.");
    }

    $launchUrl = trim((string)(
        $res['body']['launch_url']
        ?? $res['body']['game_url']
        ?? $res['body']['url']
        ?? $res['body']['data']['launch_url']
        ?? $res['body']['data']['url']
        ?? ''
    ));

    $safeLaunchUrl = validateSafeExternalEndpoint($launchUrl);

    return [
        'sessionToken' => $sessionToken,
        'launchUrl' => $safeLaunchUrl,
        'isSandbox' => false,
        'providerId' => $providerId,
        'providerName' => (string)$providerRow['name'],
        'externalGameCode' => $gameCode,
        'message' => 'Sessão externa autenticada com sucesso.',
    ];
}

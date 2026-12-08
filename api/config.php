<?php
declare(strict_types=1);

/**
 * Carrega variáveis de ambiente de um arquivo .env na raiz (se existir)
 */
function loadEnvFile(string $envPath): void
{
    if (!is_file($envPath) || !is_readable($envPath)) {
        return;
    }
    $lines = file($envPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    if ($lines === false) {
        return;
    }
    foreach ($lines as $line) {
        $trimmed = trim($line);
        if ($trimmed === '' || str_starts_with($trimmed, '#')) {
            continue;
        }
        $pos = strpos($trimmed, '=');
        if ($pos === false) {
            continue;
        }
        $key = trim(substr($trimmed, 0, $pos));
        $val = trim(substr($trimmed, $pos + 1));
        $val = trim($val, "\"'");
        if ($key !== '' && getenv($key) === false) {
            putenv("$key=$val");
            $_ENV[$key] = $val;
        }
    }
}

loadEnvFile(dirname(__DIR__) . '/.env');

function envValue(string $key, string $default = ''): string
{
    $val = getenv($key);
    if ($val === false || $val === '') {
        return $default;
    }
    return $val;
}

define('DB_HOST', envValue('DB_HOST', '127.0.0.1'));
define('DB_PORT', envValue('DB_PORT', '3306'));
define('DB_NAME', envValue('DB_NAME', 'aurumplay_demo'));
define('DB_USER', envValue('DB_USER', 'root'));
define('DB_PASS', envValue('DB_PASS', ''));
define('CORS_ALLOWED_ORIGIN', envValue('CORS_ALLOWED_ORIGIN', ''));

function getJwtSecret(): string
{
    $secret = envValue('API_JWT_SECRET', '');
    if ($secret !== '') {
        return $secret;
    }
    // Fallback determinístico derivado apenas das credenciais locais caso API_JWT_SECRET ainda não tenha sido configurado
    return hash('sha256', DB_HOST . '|' . DB_NAME . '|' . DB_USER . '|aurum_local_signing');
}

function sendCorsHeaders(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $allowed = CORS_ALLOWED_ORIGIN;

    if ($allowed !== '' && $origin === $allowed) {
        header('Access-Control-Allow-Origin: ' . $allowed);
        header('Vary: Origin');
    } elseif ($origin !== '') {
        $host = $_SERVER['HTTP_HOST'] ?? '';
        $originHost = parse_url($origin, PHP_URL_HOST) ?: '';
        $serverHost = explode(':', $host)[0];
        if ($originHost !== '' && ($originHost === $serverHost || $originHost === 'localhost' || $originHost === '127.0.0.1')) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Vary: Origin');
        }
    }

    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With');
    header('Content-Type: application/json; charset=utf-8');

    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
        http_response_code(204);
        exit;
    }
}

function jsonResponse(mixed $data, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function jsonError(string $message, int $status = 400): never
{
    jsonResponse(['error' => $message], $status);
}

function getJsonInput(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function generateUid(string $prefix = 'usr'): string
{
    return $prefix . '_' . bin2hex(random_bytes(10));
}

function generateReferralCode(string $name, string $uid): string
{
    $clean = preg_replace('/[^A-Z0-9]/', '', strtoupper($name)) ?: 'AUR';
    $base = str_pad(substr($clean, 0, 4), 3, 'X');
    $suffix = strtoupper(substr(preg_replace('/[^A-Za-z0-9]/', '', $uid), -4));
    return substr($base . $suffix, 0, 16);
}

function computeLeaderboardTier(float $score): string
{
    if ($score >= 100000) return 'Imperial';
    if ($score >= 50000) return 'Safira';
    if ($score >= 25000) return 'Ouro';
    if ($score >= 12000) return 'Prata';
    return 'Bronze';
}

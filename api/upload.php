<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
sendCorsHeaders();

$admin = requireAdmin();
$action = $_GET['action'] ?? 'upload_banner';
$method = $_SERVER['REQUEST_METHOD'] ?? 'POST';

if ($method !== 'POST' || $action !== 'upload_banner') {
    jsonError('Método ou ação de upload inválida.', 405);
}

$uploaded = $_FILES['file'] ?? $_FILES['image'] ?? null;
if (empty($uploaded) || !is_array($uploaded)) {
    jsonError('Nenhum arquivo enviado.');
}

$file = $uploaded;
if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    jsonError('Falha no envio do arquivo (código ' . (int)$file['error'] . ').');
}

$maxBytes = 3 * 1024 * 1024; // 3 MB
if ((int)($file['size'] ?? 0) <= 0 || (int)$file['size'] > $maxBytes) {
    jsonError('A imagem deve ter no máximo 3 MB.');
}

$tmpPath = (string)$file['tmp_name'];
if (!is_uploaded_file($tmpPath)) {
    jsonError('Arquivo de upload inválido.', 400);
}

$mimeMap = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
    'image/gif' => 'gif',
];

$finfo = finfo_open(FILEINFO_MIME_TYPE);
$detectedMime = $finfo ? (string)finfo_file($finfo, $tmpPath) : '';
if ($finfo) {
    finfo_close($finfo);
}

if (!isset($mimeMap[$detectedMime])) {
    jsonError('Formato não permitido. Envie apenas imagens JPG, PNG, WEBP ou GIF.');
}

$ext = $mimeMap[$detectedMime];
$uploadDir = dirname(__DIR__) . '/uploads/banners';

if (!is_dir($uploadDir) && !mkdir($uploadDir, 0755, true) && !is_dir($uploadDir)) {
    jsonError('Não foi possível criar o diretório de uploads no servidor.', 500);
}

$htaccessPath = $uploadDir . '/.htaccess';
if (!file_exists($htaccessPath)) {
    @file_put_contents(
        $htaccessPath,
        "Options -Indexes\n<FilesMatch \"\\.(php|phtml|php3|php4|php5|phar|pl|py|jsp|asp|sh|cgi)$\">\n    Require all denied\n</FilesMatch>\n"
    );
}

$filename = 'bn_' . date('Ymd_His') . '_' . bin2hex(random_bytes(6)) . '.' . $ext;
$destPath = $uploadDir . '/' . $filename;

if (!move_uploaded_file($tmpPath, $destPath)) {
    jsonError('Erro ao salvar imagem enviada no servidor.', 500);
}

$pdo = getDb();
$publicUrl = '/uploads/banners/' . $filename;
writeAuditLog($pdo, $admin['uid'], $admin['email'], 'UPLOAD_BANNER_IMAGE', 'uploads', $filename, 'Upload seguro de banner: ' . $publicUrl);

jsonResponse([
    'ok' => true,
    'url' => $publicUrl,
    'mime' => $detectedMime,
    'size' => (int)$file['size'],
], 201);

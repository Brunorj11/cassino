<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
sendCorsHeaders();

$pdo = getDb();
$user = requireAuth();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $stmt = $pdo->prepare(
        'SELECT id, user_uid AS uid, user_email AS userEmail, subject, message, status, created_at AS createdAt
         FROM support_tickets
         WHERE user_uid = :uid
         ORDER BY created_at DESC
         LIMIT 20'
    );
    $stmt->execute([':uid' => $user['uid']]);
    $tickets = array_map(static function ($t) {
        $t['id'] = (string)$t['id'];
        return $t;
    }, $stmt->fetchAll());
    jsonResponse(['tickets' => $tickets]);
}

if ($method === 'POST') {
    $input = getJsonInput();
    $subject = trim((string)($input['subject'] ?? ''));
    $message = trim((string)($input['message'] ?? ''));

    if (strlen($subject) < 2 || strlen($message) < 5) {
        jsonError('Preencha assunto e mensagem corretamente.');
    }

    $pdo->prepare(
        'INSERT INTO support_tickets (user_uid, user_email, subject, message, status) VALUES (:uid, :email, :sub, :msg, "open")'
    )->execute([
        ':uid' => $user['uid'],
        ':email' => $user['email'],
        ':sub' => substr($subject, 0, 120),
        ':msg' => substr($message, 0, 1000),
    ]);

    jsonResponse(['ok' => true], 201);
}

jsonError('Método não suportado.', 405);

<?php
declare(strict_types=1);

require_once __DIR__ . '/gateways_crypto.php';

function formatSettingsForPublic(?array $row): ?array
{
    if (!$row) {
        return null;
    }
    return [
        'platformName' => (string)$row['platform_name'],
        'welcomeBonusCredits' => (float)$row['welcome_bonus_credits'],
        'dailyReloadCredits' => (float)$row['daily_reload_credits'],
        'maintenanceMode' => (bool)$row['maintenance_mode'],
        'demoModeEnabled' => isset($row['demo_mode_enabled']) ? (bool)$row['demo_mode_enabled'] : true,
        'globalRtpPercent' => isset($row['global_rtp_percent']) ? (float)$row['global_rtp_percent'] : 96.5,
        'rolloverEnabled' => isset($row['rollover_enabled']) ? (bool)$row['rollover_enabled'] : true,
        'rolloverMultiplier' => isset($row['rollover_multiplier']) ? (float)$row['rollover_multiplier'] : 2.0,
        'depositBonusEnabled' => isset($row['deposit_bonus_enabled']) ? (bool)$row['deposit_bonus_enabled'] : true,
        'firstDepositBonusPercent' => isset($row['first_deposit_bonus_percent']) ? (float)$row['first_deposit_bonus_percent'] : 100.0,
        'reloadDepositBonusPercent' => isset($row['reload_deposit_bonus_percent']) ? (float)$row['reload_deposit_bonus_percent'] : 25.0,
        'depositBonusMaxCredits' => isset($row['deposit_bonus_max_credits']) ? (float)$row['deposit_bonus_max_credits'] : 50000.0,
        'cpaEnabled' => isset($row['cpa_enabled']) ? (bool)$row['cpa_enabled'] : true,
        'cpaMinDeposit' => isset($row['cpa_min_deposit']) ? (float)$row['cpa_min_deposit'] : 20.0,
        'cpaN1Amount' => isset($row['cpa_n1_amount']) ? (float)$row['cpa_n1_amount'] : 20.0,
        'cpaN2Amount' => isset($row['cpa_n2_amount']) ? (float)$row['cpa_n2_amount'] : 8.0,
        'cpaN3Amount' => isset($row['cpa_n3_amount']) ? (float)$row['cpa_n3_amount'] : 4.0,
        'fbTrackingEnabled' => isset($row['fb_tracking_enabled']) ? (bool)$row['fb_tracking_enabled'] : false,
        'fbPixelId' => (string)($row['fb_pixel_id'] ?? ''),
        'activeTheme' => (string)($row['active_theme'] ?? 'aurum-obsidian'),
        'supportEmail' => (string)$row['support_email'],
        'announcementTicker' => (string)$row['announcement_ticker'],
        'updatedAt' => $row['updated_at'] ?? null,
    ];
}

function formatSettingsForAdmin(?array $row): ?array
{
    $base = formatSettingsForPublic($row);
    if (!$base || !$row) {
        return $base;
    }
    $capi = maskEncryptedSecret($row['fb_capi_token_enc'] ?? null);
    $base['hasFbCapiToken'] = $capi['has'];
    $base['fbCapiTokenMasked'] = $capi['masked'];
    $base['fbTestEventCode'] = (string)($row['fb_test_event_code'] ?? '');
    return $base;
}

function sendMetaCapiEvent(PDO $pdo, string $eventName, array $params = []): void
{
    try {
        $sRow = $pdo->query('SELECT fb_tracking_enabled, fb_pixel_id, fb_capi_token_enc, fb_test_event_code FROM platform_settings WHERE setting_key = "global" LIMIT 1')->fetch();
        if (!$sRow || empty($sRow['fb_tracking_enabled'])) {
            return;
        }
        $pixelId = preg_replace('/[^0-9]/', '', (string)($sRow['fb_pixel_id'] ?? ''));
        $token = decryptGatewaySecret($sRow['fb_capi_token_enc'] ?? null);
        if ($pixelId === '' || $token === '' || !function_exists('curl_init')) {
            return;
        }

        $userData = [
            'client_ip_address' => (string)($_SERVER['REMOTE_ADDR'] ?? ''),
            'client_user_agent' => substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 200),
        ];
        if (!empty($params['email'])) {
            $userData['em'] = [hash('sha256', strtolower(trim((string)$params['email'])))];
        }
        if (!empty($params['phone'])) {
            $digits = preg_replace('/\D/', '', (string)$params['phone']);
            if ($digits !== '') {
                $userData['ph'] = [hash('sha256', $digits)];
            }
        }
        if (!empty($params['uid'])) {
            $userData['external_id'] = [hash('sha256', (string)$params['uid'])];
        }

        $eventPayload = [
            'event_name' => $eventName,
            'event_time' => time(),
            'event_id' => (string)($params['eventId'] ?? bin2hex(random_bytes(8))),
            'action_source' => 'website',
            'user_data' => $userData,
        ];

        if (isset($params['value'])) {
            $eventPayload['custom_data'] = [
                'value' => round((float)$params['value'], 2),
                'currency' => 'BRL',
                'content_name' => (string)($params['contentName'] ?? 'Recarga AurumPlay'),
            ];
        }

        $body = ['data' => [$eventPayload]];
        $testCode = trim((string)($sRow['fb_test_event_code'] ?? ''));
        if ($testCode !== '') {
            $body['test_event_code'] = $testCode;
        }

        $ch = curl_init("https://graph.facebook.com/v19.0/{$pixelId}/events?access_token=" . urlencode($token));
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode($body, JSON_UNESCAPED_SLASHES),
            CURLOPT_TIMEOUT => 4,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_SSL_VERIFYPEER => true,
        ]);
        curl_exec($ch);
        curl_close($ch);
    } catch (Throwable) {
        // Telemetria de conversão nunca deve interromper o fluxo financeiro/cadastro
    }
}

/**
 * Liquida depósito aprovado dentro de uma transação DB ativa:
 * - Aplica Bônus de 1º Depósito ou Recarga subsequente
 * - Calcula e aplica meta de Rollover (se ativo)
 * - Distribui CPA Nível 1, Nível 2 e Nível 3 quando qualificado
 */
function settleDepositWithBonusRolloverAndCpa(PDO $pdo, array $order, array $wallet, string $originLabel): array
{
    $sRow = $pdo->query('SELECT * FROM platform_settings WHERE setting_key = "global" LIMIT 1')->fetch();

    $depositAmount = (float)$order['amount'];
    $baseCredits = (float)$order['credits_amount'];

    // Verifica se é primeiro depósito pago do usuário
    $paidCountStmt = $pdo->prepare('SELECT COUNT(*) FROM payment_orders WHERE user_uid = :uuid AND status = "paid"');
    $paidCountStmt->execute([':uuid' => $order['user_uid']]);
    $isFirstDeposit = ((int)$paidCountStmt->fetchColumn()) === 0;

    $bonusEnabled = $sRow ? (bool)$sRow['deposit_bonus_enabled'] : true;
    $bonusCredits = 0.0;
    $bonusPercentApplied = 0.0;

    if ($bonusEnabled) {
        $bonusPercentApplied = $isFirstDeposit
            ? (float)($sRow['first_deposit_bonus_percent'] ?? 100.0)
            : (float)($sRow['reload_deposit_bonus_percent'] ?? 25.0);
        $maxCap = (float)($sRow['deposit_bonus_max_credits'] ?? 50000.0);
        if ($bonusPercentApplied > 0) {
            $bonusCredits = min($maxCap, round($baseCredits * ($bonusPercentApplied / 100), 2));
        }
    }

    $rolloverEnabled = $sRow ? (bool)$sRow['rollover_enabled'] : true;
    $rolloverMult = (float)($sRow['rollover_multiplier'] ?? 2.0);
    $rolloverIncrement = $rolloverEnabled ? round(($baseCredits + $bonusCredits) * $rolloverMult, 2) : 0.0;

    $afterBaseBal = round((float)$wallet['balance'] + $baseCredits, 2);
    $finalBal = round($afterBaseBal + $bonusCredits, 2);
    $nextEarned = round((float)$wallet['total_earned'] + $baseCredits + $bonusCredits, 2);
    $nextRolloverTarget = round((float)($wallet['rollover_target'] ?? 0) + $rolloverIncrement, 2);

    $pdo->prepare(
        'UPDATE virtual_wallets
         SET balance = :bal, total_earned = :te, rollover_target = :rt
         WHERE user_uid = :uuid'
    )->execute([
        ':bal' => $finalBal,
        ':te' => $nextEarned,
        ':rt' => $nextRolloverTarget,
        ':uuid' => $order['user_uid'],
    ]);

    $pdo->prepare(
        'UPDATE payment_orders
         SET status = "paid", paid_at = NOW(), bonus_credits = :bcred, is_first_deposit = :ifd
         WHERE id = :id'
    )->execute([
        ':bcred' => $bonusCredits,
        ':ifd' => $isFirstDeposit ? 1 : 0,
        ':id' => $order['id'],
    ]);

    $pdo->prepare(
        'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description)
         VALUES (:uuid, "pix_credit", :amt, :bal, :desc)'
    )->execute([
        ':uuid' => $order['user_uid'],
        ':amt' => $baseCredits,
        ':bal' => $afterBaseBal,
        ':desc' => substr("{$originLabel} · Pedido {$order['order_uid']}", 0, 200),
    ]);

    if ($bonusCredits > 0) {
        $label = $isFirstDeposit ? 'Bônus 1º Depósito' : 'Bônus Recarga';
        $pdo->prepare(
            'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description)
             VALUES (:uuid, "deposit_bonus", :amt, :bal, :desc)'
        )->execute([
            ':uuid' => $order['user_uid'],
            ':amt' => $bonusCredits,
            ':bal' => $finalBal,
            ':desc' => substr("{$label} (+{$bonusPercentApplied}%) · {$order['order_uid']}", 0, 200),
        ]);
    }

    // Distribuição de CPA N1, N2 e N3 no 1º depósito qualificado
    $cpaEnabled = $sRow ? (bool)$sRow['cpa_enabled'] : true;
    $cpaMinDeposit = (float)($sRow['cpa_min_deposit'] ?? 20.0);

    if ($cpaEnabled && $isFirstDeposit && $depositAmount >= $cpaMinDeposit) {
        $cpaAmounts = [
            1 => (float)($sRow['cpa_n1_amount'] ?? 20.0),
            2 => (float)($sRow['cpa_n2_amount'] ?? 8.0),
            3 => (float)($sRow['cpa_n3_amount'] ?? 4.0),
        ];

        $uStmt = $pdo->prepare('SELECT referred_by_uid FROM users WHERE uid = :uid LIMIT 1');
        $uStmt->execute([':uid' => $order['user_uid']]);
        $currentAncestorUid = (string)($uStmt->fetchColumn() ?: '');

        for ($level = 1; $level <= 3; $level++) {
            if ($currentAncestorUid === '') {
                break;
            }
            $cpaVal = $cpaAmounts[$level] ?? 0.0;
            if ($cpaVal > 0) {
                $creditsCpa = round($cpaVal * 100, 2); // R$ 1,00 CPA = 100 CR
                $awStmt = $pdo->prepare('SELECT balance, total_earned FROM virtual_wallets WHERE user_uid = :auid FOR UPDATE');
                $awStmt->execute([':auid' => $currentAncestorUid]);
                $aw = $awStmt->fetch();
                if ($aw) {
                    $awNextBal = round((float)$aw['balance'] + $creditsCpa, 2);
                    $awNextEarned = round((float)$aw['total_earned'] + $creditsCpa, 2);
                    $pdo->prepare('UPDATE virtual_wallets SET balance = :bal, total_earned = :te WHERE user_uid = :auid')
                        ->execute([':bal' => $awNextBal, ':te' => $awNextEarned, ':auid' => $currentAncestorUid]);

                    $pdo->prepare(
                        'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description)
                         VALUES (:auid, "cpa_commission", :amt, :bal, :desc)'
                    )->execute([
                        ':auid' => $currentAncestorUid,
                        ':amt' => $creditsCpa,
                        ':bal' => $awNextBal,
                        ':desc' => substr("Comissão CPA N{$level} (R$ " . number_format($cpaVal, 2, ',', '.') . ") · {$order['order_uid']}", 0, 200),
                    ]);
                }

                $pdo->prepare(
                    'UPDATE agents SET virtual_commission_earned = virtual_commission_earned + :cpa WHERE user_uid = :auid'
                )->execute([':cpa' => $creditsCpa, ':auid' => $currentAncestorUid]);

                $pdo->prepare(
                    'INSERT INTO cpa_commissions (agent_uid, source_user_uid, order_uid, level, deposit_amount, commission_amount)
                     VALUES (:auid, :suid, :ouid, :lvl, :dep, :comm)'
                )->execute([
                    ':auid' => $currentAncestorUid,
                    ':suid' => $order['user_uid'],
                    ':ouid' => $order['order_uid'],
                    ':lvl' => $level,
                    ':dep' => $depositAmount,
                    ':comm' => $cpaVal,
                ]);
            }

            $nextStmt = $pdo->prepare('SELECT referred_by_uid FROM users WHERE uid = :uid LIMIT 1');
            $nextStmt->execute([':uid' => $currentAncestorUid]);
            $currentAncestorUid = (string)($nextStmt->fetchColumn() ?: '');
        }
    }

    return [
        'isFirstDeposit' => $isFirstDeposit,
        'bonusCredits' => $bonusCredits,
        'rolloverAdded' => $rolloverIncrement,
        'finalBalance' => $finalBal,
    ];
}

<?php
declare(strict_types=1);

require_once __DIR__ . '/middleware.php';
require_once __DIR__ . '/promotions_engine.php';
sendCorsHeaders();

$pdo = getDb();
$action = $_GET['action'] ?? 'overview';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($action === 'overview' && $method === 'GET') {
    $user = getAuthenticatedUser();
    $uid = $user ? $user['uid'] : null;

    $rouletteConfig = getRouletteConfig($pdo);
    $rouletteState = $uid
        ? getActiveOrLatestRouletteCycle($pdo, $uid)
        : ['cycle' => null, 'helpers' => []];

    $promoData = computeUserTasksAndVip($pdo, $uid);
    $mining = computeMiningStatus($pdo, $uid, (int)$promoData['userVip']['currentLevel']);

    jsonResponse([
        'rouletteConfig' => $rouletteConfig,
        'rouletteCycle' => $rouletteState['cycle'],
        'rouletteHelpers' => $rouletteState['helpers'],
        'events' => $promoData['events'],
        'tasks' => $promoData['tasks'],
        'vipTiers' => $promoData['vipTiers'],
        'userVip' => $promoData['userVip'],
        'rebate' => $promoData['rebate'],
        'readyPendingItems' => $promoData['readyPendingItems'],
        'pendingClaims' => $promoData['pendingClaims'],
        'claimHistory' => $promoData['claimHistory'],
        'mining' => $mining,
    ]);
}

// Todas as ações mutáveis exigem autenticação
$user = requireAuth();
$uid = $user['uid'];

if ($action === 'roulette_spin' && $method === 'POST') {
    $cfg = getRouletteConfig($pdo);
    if (!$cfg['isActive']) {
        jsonError('A Roleta da Fortuna está temporariamente desativada pela administração.');
    }

    $pdo->beginTransaction();
    try {
        expireOldRouletteCycles($pdo, $uid);
        $stmt = $pdo->prepare(
            'SELECT * FROM roulette_cycles
             WHERE user_uid = :uid AND status IN ("in_progress", "ready_to_claim")
             ORDER BY id DESC LIMIT 1 FOR UPDATE'
        );
        $stmt->execute([':uid' => $uid]);
        $cycle = $stmt->fetch();

        if (!$cycle) {
            $hours = max(1, (int)$cfg['cycleHours']);
            $spins = max(1, (int)$cfg['freeSpinsPerCycle']);
            $target = max(10.0, (float)$cfg['targetAmount']);

            $ins = $pdo->prepare(
                'INSERT INTO roulette_cycles (user_uid, status, target_amount, current_amount, spins_left, share_boost_used, invites_count, expires_at)
                 VALUES (:uid, "in_progress", :tgt, 0.00, :sp, 0, 0, DATE_ADD(NOW(), INTERVAL :hrs HOUR))'
            );
            $ins->execute([
                ':uid' => $uid,
                ':tgt' => $target,
                ':sp' => $spins,
                ':hrs' => $hours,
            ]);
            $cycleId = (int)$pdo->lastInsertId();
            $fresh = $pdo->prepare('SELECT * FROM roulette_cycles WHERE id = :id LIMIT 1');
            $fresh->execute([':id' => $cycleId]);
            $cycle = $fresh->fetch();
        }

        if ($cycle['status'] === 'ready_to_claim') {
            $pdo->rollBack();
            jsonError('Você já atingiu 100% da meta! Clique em Resgatar Prêmio.');
        }

        $spinsLeft = (int)$cycle['spins_left'];
        if ($spinsLeft <= 0) {
            $pdo->rollBack();
            jsonError('Seus giros grátis acabaram! Compartilhe seu link e convide amigos para completar o saque.');
        }

        $target = (float)$cycle['target_amount'];
        $current = (float)$cycle['current_amount'];
        $invites = (int)$cycle['invites_count'];
        $added = 0.0;

        if ($current <= 0.01) {
            // Primeiro giro clássico chinês: chega bem perto da meta (ex: 93,50 a 96,80 de 100,00)
            $minInit = min($target - 1.0, max(1.0, (float)$cfg['initialMinAmount']));
            $maxInit = min($target - 0.5, max($minInit, (float)$cfg['initialMaxAmount']));
            $cents = random_int((int)round($minInit * 100), (int)round($maxInit * 100));
            $added = round($cents / 100, 2);
        } else {
            // Giros seguintes dão pequenos incrementos até ~98.5% para incentivar convite de amigos
            $reserveForInvite = $invites > 0 ? 0.0 : max(0.80, (float)$cfg['inviteHelpMin']);
            $ceiling = max($current, round($target - $reserveForInvite, 2));
            $room = max(0.0, round($ceiling - $current, 2));
            if ($room <= 0.05) {
                $added = 0.05;
            } else {
                $maxStep = min($room, max(0.25, round($room * 0.65, 2)));
                $added = round(random_int(15, max(15, (int)round($maxStep * 100))) / 100, 2);
            }
            if ($current + $added >= $target && $invites === 0) {
                $added = max(0.01, round($target - 0.85 - $current, 2));
            }
        }

        $nextAmount = min($target, round($current + $added, 2));
        $nextSpins = $spinsLeft - 1;
        $nextStatus = $nextAmount >= $target ? 'ready_to_claim' : 'in_progress';

        $pdo->prepare(
            'UPDATE roulette_cycles SET current_amount = :amt, spins_left = :sp, status = :st WHERE id = :id'
        )->execute([
            ':amt' => $nextAmount,
            ':sp' => $nextSpins,
            ':st' => $nextStatus,
            ':id' => $cycle['id'],
        ]);

        $slices = $cfg['slices'];
        $sliceIndex = $current <= 0.01 ? 4 : random_int(0, max(0, count($slices) - 1));
        $wonLabel = (string)($slices[$sliceIndex]['label'] ?? ($cfg['currencyLabel'] . ' ' . number_format($added, 2, ',', '.')));

        $pdo->prepare(
            'INSERT INTO roulette_helpers (cycle_id, helper_uid, helper_name, amount_added, source)
             VALUES (:cid, :uid, :hname, :amt, "spin")'
        )->execute([
            ':cid' => $cycle['id'],
            ':uid' => $uid,
            ':hname' => substr(($user['display_name'] ?? 'Você') . ' (Giro da Roleta)', 0, 80),
            ':amt' => $added,
        ]);

        $pdo->commit();

        $state = getActiveOrLatestRouletteCycle($pdo, $uid);
        jsonResponse([
            'ok' => true,
            'addedAmount' => $added,
            'sliceIndex' => $sliceIndex,
            'wonLabel' => $wonLabel,
            'cycle' => $state['cycle'],
            'helpers' => $state['helpers'],
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao girar a roleta: ' . $e->getMessage(), 500);
    }
}

if ($action === 'roulette_share_boost' && $method === 'POST') {
    $cfg = getRouletteConfig($pdo);
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            'SELECT * FROM roulette_cycles
             WHERE user_uid = :uid AND status = "in_progress"
             ORDER BY id DESC LIMIT 1 FOR UPDATE'
        );
        $stmt->execute([':uid' => $uid]);
        $cycle = $stmt->fetch();
        if (!$cycle) {
            $pdo->rollBack();
            jsonError('Gire a roleta primeiro antes de compartilhar.');
        }
        if ((int)$cycle['share_boost_used'] === 1) {
            $pdo->rollBack();
            $state = getActiveOrLatestRouletteCycle($pdo, $uid);
            jsonResponse([
                'ok' => true,
                'alreadyUsed' => true,
                'addedAmount' => 0,
                'cycle' => $state['cycle'],
                'helpers' => $state['helpers'],
            ]);
        }

        $target = (float)$cycle['target_amount'];
        $current = (float)$cycle['current_amount'];
        $boost = max(0.20, (float)$cfg['shareBoostAmount']);
        $maxCap = max($current, round($target - 0.50, 2));
        $added = min($boost, max(0.0, round($maxCap - $current, 2)));
        $nextAmount = round($current + $added, 2);

        $pdo->prepare(
            'UPDATE roulette_cycles SET current_amount = :amt, share_boost_used = 1 WHERE id = :id'
        )->execute([
            ':amt' => $nextAmount,
            ':id' => $cycle['id'],
        ]);

        if ($added > 0) {
            $pdo->prepare(
                'INSERT INTO roulette_helpers (cycle_id, helper_uid, helper_name, amount_added, source)
                 VALUES (:cid, :uid, "Bônus de Compartilhamento", :amt, "share")'
            )->execute([
                ':cid' => $cycle['id'],
                ':uid' => $uid,
                ':amt' => $added,
            ]);
        }

        $pdo->commit();
        $state = getActiveOrLatestRouletteCycle($pdo, $uid);
        jsonResponse([
            'ok' => true,
            'alreadyUsed' => false,
            'addedAmount' => $added,
            'cycle' => $state['cycle'],
            'helpers' => $state['helpers'],
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao registrar compartilhamento: ' . $e->getMessage(), 500);
    }
}

if ($action === 'roulette_claim' && $method === 'POST') {
    $cfg = getRouletteConfig($pdo);
    $pdo->beginTransaction();
    try {
        $stmt = $pdo->prepare(
            'SELECT * FROM roulette_cycles
             WHERE user_uid = :uid AND status IN ("in_progress", "ready_to_claim")
             ORDER BY id DESC LIMIT 1 FOR UPDATE'
        );
        $stmt->execute([':uid' => $uid]);
        $cycle = $stmt->fetch();
        if (!$cycle) {
            $pdo->rollBack();
            jsonError('Nenhum ciclo ativo da roleta encontrado.');
        }

        if ((float)$cycle['current_amount'] < (float)$cycle['target_amount']) {
            $pdo->rollBack();
            jsonError('Complete 100% da barra convidando amigos antes de resgatar!');
        }

        $rewardCredits = max(100.0, (float)$cfg['rewardCredits']);
        $requireApproval = (bool)$cfg['requireApproval'];

        $pdo->prepare(
            'UPDATE roulette_cycles SET status = "claimed", claimed_at = NOW() WHERE id = :id'
        )->execute([':id' => $cycle['id']]);

        $claimStatus = $requireApproval ? 'pending' : 'claimed';
        $pdo->prepare(
            'INSERT INTO promo_claims (user_uid, source_type, source_ref_id, title, amount_credits, status, claimed_at)
             VALUES (:uid, "roulette", :ref, :title, :amt, :st, ' . ($requireApproval ? 'NULL' : 'NOW()') . ')'
        )->execute([
            ':uid' => $uid,
            ':ref' => 'cycle_' . $cycle['id'],
            ':title' => substr($cfg['title'], 0, 120),
            ':amt' => $rewardCredits,
            ':st' => $claimStatus,
        ]);

        $wallet = null;
        if (!$requireApproval) {
            $wallet = creditUserPromoWallet(
                $pdo,
                $uid,
                $rewardCredits,
                'Prêmio Roleta Convide & Saque #' . $cycle['id'],
                (float)$cfg['rolloverMultiplier']
            );
        }

        $pdo->commit();
        jsonResponse([
            'ok' => true,
            'pendingApproval' => $requireApproval,
            'rewardCredits' => $rewardCredits,
            'wallet' => $wallet,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError('Erro ao resgatar prêmio da roleta: ' . $e->getMessage(), 500);
    }
}

if ($action === 'claim_event' && $method === 'POST') {
    $input = getJsonInput();
    $eventId = trim((string)($input['eventId'] ?? ''));
    if ($eventId === '') {
        jsonError('Evento inválido.');
    }

    $pdo->beginTransaction();
    try {
        $evStmt = $pdo->prepare('SELECT * FROM promo_events WHERE id = :id AND is_active = 1 LIMIT 1');
        $evStmt->execute([':id' => $eventId]);
        $ev = $evStmt->fetch();
        if (!$ev) {
            $pdo->rollBack();
            jsonError('Evento não encontrado ou inativo.', 404);
        }

        $chk = $pdo->prepare(
            'SELECT id FROM promo_claims WHERE user_uid = :uid AND source_type = "event" AND source_ref_id = :ref AND status != "rejected" LIMIT 1 FOR UPDATE'
        );
        $chk->execute([':uid' => $uid, ':ref' => $eventId]);
        if ($chk->fetch()) {
            $pdo->rollBack();
            jsonError('Você já resgatou este evento.');
        }

        if ((float)$ev['min_deposit'] > 0) {
            $depStmt = $pdo->prepare('SELECT COALESCE(SUM(amount), 0) FROM payment_orders WHERE user_uid = :uid AND status = "paid"');
            $depStmt->execute([':uid' => $uid]);
            $totalDep = (float)$depStmt->fetchColumn();
            if ($totalDep < (float)$ev['min_deposit']) {
                $pdo->rollBack();
                jsonError('Requer depósito mínimo acumulado de R$ ' . number_format((float)$ev['min_deposit'], 2, ',', '.') . ' para resgatar.');
            }
        }

        $reward = max(1.0, (float)$ev['reward_credits']);
        $pdo->prepare(
            'INSERT INTO promo_claims (user_uid, source_type, source_ref_id, title, amount_credits, status, claimed_at)
             VALUES (:uid, "event", :ref, :title, :amt, "claimed", NOW())'
        )->execute([
            ':uid' => $uid,
            ':ref' => $eventId,
            ':title' => substr('Evento: ' . $ev['title'], 0, 120),
            ':amt' => $reward,
        ]);

        $wallet = creditUserPromoWallet($pdo, $uid, $reward, 'Evento Promocional · ' . $ev['title']);
        $pdo->commit();
        jsonResponse(['ok' => true, 'rewardCredits' => $reward, 'wallet' => $wallet]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError($e->getMessage(), 400);
    }
}

if ($action === 'claim_task' && $method === 'POST') {
    $input = getJsonInput();
    $taskId = trim((string)($input['taskId'] ?? ''));

    $pdo->beginTransaction();
    try {
        $promoData = computeUserTasksAndVip($pdo, $uid);
        $targetTask = null;
        foreach ($promoData['tasks'] as $t) {
            if ($t['id'] === $taskId) {
                $targetTask = $t;
                break;
            }
        }
        if (!$targetTask) {
            $pdo->rollBack();
            jsonError('Tarefa não encontrada.', 404);
        }
        if ($targetTask['claimed']) {
            $pdo->rollBack();
            jsonError('Esta tarefa já foi resgatada.');
        }
        if (!$targetTask['completed']) {
            $pdo->rollBack();
            jsonError('Complete os requisitos da tarefa antes de resgatar.');
        }

        $reward = max(1.0, (float)$targetTask['rewardCredits']);
        $pdo->prepare(
            'INSERT INTO promo_claims (user_uid, source_type, source_ref_id, title, amount_credits, status, claimed_at)
             VALUES (:uid, "task", :ref, :title, :amt, "claimed", NOW())'
        )->execute([
            ':uid' => $uid,
            ':ref' => $taskId,
            ':title' => substr('Tarefa: ' . $targetTask['title'], 0, 120),
            ':amt' => $reward,
        ]);

        $wallet = creditUserPromoWallet($pdo, $uid, $reward, 'Tarefa Concluída · ' . $targetTask['title']);
        $pdo->commit();
        jsonResponse(['ok' => true, 'rewardCredits' => $reward, 'wallet' => $wallet]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError($e->getMessage(), 400);
    }
}

if ($action === 'claim_rebate' && $method === 'POST') {
    $pdo->beginTransaction();
    try {
        $promoData = computeUserTasksAndVip($pdo, $uid);
        $reb = $promoData['rebate'];
        $amount = (float)$reb['claimableCredits'];
        if ($amount < 1.0) {
            $pdo->rollBack();
            jsonError('Volume mínimo para gerar Rebate resgatável ainda não atingido (mín. 1,00 CR).');
        }

        $pdo->prepare(
            'INSERT INTO promo_claims (user_uid, source_type, source_ref_id, title, amount_credits, rebate_wagered_snapshot, status, claimed_at)
             VALUES (:uid, "rebate", :ref, :title, :amt, :snap, "claimed", NOW())'
        )->execute([
            ':uid' => $uid,
            ':ref' => 'rebate_' . time(),
            ':title' => sprintf('Rebate %.2f%% (%s)', $reb['rebatePercent'], $promoData['userVip']['currentName']),
            ':amt' => $amount,
            ':snap' => (float)$reb['totalWagered'],
        ]);

        $wallet = creditUserPromoWallet($pdo, $uid, $amount, 'Rebate Automático (' . $reb['rebatePercent'] . '%)');
        $pdo->commit();
        jsonResponse(['ok' => true, 'rewardCredits' => $amount, 'wallet' => $wallet]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError($e->getMessage(), 400);
    }
}

if ($action === 'claim_vip' && $method === 'POST') {
    $input = getJsonInput();
    $level = (int)($input['level'] ?? 0);

    $pdo->beginTransaction();
    try {
        $promoData = computeUserTasksAndVip($pdo, $uid);
        $targetTier = null;
        foreach ($promoData['vipTiers'] as $vt) {
            if ((int)$vt['level'] === $level) {
                $targetTier = $vt;
                break;
            }
        }
        if (!$targetTier) {
            $pdo->rollBack();
            jsonError('Nível VIP não encontrado.', 404);
        }
        if (!$targetTier['unlocked']) {
            $pdo->rollBack();
            jsonError('Você ainda não atingiu o volume apostado necessário para este nível VIP.');
        }
        if ($targetTier['claimed']) {
            $pdo->rollBack();
            jsonError('O bônus deste nível VIP já foi resgatado.');
        }

        $reward = max(1.0, (float)$targetTier['levelUpBonus']);
        $pdo->prepare(
            'INSERT INTO promo_claims (user_uid, source_type, source_ref_id, title, amount_credits, status, claimed_at)
             VALUES (:uid, "vip", :ref, :title, :amt, "claimed", NOW())'
        )->execute([
            ':uid' => $uid,
            ':ref' => 'vip_' . $level,
            ':title' => substr('Subida ' . $targetTier['name'], 0, 120),
            ':amt' => $reward,
        ]);

        $wallet = creditUserPromoWallet($pdo, $uid, $reward, 'Bônus VIP · ' . $targetTier['name']);
        $pdo->commit();
        jsonResponse(['ok' => true, 'rewardCredits' => $reward, 'wallet' => $wallet]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError($e->getMessage(), 400);
    }
}

if ($action === 'redeem_code' && $method === 'POST') {
    $input = getJsonInput();
    $code = strtoupper(preg_replace('/[^A-Z0-9_-]/', '', trim((string)($input['code'] ?? ''))));
    if (strlen($code) < 3) {
        jsonError('Informe um código promocional válido.');
    }

    $pdo->beginTransaction();
    try {
        $cStmt = $pdo->prepare('SELECT * FROM promo_redeem_codes WHERE code = :code AND is_active = 1 LIMIT 1 FOR UPDATE');
        $cStmt->execute([':code' => $code]);
        $row = $cStmt->fetch();
        if (!$row) {
            $pdo->rollBack();
            jsonError('Código de resgate inválido ou expirado.', 404);
        }
        if (!empty($row['expires_at']) && strtotime((string)$row['expires_at']) < time()) {
            $pdo->rollBack();
            jsonError('Este código promocional expirou.');
        }
        if ((int)$row['used_count'] >= (int)$row['max_uses']) {
            $pdo->rollBack();
            jsonError('Este código atingiu o limite máximo de resgates.');
        }

        $dup = $pdo->prepare(
            'SELECT id FROM promo_claims WHERE user_uid = :uid AND source_type = "redeem_code" AND source_ref_id = :ref LIMIT 1 FOR UPDATE'
        );
        $dup->execute([':uid' => $uid, ':ref' => $code]);
        if ($dup->fetch()) {
            $pdo->rollBack();
            jsonError('Você já utilizou este código de resgate.');
        }

        $reward = (float)$row['reward_credits'];
        $pdo->prepare('UPDATE promo_redeem_codes SET used_count = used_count + 1 WHERE id = :id')
            ->execute([':id' => $row['id']]);

        $pdo->prepare(
            'INSERT INTO promo_claims (user_uid, source_type, source_ref_id, title, amount_credits, status, claimed_at)
             VALUES (:uid, "redeem_code", :ref, :title, :amt, "claimed", NOW())'
        )->execute([
            ':uid' => $uid,
            ':ref' => $code,
            ':title' => substr("Código {$code} · {$row['title']}", 0, 120),
            ':amt' => $reward,
        ]);

        $wallet = creditUserPromoWallet($pdo, $uid, $reward, "Código Promocional {$code}");
        $pdo->commit();
        jsonResponse(['ok' => true, 'rewardCredits' => $reward, 'wallet' => $wallet]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError($e->getMessage(), 400);
    }
}

if ($action === 'claim_all_pending' && $method === 'POST') {
    $pdo->beginTransaction();
    try {
        $promoData = computeUserTasksAndVip($pdo, $uid);
        $totalReward = 0.0;
        $claimedCount = 0;

        foreach ($promoData['readyPendingItems'] as $item) {
            $amt = (float)$item['amountCredits'];
            if ($amt <= 0) {
                continue;
            }
            if ($item['sourceType'] === 'task') {
                $pdo->prepare(
                    'INSERT INTO promo_claims (user_uid, source_type, source_ref_id, title, amount_credits, status, claimed_at)
                     VALUES (:uid, "task", :ref, :title, :amt, "claimed", NOW())'
                )->execute([
                    ':uid' => $uid,
                    ':ref' => $item['sourceRefId'],
                    ':title' => substr($item['title'], 0, 120),
                    ':amt' => $amt,
                ]);
            } elseif ($item['sourceType'] === 'vip') {
                $pdo->prepare(
                    'INSERT INTO promo_claims (user_uid, source_type, source_ref_id, title, amount_credits, status, claimed_at)
                     VALUES (:uid, "vip", :ref, :title, :amt, "claimed", NOW())'
                )->execute([
                    ':uid' => $uid,
                    ':ref' => 'vip_' . $item['sourceRefId'],
                    ':title' => substr($item['title'], 0, 120),
                    ':amt' => $amt,
                ]);
            } elseif ($item['sourceType'] === 'rebate') {
                $pdo->prepare(
                    'INSERT INTO promo_claims (user_uid, source_type, source_ref_id, title, amount_credits, rebate_wagered_snapshot, status, claimed_at)
                     VALUES (:uid, "rebate", :ref, :title, :amt, :snap, "claimed", NOW())'
                )->execute([
                    ':uid' => $uid,
                    ':ref' => 'rebate_batch_' . time(),
                    ':title' => substr($item['title'], 0, 120),
                    ':amt' => $amt,
                    ':snap' => (float)$promoData['rebate']['totalWagered'],
                ]);
            }
            $totalReward += $amt;
            $claimedCount++;
        }

        if ($claimedCount === 0 || $totalReward <= 0) {
            $pdo->rollBack();
            jsonError('Nenhum bônus pendente disponível para resgate no momento.');
        }

        $wallet = creditUserPromoWallet(
            $pdo,
            $uid,
            round($totalReward, 2),
            "Resgate em lote ({$claimedCount} bônus pendentes)"
        );
        $pdo->commit();
        jsonResponse([
            'ok' => true,
            'claimedCount' => $claimedCount,
            'totalReward' => round($totalReward, 2),
            'wallet' => $wallet,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError($e->getMessage(), 400);
    }
}

if ($action === 'claim_mining' && $method === 'POST') {
    $pdo->beginTransaction();
    try {
        // Lock carteira para serializar tentativas simultâneas do mesmo usuário
        $lockWallet = $pdo->prepare('SELECT user_uid FROM virtual_wallets WHERE user_uid = :uid FOR UPDATE');
        $lockWallet->execute([':uid' => $uid]);
        if (!$lockWallet->fetch()) {
            $pdo->rollBack();
            jsonError('Carteira não encontrada.', 404);
        }

        $promoData = computeUserTasksAndVip($pdo, $uid);
        $mining = computeMiningStatus($pdo, $uid, (int)$promoData['userVip']['currentLevel']);
        $cfg = $mining['config'];

        if (!$cfg['isActive']) {
            $pdo->rollBack();
            jsonError('A mineração programada está desativada pela administração.');
        }
        if (!$mining['isWindowOpen'] || empty($mining['activeSlotTime']) || empty($mining['activeSlotDate'])) {
            $pdo->rollBack();
            $next = $mining['nextSlotTime'] ? " Próximo horário programado: {$mining['nextSlotTime']}." : '';
            jsonError('Nenhuma janela de mineração aberta neste momento.' . $next);
        }
        if ($mining['alreadyClaimedActiveSlot']) {
            $pdo->rollBack();
            jsonError('Você já minerou o bônus deste horário (' . $mining['activeSlotTime'] . '). Aguarde o próximo!');
        }
        if (!empty($mining['ineligibleReason'])) {
            $pdo->rollBack();
            jsonError($mining['ineligibleReason']);
        }

        $minReward = max(1, (int)round((float)$cfg['minRewardCredits']));
        $maxReward = max($minReward, (int)round((float)$cfg['maxRewardCredits']));
        $reward = (float)random_int($minReward, $maxReward);

        $slotDate = (string)$mining['activeSlotDate'];
        $slotTime = (string)$mining['activeSlotTime'];

        $pdo->prepare(
            'INSERT INTO mining_claims (user_uid, slot_date, slot_time, reward_credits)
             VALUES (:uid, :sdate, :stime, :rew)'
        )->execute([
            ':uid' => $uid,
            ':sdate' => $slotDate,
            ':stime' => $slotTime,
            ':rew' => $reward,
        ]);

        try {
            $pdo->prepare(
                'INSERT INTO promo_claims (user_uid, source_type, source_ref_id, title, amount_credits, status, claimed_at)
                 VALUES (:uid, "mining", :ref, :title, :amt, "claimed", NOW())'
            )->execute([
                ':uid' => $uid,
                ':ref' => 'mining_' . $slotDate . '_' . str_replace(':', '', $slotTime),
                ':title' => substr("Mineração {$slotTime} · {$cfg['title']}", 0, 120),
                ':amt' => $reward,
            ]);
        } catch (Throwable) {
            // Caso promo_claims ainda não tenha o enum 'mining', o crédito e mining_claims já garantem o histórico
        }

        $wallet = creditUserPromoWallet(
            $pdo,
            $uid,
            $reward,
            "Mineração Programada ({$slotTime}) · {$cfg['title']}",
            (float)$cfg['rolloverMultiplier']
        );

        $pdo->commit();
        $freshMining = computeMiningStatus($pdo, $uid, (int)$promoData['userVip']['currentLevel']);
        jsonResponse([
            'ok' => true,
            'rewardCredits' => $reward,
            'slotTime' => $slotTime,
            'wallet' => $wallet,
            'mining' => $freshMining,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        jsonError($e->getMessage(), 400);
    }
}

jsonError('Ação promocional inválida.', 404);

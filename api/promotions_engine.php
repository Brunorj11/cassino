<?php
declare(strict_types=1);

function getDefaultRouletteSlices(): array
{
    return [
        ['label' => 'R$ 100', 'value' => 100, 'color' => '#DC2626'],
        ['label' => 'R$ 50', 'value' => 50, 'color' => '#D97706'],
        ['label' => 'R$ 20', 'value' => 20, 'color' => '#1D4ED8'],
        ['label' => 'Bônus +5', 'value' => 5, 'color' => '#7C3AED'],
        ['label' => 'R$ 95', 'value' => 95, 'color' => '#B91C1C'],
        ['label' => 'R$ 10', 'value' => 10, 'color' => '#047857'],
        ['label' => 'Giro +1', 'value' => 1, 'color' => '#B45309'],
        ['label' => 'R$ 25', 'value' => 25, 'color' => '#0F172A'],
    ];
}

function getRouletteConfig(PDO $pdo): array
{
    $row = $pdo->query('SELECT * FROM roulette_config WHERE config_key = "global" LIMIT 1')->fetch();
    if (!$row) {
        return [
            'isActive' => true,
            'title' => 'Roleta da Fortuna R$ 100',
            'subtitle' => 'Gire grátis e convide amigos pelo seu link exclusivo para completar 100% e resgatar!',
            'currencyLabel' => 'R$',
            'targetAmount' => 100.0,
            'rewardCredits' => 10000.0,
            'initialMinAmount' => 93.5,
            'initialMaxAmount' => 96.8,
            'inviteHelpMin' => 1.2,
            'inviteHelpMax' => 3.5,
            'shareBoostAmount' => 1.5,
            'freeSpinsPerCycle' => 3,
            'cycleHours' => 24,
            'rolloverMultiplier' => 2.0,
            'requireApproval' => false,
            'slices' => getDefaultRouletteSlices(),
        ];
    }

    $slices = json_decode((string)$row['slices_json'], true);
    if (!is_array($slices) || count($slices) < 4) {
        $slices = getDefaultRouletteSlices();
    }

    return [
        'isActive' => (bool)$row['is_active'],
        'title' => (string)$row['title'],
        'subtitle' => (string)$row['subtitle'],
        'currencyLabel' => (string)$row['currency_label'],
        'targetAmount' => (float)$row['target_amount'],
        'rewardCredits' => (float)$row['reward_credits'],
        'initialMinAmount' => (float)$row['initial_min_amount'],
        'initialMaxAmount' => (float)$row['initial_max_amount'],
        'inviteHelpMin' => (float)$row['invite_help_min'],
        'inviteHelpMax' => (float)$row['invite_help_max'],
        'shareBoostAmount' => (float)$row['share_boost_amount'],
        'freeSpinsPerCycle' => (int)$row['free_spins_per_cycle'],
        'cycleHours' => (int)$row['cycle_hours'],
        'rolloverMultiplier' => (float)$row['rollover_multiplier'],
        'requireApproval' => (bool)$row['require_approval'],
        'slices' => $slices,
    ];
}

function formatRouletteCycle(?array $row): ?array
{
    if (!$row) {
        return null;
    }
    return [
        'id' => (string)$row['id'],
        'userUid' => (string)$row['user_uid'],
        'status' => (string)$row['status'],
        'targetAmount' => (float)$row['target_amount'],
        'currentAmount' => (float)$row['current_amount'],
        'spinsLeft' => (int)$row['spins_left'],
        'shareBoostUsed' => (bool)$row['share_boost_used'],
        'invitesCount' => (int)$row['invites_count'],
        'expiresAt' => (string)$row['expires_at'],
        'claimedAt' => $row['claimed_at'] ?: null,
        'createdAt' => (string)$row['created_at'],
    ];
}

function formatRouletteHelper(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'helperName' => (string)$row['helper_name'],
        'amountAdded' => (float)$row['amount_added'],
        'source' => (string)$row['source'],
        'createdAt' => (string)$row['created_at'],
    ];
}

function expireOldRouletteCycles(PDO $pdo, string $uid): void
{
    $pdo->prepare(
        'UPDATE roulette_cycles
         SET status = "expired"
         WHERE user_uid = :uid AND status = "in_progress" AND expires_at <= NOW()'
    )->execute([':uid' => $uid]);
}

function getActiveOrLatestRouletteCycle(PDO $pdo, string $uid): array
{
    expireOldRouletteCycles($pdo, $uid);
    $stmt = $pdo->prepare(
        'SELECT * FROM roulette_cycles
         WHERE user_uid = :uid AND status IN ("in_progress", "ready_to_claim")
         ORDER BY id DESC LIMIT 1'
    );
    $stmt->execute([':uid' => $uid]);
    $cycle = $stmt->fetch();

    if (!$cycle) {
        return ['cycle' => null, 'helpers' => []];
    }

    $hStmt = $pdo->prepare(
        'SELECT * FROM roulette_helpers WHERE cycle_id = :cid ORDER BY id DESC LIMIT 30'
    );
    $hStmt->execute([':cid' => $cycle['id']]);
    $helpers = array_map('formatRouletteHelper', $hStmt->fetchAll());

    return [
        'cycle' => formatRouletteCycle($cycle),
        'helpers' => $helpers,
    ];
}

/**
 * Chamado ao cadastrar novo usuário com ?ref=CODE para ajudar na roleta do indicador.
 */
function applyReferralBoostToReferrerRoulette(PDO $pdo, string $referrerUid, string $helperUid, string $helperName): void
{
    try {
        $cfg = getRouletteConfig($pdo);
        if (!$cfg['isActive']) {
            return;
        }
        $pdo->prepare(
            'UPDATE roulette_cycles SET status = "expired"
             WHERE user_uid = :uid AND status = "in_progress" AND expires_at <= NOW()'
        )->execute([':uid' => $referrerUid]);

        $cStmt = $pdo->prepare(
            'SELECT * FROM roulette_cycles
             WHERE user_uid = :uid AND status = "in_progress"
             ORDER BY id DESC LIMIT 1 FOR UPDATE'
        );
        $cStmt->execute([':uid' => $referrerUid]);
        $cycle = $cStmt->fetch();
        if (!$cycle) {
            return;
        }

        $target = (float)$cycle['target_amount'];
        $current = (float)$cycle['current_amount'];
        if ($current >= $target) {
            return;
        }

        $minH = max(0.10, (float)$cfg['inviteHelpMin']);
        $maxH = max($minH, (float)$cfg['inviteHelpMax']);
        $randCents = random_int((int)round($minH * 100), (int)round($maxH * 100));
        $boost = round($randCents / 100, 2);

        $remaining = round($target - $current, 2);
        $added = min($boost, $remaining);
        $nextAmount = round($current + $added, 2);
        $nextStatus = $nextAmount >= $target ? 'ready_to_claim' : 'in_progress';

        $pdo->prepare(
            'UPDATE roulette_cycles
             SET current_amount = :amt, invites_count = invites_count + 1, status = :st
             WHERE id = :id'
        )->execute([
            ':amt' => $nextAmount,
            ':st' => $nextStatus,
            ':id' => $cycle['id'],
        ]);

        $pdo->prepare(
            'INSERT INTO roulette_helpers (cycle_id, helper_uid, helper_name, amount_added, source)
             VALUES (:cid, :huid, :hname, :amt, "referral_signup")'
        )->execute([
            ':cid' => $cycle['id'],
            ':huid' => $helperUid,
            ':hname' => substr($helperName ?: 'Amigo Indicado', 0, 80),
            ':amt' => $added,
        ]);
    } catch (Throwable) {
        // Não bloqueia cadastro caso tabela ainda não exista ou ocorra conflito
    }
}

function creditUserPromoWallet(
    PDO $pdo,
    string $uid,
    float $creditsAmount,
    string $description,
    ?float $customRolloverMultiplier = null
): array {
    $wStmt = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uid FOR UPDATE');
    $wStmt->execute([':uid' => $uid]);
    $wallet = $wStmt->fetch();
    if (!$wallet) {
        throw new RuntimeException('Carteira não encontrada.');
    }

    $sRow = $pdo->query('SELECT rollover_enabled, rollover_multiplier FROM platform_settings WHERE setting_key = "global" LIMIT 1')->fetch();
    $rolloverEnabled = $sRow ? (bool)$sRow['rollover_enabled'] : true;
    $mult = $customRolloverMultiplier !== null
        ? $customRolloverMultiplier
        : (float)($sRow['rollover_multiplier'] ?? 2.0);
    $rolloverAdd = ($rolloverEnabled && $mult > 0) ? round($creditsAmount * $mult, 2) : 0.0;

    $nextBal = round((float)$wallet['balance'] + $creditsAmount, 2);
    $nextEarned = round((float)$wallet['total_earned'] + $creditsAmount, 2);
    $nextRolloverTarget = round((float)($wallet['rollover_target'] ?? 0) + $rolloverAdd, 2);

    $pdo->prepare(
        'UPDATE virtual_wallets
         SET balance = :bal, total_earned = :te, rollover_target = :rt
         WHERE user_uid = :uid'
    )->execute([
        ':bal' => $nextBal,
        ':te' => $nextEarned,
        ':rt' => $nextRolloverTarget,
        ':uid' => $uid,
    ]);

    try {
        $pdo->prepare(
            'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description)
             VALUES (:uid, "promo_bonus", :amt, :bal, :desc)'
        )->execute([
            ':uid' => $uid,
            ':amt' => $creditsAmount,
            ':bal' => $nextBal,
            ':desc' => substr($description, 0, 200),
        ]);
    } catch (Throwable) {
        // Fallback se um banco antigo ainda não tiver o enum promo_bonus alterado
        $pdo->prepare(
            'INSERT INTO virtual_transactions (user_uid, type, amount, balance_after, description)
             VALUES (:uid, "referral_bonus", :amt, :bal, :desc)'
        )->execute([
            ':uid' => $uid,
            ':amt' => $creditsAmount,
            ':bal' => $nextBal,
            ':desc' => substr($description, 0, 200),
        ]);
    }

    $fresh = $pdo->prepare('SELECT * FROM virtual_wallets WHERE user_uid = :uid LIMIT 1');
    $fresh->execute([':uid' => $uid]);
    return formatWallet($fresh->fetch() ?: $wallet);
}

function computeUserTasksAndVip(PDO $pdo, ?string $uid): array
{
    $eventsRows = $pdo->query(
        'SELECT * FROM promo_events WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    )->fetchAll();

    $tasksRows = $pdo->query(
        'SELECT * FROM promo_tasks WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    )->fetchAll();

    $vipRows = $pdo->query(
        'SELECT * FROM vip_tiers WHERE is_active = 1 ORDER BY level ASC'
    )->fetchAll();

    $vipTiers = array_map(static function ($v) {
        return [
            'level' => (int)$v['level'],
            'name' => (string)$v['name'],
            'minWagered' => (float)$v['min_wagered'],
            'levelUpBonus' => (float)$v['level_up_bonus'],
            'rebatePercent' => (float)$v['rebate_percent'],
            'weeklyBonus' => (float)$v['weekly_bonus'],
            'colorHex' => (string)$v['color_hex'],
            'isActive' => (bool)$v['is_active'],
        ];
    }, $vipRows);

    $totalWagered = 0.0;
    $roundsToday = 0;
    $wageredToday = 0.0;
    $referralsCount = 0;
    $paidDepositsCount = 0;
    $claimedEventRefs = [];
    $claimedTaskRefsToday = [];
    $claimedTaskRefsAll = [];
    $claimedVipLevels = [];
    $lastRebateSnapshot = 0.0;
    $pendingClaims = [];
    $claimHistory = [];

    if ($uid !== null) {
        $wRow = $pdo->prepare('SELECT total_wagered FROM virtual_wallets WHERE user_uid = :uid LIMIT 1');
        $wRow->execute([':uid' => $uid]);
        $totalWagered = (float)($wRow->fetchColumn() ?: 0);

        $gsToday = $pdo->prepare(
            'SELECT COUNT(*) AS cnt, COALESCE(SUM(bet_amount), 0) AS wag
             FROM game_sessions WHERE user_uid = :uid AND DATE(created_at) = CURDATE()'
        );
        $gsToday->execute([':uid' => $uid]);
        $gsData = $gsToday->fetch();
        $roundsToday = (int)($gsData['cnt'] ?? 0);
        $wageredToday = (float)($gsData['wag'] ?? 0);

        $refC = $pdo->prepare('SELECT COUNT(*) FROM referrals WHERE referrer_uid = :uid');
        $refC->execute([':uid' => $uid]);
        $referralsCount = (int)$refC->fetchColumn();

        $depC = $pdo->prepare('SELECT COUNT(*) FROM payment_orders WHERE user_uid = :uid AND status = "paid"');
        $depC->execute([':uid' => $uid]);
        $paidDepositsCount = (int)$depC->fetchColumn();

        $claimsStmt = $pdo->prepare(
            'SELECT * FROM promo_claims WHERE user_uid = :uid ORDER BY id DESC LIMIT 100'
        );
        $claimsStmt->execute([':uid' => $uid]);
        $allClaims = $claimsStmt->fetchAll();

        $todayStr = date('Y-m-d');
        foreach ($allClaims as $cl) {
            $formatted = [
                'id' => (string)$cl['id'],
                'userUid' => (string)$cl['user_uid'],
                'sourceType' => (string)$cl['source_type'],
                'sourceRefId' => (string)$cl['source_ref_id'],
                'title' => (string)$cl['title'],
                'amountCredits' => (float)$cl['amount_credits'],
                'status' => (string)$cl['status'],
                'claimedAt' => $cl['claimed_at'] ?: null,
                'createdAt' => (string)$cl['created_at'],
            ];

            if ($cl['status'] === 'claimed') {
                $claimHistory[] = $formatted;
            } elseif ($cl['status'] === 'pending') {
                $pendingClaims[] = $formatted;
            }

            if ($cl['status'] !== 'rejected') {
                if ($cl['source_type'] === 'event') {
                    $claimedEventRefs[(string)$cl['source_ref_id']] = true;
                } elseif ($cl['source_type'] === 'task') {
                    $claimedTaskRefsAll[(string)$cl['source_ref_id']] = true;
                    if (substr((string)$cl['created_at'], 0, 10) === $todayStr) {
                        $claimedTaskRefsToday[(string)$cl['source_ref_id']] = true;
                    }
                } elseif ($cl['source_type'] === 'vip') {
                    $claimedVipLevels[(string)$cl['source_ref_id']] = true;
                } elseif ($cl['source_type'] === 'rebate' && $cl['status'] === 'claimed') {
                    $snap = (float)$cl['rebate_wagered_snapshot'];
                    if ($snap > $lastRebateSnapshot) {
                        $lastRebateSnapshot = $snap;
                    }
                }
            }
        }
    }

    $events = array_map(static function ($e) use ($claimedEventRefs) {
        return [
            'id' => (string)$e['id'],
            'title' => (string)$e['title'],
            'subtitle' => (string)$e['subtitle'],
            'description' => (string)$e['description'],
            'badgeText' => (string)$e['badge_text'],
            'rewardCredits' => (float)$e['reward_credits'],
            'minDeposit' => (float)$e['min_deposit'],
            'targetAction' => (string)$e['target_action'],
            'isActive' => (bool)$e['is_active'],
            'sortOrder' => (int)$e['sort_order'],
            'claimed' => isset($claimedEventRefs[(string)$e['id']]),
        ];
    }, $eventsRows);

    $tasks = [];
    foreach ($tasksRows as $t) {
        $tid = (string)$t['id'];
        $isDaily = (bool)$t['is_daily'];
        $claimed = $isDaily ? isset($claimedTaskRefsToday[$tid]) : isset($claimedTaskRefsAll[$tid]);
        $target = max(1.0, (float)$t['target_value']);
        $progress = 0.0;

        if ($uid !== null) {
            switch ($t['task_type']) {
                case 'daily_checkin':
                    $progress = 1.0;
                    break;
                case 'play_rounds':
                    $progress = (float)$roundsToday;
                    break;
                case 'wager_volume':
                    $progress = $wageredToday;
                    break;
                case 'invite_friends':
                    $progress = (float)$referralsCount;
                    break;
                case 'first_deposit':
                    $progress = $paidDepositsCount > 0 ? 1.0 : 0.0;
                    break;
            }
        }

        $completed = $uid !== null && $progress >= $target;
        $tasks[] = [
            'id' => $tid,
            'title' => (string)$t['title'],
            'description' => (string)$t['description'],
            'taskType' => (string)$t['task_type'],
            'targetValue' => $target,
            'currentValue' => min($target, round($progress, 2)),
            'rewardCredits' => (float)$t['reward_credits'],
            'isDaily' => $isDaily,
            'isActive' => (bool)$t['is_active'],
            'sortOrder' => (int)$t['sort_order'],
            'completed' => $completed,
            'claimed' => $claimed,
        ];
    }

    // VIP calculation
    $currentTier = $vipTiers[0] ?? [
        'level' => 1,
        'name' => 'VIP 1 · Bronze Imperial',
        'minWagered' => 0.0,
        'levelUpBonus' => 200.0,
        'rebatePercent' => 0.30,
        'weeklyBonus' => 100.0,
        'colorHex' => '#94A3B8',
        'isActive' => true,
    ];
    $nextTier = null;

    foreach ($vipTiers as $idx => $tier) {
        if ($totalWagered >= $tier['minWagered']) {
            $currentTier = $tier;
            $nextTier = $vipTiers[$idx + 1] ?? null;
        }
    }

    $vipTiersWithStatus = array_map(static function ($tier) use ($totalWagered, $claimedVipLevels, $uid) {
        $unlocked = $uid !== null && $totalWagered >= $tier['minWagered'];
        $ref = 'vip_' . $tier['level'];
        return array_merge($tier, [
            'unlocked' => $unlocked,
            'claimed' => isset($claimedVipLevels[$ref]),
        ]);
    }, $vipTiers);

    $rebateEligibleWagered = max(0.0, round($totalWagered - $lastRebateSnapshot, 2));
    $rebatePercent = (float)$currentTier['rebatePercent'];
    $claimableRebate = round($rebateEligibleWagered * ($rebatePercent / 100), 2);

    // Montar lista combinada de recompensas pendentes prontas para resgate imediato (além das de análise)
    $readyPendingItems = [];
    foreach ($tasks as $tk) {
        if ($tk['completed'] && !$tk['claimed']) {
            $readyPendingItems[] = [
                'id' => 'ready_task_' . $tk['id'],
                'sourceType' => 'task',
                'sourceRefId' => $tk['id'],
                'title' => 'Tarefa: ' . $tk['title'],
                'amountCredits' => $tk['rewardCredits'],
                'actionable' => true,
            ];
        }
    }
    foreach ($vipTiersWithStatus as $vt) {
        if ($vt['unlocked'] && !$vt['claimed'] && $vt['levelUpBonus'] > 0) {
            $readyPendingItems[] = [
                'id' => 'ready_vip_' . $vt['level'],
                'sourceType' => 'vip',
                'sourceRefId' => (string)$vt['level'],
                'title' => 'Bônus de Nível ' . $vt['name'],
                'amountCredits' => $vt['levelUpBonus'],
                'actionable' => true,
            ];
        }
    }
    if ($claimableRebate >= 1.0) {
        $readyPendingItems[] = [
            'id' => 'ready_rebate',
            'sourceType' => 'rebate',
            'sourceRefId' => 'rebate_auto',
            'title' => "Rebate {$rebatePercent}% disponível",
            'amountCredits' => $claimableRebate,
            'actionable' => true,
        ];
    }

    return [
        'events' => $events,
        'tasks' => $tasks,
        'vipTiers' => $vipTiersWithStatus,
        'userVip' => [
            'currentLevel' => (int)$currentTier['level'],
            'currentName' => (string)$currentTier['name'],
            'rebatePercent' => $rebatePercent,
            'totalWagered' => $totalWagered,
            'nextLevel' => $nextTier ? (int)$nextTier['level'] : null,
            'nextName' => $nextTier ? (string)$nextTier['name'] : null,
            'nextMinWagered' => $nextTier ? (float)$nextTier['minWagered'] : null,
        ],
        'rebate' => [
            'rebatePercent' => $rebatePercent,
            'totalWagered' => $totalWagered,
            'lastClaimedSnapshot' => $lastRebateSnapshot,
            'eligibleWagered' => $rebateEligibleWagered,
            'claimableCredits' => $claimableRebate,
        ],
        'readyPendingItems' => $readyPendingItems,
        'pendingClaims' => $pendingClaims,
        'claimHistory' => $claimHistory,
    ];
}

function getDefaultMiningTimes(): array
{
    return ['09:00', '12:00', '15:00', '18:00', '20:00', '22:00'];
}

function sanitizeMiningTimes(mixed $raw): array
{
    if (!is_array($raw)) {
        return getDefaultMiningTimes();
    }
    $clean = [];
    foreach ($raw as $item) {
        $s = trim((string)$item);
        if (preg_match('/^([01]\d|2[0-3]):([0-5]\d)$/', $s)) {
            $clean[$s] = true;
        }
    }
    $list = array_keys($clean);
    sort($list);
    return count($list) > 0 ? $list : getDefaultMiningTimes();
}

function getMiningConfig(PDO $pdo): array
{
    try {
        $row = $pdo->query('SELECT * FROM mining_config WHERE config_key = "global" LIMIT 1')->fetch();
    } catch (Throwable) {
        $row = false;
    }

    if (!$row) {
        return [
            'isActive' => true,
            'title' => 'Mineração Dourada 2026',
            'subtitle' => 'Participe nos horários programados pelo administrador e minere créditos bônus instantaneamente!',
            'scheduleTimes' => getDefaultMiningTimes(),
            'windowDurationMinutes' => 30,
            'minRewardCredits' => 150.0,
            'maxRewardCredits' => 1200.0,
            'dailyClaimLimit' => 4,
            'minDepositRequired' => 0.0,
            'minVipLevel' => 1,
            'rolloverMultiplier' => 1.0,
        ];
    }

    $times = json_decode((string)$row['schedule_times_json'], true);
    return [
        'isActive' => (bool)$row['is_active'],
        'title' => (string)$row['title'],
        'subtitle' => (string)$row['subtitle'],
        'scheduleTimes' => sanitizeMiningTimes($times),
        'windowDurationMinutes' => max(1, min(240, (int)$row['window_duration_minutes'])),
        'minRewardCredits' => max(1.0, (float)$row['min_reward_credits']),
        'maxRewardCredits' => max((float)$row['min_reward_credits'], (float)$row['max_reward_credits']),
        'dailyClaimLimit' => max(1, (int)$row['daily_claim_limit']),
        'minDepositRequired' => max(0.0, (float)$row['min_deposit_required']),
        'minVipLevel' => max(1, (int)$row['min_vip_level']),
        'rolloverMultiplier' => max(0.0, (float)$row['rollover_multiplier']),
    ];
}

function computeMiningStatus(PDO $pdo, ?string $uid, ?int $userVipLevel = null): array
{
    $cfg = getMiningConfig($pdo);
    $nowTs = time();
    $todayStr = date('Y-m-d', $nowTs);
    $tomorrowStr = date('Y-m-d', $nowTs + 86400);
    $yesterdayStr = date('Y-m-d', $nowTs - 86400);
    $durationSec = $cfg['windowDurationMinutes'] * 60;

    $claimedSlotsToday = [];
    $claimedYesterdayLate = [];
    $paidDepositsTotal = 0.0;
    $resolvedVipLevel = $userVipLevel ?? 1;

    if ($uid !== null) {
        try {
            $stmt = $pdo->prepare(
                'SELECT slot_date, slot_time, reward_credits FROM mining_claims
                 WHERE user_uid = :uid AND slot_date IN (:yd, :td)'
            );
            $stmt->execute([':uid' => $uid, ':yd' => $yesterdayStr, ':td' => $todayStr]);
            foreach ($stmt->fetchAll() as $mc) {
                if ($mc['slot_date'] === $todayStr) {
                    $claimedSlotsToday[(string)$mc['slot_time']] = (float)$mc['reward_credits'];
                } else {
                    $claimedYesterdayLate[(string)$mc['slot_time']] = (float)$mc['reward_credits'];
                }
            }
        } catch (Throwable) {
            // table may not exist yet on legacy DB
        }

        if ($cfg['minDepositRequired'] > 0) {
            $dStmt = $pdo->prepare('SELECT COALESCE(SUM(amount), 0) FROM payment_orders WHERE user_uid = :uid AND status = "paid"');
            $dStmt->execute([':uid' => $uid]);
            $paidDepositsTotal = (float)$dStmt->fetchColumn();
        }
    }

    $activeSlotDate = null;
    $activeSlotTime = null;
    $activeSlotEndsAt = null;
    $activeSlotSecondsLeft = 0;

    $nextSlotTime = null;
    $nextSlotStartsAt = null;
    $secondsUntilNextSlot = 0;

    // Verificar se alguma janela de ontem que cruza meia-noite ainda está aberta
    if ($cfg['isActive']) {
        foreach ($cfg['scheduleTimes'] as $st) {
            $startTs = strtotime("{$yesterdayStr} {$st}:00");
            $endTs = $startTs + $durationSec;
            if ($nowTs >= $startTs && $nowTs < $endTs) {
                $activeSlotDate = $yesterdayStr;
                $activeSlotTime = $st;
                $activeSlotEndsAt = date('Y-m-d H:i:s', $endTs);
                $activeSlotSecondsLeft = max(0, $endTs - $nowTs);
            }
        }
    }

    $todaySlots = [];
    foreach ($cfg['scheduleTimes'] as $st) {
        $startTs = strtotime("{$todayStr} {$st}:00");
        $endTs = $startTs + $durationSec;
        $isClaimed = isset($claimedSlotsToday[$st]);
        $rewardVal = $isClaimed ? $claimedSlotsToday[$st] : null;

        if ($cfg['isActive'] && $nowTs >= $startTs && $nowTs < $endTs) {
            $status = $isClaimed ? 'claimed' : 'open';
            $activeSlotDate = $todayStr;
            $activeSlotTime = $st;
            $activeSlotEndsAt = date('Y-m-d H:i:s', $endTs);
            $activeSlotSecondsLeft = max(0, $endTs - $nowTs);
        } elseif ($nowTs >= $endTs) {
            $status = $isClaimed ? 'claimed' : 'missed';
        } else {
            $status = 'upcoming';
            if ($nextSlotTime === null) {
                $nextSlotTime = $st;
                $nextSlotStartsAt = date('Y-m-d H:i:s', $startTs);
                $secondsUntilNextSlot = max(0, $startTs - $nowTs);
            }
        }

        $todaySlots[] = [
            'time' => $st,
            'startsAt' => date('Y-m-d H:i:s', $startTs),
            'endsAt' => date('Y-m-d H:i:s', $endTs),
            'status' => $status,
            'claimed' => $isClaimed,
            'rewardCredits' => $rewardVal,
        ];
    }

    // Se todas as janelas de hoje já passaram, próxima janela é a primeira de amanhã
    if ($nextSlotTime === null && count($cfg['scheduleTimes']) > 0) {
        $firstTomorrow = $cfg['scheduleTimes'][0];
        $startTs = strtotime("{$tomorrowStr} {$firstTomorrow}:00");
        $nextSlotTime = $firstTomorrow;
        $nextSlotStartsAt = date('Y-m-d H:i:s', $startTs);
        $secondsUntilNextSlot = max(0, $startTs - $nowTs);
    }

    $isWindowOpen = $cfg['isActive'] && $activeSlotTime !== null;
    $alreadyClaimedActiveSlot = false;
    if ($isWindowOpen && $activeSlotTime !== null) {
        $alreadyClaimedActiveSlot = $activeSlotDate === $yesterdayStr
            ? isset($claimedYesterdayLate[$activeSlotTime])
            : isset($claimedSlotsToday[$activeSlotTime]);
    }

    $claimedTodayCount = count($claimedSlotsToday);
    $ineligibleReason = null;

    if (!$cfg['isActive']) {
        $ineligibleReason = 'Evento de mineração temporariamente pausado pelo administrador.';
    } elseif ($uid !== null) {
        if ($claimedTodayCount >= $cfg['dailyClaimLimit']) {
            $ineligibleReason = "Limite diário de {$cfg['dailyClaimLimit']} mineração(ões) atingido hoje.";
        } elseif ($cfg['minDepositRequired'] > 0 && $paidDepositsTotal < $cfg['minDepositRequired']) {
            $ineligibleReason = 'Requer depósito acumulado mínimo de R$ ' . number_format($cfg['minDepositRequired'], 2, ',', '.') . ' para minerar.';
        } elseif ($resolvedVipLevel < $cfg['minVipLevel']) {
            $ineligibleReason = "Disponível a partir do nível VIP {$cfg['minVipLevel']}.";
        }
    }

    $canClaimNow = $uid !== null
        && $isWindowOpen
        && !$alreadyClaimedActiveSlot
        && $ineligibleReason === null;

    $recentWinners = [];
    try {
        $wRows = $pdo->query(
            'SELECT mc.id, mc.slot_time, mc.reward_credits, mc.created_at, p.display_name
             FROM mining_claims mc
             LEFT JOIN profiles p ON p.user_uid = mc.user_uid
             ORDER BY mc.id DESC LIMIT 10'
        )->fetchAll();
        foreach ($wRows as $wr) {
            $recentWinners[] = [
                'id' => (string)$wr['id'],
                'displayName' => (string)($wr['display_name'] ?: 'Jogador'),
                'slotTime' => (string)$wr['slot_time'],
                'rewardCredits' => (float)$wr['reward_credits'],
                'createdAt' => (string)$wr['created_at'],
            ];
        }
    } catch (Throwable) {
        $recentWinners = [];
    }

    return [
        'config' => $cfg,
        'serverTime' => date('Y-m-d H:i:s', $nowTs),
        'isWindowOpen' => $isWindowOpen,
        'activeSlotDate' => $activeSlotDate,
        'activeSlotTime' => $activeSlotTime,
        'activeSlotEndsAt' => $activeSlotEndsAt,
        'activeSlotSecondsLeft' => $activeSlotSecondsLeft,
        'nextSlotTime' => $nextSlotTime,
        'nextSlotStartsAt' => $nextSlotStartsAt,
        'secondsUntilNextSlot' => $secondsUntilNextSlot,
        'todaySlots' => $todaySlots,
        'claimedTodayCount' => $claimedTodayCount,
        'alreadyClaimedActiveSlot' => $alreadyClaimedActiveSlot,
        'canClaimNow' => $canClaimNow,
        'ineligibleReason' => $ineligibleReason,
        'recentWinners' => $recentWinners,
    ];
}


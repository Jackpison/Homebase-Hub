<?php
declare(strict_types=1);
// 1.87.3: the Settings menu's Health label uses the same list as Health's "Needs a Look" (health_needs()), so it no longer says
// "OK" while Health lists PHP errors, a stopped schedule, a due backup or leftovers. Runs on its own copy of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/lib.php';
require $site . '/web/hub/core/lib/health.php';

$now = 2000000000; $s = ['backupEvery' => 0, 'backupLast' => 0, 'siteMade' => $now];
t('nothing wrong: an empty list', health_needs([], 0, $s, $now - 60, $now) === []);
t('PHP error lines count', health_needs([['lines' => ['x'], 'public' => false]], 0, $s, 0, $now) === ['errors']);
t('an error log anyone can read counts, even when empty', health_needs([['lines' => [], 'public' => true]], 0, $s, 0, $now) === ['errors']);
t('a backup that is due counts', health_needs([], 0, ['backupEvery' => 7, 'backupLast' => $now - 8 * 86400], 0, $now) === ['backup']);
t('a schedule that stopped (30 minutes or more) counts', health_needs([], 0, $s, $now - 1800, $now) === ['schedule'] && health_needs([], 0, $s, $now - 1799, $now) === []);
t('no schedule set up is not a problem', health_needs([], 0, $s, 0, $now) === []);
t('leftovers count', health_needs([], 2, $s, 0, $now) === ['leftovers']);
t('all four together', health_needs([['lines' => ['a', 'b']]], 1, ['backupEvery' => 1, 'backupLast' => 0], $now - 9999, $now) === ['errors', 'backup', 'schedule', 'leftovers']);
$ov = (string)file_get_contents($site . '/web/hub/core/lib/overview.php');
t('the overview sends the same list (the Settings menu reads it)', strpos($ov, "'needs' => \$needs") !== false && strpos($ov, 'health_needs(') !== false);
$h = (string)file_get_contents($site . '/web/hub/core/lib/health.php');
t('Health sends it too', strpos($h, "'needs' => health_needs(") !== false);

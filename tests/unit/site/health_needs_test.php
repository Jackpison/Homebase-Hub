<?php
declare(strict_types=1);
// 1.87.3: the Settings menu's Health label uses the same list as Health's To Fix (health_needs()). 1.89.1: HTTPS counts, the schedule counts
// only when something needs it, and the server's checks and files are on the list too. Runs on its own copy of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/health.php';

$now = 2000000000; $s = ['backupEvery' => 0, 'backupLast' => 0, 'siteMade' => $now];
t('nothing wrong: an empty list', health_needs([], 0, $s, $now - 60, $now) === []);
t('PHP error lines count', health_needs([['lines' => ['x'], 'public' => false]], 0, $s, 0, $now) === ['errors']);
t('an error log anyone can read counts, even when empty', health_needs([['lines' => [], 'public' => true]], 0, $s, 0, $now) === ['errors']);
t('a backup that is due counts', health_needs([], 0, ['backupEvery' => 7, 'backupLast' => $now - 8 * 86400], 0, $now) === ['backup']);
t('a schedule something needs counts once it is 30 minutes late', health_needs([], 0, $s, $now - 1800, $now, ['uses' => true]) === ['schedule'] && health_needs([], 0, $s, $now - 1799, $now, ['uses' => true]) === []);
t('a schedule something needs that was never set up counts', health_needs([], 0, $s, 0, $now, ['uses' => true]) === ['schedule']);
t('a schedule nothing needs is not a problem, stopped or never set up', health_needs([], 0, $s, 0, $now) === [] && health_needs([], 0, $s, $now - 99999, $now, ['uses' => false]) === []);
t('no HTTPS counts', health_needs([], 0, $s, 0, $now, ['https' => false]) === ['https'] && health_needs([], 0, $s, 0, $now, ['https' => true]) === []);
t('failed checks and files that do not match count', health_needs([], 0, $s, 0, $now, ['checks' => ['gd'], 'files' => 3]) === ['check:gd', 'files']);
t('leftovers count', health_needs([], 2, $s, 0, $now) === ['leftovers']);
t('everything together, the most urgent first', health_needs([['lines' => ['a', 'b']]], 1, ['backupEvery' => 1, 'backupLast' => 0], $now - 9999, $now, ['https' => false, 'uses' => true, 'checks' => ['curl'], 'files' => 1])
    === ['https', 'schedule', 'errors', 'backup', 'check:curl', 'files', 'leftovers']);

$c = health_checks(); $ids = array_column($c, 'id');
t('the server checks each have an id, a name and a note, no id twice', count($ids) === count(array_unique($ids)) && !array_filter($c, fn($x) => $x['id'] === '' || $x['name'] === '' || $x['note'] === ''));
t('none of them asks another website', !array_filter($ids, fn($i) => strncmp($i, 'reach', 5) === 0));
t('a check that can fail has the title Health shows', !array_filter($c, fn($x) => !in_array($x['id'], ['fopen', 'limits'], true) && $x['bad'] === ''));
t('the menu label looks at the same checks', array_column(health_checks(false), 'id') === $ids);
t('no test file is left behind in the folders', !glob(hub_data_root() . '/.write-test-*'));
t('health_failed gives the ids of what failed', health_failed([['id' => 'a', 'ok' => true], ['id' => 'b', 'ok' => false]]) === ['b']);
t('the connections were never tested: no result, no problem', health_reach_last() === ['at' => 0, 'checks' => []]);
hub_jput(health_reach_file(), (string)json_encode(['at' => 5, 'checks' => [['id' => 'reach-github', 'ok' => false], 'odd']]));
t('the last connection test is remembered', health_reach_last() === ['at' => 5, 'checks' => [['id' => 'reach-github', 'ok' => false]]]);

require_once $site . '/web/hub/core/lib/update.php';
$st = up_state(); $st['files'] = ['at' => 1, 'extra' => 3, 'logs' => 2, 'changed' => 1, 'missing' => 1]; up_state_save($st);
t('an error log is not also counted as a file that does not match', health_files_odd() === 3);
$st['files'] = ['at' => 1, 'extra' => 2, 'changed' => 0]; up_state_save($st);
t('a result saved by an older version still counts', health_files_odd() === 2);

require_once $site . '/web/hub/core/lib/notify.php';
$nt = ['on' => true, 'token' => 'x', 'chat' => '1'];
t('Telegram that is on needs the schedule; off or not set up does not', health_uses_schedule($nt) && !health_uses_schedule(['on' => false] + $nt) && !health_uses_schedule(['token' => ''] + $nt));
$r = health_report();
t('the report and the list agree with the overview', $r['needs'] === (function () { require_once HUB_CORE . '/lib/overview.php'; return hub_overview()['needs']; })(), json_encode($r['needs']));
$sum = array_sum(array_column($r['sizes'], 'bytes'));
t('the space adds up, and the site code is counted once (1.89.1; the engine was counted twice)', $sum === $r['total'] && $r['total'] < health_size(HUB_WEB)['bytes'] + health_size(hub_data_root())['bytes'] + 65536, $sum . ' ' . $r['total']);
t('every size has a group', !array_filter($r['sizes'], fn($x) => !in_array($x['group'], ['files', 'pictures', 'pages', 'core', 'code'], true)));

// 1.89.9: the largest saved file of a section is found without GLOB_BRACE, which PHP on Alpine Linux does not have (Health stopped with an error there)
$ld = hub_data_root() . '/links'; if (!is_dir($ld)) mkdir($ld, 0755, true);
file_put_contents($ld . '/speed-a.php', HUB_GUARD . json_encode(['a' => str_repeat('x', 90000)])); file_put_contents($ld . '/speed-b.json', json_encode(['b' => str_repeat('y', 120000)]));
$sp = array_column(health_speed()['rows'], null, 'name');
t('the speed list reads the largest .php or .json file of a section', $sp['Links']['bytes'] > 120000 && $sp['Links']['ok'] === true);
unlink($ld . '/speed-b.json'); $sp = array_column(health_speed()['rows'], null, 'name');
t('and the .php file when that is the largest', $sp['Links']['bytes'] > 90000 && $sp['Links']['bytes'] < 120000); unlink($ld . '/speed-a.php');
$brace = []; foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($site . '/web', FilesystemIterator::SKIP_DOTS)) as $f) if ($f->getExtension() === 'php' && preg_match('/glob\([^;]*GLOB_BRACE/', (string)file_get_contents((string)$f))) $brace[] = (string)$f;
t('no PHP file uses GLOB_BRACE', $brace === []);

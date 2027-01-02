<?php
// 1.78.0: the activity list (web/hub/core/lib/activity.php) keeps what was done in Settings, not only logins: each line has what, a short detail
// (never a value), and it keeps the newest 300. Runs on its own copy of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/boot.php';
require_once $site . '/web/hub/core/lib/activity.php';

t('A1 the list keeps 30 days, and at most 3000 lines', ACT_DAYS === 30 && ACT_KEEP === 3000);
@unlink(hub_jpath(act_file()));
hub_act('backup', 'downloaded: links, info');
hub_act('settings', 'theme, accent');
hub_act('update', '1.77.5 to 1.78.0');
$ev = hub_jread(act_file()) ?? [];
t('A2 three actions make three lines, oldest first', count($ev) === 3 && $ev[0]['ev'] === 'backup' && $ev[2]['ev'] === 'update', json_encode($ev));
t('A3 a line carries its detail, the address and the browser name', $ev[1]['x'] === 'theme, accent' && isset($ev[1]['ip'], $ev[1]['who'], $ev[1]['t']));
hub_act('Bad Name!', str_repeat('x', 200));
$ev = hub_jread(act_file());
$last = end($ev);
t('A4 the event name is cleaned and the detail is cut to 80 characters', $last['ev'] === 'adame' && mb_strlen($last['x']) === 80, json_encode($last['ev']));
for ($i = 0; $i < 320; $i++) hub_act('settings', 'n' . $i);
$ev = hub_jread(act_file());
t('A5 lines from the last 30 days all stay (no 300 limit any more)', count($ev) === 324 && end($ev)['x'] === 'n319' && $ev[4]['x'] === 'n0');
$old = [['t' => time() - 31 * 86400, 'ev' => 'login'], ['t' => time() - 29 * 86400, 'ev' => 'login'], ['t' => time(), 'ev' => 'login']];
t('A5b (1.80.6) a line older than 30 days is dropped, a newer one stays', count(act_trim($old)) === 2 && act_trim($old)[0]['t'] === $old[1]['t']);
$many = []; for ($i = 0; $i < ACT_KEEP + 5; $i++) $many[] = ['t' => time(), 'ev' => 'login', 'x' => 'm' . $i];
$kept = act_trim($many);
t('A5c (1.80.6) never more than 3000 lines: the newest stay', count($kept) === ACT_KEEP && end($kept)['x'] === 'm' . (ACT_KEEP + 4));

// ---- 1.79.0: Clear Activity empties the list but leaves one line saying it was done ----
hub_act('backup', 'x'); hub_act('settings', 'theme');
$gone = act_clear();
$ev = hub_jread(act_file()) ?? [];
t('A6 clearing empties the list and says how many lines went', $gone > 2 && count($ev) === 1, json_encode([$gone, count($ev)]));
t('A7 the one line left says it was cleared', $ev[0]['ev'] === 'activitycleared' || $ev[0]['ev'] === 'activity_cleared', json_encode($ev[0]['ev'] ?? null));
t('A8 the list grows normally again afterwards', (function () { hub_act('backup', 'again'); return count(hub_jread(act_file())) === 2; })());

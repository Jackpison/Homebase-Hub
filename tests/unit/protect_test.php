<?php
declare(strict_types=1);
// 1.86.0: Settings > Security counts two things, not six: a Second Step at login (the app's code, the Telegram tap or both) and Lock
// Private Data (the passphrase with its recovery key). The password is not counted; HTTPS is never counted, but is the next thing to fix
// while it is off. Runs on its own copy of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/lib.php';
require $site . '/web/hub/core/lib/overview.php';

$p = hub_protect(false, false, false, false, true);
t('nothing on: 0 of 2', $p['on'] === 0 && $p['total'] === 2);
t('nothing on: the next step is the Second Step', $p['next']['key'] === 'login');
t('the two parts are Second Step and Lock Private Data, in that order', array_column($p['items'], 'title') === ['Second Step', 'Lock Private Data']);
t('the app code alone counts as a second step', hub_protect(true, false, false, false, true)['items'][0]['on'] === true);
t('the Telegram tap alone counts as a second step', hub_protect(false, true, false, false, true)['items'][0]['on'] === true);
t('both together are still one part (1 of 2)', hub_protect(true, true, false, false, true)['on'] === 1);
$q = hub_protect(true, false, true, false, true);
t('a passphrase without a recovery key is not done yet', $q['items'][1]['on'] === false && $q['on'] === 1);
t('then the next step asks for the recovery key', $q['next']['key'] === 'data' && strpos($q['next']['next'], 'recovery key') !== false);
t('with no passphrase the next step asks for one', strpos(hub_protect(true, false, false, false, true)['next']['next'], 'passphrase') !== false);
$all = hub_protect(true, true, true, true, true);
t('everything on: 2 of 2 and no next step', $all['on'] === 2 && $all['next'] === null);
$h = hub_protect(true, true, true, true, false);
t('without HTTPS: still 2 of 2 (it is not counted) but HTTPS is the next thing to fix', $h['on'] === 2 && $h['next']['key'] === 'https' && $h['https'] === false);
t('HTTPS comes before a missing Second Step', hub_protect(false, false, false, false, false)['next']['key'] === 'https');
$src = (string)file_get_contents($site . '/web/hub/core/lib/overview.php');
t('the overview sends these counts', strpos($src, "'protect' => \$prot") !== false && strpos($src, '$prot = hub_protect(') !== false);
done();

<?php
declare(strict_types=1);
// 1.86.20: when PHP can't write a folder, the message names the folder (from the site's own folder, as the hosting file manager shows it)
// and what to set. Before, most saves said only "check the folder permissions". Runs on its own copy of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/boot.php';

$m = hub_cant_write(hub_dir('tasks'));
t('it names the folder from the site\'s own folder (site-data/tasks), not the whole server path', strpos($m, 'PHP cannot write to site-data/tasks.') !== false && strpos($m, HUB_PUBLIC) === false, $m);
t('...and says what to set, in one line', strpos($m, '755') !== false && strpos($m, "\n") === false && strlen($m) < 260, $m);
t('a folder outside the site keeps its full path (the owner\'s own server, shown only to them)', strpos(hub_cant_write('/srv/hub-data/files'), '/srv/hub-data/files') !== false);
$vague = [];
foreach (['web/tasks/api.php', 'web/hub/core/lib/api-settings.php', 'web/hub/core/lib/api-security.php', 'web/hub/core/lib/api-login.php', 'web/hub/core/lib/api-cloud.php', 'web/hub/core/lib/presets.php', 'web/files/lib.php', 'web/files/api.php', 'web/home/api.php', 'web/home/lib.php', 'web/home/lib-pool.php'] as $f) {
    $src = (string)file_get_contents($site . '/' . $f);
    if (preg_match('/check the (?:photos |site-data )?folder permissions\)?[.\'"]|Set the uploads folder permissions/i', $src)) $vague[] = $f;
}
t('no save answers "check the folder permissions" without naming the folder any more', !$vague, implode(', ', $vague));

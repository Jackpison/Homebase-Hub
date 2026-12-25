<?php
declare(strict_types=1);
/* Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 */
/**
 * A newer image updates the site in the volume (1.89.17). The entrypoint runs this before Apache starts, as the web server's user:
 *   php update-site.php /var/www/html /usr/src/homebase-hub/site.zip
 *
 * The site's own updater (web/hub/core/lib/update.php) does the work, with everything Settings > Updates does: the zip is checked
 * first, the version you have is saved, the new files go in one by one, the site is looked at, and if it does not answer the saved
 * version comes back. For that look a small web server answers on this machine only, while Apache is not running yet.
 * Your data and pictures are never touched. Nothing happens when the image is not newer, or after a Go Back from the image's version.
 * Whatever goes wrong here, the container starts with the site it has: the exit code is always 0.
 */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
function say(string $s): void { fwrite(STDERR, 'Homebase Hub: ' . $s . "\n"); }

$site = rtrim((string)($argv[1] ?? ''), '/'); $zip = (string)($argv[2] ?? '');
$web = null;
try {
    $lib = $site . '/web/hub/core/lib/update.php';
    if (!is_file($lib) || !is_file($zip)) exit(0);
    $za = new ZipArchive();
    if ($za->open($zip) !== true) exit(0);
    $new = preg_match("/define\('HUB', '(\d+\.\d+\.\d+)'\)/", (string)$za->getFromName('web/hub/core/lib/boot.php'), $m) ? $m[1] : '';
    $za->close();
    // read, not loaded: a site that is already up to date costs nothing here
    $have = preg_match("/define\('HUB', '(\d+\.\d+\.\d+)'\)/", (string)@file_get_contents($site . '/web/hub/core/lib/boot.php'), $m) ? $m[1] : '';
    if ($new === '' || $have === '' || version_compare($new, $have, '<=')) exit(0);

    // the look at the site afterwards: a web server on this machine only
    $s = stream_socket_server('tcp://127.0.0.1:0'); $addr = (string)stream_socket_get_name($s, false); fclose($s);
    $_SERVER['HTTP_HOST'] = $addr; $_SERVER['SCRIPT_NAME'] = '/web/hub/core/api.php'; $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
    require $lib;

    $last = up_state()['last'] ?? null;
    if (is_array($last) && ($last['how'] ?? '') === 'back' && version_compare($new, (string)($last['from'] ?? '0'), '<=')) {
        say("you went back from {$last['from']} to $have, so this image ($new) leaves the site alone. Update in Settings > Updates, or with a newer image."); exit(0);
    }
    say("this image has $new and the site is $have: updating the site");
    if (!@copy($zip, up_dir() . '/incoming.zip')) { say('there is no room, or no right, to copy the update. The site stays on ' . $have . '.'); exit(0); }
    $r = up_check('site-update-' . $new . '.zip');
    if (empty($r['ok'])) { up_cancel(); say('not updated, the site stays on ' . $have . '. ' . ($r['error'] ?? '')); exit(0); }

    $web = proc_open([PHP_BINARY, '-S', $addr, '-t', $site], [0 => ['file', '/dev/null', 'r'], 1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pipes);
    for ($i = 0; $i < 50; $i++) { $c = @stream_socket_client('tcp://' . $addr, $e1, $e2, 1); if ($c) { fclose($c); break; } usleep(100000); }

    $r = up_apply(false, true);
    if (!empty($r['ok'])) say("updated to $new. Go Back in Settings > Updates brings $have back.");
    else { up_cancel(); say('not updated. ' . ($r['error'] ?? '')); }
} catch (Throwable $e) {
    say('not updated: ' . $e->getMessage());
} finally {
    if (is_resource($web)) { proc_terminate($web); proc_close($web); }
}
exit(0);

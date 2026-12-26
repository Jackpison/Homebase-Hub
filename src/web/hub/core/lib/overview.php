<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli' && isset($_SERVER['SCRIPT_FILENAME']) && @realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) { http_response_code(404); exit; }   // an include file: never run on its own, even where .htaccess is ignored
/* Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */
/**
 * Settings > Overview: where things stand, read from what is already saved (no slow checks, no calls to other servers).
 * The deeper checks (public error_log, disk use, speed) live in Health and are only mentioned here once they have been run.
 */
require_once __DIR__ . '/boot.php';
require_once __DIR__ . '/notify.php';
require_once __DIR__ . '/update.php';

/**
 * (1.86.0) Security has two things to turn on, not six: a Second Step at login (the app's 6-digit code, the Telegram tap, or both) and
 * Lock Private Data (the encryption passphrase together with its recovery key). The password is always there, so it is not counted, and
 * HTTPS is the host's setting: it is never counted, but when it is off it is the next thing to fix, since everything else leans on it.
 */
function hub_protect(bool $twoStep, bool $approval, bool $pp, bool $rec, bool $https, bool $proxy = false): array {
    $items = [
        ['key' => 'login', 'on' => $twoStep || $approval, 'title' => 'Second Step', 'next' => 'Add a second step at login (a code from your phone or a tap in Telegram), so a stolen password alone gets nobody in.'],
        ['key' => 'data',  'on' => $pp && $rec,           'title' => 'Lock Private Data',
         'next' => $pp ? 'Create a recovery key: without one, a forgotten passphrase means your locked data is lost.' : 'Set an encryption passphrase, so your locked tabs, files and backups stay private even if someone copies your server.'],
    ];
    $on = count(array_filter($items, function ($p) { return $p['on']; }));
    $next = null;
    if (!$https) $next = ['key' => 'https', 'on' => false, 'title' => 'HTTPS', 'next' => $proxy ? 'Tell the site about the proxy in front of it, so it knows your connection is HTTPS. Health shows the line to add.' : 'Turn on HTTPS (an SSL certificate) with your host, so what you type and see cannot be read on the way.'];
    else foreach ($items as $p) if (!$p['on']) { $next = $p; break; }
    return ['on' => $on, 'total' => count($items), 'items' => $items, 'next' => $next, 'https' => $https];
}

function hub_overview(): array {
    $s = hub_settings(); $a = hub_auth() ?: []; $n = nt_load(); $now = time();
    $links = hub_read_guarded(hub_dir('links') . '/bookmarks.php') ?: []; $info = hub_read_guarded(hub_dir('info') . '/info.php') ?: [];
    $rec = !empty(($links['settings']['vault'] ?? [])['rec']) || !empty(($info['page']['vault'] ?? [])['rec']);
    $prot = hub_protect(!empty($a['totp']['on']), is_file(hub_dir('core') . '/login-approval.php'), hub_pp_on(), $rec, hub_https(), hub_unknown_proxy() !== '');
    $up = up_state(); $st = up_status();
    $tg = ['ready' => $n['token'] !== '' && $n['chat'] !== '', 'cronLast' => (int)@file_get_contents(hub_dir('core') . '/cron-last.txt'), 'lastSent' => (int)$n['lastSent'], 'on' => (bool)$n['on'], 'hour' => (int)$n['hour'],
           'bkEvery' => (int)$n['bkEvery'], 'bkLast' => (int)$n['bkLast'], 'bkError' => (string)($n['bkError'] ?? ''), 'lastError' => (string)($n['lastError'] ?? ''), 'hook' => (bool)$n['hook']];
    require_once __DIR__ . '/health.php';
    $needs = health_needs(health_logs(), count(health_leftovers()), $s, $tg['cronLast'], $now, ['https' => hub_https(), 'uses' => health_uses_schedule($n),
        'checks' => health_failed(array_merge(health_checks(false), health_reach_last()['checks'])), 'files' => health_files_odd()]);
    // what General and Home's status widget list. 'need': the thing on Health's list this line is about, so General can add what is not here yet (1.89.1)
    $alerts = [];
    if (in_array('schedule', $needs, true)) $alerts[] = ['level' => 'warn', 'go' => 'notifications/schedule', 'need' => 'schedule', 'text' => ($tg['cronLast'] ? 'The schedule (the cron job) has not run for ' . max(1, (int)round(($now - $tg['cronLast']) / 3600)) . ' hours' : 'The schedule (the cron job) is not set up') . ', so no messages or automatic backups go out.'];
    if ($tg['bkError'] !== '') $alerts[] = ['level' => 'warn', 'go' => 'backup', 'text' => 'The last backup to Telegram failed: ' . $tg['bkError']];
    require_once __DIR__ . '/cloud.php'; $cl = cl_load(); if ($cl['on'] && ($cl['error'] !== '' || $cl['tested'] === 'part')) $alerts[] = ['level' => 'warn', 'go' => 'backup', 'text' => 'Cloud Backup: ' . ($cl['error'] !== '' ? $cl['error'] : $cl['testNote'])];
    $last = (int)$s['backupLast']; $every = (int)$s['backupEvery'];
    if (hub_backup_due($s, $now)) $alerts[] = ['level' => 'info', 'go' => 'backup', 'need' => 'backup', 'text' => $last ? 'A backup is due (your last full one was ' . (int)round(($now - $last) / 86400) . ' days ago).' : 'You have not made a full backup yet.'];
    $f = $up['files'] ?? null; if ($f) $f['extra'] = max(0, $f['extra'] - (int)($f['logs'] ?? 0));   // an error log is on Health as PHP errors, not here
    if ($f && ($f['extra'] > 0 || $f['changed'] > 0)) $alerts[] = ['level' => $f['extra'] > 0 ? 'warn' : 'info', 'go' => 'files', 'need' => 'files', 'text' => ($f['extra'] > 0 ? $f['extra'] . ' file' . ($f['extra'] > 1 ? 's are' : ' is') . ' not part of this version of the site. ' : '') . ($f['changed'] > 0 ? $f['changed'] . ' file' . ($f['changed'] > 1 ? 's were' : ' was') . ' changed by hand.' : '')];
    if (!empty($up['staged'])) $alerts[] = ['level' => 'info', 'go' => 'updates', 'text' => 'An update (' . $up['staged']['version'] . ') is checked and waiting for you to apply it.'];
    $pn = hub_php_notice(); if ($pn) $alerts[] = ['level' => $pn['level'], 'go' => 'health/php', 'need' => 'check:php', 'text' => $pn['text']];
    require_once __DIR__ . '/ghupdate.php'; $gh = gh_info();
    if ($gh['newer'] && empty($up['staged'])) $alerts[] = ['level' => 'info', 'go' => 'updates', 'text' => 'Version ' . $gh['latest']['version'] . ' is available on GitHub.'];
    return ['ok' => true, 'version' => HUB, 'needs' => $needs, 'php' => PHP_VERSION, 'https' => hub_https(), 'siteName' => $s['siteName'], 'logo' => $s['logo'] !== '', 'tz' => $s['tz'],
            'protect' => $prot, 'telegram' => $tg, 'push' => ['devices' => pu_on() ? count(pu_load()['devices']) : 0],
            'backup' => ['last' => $last, 'every' => $every, 'enc' => hub_pp_on(), 'tg' => $tg['bkEvery']],
            'update' => ['newer' => $gh['newer'] ? $gh['latest']['version'] : null, 'last' => $up['last'] ?? null, 'staged' => $up['staged'] ?? null, 'hasManifest' => $st['hasManifest'], 'unwritable' => $st['unwritable'], 'previous' => $st['previous']],
            'files' => $f, 'alerts' => $alerts];
}

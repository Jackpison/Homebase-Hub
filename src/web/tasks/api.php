<?php
declare(strict_types=1);
/* Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */
/**
 * Tasks API (web/tasks/api.php). PRIVATE: nothing is sent until you are logged in to the site.
 *
 *  GET                                      { auth, rev, tasks, log, settings }   (visitors: { private: true, auth: false })
 *  POST { action: "save", rev, tasks, log, settings }   replaces the list; rev must match, or 409 with the current data
 *  POST { action: "quick_add", text }                   one task from plain words (Home's Quick Add), like Telegram's /add
 *  POST { action: "done", id, due }                     marks that date of the task done (Home's Today), like the Done button
 *  GET  ?action=cal                                     { on, link }   the secret calendar link (logged in only)
 *  POST { action: "cal_set", on?, renew? }              turns the calendar link on or off, or makes a new link
 *  GET  ?action=subs                                    (1.72.0) the calendars you follow (address hidden) and their events
 *  POST { action: "sub_add", url, name, color }         follows a calendar (fetched at once)
 *  POST { action: "sub_del", id } / { action: "sub_refresh", id? }   stops following one / fetches one (or every one) again
 *
 * Every POST passes the same-site checks and the site's security check; saves are atomic and keep earlier versions.
 */
require __DIR__ . '/lib.php';
hub_headers();
header('Content-Type: application/json; charset=utf-8');
hub_same_origin();
hub_feature_guard('tasks');   // (1.79.0) turned off in Settings > Features
if (extension_loaded('zlib') && !ini_get('zlib.output_compression')) { @ob_start('ob_gzhandler'); }

function view(array $d): array { return ['auth' => true, 'rev' => $d['rev'], 'tasks' => $d['tasks'], 'log' => $d['log'], 'settings' => (object)$d['settings']]; }

$admin = hub_admin();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function subs_out(): array { return ['ok' => true] + tasks_subs_view(...tasks_subs_window((string)(hub_settings()['tz'] ?? 'UTC'))); }
function cal_view(array $c): array { return ['ok' => true, 'on' => $c['on'], 'link' => $c['key'] === '' ? '' : 'calendar.php?k=' . $c['key']]; }

if ($method === 'GET') {
    if (!$admin) hub_json(200, ['private' => true, 'auth' => false]);
    if (($_GET['action'] ?? '') === 'cal') hub_json(200, cal_view(tasks_cal_state()));
    if (($_GET['action'] ?? '') === 'subs') hub_json(200, subs_out());
    if (($_GET['action'] ?? '') === 'ics') {   // Calendar File in the menu: your own copy
        header('Content-Type: text/calendar; charset=utf-8'); header('Cache-Control: no-store');
        echo tasks_ics(tasks_read(), (string)($_SERVER['HTTP_HOST'] ?? 'homebase'), 'Tasks', (string)(hub_settings()['tz'] ?? 'UTC'), true); exit;
    }
    hub_json(200, view(tasks_read()));
}
if ($method !== 'POST') hub_json(405, ['ok' => false, 'error' => 'Use GET or POST.']);

$raw = (string)file_get_contents('php://input', false, null, 0, 4194305);
if (strlen($raw) > 4194304) hub_json(413, ['ok' => false, 'error' => 'Too much data (4 MB at most).']);
$b = json_decode($raw, true);
if (!is_array($b)) hub_json(400, ['ok' => false, 'error' => 'Bad data.']);
if (!$admin) hub_json(401, ['ok' => false, 'error' => 'You are logged out. Log in again.']);
if (!hub_csrf_ok()) hub_json(403, ['ok' => false, 'error' => 'Security check failed. Reload the page.']);

// Home's widgets (1.51): add one task from plain words, or mark one date of a task done, without sending the whole list
if (($b['action'] ?? '') === 'quick_add') {
    $t = tasks_add_text(mb_substr(trim((string)($b['text'] ?? '')), 0, 300));
    if ($t === null) hub_json(400, ['ok' => false, 'error' => 'Type what to add, for example: Call the bank tomorrow 11am']);
    if ($t === false) hub_json(500, ['ok' => false, 'error' => 'The saved tasks could not be read, so nothing was changed. Open Tasks.']);
    hub_json(200, ['ok' => true, 'task' => $t]);
}
if (($b['action'] ?? '') === 'cal_set') {
    $c = tasks_cal_set(array_key_exists('on', $b) ? !empty($b['on']) : null, !empty($b['renew']));
    if ($c === null) hub_json(500, ['ok' => false, 'error' => hub_cant_write(hub_dir('tasks'))]);
    hub_json(200, cal_view($c));
}
// (1.72.0) other calendars shown in Tasks
if (in_array($b['action'] ?? '', ['sub_add', 'sub_set', 'sub_del', 'sub_refresh'], true)) {
    $tz = (string)(hub_settings()['tz'] ?? 'UTC'); $id = (string)($b['id'] ?? ''); $saved = true;
    $name = tasks_str($b['name'] ?? '', 40); $color = preg_match('/^#[0-9a-f]{6}$/i', (string)($b['color'] ?? '')) ? (string)$b['color'] : '';
    if ($b['action'] === 'sub_refresh') tasks_subs_fetch($tz, function ($c) use ($id) { return $id === '' || $c['id'] === $id; });
    elseif ($b['action'] === 'sub_del') $saved = tasks_subs_modify(function (&$list) use ($id) { $list = array_values(array_filter($list, function ($c) use ($id) { return $c['id'] !== $id; })); });
    else {
        $list = tasks_subs_load(); $cur = null;
        foreach ($list as $c) if ($c['id'] === $id) $cur = $c;
        if ($b['action'] === 'sub_set' && !$cur) hub_json(404, ['ok' => false, 'error' => 'That calendar is no longer connected.']);
        $url = tasks_sub_url((string)($b['url'] ?? ''));
        if ($url === '' && (!$cur || trim((string)($b['url'] ?? '')) !== '')) hub_json(400, ['ok' => false, 'error' => 'Paste a calendar address (it starts with https:// or webcal://).']);
        if (!$cur && count($list) >= TASKS_SUBS_MAX) hub_json(400, ['ok' => false, 'error' => 'That is the most calendars Tasks can show. Disconnect one first.']);
        foreach ($list as $c) if ($c['url'] === $url && $c['id'] !== $id) hub_json(409, ['ok' => false, 'error' => 'This calendar is connected already.']);
        $c = $cur ?? ['id' => bin2hex(random_bytes(4)), 'name' => '', 'url' => $url, 'color' => '#4cc9f0', 'at' => 0, 'good' => 0, 'error' => '', 'events' => []];
        if ($name !== '') $c['name'] = $name;
        if ($color !== '') $c['color'] = $color;
        if ($url !== '' && (!$cur || $url !== $cur['url'])) {   // a new address is kept only when it gives a calendar
            $c['url'] = $url; $c = tasks_sub_fetch($c, $tz);
            if ($c['error'] !== '') hub_json(400, ['ok' => false, 'error' => $c['error']]);
        }
        $saved = tasks_subs_modify(function (&$list) use ($c, $cur) { foreach ($list as $i => $x) if ($x['id'] === $c['id']) { $list[$i] = $c; return; } if (!$cur) $list[] = $c; });
        $id = $c['id'];
    }
    if (!$saved) hub_json(500, ['ok' => false, 'error' => hub_cant_write(hub_dir('tasks'))]);
    hub_json(200, subs_out() + ['id' => $id]);
}
if (($b['action'] ?? '') === 'done') {
    $id = (string)($b['id'] ?? ''); $due = (string)($b['due'] ?? '');
    $res = '';
    $ok = tasks_modify(function (&$data) use ($id, $due, &$res) { $res = tasks_complete($data, $id, $due, 'paid'); return $res !== '' && $res !== 'already'; });
    if ($res === '') hub_json(404, ['ok' => false, 'error' => 'That task no longer exists.']);
    if ($res === 'already') hub_json(409, ['ok' => false, 'error' => 'That task was already handled.']);
    if (!$ok) hub_json(500, ['ok' => false, 'error' => hub_cant_write(hub_dir('tasks'))]);
    hub_json(200, ['ok' => true, 'result' => $res]);
}
if (($b['action'] ?? '') !== 'save' || !is_array($b['tasks'] ?? null)) hub_json(400, ['ok' => false, 'error' => 'Unknown action.']);

$lk = @fopen(hub_dir('tasks') . '/tasks.lock', 'c');
if (!$lk) hub_json(500, ['ok' => false, 'error' => hub_cant_write(hub_dir('tasks'))]);
flock($lk, LOCK_EX);
$src = hub_jpath(tasks_file());
if (is_file($src) && hub_jread(tasks_file()) === null) {   // never save an empty list over a file that couldn't be read
    flock($lk, LOCK_UN); fclose($lk);
    hub_json(500, ['ok' => false, 'error' => 'The saved tasks could not be read, so nothing was changed. Restore an earlier version in Backup.']);
}
$cur = tasks_read();
if ((int)($b['rev'] ?? -1) !== $cur['rev']) { flock($lk, LOCK_UN); fclose($lk); hub_json(409, ['ok' => false, 'error' => 'conflict', 'data' => view($cur)]); }
$new = tasks_clean(['tasks' => $b['tasks'], 'log' => is_array($b['log'] ?? null) ? $b['log'] : $cur['log'], 'settings' => $b['settings'] ?? $cur['settings']]);
$new['rev'] = $cur['rev'] + 1;
$fewer = count($new['tasks']) < count($cur['tasks']);
tasks_snapshot($fewer);   // deleting something always keeps an earlier version first
$ok = hub_jput(tasks_file(), json_encode($new, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
flock($lk, LOCK_UN); fclose($lk);
if (!$ok) hub_json(500, ['ok' => false, 'error' => hub_cant_write(hub_dir('tasks'))]);
hub_json(200, ['ok' => true, 'rev' => $new['rev'], 'tasks' => $new['tasks'], 'log' => $new['log']]);

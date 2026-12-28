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
 * Reminders on Telegram (Settings > Notifications). Not opened from a browser: used by api.php and cron.php. What is due, snoozed or worth an
 * alert is worked out here for push.php (your devices) too.
 *
 * Settings live in site-data/core/notify.php (guarded: answers 404 in a browser). The bot token never goes back to the browser.
 * What is sent, in the site's time zone (Settings > General):
 *   - a daily digest at the hour you choose: overdue, due today, and coming up (each task's "Remind me" window)
 *   - "due now" when a task with a time reaches that time (once per date); Snooze buttons under it, and /snooze in the bot, hold a task's reminders back
 *   - the backup reminder, once a day while a backup is due
 *   - login alerts: every login, logins paused after wrong passwords, password and two-step changes, restores
 *   - a full backup file of the site every N days (counts as your backup, so the reminder resets)
 * It runs from a cron job (cron.php), and also on its own every 10 minutes while someone has the site open.
 */
require_once __DIR__ . '/boot.php';
require_once __DIR__ . '/say.php';

function nt_file(): string { return hub_dir('core') . '/notify.json'; }   // stored as notify.php (guarded)
function nt_load(): array {
    $d = hub_jread(nt_file()) ?? [];
    $d += ['on' => false, 'token' => '', 'chat' => '', 'chatName' => '', 'hour' => 9, 'tasks' => true, 'timed' => true, 'backup' => true,
           'login' => true, 'secsum' => false, 'bkEvery' => 0, 'bkLast' => 0, 'bkError' => '', 'bkEnc' => true,
           'hook' => false, 'hookKey' => '', 'hookPath' => '', 'offset' => 0, 'lastPoll' => 0,
           'key' => '', 'url' => '', 'menu' => '', 'sent' => [], 'snooze' => [], 'lastRun' => 0, 'lastError' => '', 'lastSent' => 0];
    if (!preg_match('/^[a-f0-9]{32}$/', (string)$d['key'])) { $d['key'] = bin2hex(random_bytes(16)); nt_save($d); }
    return $d;
}
function nt_save(array $d): bool {
    $ok = hub_jput(nt_file(), json_encode($d, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
    @chmod(hub_jpath(nt_file()), 0600);
    return $ok;
}
/**
 * Changes the Telegram file safely: under a lock, from the file as it is now. Jobs that run for a while (reminders, the
 * backup file, the bot) and your own changes in Settings never undo each other, and the bot never handles a message
 * twice. $fn(&$d) changes $d. Returns the saved data.
 */
function nt_update(callable $fn): array {
    return hub_with_lock(hub_dir('core') . '/notify-data.lock', function () use ($fn): array { $d = nt_load(); $fn($d); nt_save($d); return $d; });
}
/** What Settings > Notifications changes (everything else is kept by the jobs themselves). */
const NT_USER_KEYS = ['on', 'token', 'chat', 'chatName', 'hour', 'tasks', 'timed', 'backup', 'login', 'secsum', 'bkEvery', 'bkEnc', 'hook', 'hookKey', 'hookPath', 'url'];
/** Saves only these fields of $d into the file as it is now. */
function nt_save_keys(array $d, array $keys): array {
    return nt_update(function (&$cur) use ($d, $keys) { foreach ($keys as $k) if (array_key_exists($k, $d)) $cur[$k] = $d[$k]; });
}
function nt_token_ok(string $t): bool { return (bool)preg_match('/^\d{5,15}:[A-Za-z0-9_-]{30,60}$/', $t); }
/** "123456789:AA…xY" so you can see which bot is saved without showing the token */
function nt_token_hint(string $t): string { return $t === '' ? '' : substr($t, 0, strpos($t, ':') ?: 6) . ':…' . substr($t, -4); }

/** One Telegram Bot API call. */
function nt_tg(string $token, string $method, array $params = []): array {
    if (!nt_token_ok($token)) return ['ok' => false, 'description' => 'The bot token is missing or not valid.'];
    $url = (defined('NT_TEST_API') ? NT_TEST_API : 'https://api.telegram.org') . '/bot' . $token . '/' . $method;   // NT_TEST_API: only tests define it
    $body = json_encode($params, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    $raw = false; $err = '';
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_TIMEOUT => 15]);
        $raw = curl_exec($ch); if ($raw === false) $err = curl_error($ch); curl_close($ch);
    } else {
        $raw = @file_get_contents($url, false, stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: application/json\r\n", 'content' => $body, 'timeout' => 15, 'ignore_errors' => true]]));
        if ($raw === false) $err = 'no connection';
    }
    if ($raw === false) return ['ok' => false, 'description' => 'Could not reach Telegram (' . $err . '). Settings > Health > Check Again tests whether your hosting can reach other websites.'];
    $j = json_decode((string)$raw, true);
    return is_array($j) ? $j : ['ok' => false, 'description' => 'Telegram gave an answer that could not be read.'];
}
/** Sends a file (multipart upload; bots may send up to 50 MB). */
function nt_tg_file(string $token, string $chat, string $path, string $name, string $caption): array {
    if (!nt_token_ok($token)) return ['ok' => false, 'description' => 'The bot token is missing or not valid.'];
    $url = (defined('NT_TEST_API') ? NT_TEST_API : 'https://api.telegram.org') . '/bot' . $token . '/sendDocument';   // the same test stand-in as nt_tg()
    $fields = ['chat_id' => $chat, 'caption' => mb_substr($caption, 0, 1000), 'parse_mode' => 'HTML'];
    $raw = false; $err = '';
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $fields + ['document' => new CURLFile($path, 'application/octet-stream', $name)],
            CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_TIMEOUT => 180]);
        $raw = curl_exec($ch); if ($raw === false) $err = curl_error($ch); curl_close($ch);
    } else {
        $b = '----hub' . bin2hex(random_bytes(8)); $body = '';
        foreach ($fields as $k => $v) $body .= "--$b\r\nContent-Disposition: form-data; name=\"$k\"\r\n\r\n$v\r\n";
        $body .= "--$b\r\nContent-Disposition: form-data; name=\"document\"; filename=\"$name\"\r\nContent-Type: application/octet-stream\r\n\r\n" . file_get_contents($path) . "\r\n--$b--\r\n";
        $raw = @file_get_contents($url, false, stream_context_create(['http' => ['method' => 'POST', 'header' => "Content-Type: multipart/form-data; boundary=$b\r\n", 'content' => $body, 'timeout' => 180, 'ignore_errors' => true]]));
        if ($raw === false) $err = 'no connection';
    }
    if ($raw === false) return ['ok' => false, 'description' => 'Could not reach Telegram (' . $err . ').'];
    $j = json_decode((string)$raw, true);
    return is_array($j) ? $j : ['ok' => false, 'description' => 'Telegram gave an answer that could not be read.'];
}
function nt_send(array $d, string $html, ?array $markup = null): array {
    if (mb_strlen($html) > 4000) $html = mb_substr($html, 0, 3990) . "\n…";
    $p = ['chat_id' => (string)$d['chat'], 'text' => $html, 'parse_mode' => 'HTML', 'disable_web_page_preview' => true];
    if ($markup) $p['reply_markup'] = $markup;
    return nt_tg((string)$d['token'], 'sendMessage', $p);
}
function nt_h($s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

/** 1234567.5 -> ₹12,34,567.50 (Indian grouping for rupees), $1,234,567.50 ... */
function nt_money(?float $v, string $cur): string {
    if ($v === null) return '';
    $dec = abs($v - round($v)) > 0.001 ? 2 : 0;
    if ($cur === 'INR') {
        $s = number_format(floor(abs($v)), 0, '', '');
        $last = substr($s, -3); $rest = substr($s, 0, -3);
        $n = ($rest !== '' ? preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', $rest) . ',' : '') . $last;
        if ($dec) $n .= '.' . substr(number_format(abs($v) - floor(abs($v)), 2), 2);
        return ($v < 0 ? '-' : '') . '₹' . $n;
    }
    $sym = ['USD' => '$', 'EUR' => '€', 'GBP' => '£', 'JPY' => '¥', 'AUD' => 'A$', 'CAD' => 'C$', 'SGD' => 'S$', 'AED' => 'AED '][$cur] ?? ($cur !== '' ? $cur . ' ' : '');
    return $sym . number_format($v, $dec);
}
function nt_time(string $hm): string { return $hm === '' ? '' : say_date('time', (int)strtotime('2000-01-01 ' . $hm)); }
/** A date and, when it has one, the time: "Sat, 10 Oct 2026, 9:30 PM" ($kind: see say_date). */
function nt_when(string $ymd, string $hm, string $kind = 'date'): string { return say_date($kind, (int)strtotime($ymd)) . ($hm !== '' ? ', ' . nt_time($hm) : ''); }
/** The last line of a message: a link into the site. */
function nt_link(string $url, string $text): string { return $url === '' ? '' : "\n\n" . '👉 <a href="' . nt_h($url) . '">' . $text . '</a>'; }
function nt_mode(string $mode): string { return $mode === 'online' ? say('Online') : ($mode === 'offline' ? say('Offline') : ''); }

/** The site's address (for links in messages), remembered from the browser that saves the settings. */
function nt_site_url(): string {
    $host = (string)($_SERVER['HTTP_HOST'] ?? '');
    if ($host === '' || !preg_match('/^[A-Za-z0-9.:\[\]-]+$/', $host)) return '';
    $path = rtrim(preg_replace('#/web/(?:hub/)?[^/]+/[^/]*$#', '', str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? '/web/hub/core/api.php'))), '/');   // the site's folder, whichever page is asking
    return (hub_https() ? 'https' : 'http') . '://' . $host . $path . '/';
}

/** What is due, in the site's time zone. */
function nt_due_lists(): array {
    static $memo = [];   // the reminder run asks up to three times: work it out once per minute and tasks file
    $file = HUB_WEB . '/tasks/lib.php';
    if (!is_file($file) || hub_feature_off('tasks')) return [[], [], [], []];   // (1.90.0) Tasks turned off in Settings > Features: its reminders stop too
    require_once $file;
    clearstatcache(true, hub_jpath(tasks_file()));
    $mk = date('Y-m-d H:i') . '|' . (int)@filemtime(hub_jpath(tasks_file())) . '|' . (int)@filesize(hub_jpath(tasks_file()));
    if (isset($memo[$mk])) return $memo[$mk];
    $memo = [];
    return $memo[$mk] = nt_due_lists_now();
}
function nt_due_lists_now(): array {
    $data = tasks_read();
    $soonDef = (int)($data['settings']['soon'] ?? 7); $defCur = (string)($data['settings']['currency'] ?? 'INR');
    $today = date('Y-m-d'); $now = date('H:i');
    $late = $todayL = $soon = $timed = [];
    foreach ($data['tasks'] as $t) {
        if ($t['status'] !== 'active') continue;
        $t['curx'] = ($t['cur'] ?? '') !== '' ? $t['cur'] : $defCur;
        $days = (int)round((strtotime($t['due']) - strtotime($today)) / 86400);
        $lead = $t['remind'] >= 0 ? $t['remind'] : $soonDef;
        if ($days < 0 || ($days === 0 && $t['time'] !== '' && $t['time'] <= $now)) { $t['days'] = $days; $late[] = $t; }
        elseif ($days === 0) $todayL[] = $t;
        elseif ($days <= $lead) { $t['days'] = $days; $soon[] = $t; }
        if ($days === 0 && $t['time'] !== '' && $t['time'] <= $now) $timed[] = $t;
    }
    $by = function ($a, $b) { return strcmp($a['due'] . $a['time'], $b['due'] . $b['time']); };
    usort($late, $by); usort($todayL, $by); usort($soon, $by);
    return [$late, $todayL, $soon, $timed];
}
/** "Car Insurance  ₹18,500" and under it: "Sat, 10 Oct · 5 Days Overdue · Yearly · Insurance · Offline" */
function nt_line(array $t, string $when): string {
    $p = nt_money($t['price'], $t['curx']);
    $info = array_filter([nt_when($t['due'], $t['time'], 'day'), $when, tasks_repeat_label($t['repeat']), $t['cat'], nt_mode($t['mode'])]);
    return '• <b>' . nt_h($t['name']) . '</b>' . ($p !== '' ? '  ' . nt_h($p) : '') . "\n    <i>" . nt_h(implode(' · ', $info)) . '</i>';
}
/** {INR: 1200, USD: 30} -> "₹1,200 + $30" */
function nt_sums(array $list): string {
    $m = [];
    foreach ($list as $t) if ($t['price'] !== null) $m[$t['curx']] = ($m[$t['curx']] ?? 0) + $t['price'];
    $out = []; foreach ($m as $c => $v) $out[] = nt_money($v, $c);
    return implode(' + ', $out);
}
/** The full card for one task (the "Due Now" message). */
function nt_card(array $t, string $url): string {
    $p = nt_money($t['price'], $t['curx']);
    $m = '⏰ <b>' . say('Due Now') . '</b>' . "\n\n" . '<b>' . nt_h($t['name']) . '</b>' . "\n";
    $m .= "\n📅 " . nt_h(nt_when($t['due'], $t['time'], 'long'));
    if ($p !== '') $m .= "\n💰 <b>" . nt_h($p) . '</b>';
    if ($t['repeat']['unit'] !== 'none') $m .= "\n🔁 " . nt_h(say('{repeat}, next date {date}', ['repeat' => tasks_repeat_label($t['repeat']), 'date' => nt_when(tasks_next_date($t), '')]));
    else $m .= "\n🔁 " . nt_h(tasks_repeat_label($t['repeat']));
    if ($t['cat'] !== '') $m .= "\n🏷 " . nt_h($t['cat']);
    if ($t['mode'] !== '') $m .= "\n" . ($t['mode'] === 'online' ? '🌐 ' : '🏪 ') . nt_mode($t['mode']);
    if ($t['notes'] !== '') $m .= "\n\n📝 " . nt_h(mb_strlen($t['notes']) > 600 ? mb_substr($t['notes'], 0, 600) . '…' : $t['notes']);
    if ($t['url'] !== '') $m .= "\n🔗 " . '<a href="' . nt_h($t['url']) . '">' . nt_h(preg_replace('~^https?://(www\.)?~i', '', rtrim($t['url'], '/'))) . '</a>';
    return $m . ($url !== '' ? nt_link($url . 'web/tasks/#task=' . $t['id'], say('Open in Tasks')) : '');
}
/** "2 Days Overdue", "Today", "Tomorrow", "In 5 Days" (a task from nt_due_lists) */
function nt_days_text(array $t): string {
    $n = (int)($t['days'] ?? 0);
    if ($n < 0) return say('{n} Day Overdue|{n} Days Overdue', ['n' => -$n]);
    if ($n === 0) return isset($t['days']) ? say('Overdue Since {time}', ['time' => nt_time($t['time'])]) : say('Today');
    return $n === 1 ? say('Tomorrow') : say('In {n} Day|In {n} Days', ['n' => $n]);
}
function nt_digest(array $d, bool $force): ?string {
    [$late, $today, $soon] = array_map(function ($l) use ($d) { return nt_unsnoozed($d, $l); }, array_slice(nt_due_lists(), 0, 3));
    if (!$late && !$today && !$soon && !$force) return null;
    $site = (string)(hub_settings()['siteName'] ?? 'Homebase Hub');
    $m = '📋 <b>' . say('{name} Tasks', ['name' => nt_h($site)]) . '</b>' . "\n" . nt_h(say_date('long', time()));
    $cut = function (array $a) { return array_slice($a, 0, 20); };
    $head = function (string $icon, string $title, array $a) { $s = nt_sums($a); return "\n\n" . $icon . ' <b>' . $title . ' (' . count($a) . ')</b>' . ($s !== '' ? '  ' . nt_h($s) : ''); };
    if ($late) {
        $m .= $head('🔴', say('Overdue'), $late);
        foreach ($cut($late) as $t) $m .= "\n" . nt_line($t, nt_days_text($t));
    }
    if ($today) {
        $m .= $head('🟡', say('Due Today'), $today);
        foreach ($cut($today) as $t) $m .= "\n" . nt_line($t, nt_days_text($t));
    }
    if ($soon) {
        $m .= $head('🔵', say('Coming Up'), $soon);
        foreach ($cut($soon) as $t) $m .= "\n" . nt_line($t, nt_days_text($t));
    }
    if (!$late && !$today && !$soon) $m .= "\n\n" . say('Nothing is due right now.') . ' 👍';
    elseif (($all = nt_sums(array_merge($late, $today, $soon))) !== '') $m .= "\n\n💰 <b>" . say('Total: {sum}', ['sum' => nt_h($all)]) . '</b>';
    return $m . ($d['url'] !== '' ? nt_link($d['url'] . 'web/tasks/', say('Open Tasks')) : '');
}

/**
 * Sends whatever is due now. $force: "Send now" in Settings (digest even before the hour, even when nothing is due).
 * Returns ['ok', 'note'].
 */
/** The wrong passwords and paused logins of the last 24 hours: how many, [address => how many], and how many logins worked. */
function nt_secsum_counts(?int $now = null): array {
    require_once __DIR__ . '/activity.php';
    $since = ($now ?? time()) - 86400; $bad = []; $ok = 0;
    foreach (hub_jread(act_file()) ?? [] as $e) {
        if (!is_array($e) || (int)($e['t'] ?? 0) < $since) continue;
        if (($e['ev'] ?? '') === 'failed' || ($e['ev'] ?? '') === 'locked') $bad[(string)($e['ip'] ?? '')] = ($bad[(string)($e['ip'] ?? '')] ?? 0) + 1;
        elseif (($e['ev'] ?? '') === 'login') $ok++;
    }
    arsort($bad);
    return [array_sum($bad), $bad, $ok];
}
/** (1.80.8) The daily security summary: the wrong passwords of the last 24 hours (how many, from which addresses) and how many logins worked.
 *  Returns null on a quiet day (no wrong password), so nothing is sent. */
function nt_secsum(array $d, ?int $now = null): ?string {
    [$n, $bad, $ok] = nt_secsum_counts($now);
    if (!$bad) return null;
    $top = array_slice($bad, 0, 3, true); $lines = [];
    foreach ($top as $ip => $c) $lines[] = '• ' . nt_h($ip === '' ? say('Unknown Address') : $ip) . ': ' . $c;
    return '🔐 <b>' . say('Security Summary') . '</b>' . "\n\n" . nt_secsum_text($n, $ok) . "\n" . implode("\n", $lines) . nt_link((string)$d['url'], say('Open the site'));
}
/** The two sentences of the security summary, with the numbers in bold. */
function nt_secsum_text(int $n, int $ok): string {
    return say('<b>{n}</b> wrong password or paused login in the last 24 hours.|<b>{n}</b> wrong passwords or paused logins in the last 24 hours.', ['n' => $n]) . ' ' .
        say('<b>{n}</b> login that worked.|<b>{n}</b> logins that worked.', ['n' => $ok]);
}
/** One task at one date and time: "due now" is sent once for each. */
function nt_timed_key(array $t): string { return 't|' . $t['id'] . '|' . $t['due'] . '|' . $t['time']; }
function nt_run(bool $force = false): array {
    $lk = @fopen(hub_dir('core') . '/notify.lock', 'c');
    if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) return ['ok' => true, 'note' => 'Already running.'];
    try { nt_hook_follow(); nt_menu(nt_load()); } catch (Throwable $e) { }
    $d = nt_load();
    $d['lastRun'] = time();
    if ((!$d['on'] && !$force) || $d['token'] === '' || $d['chat'] === '') { nt_save_keys($d, ['lastRun']); flock($lk, LOCK_UN); fclose($lk); return ['ok' => true, 'note' => 'Reminders are off or not set up.']; }
    $today = date('Y-m-d'); $sent = 0; $errs = [];
    $hourReached = (int)date('G') >= (int)$d['hour'];
    $try = function (string $msg) use (&$d, &$sent, &$errs) {
        $r = nt_send($d, $msg);
        if (!empty($r['ok'])) { $sent++; return true; }
        $errs[] = (string)($r['description'] ?? 'Telegram refused the message.');
        return false;
    };
    // 1. daily digest
    if ($d['tasks'] && ($force || ($hourReached && ($d['sent']['digest'] ?? '') !== $today))) {
        $m = nt_digest($d, $force);
        if ($m === null) $d['sent']['digest'] = $today;
        else {
            [$late, $todayL] = array_map(function ($l) use ($d) { return nt_unsnoozed($d, $l); }, array_slice(nt_due_lists(), 0, 2)); $kb = [];
            foreach (array_slice(array_merge($late, $todayL), 0, 8) as $t) $kb[] = [['text' => '✓ ' . mb_substr($t['name'], 0, 28), 'callback_data' => 'td:' . $t['id'] . ':' . $t['due']]];
            $r = nt_send($d, $m, $kb ? ['inline_keyboard' => $kb] : null);
            if (!empty($r['ok'])) { $sent++; $d['sent']['digest'] = $today; } else $errs[] = (string)($r['description'] ?? 'Telegram refused the message.');
        }
    }
    // 2. "due now" for tasks with a time
    if ($d['timed'] && !$force) {
        foreach (nt_due_lists()[3] as $t) {
            $k = nt_timed_key($t);
            $sn = $d['snooze'][$t['id']] ?? null;
            if (nt_snoozed($d, $t['id'])) continue;   // snoozed: wait for the time it chose
            $again = is_array($sn) && ($sn['due'] ?? '') === $t['due'] && isset($d['sent'][$k]);   // a snooze that has run out: ask again once
            if (isset($d['sent'][$k]) && !$again) continue;
            $r = nt_send($d, nt_card($t, (string)$d['url']), nt_task_buttons($t));
            if (!empty($r['ok'])) {
                $sent++; $d['sent'][$k] = time();
                if ($again) { $tid = $t['id']; nt_update(function (&$x) use ($tid) { unset($x['snooze'][$tid]); }); unset($d['snooze'][$tid]); }
            } else $errs[] = (string)($r['description'] ?? 'Telegram refused the message.');
        }
    }
    // 2b. (1.80.8) the security summary, once a day at the daily hour, and only after a day with wrong passwords
    if ($d['secsum'] && !$force && $hourReached && ($d['sent']['secsum'] ?? '') !== $today) {
        $m = nt_secsum($d);
        if ($m === null || $try($m)) $d['sent']['secsum'] = $today;
    }
    // 3. backup reminder, once a day while a backup is due
    $s = hub_settings();
    if ($d['backup'] && (int)$s['backupEvery'] > 0 && ($force || ($hourReached && ($d['sent']['backup'] ?? '') !== $today))) {
        $last = (int)($s['backupLast'] ?? 0); $days = $last ? (int)floor((time() - $last) / 86400) : -1;
        if (hub_backup_due($s, time())) {
            $msg = '💾 <b>' . say('Backup Reminder') . '</b>' . "\n\n" . ($days < 0 ? say('There is no full backup of {name} yet.', ['name' => nt_h($s['siteName'])])
                    : say('The last full backup of {name} was <b>{n} day ago</b> ({date}).|The last full backup of {name} was <b>{n} days ago</b> ({date}).', ['name' => nt_h($s['siteName']), 'n' => $days, 'date' => nt_h(say_date('plain', $last))])) .
                   "\n" . say('Open the site, click the red Backup icon and choose Back Up. Keep the file off the server.') . nt_link((string)$d['url'], say('Open the site'));
            if ($try($msg)) $d['sent']['backup'] = $today;
        } elseif (!$force) $d['sent']['backup'] = $today;
    }
    // 4. the backup file, every bkEvery days, at the daily hour
    if (!$force && (int)$d['bkEvery'] > 0 && $hourReached && time() - (int)$d['bkLast'] >= (int)$d['bkEvery'] * 86400 - 3 * 3600 && ($d['sent']['bkfile'] ?? '') !== $today) {
        $d['sent']['bkfile'] = $today;   // one try a day, even if it fails (the problem shows in Settings > Notifications)
        $r = nt_backup_send($d);
        if (!empty($r['ok'])) $sent++; else $errs[] = (string)($r['description'] ?? 'Backup file not sent.');
    }
    $d['lastError'] = $errs ? $errs[0] : '';
    if ($sent) $d['lastSent'] = time();
    // only what this run changed goes back into the file (the bot and Settings may have saved meanwhile)
    nt_update(function (&$cur) use ($d) {
        $cur['lastRun'] = $d['lastRun']; $cur['lastError'] = $d['lastError']; $cur['bkError'] = $d['bkError'];
        $cur['lastSent'] = max((int)$cur['lastSent'], (int)$d['lastSent']); $cur['bkLast'] = max((int)$cur['bkLast'], (int)$d['bkLast']);
        $cur['sent'] = array_merge(is_array($cur['sent']) ? $cur['sent'] : [], $d['sent']);
        // forget sent markers older than 45 days
        foreach ($cur['sent'] as $k => $v) if (is_int($v) && $v < time() - 45 * 86400) unset($cur['sent'][$k]);
        foreach (is_array($cur['snooze']) ? $cur['snooze'] : [] as $k => $v) if ((int)($v['until'] ?? 0) < time() - 2 * 86400) unset($cur['snooze'][$k]);   // ran out long ago
    });
    flock($lk, LOCK_UN); fclose($lk);
    if ($errs) return ['ok' => false, 'note' => 'Telegram: ' . $errs[0]];
    return ['ok' => true, 'note' => $sent ? 'Sent ' . $sent . ($sent === 1 ? ' message.' : ' messages.') : 'Nothing to send right now.'];
}
/** "Chrome on Windows", "Safari on iPhone"... from the browser's user agent (a hint, not proof). */
function nt_device(string $ua): string {
    if ($ua === '') return 'Unknown device';
    $b = preg_match('/Edg\//', $ua) ? 'Edge' : (preg_match('/OPR\/|Opera/', $ua) ? 'Opera' : (preg_match('/SamsungBrowser/', $ua) ? 'Samsung Internet' :
         (preg_match('/Firefox\//', $ua) ? 'Firefox' : (preg_match('/Chrome\/|CriOS/', $ua) ? 'Chrome' : (preg_match('/Safari\//', $ua) ? 'Safari' : (preg_match('/curl|python|wget|bot/i', $ua) ? 'A script or bot' : 'A browser'))))));
    $o = preg_match('/iPhone/', $ua) ? 'iPhone' : (preg_match('/iPad/', $ua) ? 'iPad' : (preg_match('/Android/', $ua) ? 'Android' : (preg_match('/Windows/', $ua) ? 'Windows' :
         (preg_match('/Mac OS X|Macintosh/', $ua) ? 'Mac' : (preg_match('/CrOS/', $ua) ? 'ChromeOS' : (preg_match('/Linux/', $ua) ? 'Linux' : ''))))));
    return $b . ($o !== '' ? ' on ' . $o : '');
}
/** The same for a message, in the site's language. */
function nt_device_text(string $ua): string {
    $x = explode(' on ', nt_device($ua));
    return isset($x[1]) ? say('{app} on {system}', ['app' => say($x[0]), 'system' => $x[1]]) : say($x[0]);
}
/** The address of a login, with its country when known. */
function nt_place(array $c): string { return ($c['ip'] ?: say('Unknown Address')) . ($c['country'] !== '' && $c['country'] !== 'XX' ? ' (' . $c['country'] . ')' : ''); }
/** What an alert is called: [emoji, title, one sentence]. */
function nt_security_text(array $c): array {
    return [
        'login'      => ['🔐', say('New Login'), say('Someone logged in to your site.')],
        'locked'     => ['🚫', say('Logins Paused'), say('Too many wrong passwords or codes. Logins from this address are paused for a while.')],
        'password'   => ['🔑', say('Password Changed'), say('The website password was changed. Every other device was logged out.')],
        'logoutall'  => ['🚪', say('Other Devices Logged Out'), say('Every other device was logged out.')],
        'twostep_on' => ['🛡', say('Two-Step Login Turned On'), say('Logins now also need a code from the authenticator app.')],
        'twostep_off'=> ['⚠️', say('Two-Step Login Turned Off'), say('Logins now need only the password.')],
        'recovery'   => ['🧾', say('New Recovery Codes'), say('New recovery codes were made; the old ones no longer work.')],
        'restore'    => ['♻️', say('Backup Restored'), $c['extra'] !== '' ? say('Restored from a backup file: {parts}.', ['parts' => implode(', ', array_map('say_made', explode(', ', $c['extra'])))]) : say('Data was restored from a backup file.')],
    ][$c['what']] ?? ['ℹ️', say('Account Change'), ''];
}
/** A security alert (queued by hub_alert in settings.php). */
function nt_security(array $c): void {
    $d = nt_load();
    if (!$d['login'] || $d['token'] === '' || $d['chat'] === '') return;
    $site = (string)(hub_settings()['siteName'] ?? 'Homebase Hub');
    $t = nt_security_text($c);
    $m = $t[0] . ' <b>' . nt_h($t[1]) . '</b>' . "\n" . nt_h($site) . "\n\n" . nt_h($t[2]) .
         "\n\n🕒 " . nt_h(say_date('full', $c['time'])) .
         "\n🌍 " . nt_h(nt_place($c)) .
         "\n💻 " . nt_h(nt_device_text($c['ua']));
    if ($c['what'] !== 'locked') $m .= "\n\n<i>" . say('Not you? Change the password in Settings › Security and click Log Out Other Devices.') . '</i>';
    else $m .= "\n\n<i>" . say('If that wasn’t you trying, someone is guessing your password. Turn on two-step login in Settings › Security.') . '</i>';
    nt_send($d, $m);
}
/** The whole site as one backup file, sent to the chat. Counts as your full backup (the Backup icon turns green). */
function nt_backup_send(array &$d): array {
    require_once __DIR__ . '/backup.php';
    $s = hub_settings();
    $json = json_encode(bk_export(array_fill_keys(BK_PARTS, true), !empty($d['bkEnc']) && bk_key()), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($json === false) return ['ok' => false, 'description' => 'The backup could not be made.'];
    $base = preg_replace('/[^a-z0-9]+/', '-', strtolower((string)$s['siteName'])) . '-backup-' . date('Y-m-d-His');
    $name = $base . '.json'; $data = $json; $enc = false;
    if (!empty($d['bkEnc']) && bk_key()) {   // a backup passphrase is set: Telegram only ever gets the encrypted file
        try { $data = bk_encrypt($json); $name = $base . '.enc.json'; $enc = true; } catch (Exception $e) { return ['ok' => false, 'description' => $e->getMessage()]; }
    } elseif (strlen($json) > 45 * 1048576) { $data = gzencode($json, 9); $name = $base . '.json.gz'; }   // big sites: compressed (Import reads .gz too)
    if (strlen($data) > 49 * 1048576) return ['ok' => false, 'description' => 'The backup is ' . round(strlen($data) / 1048576) . ' MB; Telegram bots can send at most 50 MB.'];
    $tmp = hub_dir('core') . '/tg-' . bin2hex(random_bytes(6)) . '.tmp';
    if (@file_put_contents($tmp, $data) === false) return ['ok' => false, 'description' => 'Could not write a temporary file in site-data/core.'];
    $size = strlen($data) >= 1048576 ? round(strlen($data) / 1048576, 1) . ' MB' : max(1, round(strlen($data) / 1024)) . ' KB';
    $cap = '💾 <b>' . say('{name} Backup', ['name' => nt_h($s['siteName'])]) . '</b>' . "\n" . nt_h(say_date('full', time())) . ', ' . $size .
           "\n\n" . say('Everything: Links, Info, Cards, Tasks, Start Page and Settings. To restore: Backup icon › Restore.') .
           ($enc ? "\n🔒 " . (bk_key_mode() === 'login' ? say('Encrypted: it opens with your website password (the one you have today).') : say('Encrypted: it opens only with your encryption passphrase.'))
                 : "\n⚠️ " . say('Not encrypted. Set an encryption passphrase (Settings › Security › Encryption) to lock these files.'));
    $r = nt_tg_file((string)$d['token'], (string)$d['chat'], $tmp, $name, $cap);
    @unlink($tmp);
    if (!empty($r['ok'])) {
        $d['bkLast'] = time(); $d['bkError'] = '';
        hub_settings_update(function ($cur) { $cur['backupLast'] = time(); return $cur; });   // a copy off the server: the reminder starts over (fresh read: never undoes a save made meanwhile)
    } else $d['bkError'] = (string)($r['description'] ?? 'Telegram refused the file.');
    return $r;
}
/** Called after a page has its answer: runs the reminders at most every 10 minutes, so they also work without a cron job. */
function nt_tick(): void {
    // bot messages (polling mode): checked when pages are open, at most every 10 seconds (a login waiting for approval
    // checks every 3 seconds on its own)
    $f = hub_jpath(nt_file()); $tgOff = hub_feature_off('telegram');   // (1.79.0) off: nothing of Telegram runs
    if (!$tgOff && is_file($f)) { try { nt_poll(10); } catch (Throwable $e) {} }
    // (1.77.0) Cloud Backup: checked with the same ten-minute rhythm, only when it is on
    $cf = hub_jpath(hub_dir('core') . '/cloud.json');
    if (is_file($cf) && time() - (int)@file_get_contents(hub_dir('core') . '/cloud-tick.txt') >= 600) {
        @file_put_contents(hub_dir('core') . '/cloud-tick.txt', (string)time());
        try { require_once __DIR__ . '/cloud.php'; cl_tick(); } catch (Throwable $e) {}
    }
    if ($tgOff || !is_file($f)) return;
    $d = nt_load();
    if (!$d['on'] || time() - (int)$d['lastRun'] < 600) return;   // lastRun only: polling writes the file every few seconds
    nt_run(false);
}
/** The schedule (cron.php): when it last ran and the two ways to set it up. Shown by Settings > Notifications. */
function nt_schedule(array $d): array {
    return ['cronLast' => (int)@file_get_contents(hub_dir('core') . '/cron-last.txt'), 'now' => time(),
            'cronCmd' => '*/5 * * * * php ' . realpath(HUB_CORE . '/cron.php') . ' >/dev/null 2>&1',
            'cronUrl' => ($d['url'] !== '' ? $d['url'] : nt_site_url()) . 'web/hub/core/cron.php?key=' . $d['key']];
}
function nt_view(array $d): array {
    return ['ok' => true, 'on' => (bool)$d['on'], 'hasToken' => $d['token'] !== '', 'tokenHint' => nt_token_hint((string)$d['token']), 'chat' => (string)$d['chat'],
            'chatName' => (string)$d['chatName'], 'hour' => (int)$d['hour'], 'tasks' => (bool)$d['tasks'], 'timed' => (bool)$d['timed'], 'backup' => (bool)$d['backup'],
            'lastRun' => (int)$d['lastRun'], 'lastSent' => (int)$d['lastSent'], 'lastError' => (string)$d['lastError'], 'tz' => hub_tz(),
            'login' => (bool)$d['login'], 'secsum' => (bool)$d['secsum'], 'bkEvery' => (int)$d['bkEvery'], 'bkLast' => (int)$d['bkLast'], 'bkError' => (string)$d['bkError'],
            'bkEnc' => (bool)$d['bkEnc'], 'encReady' => (function () { require_once __DIR__ . '/backup.php'; return (bool)bk_key(); })(),
            'encMode' => (function () { require_once __DIR__ . '/backup.php'; return bk_key_mode(); })(),
            'hook' => (bool)$d['hook'], 'hookInfo' => $d['hook'] ? nt_hook_info($d) : null] + nt_schedule($d);
}

/* ======================= the two-way bot ======================= */
/* Answers only your own chat (the one in Settings > Notifications); anything from other chats is ignored.
   Instant mode: Telegram calls web/hub/core/telegram.php (a webhook). Otherwise the site asks Telegram for new messages
   when the cron job runs or a page is open (nt_poll), so replies can take a few minutes. */

function nt_task_buttons(array $t): array {
    $row = [['text' => '✓ ' . say('Done'), 'callback_data' => 'td:' . $t['id'] . ':' . $t['due']]];
    if (($t['repeat']['unit'] ?? 'none') !== 'none') $row[] = ['text' => '⏭ ' . say('Skip'), 'callback_data' => 'ts:' . $t['id'] . ':' . $t['due']];
    $z = 'tz:' . $t['id'] . ':' . $t['due'] . ':';
    return ['inline_keyboard' => [$row, [['text' => '💤 ' . say('{n} Hour|{n} Hours', ['n' => 1]), 'callback_data' => $z . '1h'], ['text' => '💤 ' . say('{n} Hour|{n} Hours', ['n' => 3]), 'callback_data' => $z . '3h'], ['text' => '💤 ' . say('Tomorrow'), 'callback_data' => $z . 'tm']]]];
}
/** Is this task's reminder on hold right now (Snooze button or /snooze)? */
function nt_snoozed(array $d, string $id): bool {
    $s = $d['snooze'][$id] ?? null;
    return is_array($s) && (int)($s['until'] ?? 0) > time();
}
/** The tasks of $list that are not snoozed. */
function nt_unsnoozed(array $d, array $list): array {
    return array_values(array_filter($list, function ($t) use ($d) { return !nt_snoozed($d, $t['id']); }));
}
/** When a snooze ends: '1h', '3h', 'tm' (tomorrow, at the hour of the daily digest) or a number of seconds. Between 5 minutes and 7 days from now. */
function nt_snooze_until(array $d, $how): int {
    if ($how === 'tm') return strtotime('tomorrow ' . sprintf('%02d:00', (int)$d['hour']));
    $sec = $how === '1h' ? 3600 : ($how === '3h' ? 10800 : (int)$how);
    return time() + max(300, min(7 * 86400, $sec));
}
/** Holds back the reminders of one task until $until. Returns a plain-text answer. */
function nt_bot_snooze(string $id, string $due, int $until): string {
    require_once HUB_WEB . '/tasks/lib.php';
    $name = '';
    foreach (tasks_read()['tasks'] as $t) if ($t['id'] === $id && $t['status'] === 'active') $name = $t['name'];
    if ($name === '') return say('That task no longer exists.');
    nt_update(function (&$x) use ($id, $due, $until) { $x['snooze'][$id] = ['until' => $until, 'due' => $due]; });
    return '💤 ' . say('Snoozed: {name} until {time}.', ['name' => $name, 'time' => say_date('day', $until) . ', ' . say_date('time', $until)]);
}
/** "/snooze Netflix 2h" (30m, 2h, 1d or tomorrow; one hour if left out) */
function nt_bot_snooze_by_name(array $d, string $arg): string {
    require_once HUB_WEB . '/tasks/lib.php';
    $arg = trim($arg); $how = '1h';
    if ($arg === '') return say('Which task? For example: {example}', ['example' => '/snooze Netflix 2h']);
    if (preg_match('/^(.*?)\s+(?:(\d{1,3})\s*(m|mins?|minutes?|h|hrs?|hours?|d|days?)|(tomorrow))$/iu', $arg, $m)) {
        $arg = trim($m[1]);
        if (!empty($m[4])) $how = 'tm';
        else { $u = strtolower($m[3])[0]; $how = (string)((int)$m[2] * ($u === 'm' ? 60 : ($u === 'h' ? 3600 : 86400))); }
    }
    if ($arg === '') return say('Which task? For example: {example}', ['example' => '/snooze Netflix 2h']);
    $hits = array_values(array_filter(tasks_read()['tasks'], function ($t) use ($arg) { return $t['status'] === 'active' && mb_stripos($t['name'], $arg) !== false; }));
    if (!$hits) return say('No active task matches “{name}”.', ['name' => $arg]);
    if (count($hits) > 1) {
        usort($hits, function ($a, $b) { return strcmp($a['due'], $b['due']); });
        return say('Several tasks match. Be more exact: {list}', ['list' => implode(', ', array_column(array_slice($hits, 0, 6), 'name'))]);
    }
    return nt_bot_snooze($hits[0]['id'], $hits[0]['due'], nt_snooze_until($d, $how));
}
/** Asks Telegram for new messages (polling mode), at most every $every seconds. Returns how many were handled. */
function nt_poll(int $every = 3): int {
    $d = nt_load();
    if ($d['hook'] || $d['token'] === '' || $d['chat'] === '' || time() - (int)$d['lastPoll'] < $every) return 0;
    $lk = @fopen(hub_dir('core') . '/notify-poll.lock', 'c');
    if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) return 0;
    $d = nt_update(function (&$x) { $x['lastPoll'] = time(); });   // fresh: another poll may have moved the offset meanwhile
    $r = nt_tg($d['token'], 'getUpdates', ['offset' => (int)$d['offset'] + 1, 'timeout' => 0, 'limit' => 30, 'allowed_updates' => ['message', 'callback_query']]);
    $n = 0;
    if (!empty($r['ok'])) foreach ($r['result'] ?? [] as $u) {
        nt_update(function (&$x) use ($u) { $x['offset'] = max((int)$x['offset'], (int)($u['update_id'] ?? 0)); });
        nt_handle_update($u); $n++;
    }
    flock($lk, LOCK_UN); fclose($lk);
    return $n;
}
function nt_reply(array $d, string $html, ?array $markup = null): void { nt_send($d, $html, $markup); }
/** One update from Telegram: a message (command, link or text) or a button press. */
function nt_handle_update(array $u): void {
    $d = nt_load();
    if ($d['token'] === '' || $d['chat'] === '') return;
    if (isset($u['callback_query'])) {
        $q = $u['callback_query'];
        if ((string)($q['message']['chat']['id'] ?? '') !== (string)$d['chat']) return;
        $data = (string)($q['data'] ?? ''); $text = '';
        if (preg_match('/^ap:(ok|no):([a-f0-9]{16})$/', $data, $m)) { require_once __DIR__ . '/approval.php'; $text = ap_answer($m[2], $m[1] === 'ok'); }
        elseif (preg_match('/^t([ds]):([a-z0-9]{6,16}):(\d{4}-\d{2}-\d{2})$/', $data, $m)) $text = nt_bot_done($m[2], $m[3], $m[1] === 's' ? 'skip' : 'paid');
        elseif (preg_match('/^tz:([a-z0-9]{6,16}):(\d{4}-\d{2}-\d{2}):(1h|3h|tm)$/', $data, $m)) $text = nt_bot_snooze($m[1], $m[2], nt_snooze_until($d, $m[3]));
        nt_tg($d['token'], 'answerCallbackQuery', ['callback_query_id' => (string)$q['id'], 'text' => mb_substr(strip_tags($text), 0, 190)]);
        if ($text !== '' && isset($q['message']['message_id'])) {
            $old = (string)($q['message']['text'] ?? '');
            nt_tg($d['token'], 'editMessageReplyMarkup', ['chat_id' => (string)$d['chat'], 'message_id' => (int)$q['message']['message_id'], 'reply_markup' => ['inline_keyboard' => []]]);
            if (strpos($data, 'ap:') === 0) nt_tg($d['token'], 'editMessageText', ['chat_id' => (string)$d['chat'], 'message_id' => (int)$q['message']['message_id'], 'text' => $old . "\n\n" . strip_tags($text)]);
            else nt_reply($d, nt_h($text));   // task names can hold & or <, which Telegram's HTML mode would refuse
        }
        return;
    }
    $msg = $u['message'] ?? null;
    if (!$msg || (string)($msg['chat']['id'] ?? '') !== (string)$d['chat']) return;
    $txt = trim((string)($msg['text'] ?? ''));
    if ($txt === '') return;
    $cmd = strtolower((string)preg_replace('/@\w+$/', '', strtok($txt, " \n")));
    $arg = trim((string)substr($txt, strlen(strtok($txt, " \n"))));
    switch ($cmd) {
        case '/start': case '/help': nt_reply($d, nt_bot_help()); return;
        case '/today': nt_bot_list($d, 'today'); return;
        case '/week': nt_bot_list($d, 'week'); return;
        case '/next': case '/tasks': nt_bot_list($d, 'next'); return;
        case '/add': nt_reply($d, nt_bot_add($arg)); return;
        case '/done': nt_reply($d, nt_bot_done_by_name($arg)); return;
        case '/snooze': nt_reply($d, nt_h(nt_bot_snooze_by_name($d, $arg))); return;
        case '/backup': $r = nt_backup_send($d); nt_save_keys($d, ['bkLast', 'bkError']); if (empty($r['ok'])) nt_reply($d, '⚠️ ' . say('Backup not sent: {why}', ['why' => nt_h(say_made((string)($r['description'] ?? 'Telegram refused the file.')))])); return;
        case '/status': nt_reply($d, nt_bot_status()); return;
    }
    nt_reply($d, say('I didn’t understand that. Send /help for everything I can do.'));
}
/** The commands, in one place: Telegram lists them when you type / in your chat, and Settings > Notifications shows the same eight. */
const NT_COMMANDS = ['today' => 'Overdue and today, with Done buttons', 'week' => 'The next 7 days', 'next' => 'The next 10 tasks',
    'status' => 'A quick check of the site', 'add' => 'A new task, like: /add Netflix 649 monthly 5 Nov', 'done' => 'Mark a task done, like: /done Netflix',
    'snooze' => 'Pause its reminders, like: /snooze Netflix 2h', 'backup' => 'Send a backup file now', 'help' => 'Everything I can do'];
/** Gives your chat (only yours) that list, in the site's language. Once for each chat and each list; asked again only when Telegram could not be reached. */
function nt_menu(array $d): bool {
    if ($d['token'] === '' || $d['chat'] === '') return false;
    $list = []; foreach (NT_COMMANDS as $c => $t) $list[] = ['command' => $c, 'description' => say($t)];
    $tag = md5($d['token'] . $d['chat'] . json_encode($list));
    if (($d['menu'] ?? '') === $tag) return false;
    $r = nt_tg($d['token'], 'setMyCommands', ['commands' => $list, 'scope' => ['type' => 'chat', 'chat_id' => $d['chat']]]);
    if (empty($r['ok']) && !isset($r['error_code'])) return false;
    nt_update(function (&$x) use ($tag) { $x['menu'] = $tag; });
    return !empty($r['ok']);
}
function nt_bot_help(): string {
    $m = '🤖 <b>' . say('What I Can Do') . '</b>' . "\n";
    foreach (NT_COMMANDS as $c => $t) if ($c !== 'help') $m .= "\n/$c  " . say($t);
    return $m . "\n\n" . say('A new task can have a price, a repeat, a date and a time. A pause can be 30m, 2h, 1d or tomorrow.') . (say_lang() !== 'en' ? ' ' . say('Write dates and repeats in English.') : '') .
        "\n\n" . say('Buttons under reminders mark tasks done, skip a date or snooze them.');
}
/** today | week | next: active tasks with Done buttons (8 at most) */
function nt_bot_list(array $d, string $what): void {
    require_once HUB_WEB . '/tasks/lib.php';
    $data = tasks_read(); $today = date('Y-m-d'); $wk = date('Y-m-d', strtotime('+7 days')); $def = (string)($data['settings']['currency'] ?? 'INR');
    $list = array_values(array_filter($data['tasks'], function ($t) use ($what, $today, $wk) {
        if ($t['status'] !== 'active') return false;
        return $what === 'today' ? $t['due'] <= $today : ($what === 'week' ? $t['due'] <= $wk : true);
    }));
    usort($list, function ($a, $b) { return strcmp($a['due'] . $a['time'], $b['due'] . $b['time']); });
    if ($what === 'next') $list = array_slice($list, 0, 10);
    $title = ['today' => say('Overdue and Today'), 'week' => say('Next 7 Days'), 'next' => say('Next Tasks')][$what];
    if (!$list) { nt_reply($d, '👍 <b>' . $title . '</b>' . "\n" . say('Nothing here.')); return; }
    $m = '📋 <b>' . $title . ' (' . count($list) . ')</b>'; $kb = [];
    foreach ($list as $t) {
        $t['curx'] = $t['cur'] !== '' ? $t['cur'] : $def;
        $days = (int)round((strtotime($t['due']) - strtotime($today)) / 86400);
        $m .= "\n" . nt_line($t, nt_days_text($days ? ['days' => $days] : []));
        if (count($kb) < 8) $kb[] = [['text' => '✓ ' . mb_substr($t['name'], 0, 28), 'callback_data' => 'td:' . $t['id'] . ':' . $t['due']]];
    }
    nt_reply($d, $m, ['inline_keyboard' => $kb]);
}
function nt_bot_done(string $id, string $due, string $kind): string {
    require_once HUB_WEB . '/tasks/lib.php';
    $name = ''; $res = '';
    tasks_modify(function (&$data) use ($id, $due, $kind, &$res, &$name) {
        foreach ($data['tasks'] as $t) if ($t['id'] === $id) $name = $t['name'];
        $res = tasks_complete($data, $id, $due, $kind);
        return $res !== '' && $res !== 'already';
    });
    if ($res === '') return say('That task no longer exists.');
    if ($res === 'already') return say('“{name}” was already handled.', ['name' => $name]);
    $v = ['name' => $name, 'date' => strpos($res, 'next:') === 0 ? nt_when(substr($res, 5), '') : ''];
    if ($kind === 'skip') return '⏭ ' . ($v['date'] !== '' ? say('Skipped: {name}. Next date: {date}.', $v) : say('Skipped: {name}.', $v));
    return '✅ ' . ($v['date'] !== '' ? say('Done: {name}. Next date: {date}.', $v) : say('Done: {name}.', $v));
}
function nt_bot_done_by_name(string $q): string {
    require_once HUB_WEB . '/tasks/lib.php';
    if ($q === '') return say('Which task? For example: {example}', ['example' => '/done Netflix']);
    $hits = array_values(array_filter(tasks_read()['tasks'], function ($t) use ($q) { return $t['status'] === 'active' && mb_stripos($t['name'], $q) !== false; }));
    if (!$hits) return say('No active task matches “{name}”.', ['name' => nt_h($q)]);
    if (count($hits) > 1) {
        usort($hits, function ($a, $b) { return strcmp($a['due'], $b['due']); });
        return say('Several tasks match. Use the buttons from /today or /next, or be more exact: {list}', ['list' => nt_h(implode(', ', array_column(array_slice($hits, 0, 6), 'name')))]);
    }
    return nt_h(nt_bot_done($hits[0]['id'], $hits[0]['due'], 'paid'));
}
/**
 * "/add Netflix 649 monthly 5 Nov 9.30pm" -> a task: name, price, repeat, date and time. The Tasks page reads the same words the same
 * way (parseQuick in tasks/35-reading-a-typed-task.js). Both are checked with one list, tests/fixtures/quick_add.json: a new way to
 * write something goes there first. $now: ['d' => Y-m-d, 't' => H:i], the site's clock when left out. $us: 5/12 is 12 May.
 */
function nt_parse_add(string $s, ?array $now = null, bool $us = false): ?array {
    require_once HUB_WEB . '/tasks/lib.php';
    $t0 = $now['d'] ?? date('Y-m-d'); $clock = $now['t'] ?? date('H:i');
    $s = ' ' . trim((string)preg_replace('/\s+/u', ' ', $s)) . ' ';
    if (trim($s) === '') return null;
    $s = (string)preg_replace('/\b([ap])\.\s?m\b\.?/i', '$1m', $s);
    $t = ['repeat' => ['n' => 1, 'unit' => 'none'], 'cur' => '', 'price' => null, 'time' => ''];
    $mons = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec';
    $full = 'monday|tuesday|wednesday|thursday|friday|saturday|sunday';
    $days = $full . '|mon|tues|tue|wed|thurs|thur|thu|fri|sat|sun';
    // a word is taken out with the small word before it ("by Friday", "due on 5 Nov", "at 9pm") and the comma after it
    $pre = '\s(?:due\s+)?(?:(?:at|by|on|before|until|till|around)\s+|@\s*)?'; $end = '[,;.]?(?=\s)';
    $take = function (string $re, ?string $p = null) use (&$s, $pre, $end): ?array {
        if (!preg_match('~' . ($p ?? $pre) . $re . $end . '~iu', $s, $m, PREG_OFFSET_CAPTURE)) return null;
        $s = substr($s, 0, $m[0][1]) . ' ' . substr($s, $m[0][1] + strlen($m[0][0]));
        return array_map(function ($x) { return (string)$x[0]; }, $m) + array_fill(0, 8, '');
    };
    $hm = function (int $h, int $m): string { return sprintf('%02d:%02d', $h, $m); };
    $wday = function (string $x): int { return (int)array_search(strtolower(substr($x, 0, 2)), ['su', 'mo', 'tu', 'we', 'th', 'fr', 'sa'], true); };
    $dow = function (string $d): int { return (int)gmdate('w', (int)strtotime($d . ' 12:00 UTC')); };
    $add = function (string $d, int $n): string { return gmdate('Y-m-d', (int)strtotime($d . ' 12:00 UTC') + 86400 * $n); };
    $real = function (int $y, int $m, int $d): string { return checkdate($m, $d, $y) ? sprintf('%04d-%02d-%02d', $y, $m, $d) : ''; };
    $soon = function (int $m, int $d) use ($real, $t0): string { $y = (int)$t0; $a = $real($y, $m, $d); return $a !== '' && $a >= $t0 ? $a : $real($y + 1, $m, $d); };   // no year written: the next such date
    $next = function (int $w, bool $from = false) use ($add, $dow, $t0): string { return $add($t0, (($w - $dow($t0) + 7) % 7) ?: ($from ? 7 : 0)); };
    $nth = function (int $d) use ($real, $t0): string {
        for ($i = 0; $i < 3; $i++) { $n = (int)substr($t0, 0, 4) * 12 + (int)substr($t0, 5, 2) - 1 + $i; $x = $real(intdiv($n, 12), $n % 12 + 1, $d); if ($x !== '' && $x >= $t0) return $x; }
        return '';
    };
    $step = function (int $n, string $u) use ($t0): string { return tasks_next_date(['due' => $t0, 'day' => (int)substr($t0, 8, 2), 'repeat' => ['n' => $n, 'unit' => $u]]); };
    $due = ''; $said = false; $part = ''; $late = false;
    // in 45 minutes, in 2 hours
    if ($m = $take('in\s+(an?|\d{1,3})\s+(min|mins|minutes?|h|hrs?|hours?)')) {
        $ts = (int)strtotime("$t0 $clock UTC") + (strtolower($m[1])[0] === 'a' ? 1 : (int)$m[1]) * (strtolower($m[2])[0] === 'm' ? 60 : 3600);
        $due = gmdate('Y-m-d', $ts); $t['time'] = gmdate('H:i', $ts); $said = true;
    }
    // repeats
    if ($take('(?:every\s+)?weekdays?')) $t['repeat'] = ['n' => 1, 'unit' => 'week', 'wd' => [1, 2, 3, 4, 5]];
    elseif ($take('(?:every\s+weekend|weekends)')) $t['repeat'] = ['n' => 1, 'unit' => 'week', 'wd' => [0, 6]];
    elseif ($m = $take('(?:every|each)\s+((?:' . $days . ')s?(?:(?:\s*,\s*|\s+and\s+|\s*&\s*|\s+)(?:and\s+)?(?:' . $days . ')s?)*)')) {
        preg_match_all('/[a-z]+/', strtolower($m[1]), $w);
        $wd = array_values(array_unique(array_map($wday, array_filter($w[0], function ($x) { return $x !== 'and'; })))); sort($wd);
        $t['repeat'] = ['n' => 1, 'unit' => 'week', 'wd' => $wd];
    } elseif ($m = $take('(?:every|each)\s+(\d{1,2})(?:st|nd|rd|th)')) { $t['repeat'] = ['n' => 1, 'unit' => 'month']; $due = $nth((int)$m[1]); $said = $due !== ''; }
    elseif ($m = $take('(?:every|each)\s+(morning|afternoon|evening|night)')) { $t['repeat'] = ['n' => 1, 'unit' => 'day']; $part = $m[1]; }
    elseif ($m = $take('every\s+(other|\d{1,2}|two|three|six)\s+(day|week|month|year)s?')) $t['repeat'] = ['n' => max(1, ['other' => 2, 'two' => 2, 'three' => 3, 'six' => 6][strtolower($m[1])] ?? (int)$m[1]), 'unit' => strtolower($m[2])];
    elseif ($m = $take('(fortnightly|bi-?weekly|every\s+fortnight|half[- ]yearly|quarterly|every\s+quarter)')) $t['repeat'] = stripos($m[1], 'h') === 0 ? ['n' => 6, 'unit' => 'month'] : (stripos($m[1], 'quarter') !== false ? ['n' => 3, 'unit' => 'month'] : ['n' => 2, 'unit' => 'week']);
    elseif ($m = $take('(?:(daily|weekly|monthly|yearly|annually|annual)|(?:every|each|per)\s+(day|week|month|year))')) $t['repeat'] = ['n' => 1, 'unit' => $m[2] !== '' ? strtolower($m[2]) : ['d' => 'day', 'w' => 'week', 'm' => 'month'][strtolower($m[1])[0]] ?? 'year'];
    // times
    if ($t['time'] === '') {
        if ($m = $take('(\d{1,2})(?:\s?[:.h]\s?([0-5]\d)|\s([0-5]\d)|([0-5]\d))?\s*(am|pm)')) {
            $h = (int)$m[1]; if ($h < 24) $t['time'] = $hm($h > 12 ? $h : $h % 12 + (strtolower($m[5]) === 'pm' ? 12 : 0), (int)($m[2] . $m[3] . $m[4]));
        } elseif ($m = $take('([01]?\d|2[0-3])[:h]([0-5]\d)(?:\s*(?:uhr|h))?')) $t['time'] = $hm((int)$m[1], (int)$m[2]);
        elseif ($m = $take('([01]?\d|2[0-3])\.([0-5]\d)(?:\s*(?:uhr|h))?', '\s(?:due\s+)?(?:(?:at|by|before|until|till|around)\s+|@\s*)')) { $t['time'] = $hm((int)$m[1], (int)$m[2]); $late = strlen($m[1]) < 2; }
        elseif ($m = $take('(noon|midday|midnight)')) $t['time'] = strtolower($m[1]) === 'midnight' ? '23:59' : '12:00';
    }
    // parts of the day: they name the day's usual hour, or say which 9 is meant
    if ($m = $take('(?:(tonight)|this\s+(morning|afternoon|evening))')) { $due = $t0; $said = true; $part = $m[1] !== '' ? 'tonight' : $m[2]; }
    elseif ($part === '' && preg_match('~\s((?:today|tomorrow|tmrw?|' . $days . ')\s+)(morning|afternoon|evening|night)' . $end . '~iu', $s, $m)) { $part = $m[2]; $s = str_replace($m[0], ' ' . trim($m[1]), $s); }
    // dates
    $mi = function (string $x): int { return (int)array_search(strtolower(substr($x, 0, 3)), ['', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], true); };
    if ($said) { /* the date is known */ }
    elseif ($take('(?:the\s+)?day\s+after\s+tomorrow')) $due = $add($t0, 2);
    elseif ($m = $take('(today|tomorrow|tmrw?|tomorow)')) $due = $add($t0, strtolower($m[1]) === 'today' ? 0 : 1);
    elseif ($m = $take('in\s+(an?|\d{1,3})\s+(day|week|month|year)s?')) $due = $step(strtolower($m[1])[0] === 'a' ? 1 : max(1, (int)$m[1]), strtolower($m[2]));
    elseif ($m = $take('(?:next|the\s+next)\s+(week|month|year)')) $due = $step(1, strtolower($m[1]));
    elseif ($take('(?:(?:this|the)\s+)weekend')) $due = $dow($t0) === 0 ? $t0 : $next(6);
    elseif ($take('(?:the\s+)?end\s+of\s+(?:the\s+|this\s+)?month')) $due = gmdate('Y-m-t', (int)strtotime($t0 . ' 12:00 UTC'));
    elseif ($m = $take('(\d{4})-(\d{1,2})-(\d{1,2})')) $due = $real((int)$m[1], (int)$m[2], (int)$m[3]);
    elseif ($m = $take('(?:the\s+)?(\d{1,2})(?:st|nd|rd|th|\.)?\s+(?:of\s+)?(' . $mons . ')\.?(?:,?\s+(\d{4}))?')) $due = $m[3] !== '' ? $real((int)$m[3], $mi($m[2]), (int)$m[1]) : $soon($mi($m[2]), (int)$m[1]);
    elseif ($m = $take('(' . $mons . ')\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?')) $due = $m[3] !== '' ? $real((int)$m[3], $mi($m[1]), (int)$m[2]) : $soon($mi($m[1]), (int)$m[2]);
    elseif ($m = $take('(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})') ?? $take('(\d{1,2})(/)(\d{1,2})')) {   // 5/12 is 5 December; month first when Tasks Settings writes dates that way, or when the other order is no date
        $a = (int)$m[1]; $b = (int)$m[3]; if ($b > 12 || ($us && $m[2] === '/' && $a < 13)) [$a, $b] = [$b, $a];
        $due = $m[4] !== '' ? $real((int)(strlen($m[4]) === 2 ? '20' . $m[4] : $m[4]), $b, $a) : $soon($b, $a);
    } elseif ($m = $take('the\s+(\d{1,2})(?:st|nd|rd|th)')) $due = $nth((int)$m[1]);
    elseif ($m = $take('(?:(?:next|this|coming)\s+)?(' . $full . ')')) $due = $next($wday($m[1]), true);
    elseif ($m = $take('(' . $days . ')', '\s(?:due\s+)?(?:on|by|before|next|this|until)\s+')) $due = $next($wday($m[1]), true);
    // "at 9" once the date is out: only as the last words, so "at 9 Elm Street" stays a name
    if ($t['time'] === '' && preg_match('~\s(?:at|by|@)\s*([01]?\d|2[0-3])(?:\s*(?:o\'?\s?clock|uhr|h))?[,;.]?\s*$~iu', $s, $m)) {
        $s = substr($s, 0, -strlen($m[0])) . ' '; $t['time'] = $hm((int)$m[1], 0); $late = (int)$m[1] > 0 && strlen($m[1]) < 2;
    }
    // no am or pm: the evening after "tonight"; 1 to 6 is the afternoon; today it is the next one to come
    if ($late) {
        $h = (int)$t['time'];
        if (preg_match('/night|evening|afternoon/i', $part) || $h < 7 || ($part === '' && ($due ?: $t0) === $t0 && $t['time'] <= $clock)) $t['time'] = $hm($h + 12, (int)substr($t['time'], 3));
    }
    if ($part !== '' && $t['time'] === '') $t['time'] = ['morning' => '09:00', 'afternoon' => '15:00', 'evening' => '19:00', 'tonight' => '20:00', 'night' => '21:00'][strtolower($part)];
    // the price: a number with a currency anywhere, or the last thing written ("Buy 2 eggs" has none)
    $num = '(\d[\d.,]*)';
    if ($m = $take('(₹|rs\.?|inr|\$|usd|€|eur|£|gbp|¥|jpy)\s?' . $num, '\s')) [$n, $c] = [$m[2], $m[1]];
    elseif ($m = $take($num . '\s?(₹|rs|inr|rupees?|\$|usd|dollars?|€|eur|euros?|£|gbp|pounds?|¥|jpy|yen)', '\s')) [$n, $c] = [$m[1], $m[2]];
    elseif (preg_match('~\s' . $num . '\s*$~', $s, $m)) [$n, $c] = [$m[1], ''];
    else [$n, $c] = ['', ''];
    if ($n !== '') {
        preg_match('/^(.*?)(?:[.,](\d{1,2}))?$/', rtrim($n, '.,'), $x);
        $v = round((float)(preg_replace('/[.,]/', '', $x[1]) . '.' . ($x[2] ?? '0')), 2);
        if ($v < 1e10) {
            $t['price'] = $v; $c = mb_strtolower($c);
            if ($c === '') $s = substr($s, 0, -strlen($m[0]));
            else foreach (['INR' => '₹|rs|inr|rupee', 'USD' => '\$|usd|dollar', 'EUR' => '€|eur', 'GBP' => '£|gbp|pound', 'JPY' => '¥|jpy|yen'] as $code => $re) if (preg_match('/' . $re . '/u', $c)) { $t['cur'] = $code; break; }
        }
    }
    $name = (string)preg_replace(['/\s+/u', '/\s+([,;.])/', '/^[\s,;.–-]+|[\s,;–-]+$/u'], [' ', '$1', ''], $s);
    if ($due !== '' || $t['time'] !== '' || $t['repeat']['unit'] !== 'none') $name = (string)preg_replace('/\s+(?:at|by|on|due|before|every|until)$/i', '', $name);
    if ($name === '') return null;
    $t['name'] = mb_substr(mb_strtoupper(mb_substr($name, 0, 1)) . mb_substr($name, 1), 0, 120);
    $t['due'] = $due ?: $t0;
    $gone = $due === '' && $t['time'] !== '' && $t['time'] <= $clock;   // 9am typed in the afternoon: the next day it can be
    $wd = $t['repeat']['wd'] ?? [];
    if ($wd && ($gone || !in_array($dow($t['due']), $wd, true))) { do $t['due'] = $add($t['due'], 1); while (!in_array($dow($t['due']), $wd, true)); }
    elseif ($gone) $t['due'] = $add($t0, 1);
    return $t;
}
function nt_bot_add(string $arg): string {
    require_once HUB_WEB . '/tasks/lib.php';
    $p = tasks_add_text($arg);
    if ($p === null) return say('Tell me what to add, for example:') . "\n/add Netflix 649 monthly 5 Nov\n/add Car insurance 18500 yearly 10 Oct 2027\n/add Call bank tomorrow 11am";
    if ($p === false) return '⚠️ ' . say('The task could not be saved (the tasks file could not be read). Open Tasks on the site.');
    $def = (string)(tasks_read()['settings']['currency'] ?? 'INR');
    return '➕ <b>' . say('Added: {name}', ['name' => nt_h($p['name'])]) . '</b>' . "\n📅 " . nt_h(nt_when($p['due'], $p['time'])) .
        ($p['price'] !== null ? "\n💰 " . nt_h(nt_money($p['price'], $p['cur'] !== '' ? $p['cur'] : $def)) : '') . "\n🔁 " . nt_h(tasks_repeat_label($p['repeat'])) .
        "\n\n" . say('Wrong? Edit it in Tasks on the site.');
}
function nt_bot_status(): string {
    $s = hub_settings(); $m = '🩺 <b>' . say('{name} Status', ['name' => nt_h($s['siteName'])]) . '</b>' . "\n";
    $last = (int)$s['backupLast']; $n = (int)floor((time() - $last) / 86400); $v = ['n' => $n, 'date' => nt_h(say_date('plain', $last))];
    $m .= "\n💾 " . (!$last ? say('Last full backup: never') : ($n < 1 ? say('Last full backup: today') : say('Last full backup: {date} ({n} day ago)|Last full backup: {date} ({n} days ago)', $v)));
    if (is_file(HUB_WEB . '/tasks/lib.php')) { require_once HUB_WEB . '/tasks/lib.php'; [$late, $today] = nt_due_lists(); $m .= "\n📋 " . say('Overdue: {late}, due today: {today}', ['late' => count($late), 'today' => count($today)]); }
    $m .= "\n🧩 " . say('Version {v}', ['v' => HUB]);
    return $m;
}
/** Where Telegram calls the site for instant replies. Up to 1.49 it was web/core-data/telegram.php. */
const NT_HOOK_PATH = 'web/hub/core/telegram.php';
/** Instant replies: tells Telegram to call NT_HOOK_PATH (with a secret it sends back on every call). */
function nt_hook_set(array &$d, bool $on): array {
    if (!$on) { $r = nt_tg($d['token'], 'deleteWebhook', ['drop_pending_updates' => false]); if (!empty($r['ok'])) $d['hook'] = false; return $r; }
    $url = ($d['url'] !== '' ? $d['url'] : nt_site_url());
    if (!preg_match('~^https://~', $url)) return ['ok' => false, 'description' => 'Instant replies need the site on https:// (turn on SSL first).'];
    if (!preg_match('/^[A-Za-z0-9_-]{32,64}$/', (string)$d['hookKey'])) $d['hookKey'] = bin2hex(random_bytes(20));
    $r = nt_tg($d['token'], 'setWebhook', ['url' => $url . NT_HOOK_PATH, 'secret_token' => $d['hookKey'], 'allowed_updates' => ['message', 'callback_query'], 'max_connections' => 5]);
    if (!empty($r['ok'])) { $d['hook'] = true; $d['hookPath'] = NT_HOOK_PATH; }
    return $r;
}
/** Instant replies set up before the engine moved (1.50): tells Telegram the new address once, the next time reminders run
 *  while the site is open. Nothing is asked of Telegram unless instant replies are on. Returns true when it moved them. */
function nt_hook_follow(): bool {
    $d = nt_load();
    if (!$d['hook'] || $d['token'] === '' || $d['hookPath'] === NT_HOOK_PATH) return false;
    $r = nt_hook_set($d, true);
    if (empty($r['ok'])) return false;
    nt_save_keys($d, ['hook', 'hookKey', 'hookPath']);
    return true;
}
/** What Telegram says about the webhook: waiting messages and the last problem it had reaching the site. */
function nt_hook_info(array $d): array {
    $r = nt_tg((string)$d['token'], 'getWebhookInfo');
    $i = $r['result'] ?? [];
    return ['pending' => (int)($i['pending_update_count'] ?? 0), 'error' => (string)($i['last_error_message'] ?? ''), 'errorAt' => (int)($i['last_error_date'] ?? 0)];
}

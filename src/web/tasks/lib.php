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
 * Tasks: shared by tasks/api.php and the site backup (core/backup.php).
 *
 * Data (site-data/tasks/tasks.php, a guarded file that answers 404 in a browser):
 *   { rev, tasks: [task], log: [entry], settings: { currency, soon, start, range, cal, sort, stats, week, dates } }
 *   entry = one completion, newest last (at most 500): { id, task, name, d "YYYY-MM-DD" (the date it covered), p price|null, cur, cat, mode,
 *            k paid|skip, t unix time }. Done one-time tasks beyond the newest 500 are removed too.
 *   task = { id, name, due "YYYY-MM-DD", time "HH:MM"|"", day 1-31 (day of the month a monthly/yearly task keeps),
 *            repeat { n 1-99, unit none|day|week|month|year }, price number|null, cur "USD"|"" (empty = the page's currency),
 *            mode online|offline|"" (how it is done or paid), cat, pay, auto bool,
 *            remind -1 (page default) | 0-365 days, url, notes, status active|paused|done,
 *            created, updated, doneAt (unix time), history [{ d "YYYY-MM-DD", p price|null, k paid|skip, t unix time }] }
 * Everything is checked here, whatever the browser sends.
 */
require_once __DIR__ . '/../hub/core/lib/boot.php';

const TASKS_MAX         = 2000;
const TASKS_KEEP        = 40;    // earlier versions kept
const TASKS_EVERY       = 600;   // seconds between automatic earlier versions
const TASKS_HISTORY_MAX = 60;    // payments remembered per task
const TASKS_LOG_MAX     = 500;   // completed entries kept (Completed view)

function tasks_file(): string { return hub_dir('tasks') . '/tasks.json'; }   // stored as tasks.php (guarded)

function tasks_str($v, int $max): string {
    if (!is_string($v) && !is_numeric($v)) return '';
    $v = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', (string)$v) ?? '');
    return mb_substr($v, 0, $max);
}
function tasks_date($v): string {
    if (!is_string($v) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m)) return '';
    return checkdate((int)$m[2], (int)$m[3], (int)$m[1]) && (int)$m[1] >= 1970 && (int)$m[1] <= 2200 ? $v : '';
}
function tasks_price($v): ?float {
    if ($v === null || $v === '' || !is_numeric($v)) return null;
    $f = round((float)$v, 2);
    return ($f < 0 || $f > 1e12) ? null : $f;
}
function tasks_clean_one($t): ?array {
    if (!is_array($t)) return null;
    $name = tasks_str($t['name'] ?? '', 120);
    $due = tasks_date($t['due'] ?? '');
    if ($name === '' || $due === '') return null;
    $id = is_string($t['id'] ?? null) && preg_match('/^[a-z0-9]{6,16}$/', $t['id']) ? $t['id'] : bin2hex(random_bytes(5));
    $r = is_array($t['repeat'] ?? null) ? $t['repeat'] : [];
    $unit = in_array($r['unit'] ?? '', ['none', 'day', 'week', 'month', 'year'], true) ? $r['unit'] : 'none';
    $n = max(1, min(99, (int)($r['n'] ?? 1)));
    $url = tasks_str($t['url'] ?? '', 500);
    if ($url !== '' && !preg_match('~^https?://[^\s<>"]+$~i', $url)) $url = '';
    $hist = [];
    foreach (is_array($t['history'] ?? null) ? $t['history'] : [] as $h) {
        if (!is_array($h) || ($d = tasks_date($h['d'] ?? '')) === '') continue;
        $hist[] = ['d' => $d, 'p' => tasks_price($h['p'] ?? null), 'k' => ($h['k'] ?? '') === 'skip' ? 'skip' : 'paid', 't' => max(0, (int)($h['t'] ?? 0))];
    }
    $now = time();
    return [
        'id' => $id, 'name' => $name, 'due' => $due,
        'time' => is_string($t['time'] ?? null) && preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $t['time']) ? $t['time'] : '',
        'day' => max(1, min(31, (int)($t['day'] ?? 0) ?: (int)substr($due, 8, 2))),
        'repeat' => tasks_clean_repeat($r, $n, $unit),
        'price' => tasks_price($t['price'] ?? null),
        'cur' => is_string($t['cur'] ?? null) && preg_match('/^[A-Z]{3}$/', $t['cur']) ? $t['cur'] : '',
        'mode' => in_array($t['mode'] ?? '', ['online', 'offline'], true) ? $t['mode'] : '',
        'cat' => tasks_str($t['cat'] ?? '', 40), 'pay' => tasks_str($t['pay'] ?? '', 60),
        'auto' => !empty($t['auto']),
        'remind' => max(-1, min(365, (int)($t['remind'] ?? -1))),
        'url' => $url, 'notes' => tasks_str($t['notes'] ?? '', 4000),
        'src' => is_string($t['src'] ?? null) && preg_match('/^[a-z]+:[a-z]+:[a-z0-9.-]{1,100}$/', $t['src']) ? $t['src'] : '',   // made by the site (the domain watch of 1.78.1 and before): watch:dom:example.com
        'status' => in_array($t['status'] ?? '', ['active', 'paused', 'done'], true) ? $t['status'] : 'active',
        'created' => max(0, min($now + 86400, (int)($t['created'] ?? $now))) ?: $now,
        'updated' => max(0, min($now + 86400, (int)($t['updated'] ?? $now))) ?: $now,
        'doneAt' => max(0, (int)($t['doneAt'] ?? 0)),
        'history' => array_slice($hist, -TASKS_HISTORY_MAX),
    ];
}
/** (1.84.14) A page title as it may be stored: plain text on one line, 60 characters at most. */
function tasks_clean_title($t): string {
    if (!is_string($t)) return '';
    $t = trim((string)preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $t));
    return mb_substr(preg_match('//u', $t) ? $t : '', 0, 60);
}
function tasks_clean_settings($s): array {
    $s = is_array($s) ? $s : [];
    $cur = strtoupper((string)($s['currency'] ?? 'INR'));
    $pick = function ($k, array $ok, string $def) use ($s) { $v = (string)($s[$k] ?? $def); return in_array($v, $ok, true) ? $v : $def; };
    return ['currency' => preg_match('/^[A-Z]{3}$/', $cur) ? $cur : ($cur === '' ? '' : 'INR'),
            'soon' => max(0, min(90, (int)($s['soon'] ?? 7))),
            // how the page opens ('' = remember what this browser used last)
            'start' => $pick('start', ['', 'list', 'an', 'done'], ''),
            'range' => $pick('range', ['', 'all', 'week', 'month', 'year'], ''),
            'cal'   => $pick('cal', ['', 'on', 'off'], ''),
            'sort'  => $pick('sort', ['', 'due', 'due-', 'price-', 'price', 'name', 'cat'], ''),
            'stats' => array_key_exists('stats', $s) ? (bool)$s['stats'] : true,   // the summary cards above the list
            'week'  => $pick('week', ['sun', 'mon'], 'sun'),                      // the first day of the week (calendar, "This Week")
            'dates' => $pick('dates', ['in', 'us'], 'in'),                        // 16 Oct 2026 or Oct 16, 2026
            'title' => tasks_clean_title($s['title'] ?? '')];                    // (1.84.14) Page Title: the browser tab's name, empty = Tasks
}
function tasks_clean_entry($e): ?array {
    if (!is_array($e) || ($d = tasks_date($e['d'] ?? '')) === '') return null;
    $name = tasks_str($e['name'] ?? '', 120);
    if ($name === '') return null;
    return ['id' => is_string($e['id'] ?? null) && preg_match('/^[a-z0-9]{6,16}$/', $e['id']) ? $e['id'] : bin2hex(random_bytes(5)),
            'task' => is_string($e['task'] ?? null) && preg_match('/^[a-z0-9]{6,16}$/', $e['task']) ? $e['task'] : '',
            'name' => $name, 'd' => $d, 'p' => tasks_price($e['p'] ?? null),
            'cur' => is_string($e['cur'] ?? null) && preg_match('/^[A-Z]{3}$/', $e['cur']) ? $e['cur'] : '',
            'cat' => tasks_str($e['cat'] ?? '', 40), 'mode' => in_array($e['mode'] ?? '', ['online', 'offline'], true) ? $e['mode'] : '',
            'k' => ($e['k'] ?? '') === 'skip' ? 'skip' : 'paid', 't' => max(0, (int)($e['t'] ?? 0))];
}
/** The whole file, checked: unknown fields dropped, broken tasks skipped, ids unique, the completed list capped at 500. */
function tasks_clean(array $in): array {
    $out = []; $seen = [];
    foreach (is_array($in['tasks'] ?? null) ? $in['tasks'] : [] as $t) {
        if (count($out) >= TASKS_MAX) break;
        if (!($c = tasks_clean_one($t))) continue;
        if (isset($seen[$c['id']])) $c['id'] = bin2hex(random_bytes(5));
        $seen[$c['id']] = true;
        $out[] = $c;
    }
    // the completed list: from the file, or (older files) built once from each task's history
    $log = [];
    if (is_array($in['log'] ?? null)) {
        foreach ($in['log'] as $e) if ($c = tasks_clean_entry($e)) $log[] = $c;
    } else {
        foreach ($out as $t) foreach ($t['history'] as $h) {
            $log[] = ['id' => bin2hex(random_bytes(5)), 'task' => $t['id'], 'name' => $t['name'], 'd' => $h['d'], 'p' => $h['p'], 'cur' => $t['cur'],
                      'cat' => $t['cat'], 'mode' => $t['mode'], 'k' => $h['k'], 't' => $h['t'] ?: (int)strtotime($h['d'] . ' 12:00')];
        }
    }
    usort($log, function ($a, $b) { return $a['t'] <=> $b['t']; });
    $log = array_slice($log, -TASKS_LOG_MAX);
    // done one-time tasks: only the newest 500 are kept
    $done = array_keys(array_filter($out, function ($t) { return $t['status'] === 'done'; }));
    if (count($done) > TASKS_LOG_MAX) {
        usort($done, function ($a, $b) use ($out) { return $out[$b]['doneAt'] <=> $out[$a]['doneAt']; });
        foreach (array_slice($done, TASKS_LOG_MAX) as $i) unset($out[$i]);
        $out = array_values($out);
    }
    return ['rev' => max(0, (int)($in['rev'] ?? 0)), 'tasks' => $out, 'log' => $log, 'settings' => tasks_clean_settings($in['settings'] ?? [])];
}
/**
 * (1.72.0) More ways to repeat, on top of { n, unit }:
 *   week:  wd   the weekdays it falls on (0 Sunday .. 6 Saturday), e.g. [1, 3, 5] = Monday, Wednesday and Friday; none = the due date's weekday
 *   month: on   'day' (the same date, the default) | 'last' (the last day of the month) | 'nth' (the nth weekday: nth 1..4 or -1 = the last, dow 0..6)
 * Anything else is dropped, so an old or odd value is simply the plain repeat.
 */
function tasks_clean_repeat(array $r, int $n, string $unit): array {
    $out = ['n' => $n, 'unit' => $unit];
    if ($unit === 'week' && is_array($r['wd'] ?? null)) {
        $wd = array_values(array_unique(array_filter(array_map('intval', array_filter($r['wd'], 'is_numeric')), function ($d) { return $d >= 0 && $d <= 6; })));
        sort($wd);
        if ($wd) $out['wd'] = $wd;
    }
    if ($unit === 'month') {
        $on = $r['on'] ?? 'day';
        if ($on === 'last') $out['on'] = 'last';
        elseif ($on === 'nth' && in_array((int)($r['nth'] ?? 0), [-1, 1, 2, 3, 4], true) && is_numeric($r['dow'] ?? null) && (int)$r['dow'] >= 0 && (int)$r['dow'] <= 6) {
            $out['on'] = 'nth'; $out['nth'] = (int)$r['nth']; $out['dow'] = (int)$r['dow'];
        }
    }
    return $out;
}
/** The day of the month of the nth weekday (dow 0-6; nth 1-4, or -1 for the last) in month $m (1-12) of $y. */
function tasks_nth_weekday(int $y, int $m, int $nth, int $dow): int {
    $dim = (int)date('t', mktime(12, 0, 0, $m, 1, $y));
    if ($nth < 0) { $last = (int)date('w', mktime(12, 0, 0, $m, $dim, $y)); return $dim - (($last - $dow + 7) % 7); }
    $first = (int)date('w', mktime(12, 0, 0, $m, 1, $y));
    return min($dim, 1 + (($dow - $first + 7) % 7) + 7 * ($nth - 1));
}
/** The date after $due for a repeating task; monthly and yearly tasks keep their day of the month (31st -> 30th -> 31st). */
function tasks_next_date(array $t): string {
    $u = $t['repeat']['unit'] ?? 'none'; $n = max(1, (int)($t['repeat']['n'] ?? 1));
    $ts = strtotime($t['due'] . ' 12:00');
    if ($u === 'day') return date('Y-m-d', strtotime("+$n day", $ts));
    if ($u === 'week' && !empty($t['repeat']['wd'])) {   // the next chosen weekday: later this week, else in the week n weeks on
        $wd = $t['repeat']['wd']; $cur = (int)date('w', $ts); $mon = strtotime('-' . (($cur + 6) % 7) . ' day', $ts);
        for ($i = 1; $i <= 7 * $n + 7; $i++) {
            $d = strtotime("+$i day", $ts); $dMon = strtotime('-' . (((int)date('w', $d) + 6) % 7) . ' day', $d);
            $weeks = (int)round(($dMon - $mon) / 604800);
            if (in_array((int)date('w', $d), $wd, true) && $weeks % $n === 0) return date('Y-m-d', $d);
        }
    }
    if ($u === 'week') return date('Y-m-d', strtotime('+' . 7 * $n . ' day', $ts));
    if ($u === 'month' && in_array($t['repeat']['on'] ?? 'day', ['last', 'nth'], true)) {
        $y = (int)date('Y', $ts); $m = (int)date('n', $ts) - 1 + $n; $y += intdiv($m, 12); $m = $m % 12 + 1;
        $day = ($t['repeat']['on'] === 'last') ? (int)date('t', mktime(12, 0, 0, $m, 1, $y)) : tasks_nth_weekday($y, $m, (int)$t['repeat']['nth'], (int)$t['repeat']['dow']);
        return sprintf('%04d-%02d-%02d', $y, $m, $day);
    }
    if ($u === 'month' || $u === 'year') {
        $y = (int)date('Y', $ts); $m = (int)date('n', $ts) - 1;
        if ($u === 'month') $m += $n; else $y += $n;
        $y += intdiv($m, 12); $m %= 12;
        $day = min((int)($t['day'] ?? 0) ?: (int)date('j', $ts), (int)date('t', mktime(12, 0, 0, $m + 1, 1, $y)));
        return sprintf('%04d-%02d-%02d', $y, $m + 1, $day);
    }
    return $t['due'];
}
/* ---------- the calendar link (1.61.0) ----------
 * An optional secret link that Google, Apple or Outlook Calendar can subscribe to (web/tasks/calendar.php?k=...). Off until you turn it on.
 * site-data/tasks/calendar.php (guarded): { on, key }. Anyone with the link sees the task names, so a new link can be made any time;
 * the old one stops at once. A wrong, missing or switched-off key all get the same plain 404. */
function tasks_cal_file(): string { return hub_dir('tasks') . '/calendar.json'; }
function tasks_cal_state(): array {
    $j = hub_jread(tasks_cal_file()) ?? [];
    $key = is_string($j['key'] ?? null) && preg_match('/^[a-f0-9]{32}$/', $j['key']) ? $j['key'] : '';
    return ['on' => !empty($j['on']) && $key !== '', 'key' => $key];
}
/** Turns the link on or off (a key is made the first time), or makes a new key. Returns the state after, or null when it could not be saved. */
function tasks_cal_set(?bool $on, bool $renew = false): ?array {
    $cur = tasks_cal_state();
    $key = $cur['key'] === '' || $renew ? bin2hex(random_bytes(16)) : $cur['key'];
    $on = $on ?? $cur['on'];
    if (!hub_jput(tasks_cal_file(), json_encode(['on' => $on, 'key' => $key]))) return null;
    return ['on' => $on, 'key' => $key];
}
function tasks_cal_ok(string $k): bool {
    $s = tasks_cal_state();
    return $s['on'] && !hub_feature_off('tasks') && preg_match('/^[a-f0-9]{32}$/', $k) === 1 && hash_equals($s['key'], $k);
}
function tasks_ics_text(string $v): string { return str_replace(["\\", ';', ',', "\r\n", "\n", "\r"], ["\\\\", '\\;', '\\,', '\\n', '\\n', '\\n'], $v); }
/** One content line, folded at 75 bytes (never inside a multi-byte character), ended with CRLF. */
function tasks_ics_line(string $l): string {
    $out = ''; $cur = ''; $first = true;
    foreach (preg_split('//u', $l, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $ch) {
        if (strlen($cur) + strlen($ch) > ($first ? 75 : 74)) { $out .= $cur . "\r\n "; $cur = ''; $first = false; }
        $cur .= $ch;
    }
    return $out . $cur . "\r\n";
}
/** The rules of a time zone for the years around now: calendar apps need them to put a time at the right hour. */
function tasks_ics_vtimezone(string $tz): array {
    $z = new DateTimeZone($tz); $y = (int)gmdate('Y');
    $all = $z->getTransitions((int)gmmktime(0, 0, 0, 1, 1, $y - 1), (int)gmmktime(0, 0, 0, 1, 1, $y + 5)) ?: [];
    $o = ['BEGIN:VTIMEZONE', 'TZID:' . $tz]; $was = $all[0]['offset'] ?? 0;
    $off = function (int $s): string { return ($s < 0 ? '-' : '+') . gmdate('Hi', abs($s)); };
    foreach ($all as $i => $t) {
        $k = $t['isdst'] ? 'DAYLIGHT' : 'STANDARD';
        array_push($o, 'BEGIN:' . $k, 'DTSTART:' . ($i ? gmdate('Ymd\THis', $t['ts'] + $was) : '19700101T000000'), 'TZOFFSETFROM:' . $off($was), 'TZOFFSETTO:' . $off($t['offset']), 'END:' . $k);
        $was = $t['offset'];
    }
    $o[] = 'END:VTIMEZONE';
    return $o;
}
/** The tasks as an iCalendar file: each active task is an all-day event (or a 30-minute one when it has a time), repeating like the task
 *  does. The feed never holds the notes; $own is the file you download yourself: with the notes, and a reminder on every task. */
function tasks_ics(array $data, string $host, string $title = 'Tasks', string $tz = 'UTC', bool $own = false): string {
    $o = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Homebase Hub//Tasks//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' . tasks_ics_text($title),
          'X-WR-TIMEZONE:' . $tz, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H', ...tasks_ics_vtimezone($tz)];
    $rr = ['day' => 'DAILY', 'week' => 'WEEKLY', 'month' => 'MONTHLY', 'year' => 'YEARLY'];
    foreach ($data['tasks'] as $t) {
        if (($t['status'] ?? 'active') !== 'active') continue;
        $d = str_replace('-', '', $t['due']);
        $o[] = 'BEGIN:VEVENT'; $o[] = 'UID:' . $t['id'] . '@' . preg_replace('/[^a-z0-9.-]/i', '', $host);
        $o[] = 'DTSTAMP:' . gmdate('Ymd\THis\Z', (int)($t['updated'] ?? time()));
        if ($t['time'] !== '') {
            $start = $d . 'T' . str_replace(':', '', $t['time']) . '00';
            $o[] = 'DTSTART;TZID=' . $tz . ':' . $start; $o[] = 'DTEND;TZID=' . $tz . ':' . gmdate('Ymd\THis', strtotime($t['due'] . ' ' . $t['time'] . ' UTC') + 1800);
        } else {
            $o[] = 'DTSTART;VALUE=DATE:' . $d; $o[] = 'DTEND;VALUE=DATE:' . gmdate('Ymd', strtotime($t['due'] . ' UTC') + 86400);
        }
        if (isset($rr[$t['repeat']['unit']])) $o[] = 'RRULE:FREQ=' . $rr[$t['repeat']['unit']] . ';INTERVAL=' . max(1, (int)$t['repeat']['n']) . tasks_ics_by($t['repeat'], (int)substr($t['due'], 5, 2), (int)($t['day'] ?? 0));
        $o[] = 'SUMMARY:' . tasks_ics_text($t['name']); $o[] = 'TRANSP:TRANSPARENT';
        $desc = array_filter([$t['cat'] !== '' ? 'Category: ' . $t['cat'] : '', $t['price'] !== null ? 'Price: ' . rtrim(rtrim(number_format((float)$t['price'], 2, '.', ''), '0'), '.') . ($t['cur'] !== '' ? ' ' . $t['cur'] : '') : '', $own ? $t['notes'] : '']);
        if ($desc) $o[] = 'DESCRIPTION:' . tasks_ics_text(implode("\n", $desc));
        if ($t['url'] !== '') $o[] = 'URL:' . $t['url'];
        $remind = $own && $t['remind'] < 0 ? (int)($data['settings']['soon'] ?? 7) : (int)$t['remind'];
        if ($remind >= 0) { $o[] = 'BEGIN:VALARM'; $o[] = 'ACTION:DISPLAY'; $o[] = 'DESCRIPTION:' . tasks_ics_text($t['name']); $o[] = $remind === 0 ? 'TRIGGER:PT0S' : 'TRIGGER:-P' . $remind . 'D'; $o[] = 'END:VALARM'; }
        $o[] = 'END:VEVENT';
    }
    $o[] = 'END:VCALENDAR';
    return implode('', array_map('tasks_ics_line', $o));
}

/** (1.72.0) the extra part of a calendar repeat rule: the weekdays (BYDAY=MO,WE), the last day (BYMONTHDAY=-1),
 *  the nth weekday (BYDAY=2TU), or the 29th to the 31st, which a shorter month has on its last day (without it a calendar skips that month) */
function tasks_ics_by(array $r, int $month = 0, int $day = 0): string {
    $code = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
    if (($r['unit'] ?? '') === 'week' && !empty($r['wd'])) return ';WKST=MO;BYDAY=' . implode(',', array_map(function ($d) use ($code) { return $code[$d]; }, $r['wd']));
    if (($r['unit'] ?? '') === 'month' && ($r['on'] ?? '') === 'last') return ';BYMONTHDAY=-1';
    if (($r['unit'] ?? '') === 'month' && ($r['on'] ?? '') === 'nth') return ';BYDAY=' . (int)$r['nth'] . $code[(int)$r['dow']];
    if ($day > 28 && (($r['unit'] ?? '') === 'month' || ($r['unit'] === 'year' && $month === 2))) return ($r['unit'] === 'year' ? ';BYMONTH=2' : '') . ';BYMONTHDAY=' . implode(',', range(28, $day)) . ';BYSETPOS=-1';
    return '';
}
/* ---------- (1.72.0) other calendars in Tasks ----------
 * Connect a Calendar takes the address of a calendar (Google's secret iCal address, Apple's public link, an Outlook ICS link, a school's
 * calendar, a country's holidays). The server fetches it then and every hour (the schedule, or a Tasks page that finds it old), reads its
 * events, works out the repeating ones, and keeps those from the start of last month to a year ahead in site-data/tasks/subs.json. Tasks
 * shows them (read-only), and Home's Today widget lists today's. Nothing is fetched until you add an address; it is never shown in full.
 * subs.json: { list: [{ id, name, url, color, at (last try), good (last time it worked), error,
 *   events: [{ d, t, s, e (end time), l (place), m ("2/3": the second day of three) }] }] } */
const TASKS_SUBS_MAX = 12;          // calendars
const TASKS_SUB_EVENTS = 2000;      // events kept per calendar
const TASKS_SUB_EVERY = 3600;       // seconds between fetches
function tasks_subs_file(): string { return hub_dir('tasks') . '/subs.json'; }
function tasks_subs_load(): array {
    $j = hub_jread(tasks_subs_file()) ?? [];
    $out = [];
    foreach (is_array($j['list'] ?? null) ? $j['list'] : [] as $c) {
        if (!is_array($c) || !is_string($c['id'] ?? null) || !preg_match('/^[a-f0-9]{8}$/', $c['id']) || !is_string($c['url'] ?? null)) continue;
        $out[] = ['id' => $c['id'], 'name' => tasks_str($c['name'] ?? '', 40) ?: 'Calendar', 'url' => $c['url'], 'color' => preg_match('/^#[0-9a-f]{6}$/i', (string)($c['color'] ?? '')) ? $c['color'] : '#4cc9f0',
                  'at' => max(0, (int)($c['at'] ?? 0)), 'good' => max(0, (int)($c['good'] ?? (($c['error'] ?? '') === '' ? $c['at'] ?? 0 : 0))), 'error' => tasks_str($c['error'] ?? '', 200), 'events' => is_array($c['events'] ?? null) ? array_slice($c['events'], 0, TASKS_SUB_EVENTS) : []];
    }
    return $out;
}
function tasks_subs_save(array $list): bool { return hub_jput(tasks_subs_file(), json_encode(['list' => array_values($list)], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE)); }
/** Changes the saved calendars one at a time: $fn gets the list as it is now, so a fetch that ends late never brings back or loses one. */
function tasks_subs_modify(callable $fn): bool {
    return (bool)hub_with_lock_or(hub_dir('tasks') . '/subs.lock', function () use ($fn) { $list = tasks_subs_load(); $fn($list); return tasks_subs_save($list); }, false);
}
/** What the calendars cover: from the start of last month to a year ahead. */
function tasks_subs_window(string $tz): array {
    try { $now = new DateTimeImmutable('now', new DateTimeZone($tz)); } catch (Exception $e) { $now = new DateTimeImmutable('now'); }
    return [$now->modify('first day of last month')->format('Y-m-d'), $now->modify('+370 days')->format('Y-m-d')];
}
/** A calendar address as you would type it: webcal:// becomes https://; only http(s) addresses. '' when it is not one. */
function tasks_sub_url(string $u): string {
    $u = trim($u);
    if (preg_match('~^webcals?://~i', $u)) $u = 'https://' . preg_replace('~^webcals?://~i', '', $u);
    if (preg_match('~^https://outlook\.(?:live|office|office365)\.com/.*/calendar\.html$~i', $u)) $u = substr($u, 0, -4) . 'ics';   // Outlook gives two links side by side: the page and the calendar
    return preg_match('~^https?://[^\s<>"]+$~i', $u) && strlen($u) <= 2000 ? $u : '';
}
/** The address with its middle hidden: https://calendar.google.com/…/basic.ics */
function tasks_sub_show(string $u): string {
    $p = parse_url($u); if (!$p || empty($p['host'])) return '';
    $path = (string)($p['path'] ?? ''); $last = basename($path);
    return ($p['scheme'] ?? 'https') . '://' . $p['host'] . ($path !== '' && $path !== '/' ? '/…' . ($last !== '' && strlen($last) <= 30 && !preg_match('/[a-f0-9]{16,}/i', $last) ? '/' . $last : '') : '');
}
/** A time zone as calendars name it: Europe/Berlin, or the Windows name Outlook writes ("W. Europe Standard Time"). null when unknown. */
function tasks_ics_zone(string $id): ?DateTimeZone {
    static $win = ['UTC' => 'UTC', 'GMT Standard Time' => 'Europe/London', 'W. Europe Standard Time' => 'Europe/Berlin', 'Romance Standard Time' => 'Europe/Paris', 'Central Europe Standard Time' => 'Europe/Budapest',
        'Central European Standard Time' => 'Europe/Warsaw', 'E. Europe Standard Time' => 'Europe/Chisinau', 'GTB Standard Time' => 'Europe/Bucharest', 'FLE Standard Time' => 'Europe/Kiev', 'Russian Standard Time' => 'Europe/Moscow',
        'Turkey Standard Time' => 'Europe/Istanbul', 'Israel Standard Time' => 'Asia/Jerusalem', 'Egypt Standard Time' => 'Africa/Cairo', 'South Africa Standard Time' => 'Africa/Johannesburg', 'W. Central Africa Standard Time' => 'Africa/Lagos',
        'E. Africa Standard Time' => 'Africa/Nairobi', 'Morocco Standard Time' => 'Africa/Casablanca', 'Arab Standard Time' => 'Asia/Riyadh', 'Arabian Standard Time' => 'Asia/Dubai', 'Iran Standard Time' => 'Asia/Tehran',
        'Pakistan Standard Time' => 'Asia/Karachi', 'India Standard Time' => 'Asia/Kolkata', 'Sri Lanka Standard Time' => 'Asia/Colombo', 'Nepal Standard Time' => 'Asia/Kathmandu', 'Bangladesh Standard Time' => 'Asia/Dhaka',
        'SE Asia Standard Time' => 'Asia/Bangkok', 'China Standard Time' => 'Asia/Shanghai', 'Singapore Standard Time' => 'Asia/Singapore', 'Taipei Standard Time' => 'Asia/Taipei', 'Tokyo Standard Time' => 'Asia/Tokyo', 'Korea Standard Time' => 'Asia/Seoul',
        'W. Australia Standard Time' => 'Australia/Perth', 'Cen. Australia Standard Time' => 'Australia/Adelaide', 'AUS Eastern Standard Time' => 'Australia/Sydney', 'E. Australia Standard Time' => 'Australia/Brisbane', 'New Zealand Standard Time' => 'Pacific/Auckland',
        'Newfoundland Standard Time' => 'America/St_Johns', 'Atlantic Standard Time' => 'America/Halifax', 'Eastern Standard Time' => 'America/New_York', 'Central Standard Time' => 'America/Chicago', 'Mountain Standard Time' => 'America/Denver',
        'US Mountain Standard Time' => 'America/Phoenix', 'Pacific Standard Time' => 'America/Los_Angeles', 'Alaskan Standard Time' => 'America/Anchorage', 'Hawaiian Standard Time' => 'Pacific/Honolulu', 'Central Standard Time (Mexico)' => 'America/Mexico_City',
        'SA Pacific Standard Time' => 'America/Bogota', 'Venezuela Standard Time' => 'America/Caracas', 'Pacific SA Standard Time' => 'America/Santiago', 'Argentina Standard Time' => 'America/Argentina/Buenos_Aires', 'E. South America Standard Time' => 'America/Sao_Paulo'];
    try { return new DateTimeZone($win[$id] ?? $id); } catch (Exception $e) { return null; }
}
/** One iCalendar date or date-time in this site's time zone: [Y-m-d, H:i or ''] (all-day events have no time). null when unreadable. */
function tasks_ics_when(string $v, array $params, DateTimeZone $site): ?array {
    if (preg_match('/^(\d{4})(\d{2})(\d{2})$/', $v, $m) || strtoupper($params['VALUE'] ?? '') === 'DATE' && preg_match('/^(\d{4})(\d{2})(\d{2})/', $v, $m)) return [$m[1] . '-' . $m[2] . '-' . $m[3], ''];
    if (!preg_match('/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/', $v, $m)) return null;
    $tz = $site;
    if ($m[7] === 'Z') $tz = new DateTimeZone('UTC');
    elseif (!empty($params['TZID'])) $tz = tasks_ics_zone(trim($params['TZID'], '"')) ?? $site;
    try { $dt = new DateTimeImmutable("$m[1]-$m[2]-$m[3] $m[4]:$m[5]:$m[6]", $tz); } catch (Exception $e) { return null; }
    $dt = $dt->setTimezone($site);
    return [$dt->format('Y-m-d'), $dt->format('H:i')];
}
/** The value of an iCalendar text property, unescaped. */
function tasks_ics_unescape(string $v): string { return str_replace(['\\n', '\\N', '\\,', '\;', '\\\\'], ["\n", "\n", ',', ';', '\\'], $v); }
/**
 * Reads an iCalendar file into events [{ d, t, s }, with e (end time) and l (place) when it has them] between $from and $to (Y-m-d). An
 * event of several days is there on each of them, with m ("2/3"). Repeating events are worked out (DAILY, WEEKLY with BYDAY,
 * MONTHLY with BYMONTHDAY or BYDAY like 2TU / -1FR, YEARLY; INTERVAL, COUNT, UNTIL, EXDATE; a moved single date replaces its usual one).
 * Cancelled events are left out. At most $max events, earliest first.
 */
function tasks_ics_parse(string $ics, string $tz, string $from, string $to, int $max = TASKS_SUB_EVENTS): array {
    try { $site = new DateTimeZone($tz); } catch (Exception $e) { $site = new DateTimeZone('UTC'); }
    $lines = preg_split("/\r\n|\n|\r/", preg_replace("/\r?\n[ \t]/", '', $ics) ?? '') ?: [];
    $evs = []; $cur = null; $depth = 0;
    foreach ($lines as $line) {
        if ($line === '') continue;
        if (strcasecmp($line, 'BEGIN:VEVENT') === 0) { $cur = ['ex' => []]; $depth = 0; continue; }
        if ($cur === null) continue;
        if (stripos($line, 'BEGIN:') === 0) { $depth++; continue; }   // an alarm inside the event
        if (stripos($line, 'END:') === 0) { if ($depth > 0) { $depth--; continue; } if (strcasecmp($line, 'END:VEVENT') === 0) { $evs[] = $cur; $cur = null; } continue; }
        if ($depth > 0) continue;
        $c = strpos($line, ':'); if ($c === false) continue;
        $head = explode(';', substr($line, 0, $c)); $val = substr($line, $c + 1); $name = strtoupper(array_shift($head)); $params = [];
        foreach ($head as $p) { $e = strpos($p, '='); if ($e !== false) $params[strtoupper(substr($p, 0, $e))] = substr($p, $e + 1); }
        if ($name === 'DTSTART') $cur['start'] = tasks_ics_when($val, $params, $site);
        elseif ($name === 'DTEND') $cur['end'] = tasks_ics_when($val, $params, $site);
        elseif ($name === 'DURATION') $cur['dur'] = $val;
        elseif ($name === 'LOCATION') $cur['l'] = mb_substr(trim((string)preg_replace('/\s+/u', ' ', tasks_ics_unescape($val))), 0, 160);
        elseif ($name === 'SUMMARY') $cur['s'] = mb_substr(trim(tasks_ics_unescape($val)), 0, 200);
        elseif ($name === 'RRULE') $cur['rule'] = $val;
        elseif ($name === 'UID') $cur['uid'] = $val;
        elseif ($name === 'STATUS') $cur['status'] = strtoupper($val);
        elseif ($name === 'RECURRENCE-ID') $cur['rid'] = tasks_ics_when($val, $params, $site);
        elseif ($name === 'EXDATE') foreach (explode(',', $val) as $x) { $w = tasks_ics_when(trim($x), $params, $site); if ($w) $cur['ex'][] = $w[0]; }
    }
    // a moved or cancelled single date of a repeating event replaces its usual date
    $moved = [];
    foreach ($evs as $e) if (!empty($e['rid']) && !empty($e['uid'])) $moved[$e['uid']][] = $e['rid'][0];
    $out = [];
    $put = function (string $d, array $e, string $s) use (&$out, $from, $to): void {   // one event, on each of its days
        [$n, $end] = $e['len'];
        for ($i = 0; $i < $n; $i++) {
            $x = $i ? gmdate('Y-m-d', (int)strtotime($d . ' 12:00 UTC') + 86400 * $i) : $d;
            if ($x < $from) continue;
            if ($x > $to) break;
            $out[] = ['d' => $x, 't' => $i ? '' : $e['start'][1], 's' => $s] + ($end !== '' && $n === 1 ? ['e' => $end] : []) + (($e['l'] ?? '') !== '' ? ['l' => $e['l']] : []) + ($n > 1 ? ['m' => ($i + 1) . '/' . $n] : []);
        }
    };
    foreach ($evs as $e) {
        if (empty($e['start']) || ($e['status'] ?? '') === 'CANCELLED') continue;
        $s = ($e['s'] ?? '') !== '' ? $e['s'] : 'Busy';
        $e['len'] = tasks_ics_length($e);
        if (!empty($e['rid']) || empty($e['rule'])) { $put($e['start'][0], $e, $s); continue; }
        $early = $e['len'][0] > 1 ? gmdate('Y-m-d', (int)strtotime($from . ' 12:00 UTC') - 86400 * ($e['len'][0] - 1)) : $from;   // began before, still going on
        $skip = array_flip(array_merge($e['ex'], $moved[$e['uid'] ?? ''] ?? []));
        foreach (tasks_rrule_dates($e['start'][0], $e['rule'], $early, $to, $max) as $d) if (!isset($skip[$d])) $put($d, $e, $s);
    }
    usort($out, function ($a, $b) { return [$a['d'], $a['t']] <=> [$b['d'], $b['t']]; });
    return array_slice($out, 0, $max);
}
/** How long an event is: [days it touches (62 at most), its end time when it is over within the day or that night]. */
function tasks_ics_length(array $e): array {
    [$d, $t] = $e['start']; $z = $e['end'] ?? null;
    if (!$z && preg_match('/^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/', $e['dur'] ?? '', $m)) {
        $ts = (int)strtotime($d . ' ' . ($t !== '' ? $t : '00:00') . ' UTC') + (((int)($m[1] ?? 0) * 7 + (int)($m[2] ?? 0)) * 24 + (int)($m[3] ?? 0)) * 3600 + (int)($m[4] ?? 0) * 60;
        $z = [gmdate('Y-m-d', $ts), $t !== '' ? gmdate('H:i', $ts) : ''];
    }
    if (!$z) return [1, ''];
    $n = (int)round(((int)strtotime($z[0] . ' 12:00 UTC') - (int)strtotime($d . ' 12:00 UTC')) / 86400);
    if ($t === '' || $z[1] === '') return [max(1, min(62, $n)), ''];   // whole days: the end date is the day after the last
    if ($n <= 0 || $n === 1 && $z[1] < $t) return [1, $n < 0 || $n === 0 && $z[1] <= $t ? '' : $z[1]];
    return [max(1, min(62, $n + ($z[1] === '00:00' ? 0 : 1))), ''];
}
/** The name a calendar gives itself, '' when it gives none. */
function tasks_ics_name(string $ics): string {
    return preg_match('/^X-WR-CALNAME[^:\r\n]*:(.*(?:\r?\n[ \t].*)*)/mi', $ics, $m) ? mb_substr(trim(tasks_ics_unescape((string)preg_replace('/\r?\n[ \t]/', '', $m[1]))), 0, 40) : '';
}
/** The dates of a repeat rule (RRULE) from $start, between $from and $to. */
function tasks_rrule_dates(string $start, string $rule, string $from, string $to, int $max): array {
    $r = []; foreach (explode(';', strtoupper($rule)) as $kv) { $e = strpos($kv, '='); if ($e !== false) $r[substr($kv, 0, $e)] = substr($kv, $e + 1); }
    $freq = $r['FREQ'] ?? ''; $n = max(1, min(400, (int)($r['INTERVAL'] ?? 1))); $count = isset($r['COUNT']) ? max(1, (int)$r['COUNT']) : PHP_INT_MAX;
    $until = isset($r['UNTIL']) && preg_match('/^(\d{4})(\d{2})(\d{2})/', $r['UNTIL'], $m) ? "$m[1]-$m[2]-$m[3]" : '9999-12-31';
    $code = ['SU' => 0, 'MO' => 1, 'TU' => 2, 'WE' => 3, 'TH' => 4, 'FR' => 5, 'SA' => 6];
    $byday = []; foreach (array_filter(explode(',', $r['BYDAY'] ?? '')) as $b) if (preg_match('/^([+-]?\d)?(SU|MO|TU|WE|TH|FR|SA)$/', $b, $m)) $byday[] = [(int)$m[1], $code[$m[2]]];
    $t = ['due' => $start, 'day' => (int)substr($start, 8, 2), 'repeat' => ['n' => $n, 'unit' => ['DAILY' => 'day', 'WEEKLY' => 'week', 'MONTHLY' => 'month', 'YEARLY' => 'year'][$freq] ?? 'none']];
    if ($t['repeat']['unit'] === 'none') return $start >= $from && $start <= $to ? [$start] : [];
    if ($freq === 'WEEKLY' && $byday) $t['repeat']['wd'] = array_values(array_unique(array_column($byday, 1)));
    if ($freq === 'MONTHLY' && ($r['BYMONTHDAY'] ?? '') === '-1') $t['repeat']['on'] = 'last';
    elseif ($freq === 'MONTHLY' && count($byday) === 1 && $byday[0][0] !== 0) { $t['repeat']['on'] = 'nth'; $t['repeat']['nth'] = max(-1, min(4, $byday[0][0])); $t['repeat']['dow'] = $byday[0][1]; }
    elseif ($freq === 'MONTHLY' && isset($r['BYMONTHDAY']) && (int)$r['BYMONTHDAY'] > 0) $t['day'] = min(31, (int)$r['BYMONTHDAY']);
    $t['repeat'] = tasks_clean_repeat($t['repeat'], $n, $t['repeat']['unit']);
    $out = []; $i = 0; $guard = 0;
    // a weekly rule with weekdays: the start date counts only when it is one of them
    $d = $start;
    if (!empty($t['repeat']['wd']) && !in_array((int)date('w', strtotime($d . ' 12:00')), $t['repeat']['wd'], true)) $d = tasks_next_date($t);
    while ($d <= $to && $d <= $until && $i < $count && $guard++ < 20000) {
        $i++;
        if ($d >= $from) { $out[] = $d; if (count($out) >= $max) break; }
        $t['due'] = $d; $d = tasks_next_date($t);
    }
    return $out;
}
/** Why an address gave no calendar, in words that say what to do. */
function tasks_sub_why(string $url, int $status, bool $read = false): string {
    $google = (bool)preg_match('~^https?://calendar\.google\.com/~i', $url);
    if ($google && stripos($url, '/ical/') === false) return 'That is the link to the calendar\'s page. Copy "Secret address in iCal format" instead.';
    if ($google && $status === 404) return 'Google says this calendar is not public. Copy "Secret address in iCal format" instead.';
    if ($read) return 'That address does not give a calendar (an .ics file).';
    if ($status === 401 || $status === 403) return 'That calendar asks for a login. Use its public or secret link.';
    return $status ? 'Could not fetch the calendar (it answered ' . $status . ').' : 'Could not fetch the calendar.';
}
/** Fetches one calendar now. Returns it, with error set when the fetch or the reading failed (the old events stay). */
function tasks_sub_fetch(array $c, string $tz): array {
    $r = hub_fetch($c['url'], ['max' => 5000000, 'ua' => 'Homebase Hub calendar', 'headers' => ['Accept: text/calendar, */*;q=0.5']]);
    $c['at'] = time(); $status = (int)($r['status'] ?? 0);
    if (isset($r['error']) || $status !== 200) { $c['error'] = tasks_sub_why($c['url'], isset($r['error']) ? 0 : $status); return $c; }
    if (stripos((string)$r['body'], 'BEGIN:VCALENDAR') === false) { $c['error'] = tasks_sub_why($c['url'], $status, true); return $c; }
    [$from, $to] = tasks_subs_window($tz);
    $c['events'] = tasks_ics_parse((string)$r['body'], $tz, $from, $to);
    if ($c['name'] === '') $c['name'] = tasks_ics_name((string)$r['body']) ?: 'Calendar';
    $c['error'] = ''; $c['good'] = $c['at'];
    return $c;
}
/** Fetches the calendars $which chooses, then saves what came for those still there. Returns how many were fetched. */
function tasks_subs_fetch(string $tz, callable $which): int {
    $got = [];
    foreach (tasks_subs_load() as $c) if ($which($c)) $got[$c['id']] = tasks_sub_fetch($c, $tz);
    if ($got) tasks_subs_modify(function (&$list) use ($got) {
        foreach ($list as $i => $c) if (isset($got[$c['id']]) && $got[$c['id']]['url'] === $c['url']) $list[$i] = ['name' => $c['name'], 'color' => $c['color']] + $got[$c['id']];
    });
    return count($got);
}
/** The schedule (or an open Tasks page): every calendar older than an hour is fetched again. */
function tasks_subs_tick(string $tz): int { return hub_feature_off('tasks') ? 0 : tasks_subs_fetch($tz, function ($c) { return time() - $c['at'] >= TASKS_SUB_EVERY; }); }
/** What the Tasks page and Home get: the calendars (address hidden) and their events from $from to $to. */
function tasks_subs_view(string $from, string $to): array {
    $cals = []; $evs = []; $stale = false;
    foreach (tasks_subs_load() as $c) {
        $cals[] = ['id' => $c['id'], 'name' => $c['name'], 'color' => $c['color'], 'show' => tasks_sub_show($c['url']), 'at' => $c['at'], 'good' => $c['good'], 'error' => $c['error'], 'n' => count($c['events'])];
        $stale = $stale || time() - $c['at'] >= TASKS_SUB_EVERY;
        foreach ($c['events'] as $e) if (is_array($e) && ($e['d'] ?? '') >= $from && ($e['d'] ?? '') <= $to) $evs[] = ['c' => $c['id']] + array_map('strval', array_intersect_key($e + ['t' => '', 's' => ''], ['d' => 1, 't' => 1, 's' => 1, 'e' => 1, 'l' => 1, 'm' => 1]));
    }
    return ['cals' => $cals, 'events' => $evs, 'stale' => $stale];
}
function tasks_repeat_label(array $r): string {   // the same words as repLabel() in the page
    require_once HUB_CORE . '/lib/say.php';
    $n = max(1, (int)($r['n'] ?? 1)); $u = $r['unit'] ?? 'none';
    if ($u === 'none') return say('One-Time');
    if ($u === 'week' && !empty($r['wd'])) {
        if ($r['wd'] === [1, 2, 3, 4, 5] && $n === 1) return say('Every Weekday');
        $days = say_list(array_map(function ($d) { return say_day((int)$d, true); }, $r['wd']));
        return $n === 1 ? say('Every {days}', ['days' => $days]) : say('Every {n} Week on {days}|Every {n} Weeks on {days}', ['n' => $n, 'days' => $days]);
    }
    if ($n === 1) $often = ['day' => say('Daily'), 'week' => say('Weekly'), 'month' => say('Monthly'), 'year' => say('Yearly')][$u] ?? '';
    elseif ($u === 'month' && $n === 3) $often = say('Quarterly');
    else $often = $u === 'day' ? say('Every {n} Day|Every {n} Days', ['n' => $n]) : ($u === 'week' ? say('Every {n} Week|Every {n} Weeks', ['n' => $n]) : ($u === 'month' ? say('Every {n} Month|Every {n} Months', ['n' => $n]) : say('Every {n} Year|Every {n} Years', ['n' => $n])));
    if ($u !== 'month' || !in_array($r['on'] ?? 'day', ['last', 'nth'], true)) return $often;
    if ($r['on'] === 'last') return say('{often} on the Last Day', ['often' => $often]);
    $v = ['often' => $often, 'day' => say_day((int)$r['dow'])]; $k = (int)$r['nth'];
    if ($k < 0) return say('{often} on the Last {day}', $v);
    return say('{often} on the {nth} {day}', $v + ['nth' => [1 => say('1st'), 2 => say('2nd'), 3 => say('3rd'), 4 => say('4th')][$k] ?? '']);
}
function tasks_read(): array { return tasks_clean(hub_jread(tasks_file()) ?? []); }

/** An earlier version at most every 10 minutes (always when forced); the last 40 are kept. Restored from Backup. */
function tasks_snapshot(bool $force = false): void {
    $src = hub_jpath(tasks_file());
    if (!is_file($src)) return;
    $vd = hub_dir('tasks') . '/versions';
    if (!is_dir($vd)) @mkdir($vd, 0700, true);
    $files = glob($vd . '/*.php') ?: []; sort($files);
    if (!$force && $files && time() - filemtime(end($files)) < TASKS_EVERY) return;
    $name = $vd . '/' . date('Ymd-His') . '.php';
    if (!is_file($name)) @copy($src, $name);
    $files = glob($vd . '/*.php') ?: []; sort($files);
    while (count($files) > TASKS_KEEP) @unlink(array_shift($files));
}

/**
 * Changes Tasks from outside the page (Telegram bot): under the same lock as the page's saves, from the file
 * as it is now. $fn(&$data) changes $data and returns true when something changed; then an earlier version is kept and
 * rev goes up (an open Tasks page sees the change instead of overwriting it).
 */
function tasks_modify(callable $fn) {
    return hub_with_lock_or(hub_dir('tasks') . '/tasks.lock', function () use ($fn) {
        if (is_file(hub_jpath(tasks_file())) && hub_jread(tasks_file()) === null) return false;   // unreadable: never overwrite
        $data = tasks_read();
        $res = $fn($data);
        if (!$res) return $res;
        tasks_snapshot(false);
        $rev = (int)$data['rev']; $data = tasks_clean($data); $data['rev'] = $rev + 1;
        if (!hub_jput(tasks_file(), json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE))) return false;
        return $res;
    }, false);
}
/** Marks the date $due of task $id done (or skipped), exactly like the Done button on the page. Returns a short result or ''. */
function tasks_complete(array &$data, string $id, string $due, string $kind = 'paid'): string {
    foreach ($data['tasks'] as &$t) {
        if ($t['id'] !== $id) continue;
        if ($t['status'] !== 'active') return 'already';
        if ($due !== '' && $t['due'] !== $due) return 'already';   // this date was handled already
        $now = time();
        $data['log'][] = ['id' => bin2hex(random_bytes(5)), 'task' => $t['id'], 'name' => $t['name'], 'd' => $t['due'], 'p' => $kind === 'skip' ? null : $t['price'],
                          'cur' => $t['cur'], 'cat' => $t['cat'], 'mode' => $t['mode'], 'k' => $kind, 't' => $now];
        $t['history'][] = ['d' => $t['due'], 'p' => $kind === 'skip' ? null : $t['price'], 'k' => $kind, 't' => $now];
        if ($t['repeat']['unit'] === 'none') { $t['status'] = 'done'; $t['doneAt'] = $now; $res = 'done'; }
        else { $t['due'] = tasks_next_date($t); $res = 'next:' . $t['due']; }
        $t['updated'] = $now;
        return $res;
    }
    return '';
}

/**
 * Adds one task written in plain words ("Netflix 649 monthly 5 Nov 9pm"), read the same way as Telegram's /add
 * (nt_parse_add). Returns the new task, null when the text names nothing, or false when the tasks file could not be read (then nothing is written).
 */
function tasks_add_text(string $text) {
    require_once HUB_CORE . '/lib/notify.php';
    $p = nt_parse_add($text, null, (tasks_read()['settings']['dates'] ?? '') === 'us' && (hub_settings()['lang'] ?? 'en') === 'en');
    if (!$p) return null;
    $now = time();
    $task = ['id' => bin2hex(random_bytes(5))] + $p + ['cat' => '', 'remind' => -1, 'url' => '', 'notes' => '', 'status' => 'active', 'created' => $now, 'updated' => $now, 'day' => (int)substr($p['due'], 8, 2)];
    if (!tasks_modify(function (&$data) use ($task) { $data['tasks'][] = $task; return true; })) return false;
    foreach (tasks_read()['tasks'] as $t) if ($t['id'] === $task['id']) return $t;   // as saved (cleaned)
    return tasks_clean_one($task);
}


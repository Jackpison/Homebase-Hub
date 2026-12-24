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
 * Notifications on your devices (Settings > Notifications, 1.89.10): Web Push, the standard every browser speaks. Off until a device is added.
 *
 * A device that allows notifications gives the site an address at its browser's own push service (Apple, Google, Mozilla or Microsoft) and
 * two keys. A notification is encrypted for that one device before it leaves (RFC 8291), so the push service can not read it, and signed
 * with this site's own key (VAPID, RFC 8292), so nobody else can send to that address.
 *
 * site-data/core/push.php (guarded: answers 404 in a browser) holds this site's key, the devices and what to send. What is due, snoozed or
 * worth an alert is worked out in notify.php, the same for Telegram and here. It runs from cron.php, and while a page is open.
 * A device belongs to the login it was added in: logging it out (there, from the Devices list, or with a new password) removes it.
 */
require_once __DIR__ . '/notify.php';
require_once __DIR__ . '/fetch.php';
require_once __DIR__ . '/activity.php';

const PU_FLAGS = ['tasks', 'timed', 'backup', 'login', 'secsum'];   // what can be sent, each with its own switch
const PU_MAX = 20;                                                  // devices

function pu_file(): string { return hub_dir('core') . '/push.json'; }   // stored as push.php (guarded)
function pu_load(): array {
    return (hub_jread(pu_file()) ?? []) + ['key' => '', 'pub' => '', 'url' => '', 'devices' => [], 'tasks' => true, 'timed' => true, 'backup' => true,
        'login' => true, 'secsum' => false, 'sent' => [], 'lastRun' => 0, 'lastSent' => 0, 'lastError' => ''];
}
/** Changes the file under a lock, from the file as it is now. $fn(&$d) changes $d. Returns the saved data. */
function pu_update(callable $fn): array {
    return hub_with_lock(hub_dir('core') . '/push-data.lock', function () use ($fn): array {
        $d = pu_load(); $fn($d);
        hub_jput(pu_file(), json_encode($d, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE));
        @chmod(hub_jpath(pu_file()), 0600);
        return $d;
    });
}

/**
 * (1.89.13) The hour of the daily messages: one for the devices and Telegram, kept with Telegram's settings. Until 1.89.12 the devices had
 * their own: it moves there once, unless Telegram is set up (then the hour chosen for Telegram stays).
 */
function pu_hour(): int {
    $old = hub_jread(pu_file())['hour'] ?? null; $n = nt_load();
    if ($old === null) return (int)$n['hour'];
    if ($n['token'] === '' || $n['chat'] === '') $n = nt_save_keys(['hour' => max(0, min(23, (int)$old))], ['hour']);
    pu_update(function (&$x) { unset($x['hour']); });
    return (int)$n['hour'];
}

/* ---------- keys and encryption ---------- */
function pu_b64(string $b): string { return rtrim(strtr(base64_encode($b), '+/', '-_'), '='); }
function pu_unb64(string $s): string { return (string)base64_decode(strtr($s, '-_', '+/')); }
function pu_can(): bool { return function_exists('curl_init') && function_exists('openssl_pkey_derive') && defined('OPENSSL_KEYTYPE_EC'); }
/** A new P-256 key pair, or null when this server's OpenSSL can not make one. */
function pu_new_key(): ?OpenSSLAsymmetricKey {
    $k = @openssl_pkey_new(['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC]);
    return $k ?: null;
}
/** The public half as browsers write it: 0x04, x, y (65 bytes). */
function pu_raw_public(OpenSSLAsymmetricKey $k): string {
    $e = openssl_pkey_get_details($k)['ec'];
    return "\x04" . str_pad($e['x'], 32, "\0", STR_PAD_LEFT) . str_pad($e['y'], 32, "\0", STR_PAD_LEFT);
}
/** Those 65 bytes as a key OpenSSL can use; null when they are not a point on the curve. */
function pu_public_key(string $raw): ?OpenSSLAsymmetricKey {
    if (strlen($raw) !== 65 || $raw[0] !== "\x04") return null;
    $der = hex2bin('3059301306072a8648ce3d020106082a8648ce3d030107034200') . $raw;
    return @openssl_pkey_get_public("-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END PUBLIC KEY-----\n") ?: null;
}
/** Encrypts $text for one device (RFC 8291, aes128gcm). $own and $salt are given only by the unit test, to check the example in the standard. */
function pu_encrypt(string $text, string $devKey, string $devAuth, ?OpenSSLAsymmetricKey $own = null, ?string $salt = null): ?string {
    $dev = pu_public_key($devKey); $own = $own ?? pu_new_key(); $salt = $salt ?? random_bytes(16);
    if (!$dev || !$own || strlen($devAuth) !== 16) return null;
    $secret = @openssl_pkey_derive($dev, $own);
    if (!$secret) return null;
    $pub = pu_raw_public($own);
    $ikm = hash_hkdf('sha256', $secret, 32, "WebPush: info\0" . $devKey . $pub, $devAuth);
    $tag = '';
    $c = openssl_encrypt($text . "\x02", 'aes-128-gcm', hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salt), OPENSSL_RAW_DATA,
        hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salt), $tag);
    return $c === false ? null : $salt . pack('N', 4096) . chr(65) . $pub . $c . $tag;
}
/** OpenSSL's signature (two numbers in DER) as the 64 bytes a web token wants. */
function pu_sig_raw(string $der): string {
    $o = 2; $out = '';
    for ($i = 0; $i < 2; $i++) { $n = ord($der[$o + 1]); $out .= str_pad(ltrim(substr($der, $o + 2, $n), "\0"), 32, "\0", STR_PAD_LEFT); $o += 2 + $n; }
    return $out;
}
/** "This message is from this site": the signed note every push service asks for (VAPID). */
function pu_vapid(array $d, string $endpoint, ?int $now = null): string {
    $p = parse_url($endpoint);
    $head = pu_b64('{"typ":"JWT","alg":"ES256"}') . '.' . pu_b64((string)json_encode(['aud' => 'https://' . $p['host'] . (isset($p['port']) ? ':' . $p['port'] : ''),
        'exp' => ($now ?? time()) + 12 * 3600, 'sub' => strpos((string)$d['url'], 'https://') === 0 ? $d['url'] : 'https://github.com/Jackpison/Homebase-Hub'], JSON_UNESCAPED_SLASHES));
    $der = ''; openssl_sign($head, $der, (string)$d['key'], OPENSSL_ALGO_SHA256);
    return 'vapid t=' . $head . '.' . pu_b64(pu_sig_raw($der)) . ', k=' . $d['pub'];
}
/** This site's own key, made the first time a device asks. Returns the data, with 'pub' for the browser. */
function pu_ready(): array {
    $d = pu_load();
    if ($d['key'] !== '' || !pu_can()) return $d;
    $k = pu_new_key(); $pem = '';
    if (!$k || !openssl_pkey_export($k, $pem)) return $d;
    return pu_update(function (&$x) use ($k, $pem) { if ($x['key'] === '') { $x['key'] = $pem; $x['pub'] = pu_b64(pu_raw_public($k)); } });
}

/* ---------- devices ---------- */
function pu_id(string $endpoint): string { return substr(hash('sha256', $endpoint), 0, 16); }
/** The address a browser gave: https, one way to read it, and on the public internet (hub_fetch_host_ok). */
function pu_endpoint_ok(string $u): bool {
    if (strlen($u) > 1000 || preg_match('~[\x00-\x20\x7F\\\\]~', $u) || preg_match('~^[a-z][a-z0-9+.-]*://[^/?#]*@~i', $u)) return false;
    $p = parse_url($u);
    if (!is_array($p) || empty($p['host'])) return false;
    return hub_fetch_test_host($p) || (($p['scheme'] ?? '') === 'https' && hub_fetch_host_ok($p));
}
/** Adds this browser, or refreshes it. Returns its id, or '' when what it sent is not right. */
function pu_add(array $sub, string $ua, string $sid): string {
    $e = (string)($sub['endpoint'] ?? ''); $k = pu_unb64((string)($sub['keys']['p256dh'] ?? '')); $a = pu_unb64((string)($sub['keys']['auth'] ?? ''));
    if (!pu_endpoint_ok($e) || strlen($a) !== 16 || !pu_public_key($k)) return '';
    $id = pu_id($e); $url = nt_site_url();
    pu_update(function (&$d) use ($id, $e, $k, $a, $ua, $sid, $url) {
        if ($url !== '') $d['url'] = $url;
        $old = null;
        foreach ($d['devices'] as $i => $x) if ($x['id'] === $id || ($sid !== '' && $x['sid'] === $sid)) { $old = $old ?? $x; unset($d['devices'][$i]); }   // the same login with a new address: one line, not two
        $d['devices'][] = ['id' => $id, 'to' => $e, 'k' => pu_b64($k), 'a' => pu_b64($a), 'name' => nt_device($ua), 'sid' => $sid, 'added' => $old['added'] ?? time(), 'last' => $old['last'] ?? 0];
        $d['devices'] = array_slice(array_values($d['devices']), -PU_MAX);
    });
    return $id;
}
function pu_drop(callable $gone): void {
    if (!is_file(hub_jpath(pu_file()))) return;
    pu_update(function (&$d) use ($gone) { $d['devices'] = array_values(array_filter($d['devices'], function ($x) use ($gone) { return !$gone($x); })); });
}
/** A login ended (Log Out, or logged out from the Devices list): that device gets nothing more. */
function pu_login_ended(string $sid): void { if ($sid !== '') pu_drop(function ($x) use ($sid) { return $x['sid'] === $sid; }); }
/** A new password or Log Out Other Devices: this device's login got a new id, every other one ends. The others are only marked here, so the
 *  alert about it still reaches them (someone else may have done it); pu_security() removes them right after. */
function pu_others_ended(string $old, string $new): void {
    if (!is_file(hub_jpath(pu_file()))) return;
    pu_update(function (&$d) use ($old, $new) { foreach ($d['devices'] as &$x) { if ($old !== '' && $x['sid'] === $old) $x['sid'] = $new; else $x['end'] = time(); } });
}

/* ---------- sending ---------- */
/** One notification to one device. Returns '' when it was taken, 'gone' when that device is no longer there, or what went wrong. */
function pu_post(array $d, array $dev, array $msg): string {
    $body = pu_encrypt((string)json_encode($msg['show'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE), pu_unb64($dev['k']), pu_unb64($dev['a']));
    if ($body === null) return 'This server could not encrypt the notification.';
    $p = parse_url($dev['to']); $ch = curl_init($dev['to']);
    if (!is_array($p) || !pu_endpoint_ok($dev['to']) || !hub_fetch_pin($ch, $dev['to'], $p)) return 'Could not reach ' . ($p['host'] ?? 'the push service') . '.';   // connect only to the address just checked
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 6, CURLOPT_TIMEOUT => 12,
        CURLOPT_HTTPHEADER => ['Content-Type: application/octet-stream', 'Content-Encoding: aes128gcm', 'TTL: ' . (int)$msg['ttl'], 'Urgency: ' . $msg['urgency'], 'Authorization: ' . pu_vapid($d, $dev['to'])]]);
    $r = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE); $err = curl_error($ch); curl_close($ch);
    if ($code >= 200 && $code < 300) return '';
    if ($code === 404 || $code === 410) return 'gone';
    if ($r === false) return 'Could not reach ' . $p['host'] . ' (' . $err . ').';
    return $p['host'] . ' refused it (' . $code . ').';
}
/** A notification: its title, text, the page it opens, a tag (a newer one with the same tag replaces it) and its buttons. */
function pu_msg(string $title, string $body, string $open, string $tag, int $ttl = 43200, string $urgency = 'normal', array $task = []): array {
    return ['ttl' => $ttl, 'urgency' => $urgency, 'show' => ['t' => mb_substr($title, 0, 120), 'b' => mb_substr($body, 0, 600), 'u' => $open, 'g' => $tag] + ($task ? ['k' => $task] : [])];
}
/** To every device (or the ones $only picks). Returns ['sent' => how many took it, 'error' => the last problem]. Devices that are gone are removed. */
function pu_send(array $msg, ?callable $only = null): array {
    $d = pu_load(); $ok = $gone = []; $err = '';
    foreach ($d['devices'] as $x) {
        if ($only ? !$only($x) : isset($x['end'])) continue;
        $r = pu_post($d, $x, $msg);
        if ($r === '') $ok[] = $x['id']; elseif ($r === 'gone') $gone[] = $x['id']; else $err = $r;
    }
    if ($ok || $gone) pu_update(function (&$cur) use ($ok, $gone) {
        $cur['devices'] = array_values(array_filter($cur['devices'], function ($x) use ($gone) { return !in_array($x['id'], $gone, true); }));
        foreach ($cur['devices'] as &$x) if (in_array($x['id'], $ok, true)) $x['last'] = time();
        unset($x); if ($ok) $cur['lastSent'] = time();
    });
    return ['sent' => count($ok), 'gone' => count($gone), 'error' => $err];
}

/* ---------- what is sent ---------- */
/** The daily digest: "1 Overdue, 2 Due Today", and the first few by name. Null when nothing is due. */
function pu_digest(): ?array {
    $n = nt_load();
    [$late, $today, $soon] = array_map(function ($l) use ($n) { return nt_unsnoozed($n, $l); }, array_slice(nt_due_lists(), 0, 3));
    $all = array_merge($late, $today, $soon); if (!$all) return null;
    $head = array_filter([$late ? count($late) . ' Overdue' : '', $today ? count($today) . ' Due Today' : '']);
    $title = $head ? implode(', ', $head) : 'Coming Up: ' . count($soon) . (count($soon) === 1 ? ' Task' : ' Tasks');
    $lines = [];
    foreach (array_slice($all, 0, 5) as $t) $lines[] = $t['name'] . ' · ' . nt_days_text($t);
    if (count($all) > 5) $lines[] = 'and ' . (count($all) - 5) . ' more';
    return pu_msg($title, implode("\n", $lines), 'web/tasks/', 'digest');
}
/** A task whose time has come, with Done and Tomorrow on it where the browser shows buttons. */
function pu_due_now(array $t): array {
    $info = array_filter(['Due now' . ($t['time'] !== '' ? ', ' . nt_time($t['time']) : ''), nt_money($t['price'], $t['curx']), $t['repeat']['unit'] !== 'none' ? tasks_repeat_label($t['repeat']) : '']);
    return pu_msg($t['name'], implode(' · ', $info), 'web/tasks/#task=' . $t['id'], 'task-' . $t['id'], 6 * 3600, 'high', ['id' => $t['id'], 'due' => $t['due']]);
}
function pu_backup_msg(array $s): array {
    $days = (int)($s['backupLast'] ?? 0) ? (int)floor((time() - (int)$s['backupLast']) / 86400) : -1;
    return pu_msg('Backup Reminder', $days < 0 ? 'There is no full backup of your site yet.' : 'Your last full backup was ' . $days . ($days === 1 ? ' day' : ' days') . ' ago.', 'web/settings/#backup', 'backup');
}
function pu_secsum_msg(): ?array {
    [$n, , $ok] = nt_secsum_counts(); if (!$n) return null;
    return pu_msg('Security Summary', $n . ' wrong password' . ($n === 1 ? '' : 's') . ' or paused login' . ($n === 1 ? '' : 's') . ' in the last 24 hours, ' . $ok . ' login' . ($ok === 1 ? '' : 's') . ' that worked.', 'web/settings/#logsign', 'secsum');
}
/** A security alert (queued by hub_alert). Devices that were just logged out get this one, then they are removed. */
function pu_security(array $c): void {
    if (!is_file(hub_jpath(pu_file()))) return;
    $d = pu_load();
    if ($d['login'] && $d['devices']) {
        [, $title, $text] = nt_security_text($c);
        pu_send(pu_msg($title, trim($text . "\n" . nt_device($c['ua']) . ' · ' . ($c['ip'] ?: 'Unknown Address') . ($c['country'] !== '' && $c['country'] !== 'XX' ? ' (' . $c['country'] . ')' : '')),
            'web/settings/#security/devices', 'login-' . $c['what'], 86400, 'high'), function () { return true; });
    }
    pu_drop(function ($x) { return isset($x['end']); });
}
/** Sends what is due now, each thing once. Something no device took is tried again on the next run. */
function pu_run(): array {
    if (!is_file(hub_jpath(pu_file()))) return ['ok' => true, 'note' => 'No devices.'];
    $lk = @fopen(hub_dir('core') . '/push.lock', 'c');
    if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) return ['ok' => true, 'note' => 'Already running.'];
    pu_drop(function ($x) { return isset($x['end']); });
    $hour = pu_hour(); $d = pu_update(function (&$x) { $x['lastRun'] = time(); }); $sent = 0; $err = '';
    if ($d['devices']) {
        $today = date('Y-m-d'); $daily = (int)date('G') >= $hour; $mark = [];
        $try = function (string $k, $v, ?array $m) use (&$mark, &$sent, &$err): void {   // null: nothing to say today
            if ($m !== null) { $r = pu_send($m); $sent += $r['sent']; if ($r['error'] !== '') $err = $r['error']; if (!$r['sent'] && $r['error'] !== '') return; }
            $mark[$k] = $v;
        };
        if ($d['tasks'] && $daily && ($d['sent']['digest'] ?? '') !== $today) $try('digest', $today, pu_digest());
        if ($d['timed']) {
            $n = nt_load();
            foreach (nt_due_lists()[3] as $t) {
                $k = nt_timed_key($t);
                if (nt_snoozed($n, $t['id'])) $mark[$k] = null;   // on hold: forgotten here, so it is sent once more when the snooze ends
                elseif (!isset($d['sent'][$k])) $try($k, time(), pu_due_now($t));
            }
        }
        if ($d['secsum'] && $daily && ($d['sent']['secsum'] ?? '') !== $today) $try('secsum', $today, pu_secsum_msg());
        if ($d['backup'] && $daily && ($d['sent']['backup'] ?? '') !== $today) { $s = hub_settings(); $try('backup', $today, hub_backup_due($s, time()) ? pu_backup_msg($s) : null); }
        pu_update(function (&$x) use ($mark, $err) {
            $x['sent'] = array_filter(array_merge($x['sent'], $mark), function ($v) { return $v !== null; }); $x['lastError'] = $err;
            foreach ($x['sent'] as $k => $v) if (is_int($v) && $v < time() - 45 * 86400) unset($x['sent'][$k]);
        });
    }
    flock($lk, LOCK_UN); fclose($lk);
    return ['ok' => $err === '', 'note' => $err !== '' ? $err : ($sent ? 'Sent ' . $sent . '.' : 'Nothing to send right now.')];
}
/** After a page has its answer: at most every 10 minutes, so it also works without a cron job while a page is open. */
function pu_tick(): void {
    if (!is_file(hub_jpath(pu_file()))) return;
    $d = pu_load();
    if ($d['devices'] && time() - (int)$d['lastRun'] >= 600) pu_run();
}
/** Is there a device that gets notifications? */
function pu_on(): bool { return is_file(hub_jpath(pu_file())) && (bool)pu_load()['devices']; }
/** For the page. 'mine': the device of the login that asks, so a browser that logged in again can see that its own line is out of date. */
function pu_view(array $d): array {
    $n = nt_load(); $me = act_sid(); $v = ['ok' => true, 'can' => pu_can(), 'key' => $d['pub'], 'mine' => '', 'devices' => []];
    foreach ($d['devices'] as $x) if ($me !== '' && $x['sid'] === $me) $v['mine'] = $x['id'];
    foreach ($d['devices'] as $x) if (!isset($x['end'])) $v['devices'][] = ['id' => $x['id'], 'name' => $x['name'], 'added' => (int)$x['added'], 'last' => (int)$x['last']];
    foreach (PU_FLAGS as $k) $v[$k] = (bool)$d[$k];
    return $v + ['hour' => pu_hour(), 'lastError' => (string)$d['lastError'], 'tz' => hub_tz()] + nt_schedule($n);
}

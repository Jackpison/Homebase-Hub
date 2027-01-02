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
/* Settings > Security: the password, two-step login, passkeys, approval in Telegram, devices and the login history.
   The core API (web/hub/core/api.php) has made its same-site checks and calls this; each action asks for the login itself and ends the request.
     POST password   {current,password,vault,prev}  change password; other devices are logged out. The backup key
                                      (when it uses the website password) follows; vault = Info's re-wrapped key, if any
     POST logoutall                          log out every other device
     POST twostep_begin                      new secret for an authenticator app
     POST twostep_enable {code}              turn two-step on; returns recovery codes (shown once)
     POST twostep_disable {password}
     POST recovery_new {password}            new recovery codes */
function new_recovery(array &$a): array {
    $abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; $codes = []; $a['recovery'] = [];
    for ($n = 0; $n < 8; $n++) {
        $c = ''; for ($i = 0; $i < 10; $i++) $c .= $abc[random_int(0, 31)];
        $codes[] = substr($c, 0, 5) . '-' . substr($c, 5);
        $a['recovery'][] = password_hash($c, PASSWORD_DEFAULT);
    }
    return $codes;
}

function api_security(string $action): void {
switch ($action) {

case 'password':
    need_post(); need_admin();
    $b = body();
    $a = need_password((string)($b['current'] ?? ''), 'The current password is wrong.');
    $pw = (string)($b['password'] ?? '');
    if (strlen($pw) < HUB_MIN_PASSWORD) hub_json(400, ['ok' => false, 'error' => 'Use at least ' . HUB_MIN_PASSWORD . ' characters.']);
    // Info's encrypted tabs that use the website password: the page re-wrapped their key with the new password. Checked
    // before anything changes, so a stale page fails here and the password stays as it was.
    $vault = is_array($b['vault'] ?? null) ? $b['vault'] : null; $prev = (string)($b['prev'] ?? '');
    if ($vault && ($why = bk_info_vault_check($vault, $prev)) !== '')
        hub_json(409, ['ok' => false, 'error' => $why === 'conflict' ? 'Info\'s encrypted tabs changed on another device. Reload the page and try again.' : 'Could not prepare Info\'s encrypted tabs. Nothing was changed.']);
    // Links' encrypted tabs, the same way (also checked before anything changes)
    $lvault = is_array($b['linksVault'] ?? null) ? $b['linksVault'] : null; $lprev = (string)($b['linksPrev'] ?? '');
    if ($lvault && bk_links_vault_check($lvault, $lprev) !== '')
        hub_json(409, ['ok' => false, 'error' => 'Links\' encrypted tabs changed on another device. Reload the page and try again.']);
    $a['hash'] = password_hash($pw, PASSWORD_DEFAULT);
    $a['ver'] = (int)$a['ver'] + 1;
    hub_auth_save($a);
    require_once HUB_CORE . '/lib/push.php'; $was = act_sid();
    hub_start_session($a);   // this device stays logged in
    pu_others_ended($was, act_sid());   // and keeps its notifications; the others lose theirs
    hub_alert('password');
    $also = [];
    if ($vault) $also['vault'] = bk_info_vault_swap($vault, $prev) === '';
    if ($lvault) $also['links'] = bk_links_vault_swap($lvault, $lprev) === '';
    if (bk_key() && bk_key_mode() === 'login') { bk_key_set($pw, 'login'); $also['backup'] = true; }   // new backup files open with the new password
    hub_json(200, ['ok' => true, 'csrf' => hub_csrf()] + $also);

case 'logoutall':
    need_post(); need_admin();
    $a = hub_auth(); $a['ver'] = (int)$a['ver'] + 1;
    require_once HUB_CORE . '/lib/push.php'; $was = act_sid();
    hub_auth_save($a); hub_start_session($a); pu_others_ended($was, act_sid());
    hub_alert('logoutall');
    hub_json(200, ['ok' => true, 'csrf' => hub_csrf()]);

case 'twostep_begin':
    need_post(); need_admin();
    $a = hub_auth();
    if (!empty($a['totp']['on'])) hub_json(409, ['ok' => false, 'error' => 'Two-step login is already on.']);
    $secret = hub_b32enc(random_bytes(20));
    $a['totp'] = ['on' => false, 'pending' => $secret];
    hub_auth_save($a);
    $label = rawurlencode(hub_settings()['siteName'] . ':' . ($_SERVER['HTTP_HOST'] ?? 'site'));
    hub_json(200, ['ok' => true, 'secret' => $secret,
        'uri' => "otpauth://totp/$label?secret=$secret&issuer=" . rawurlencode(hub_settings()['siteName']) . '&digits=6&period=30']);

case 'twostep_enable':
    need_post(); need_admin();
    $a = hub_auth(); $code = preg_replace('/\D/', '', (string)(body()['code'] ?? ''));
    $sec = (string)($a['totp']['pending'] ?? '');
    if ($sec === '') hub_json(409, ['ok' => false, 'error' => 'Start again: open Two-step login.']);
    $ok = false; $step = 0; $now = intdiv(time(), 30);
    foreach ([-1, 0, 1] as $d) if (hash_equals(hub_totp_at($sec, $now + $d), $code)) { $ok = true; $step = $now + $d; }
    if (!$ok) hub_json(400, ['ok' => false, 'error' => "That code doesn't match. Check your phone's clock and try the newest code."]);
    $a['totp'] = ['on' => true, 'secret' => $sec, 'last' => $step];
    $codes = new_recovery($a);
    hub_auth_save($a);
    hub_alert('twostep_on');
    hub_json(200, ['ok' => true, 'recovery' => $codes]);

case 'twostep_disable':
case 'recovery_new':
    need_post(); need_admin();
    $a = need_password((string)(body()['password'] ?? ''));
    if ($action === 'twostep_disable') { $a['totp'] = ['on' => false]; $a['recovery'] = []; hub_auth_save($a); hub_alert('twostep_off'); hub_json(200, ['ok' => true]); }
    if (empty($a['totp']['on'])) hub_json(409, ['ok' => false, 'error' => 'Two-step login is off.']);
    $codes = new_recovery($a); hub_auth_save($a); hub_alert('recovery');
    hub_json(200, ['ok' => true, 'recovery' => $codes]);

case 'pk_list':
    need_admin(false); require_once HUB_CORE . '/lib/passkey.php';
    hub_json(200, ['ok' => true, 'keys' => pk_view(), 'rp' => pk_rp(), 'secure' => hub_https() || in_array(pk_rp(), ['localhost', '127.0.0.1'], true)]);

case 'pk_register_begin':   // needs the website password: a stolen login could otherwise add its own passkey
    need_post(); need_admin(); require_once HUB_CORE . '/lib/passkey.php';
    $b = body(); need_password((string)($b['password'] ?? ''));
    $pkk = pk_keys();
    if (count($pkk) >= PK_MAX_KEYS) hub_json(400, ['ok' => false, 'error' => 'That is the most passkeys (' . PK_MAX_KEYS . '). Remove one first.']);
    $chal = pk_chal_new('create');
    if ($chal === null) hub_json(429, ['ok' => false, 'error' => 'Too many requests. Wait a few minutes.']);
    hub_json(200, ['ok' => true, 'publicKey' => ['challenge' => $chal, 'rp' => ['name' => hub_settings()['siteName'], 'id' => pk_rp()], 'user' => ['id' => pk_uid(), 'name' => 'owner', 'displayName' => hub_settings()['siteName']],
        'pubKeyCredParams' => [['type' => 'public-key', 'alg' => -7], ['type' => 'public-key', 'alg' => -257]], 'timeout' => 60000, 'attestation' => 'none',
        'authenticatorSelection' => ['residentKey' => 'preferred', 'userVerification' => 'required'],
        'excludeCredentials' => array_map(fn($k) => ['type' => 'public-key', 'id' => $k['id']], $pkk)]]);

case 'pk_register_finish':
    need_post(); need_admin(); require_once HUB_CORE . '/lib/passkey.php';
    $b = body();
    $cdj = pk_unb64u($b['response']['clientDataJSON'] ?? null); $cdd = $cdj !== null ? json_decode($cdj, true) : null;
    $chal = is_array($cdd) && is_string($cdd['challenge'] ?? null) ? $cdd['challenge'] : '';
    if (!pk_chal_use($chal, 'create')) hub_json(400, ['ok' => false, 'error' => 'That request has ended. Try again.']);
    try {
        $new = pk_register(is_array($b['response'] ?? null) ? $b['response'] : [], $chal, (string)($b['name'] ?? ''));
        pk_lock_run(function () use ($new) {
            $keys = pk_keys();
            foreach ($keys as $k) if ($k['id'] === $new['id']) throw new Exception('This device already has a passkey here.');
            if (count($keys) >= PK_MAX_KEYS) throw new Exception('That is the most passkeys (' . PK_MAX_KEYS . '). Remove one first.');
            $keys[] = $new;
            if (!pk_save($keys)) throw new Exception(hub_cant_write(hub_dir('core')));
        });
    } catch (Exception $e) { hub_json(400, ['ok' => false, 'error' => $e->getMessage()]); }
    hub_act('passkey', 'added');
    hub_json(200, ['ok' => true, 'keys' => pk_view()]);

case 'pk_rename':
    need_post(); need_admin(); require_once HUB_CORE . '/lib/passkey.php';
    $b = body(); $nm = mb_substr(trim((string)preg_replace('/[\x00-\x1F\x7F]/u', '', (string)($b['name'] ?? ''))), 0, 40);
    if ($nm === '') hub_json(400, ['ok' => false, 'error' => 'Give the passkey a name.']);
    $hit = pk_lock_run(function () use ($b, $nm) { $keys = pk_keys(); $f = false; foreach ($keys as $i => $k) if ($k['id'] === (string)($b['id'] ?? '')) { $keys[$i]['name'] = $nm; $f = true; } return $f && pk_save($keys); });
    hub_json($hit ? 200 : 404, ['ok' => $hit, 'error' => $hit ? '' : 'That passkey is not there any more.', 'keys' => pk_view()]);

case 'pk_delete':
    need_post(); need_admin(); require_once HUB_CORE . '/lib/passkey.php';
    $b = body(); need_password((string)($b['password'] ?? ''));
    $hit = pk_lock_run(function () use ($b) { $keys = pk_keys(); $n = count($keys); $keys = array_values(array_filter($keys, fn($k) => $k['id'] !== (string)($b['id'] ?? ''))); return count($keys) < $n && pk_save($keys); });
    if ($hit) hub_act('passkey', 'removed');
    hub_json($hit ? 200 : 404, ['ok' => $hit, 'error' => $hit ? '' : 'That passkey is not there any more.', 'keys' => pk_view()]);

/* ---- Settings > Security: approve logins in Telegram ---- */
case 'approval':
    need_admin(false);
    require_once HUB_CORE . '/lib/approval.php'; require_once HUB_CORE . '/lib/notify.php';
    $d = ap_load(); $n = nt_load(); $mine = hash('sha256', (string)($_COOKIE['hub_trust'] ?? ''));
    hub_json(200, ['ok' => true, 'on' => ap_on(), 'telegram' => $n['token'] !== '' && $n['chat'] !== '',
        'trusted' => array_map(function ($t, $i) use ($mine) { return ['i' => $i, 'name' => $t['name'], 'ip' => $t['ip'] ?? '', 'added' => $t['added'], 'last' => $t['last'], 'until' => $t['until'], 'me' => hash_equals($t['h'], $mine)]; }, $d['trusted'], array_keys($d['trusted']))]);

case 'approval_on':
case 'approval_off':
case 'approval_untrust':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/approval.php'; require_once HUB_CORE . '/lib/notify.php';
    $b = body();
    if ($action !== 'approval_untrust') need_password((string)($b['password'] ?? ''));
    // off: no more questions, but trusted browsers stay (they also skip the two-step code)
    if ($action === 'approval_off') { ap_update(function (&$d) { $d['on'] = false; $d['pending'] = []; }); hub_act('approval', 'off'); hub_json(200, ['ok' => true]); }
    if ($action === 'approval_untrust') {
        $i = (int)($b['i'] ?? -1);
        ap_update(function (&$d) use ($i) { if ($i < 0) $d['trusted'] = []; else array_splice($d['trusted'], $i, 1); });
        hub_act('approval', $i < 0 ? 'all trusted browsers removed' : 'trusted browser removed');
        hub_json(200, ['ok' => true]);
    }
    $n = nt_load();
    if ($n['token'] === '' || $n['chat'] === '') hub_json(400, ['ok' => false, 'error' => 'Set up the Telegram bot first (Settings > Notifications).']);
    ap_update(function (&$d) { $d['on'] = true; });
    hub_act('approval', 'on');
    hub_json(200, ['ok' => true]);

case 'activity':   // Settings > Security > Devices: who is logged in, and the recent login history
    need_admin(false);
    require_once HUB_CORE . '/lib/activity.php';
    hub_json(200, ['ok' => true, 'now' => time(), 'sessions' => act_sessions(), 'events' => array_reverse(hub_jread(act_file()) ?? [])]);

case 'activity_clear':   // (1.79.0) Logs > Activity > Clear: empties the list; needs the website password
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/activity.php';
    need_password((string)(body()['password'] ?? ''));
    hub_json(200, ['ok' => true, 'cleared' => act_clear()]);

case 'session_revoke':   // log out one device from the list ({id}); the one you are using is "Log Out Here"
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/activity.php';
    $rid = (string)(body()['id'] ?? ''); $okr = act_revoke($rid);
    if ($okr) { require_once HUB_CORE . '/lib/push.php'; pu_login_ended($rid); }
    if ($okr) hub_act('session_revoke', 'one device logged out');
    hub_json($okr ? 200 : 400, ['ok' => $okr, 'error' => $okr ? '' : 'That device cannot be logged out from here.']);

}
}

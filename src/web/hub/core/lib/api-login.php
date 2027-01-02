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
/* Setting a password on a new site, logging in and out, passkeys at the login, and a login waiting for approval in Telegram.
   The core API (web/hub/core/api.php) has made its same-site checks and calls this; each action asks for the login itself and ends the request.
     POST setup      {password,siteName}  first password (1.89.9: no setup code any more; whoever opens a new site first chooses it)
     POST login      {password,code,trust}  code = 6-digit two-step code or a recovery code, when two-step is on;
                                      trust = skip the code (and the Telegram question) on this browser for 30 days
     POST logout */
function api_login(string $action): void {
switch ($action) {

case 'setup':
    need_post();
    if (hub_auth() !== null) hub_json(409, ['ok' => false, 'error' => 'A password is already set. Log in instead.']);
    if (hub_auth_unreadable()) hub_json(500, ['ok' => false, 'error' => hub_auth_unreadable_msg()]);   // (1.86.20) not a new site: its login file can't be read
    $b = body();
    $pw = (string)($b['password'] ?? '');
    if (strlen($pw) < HUB_MIN_PASSWORD) hub_json(400, ['ok' => false, 'error' => 'Use at least ' . HUB_MIN_PASSWORD . ' characters.']);
    $fh = @fopen(hub_auth_file(), 'x');   // fails if someone else set it a moment ago
    if (!$fh) hub_json(409, ['ok' => false, 'error' => 'A password was just set. Log in instead.']);
    $a = hub_new_auth($pw);
    $json = HUB_GUARD . json_encode($a);
    if (fwrite($fh, $json) !== strlen($json)) { fclose($fh); @unlink(hub_auth_file()); hub_json(500, ['ok' => false, 'error' => hub_cant_write(hub_dir('core'))]); }
    fclose($fh); @chmod(hub_auth_file(), 0600);
    $GLOBALS['__hub_auth'] = $a;
    hub_rate_clear(); require_once HUB_CORE . '/lib/push.php'; pu_drop(function () { return true; });   // devices of an earlier password (its file was deleted) get nothing from here on
    $nm = trim(strip_tags((string)($b['siteName'] ?? '')));
    hub_settings_update(function ($s) use ($nm, $b) { if ($nm !== '') $s['siteName'] = $nm; $s['siteMade'] = time(); return hub_new_site_look(hub_setup_defaults($s, $b)); });   // writes settings.php and Tools' config.json right away
    hub_start_session($a);
    hub_json(200, ['ok' => true]);

case 'login':
    need_post();
    $b = body();
    $r = hub_check_login((string)($b['password'] ?? ''), (string)($b['code'] ?? ''), !empty($b['trust']));
    if (!$r['ok']) { hub_json($r['code'], ['ok' => false, 'error' => $r['error'], 'need2fa' => !empty($r['need2fa']), 'setup' => !empty($r['setup']), 'approval' => $r['approval'] ?? '', 'recovery' => !empty($r['recovery'])]); }
    hub_start_session(hub_auth());
    hub_json(200, ['ok' => true]);

/* ---- passkeys (1.61.0): log in with a fingerprint, face, PIN or security key. A passkey is two factors in one, so it skips the code and the Telegram tap ---- */
case 'pk_login_begin':
    need_post(); require_once HUB_CORE . '/lib/passkey.php';
    if (!hub_auth()) hub_json(409, ['ok' => false, 'error' => 'No password is set yet.']);
    $pkk = pk_keys();
    if (!$pkk) hub_json(404, ['ok' => false, 'error' => 'No passkey is set up on this site.']);
    if (($w = hub_rate_wait()) > 0) hub_json(429, ['ok' => false, 'error' => 'Too many wrong tries. Try again in ' . max(1, (int)ceil($w / 60)) . ' minutes.']);
    $chal = pk_chal_new('get');
    if ($chal === null) hub_json(429, ['ok' => false, 'error' => 'Too many requests. Wait a few minutes.']);
    hub_json(200, ['ok' => true, 'publicKey' => ['challenge' => $chal, 'rpId' => pk_rp(), 'timeout' => 60000, 'userVerification' => 'required',
        'allowCredentials' => array_map(fn($k) => ['type' => 'public-key', 'id' => $k['id']], $pkk)]]);

case 'pk_login_finish':
    need_post(); require_once HUB_CORE . '/lib/passkey.php';
    if (!hub_auth()) hub_json(409, ['ok' => false, 'error' => 'No password is set yet.']);
    if (($w = hub_rate_wait()) > 0) hub_json(429, ['ok' => false, 'error' => 'Too many wrong tries. Try again in ' . max(1, (int)ceil($w / 60)) . ' minutes.']);
    $b = body();
    $cdj = pk_unb64u($b['response']['clientDataJSON'] ?? null); $cdd = $cdj !== null ? json_decode($cdj, true) : null;
    $chal = is_array($cdd) && is_string($cdd['challenge'] ?? null) ? $cdd['challenge'] : '';
    $why = '';
    try {
        if (!pk_chal_use($chal, 'get')) throw new Exception('That request has ended. Try again.');
        $hit = pk_lock_run(function () use ($b, $chal) {
            $keys = pk_keys(); $key = pk_login($b, $chal, $keys);
            foreach ($keys as $i => $k) if ($k['id'] === $key['id']) $keys[$i] = $key;
            if (!pk_save($keys)) throw new Exception(hub_cant_write(hub_dir('core')));
            return $key;
        });
    } catch (Exception $e) { $why = $e->getMessage(); }
    if ($why !== '') {
        usleep(random_int(200000, 500000)); $left = hub_rate_fail(); hub_act('failed', 'passkey');
        if ($left <= 0) hub_alert('locked');
        hub_json(401, ['ok' => false, 'error' => $why]);
    }
    hub_rate_clear(); hub_alert('login'); hub_start_session(hub_auth());
    hub_json(200, ['ok' => true]);

/* ---- a login waiting for approval in Telegram (only the browser that started it can finish it) ---- */
case 'login_wait':
case 'login_code':
    need_post();
    require_once HUB_CORE . '/lib/approval.php';
    $b = body(); $id = (string)($b['id'] ?? '');
    $p = ap_mine($id);
    if (!$p) hub_json(410, ['ok' => false, 'error' => 'This login request has ended. Log in again.']);
    if ($action === 'login_code') {
        if (($w = hub_rate_wait()) > 0) hub_json(429, ['ok' => false, 'error' => 'Too many wrong tries. Try again in ' . max(1, (int)ceil($w / 60)) . ' minutes.']);
        if (!ap_use_code((string)($b['code'] ?? ''))) { hub_rate_fail(); hub_json(401, ['ok' => false, 'error' => 'That recovery code is wrong or was used already.']); }
        $p['state'] = 'ok';
    } else {
        require_once HUB_CORE . '/lib/notify.php';
        if ($p['state'] === 'wait') { nt_poll(); $p = ap_mine($id) ?: $p; }   // without instant replies, look for the button press now
        if ($p['state'] === 'no') { ap_finish($id, false); hub_rate_fail(); hub_json(403, ['ok' => false, 'denied' => true, 'error' => 'This login was denied in Telegram.']); }
        if ($p['state'] !== 'ok') hub_json(200, ['ok' => false, 'wait' => true, 'left' => max(0, AP_WAIT - (time() - $p['t']))]);
    }
    ap_finish($id, !empty($b['trust']));
    hub_start_session(hub_auth());
    hub_alert('login');
    hub_json(200, ['ok' => true]);

case 'logout':
    need_post();
    hub_session(); require_once HUB_CORE . '/lib/push.php'; pu_login_ended(act_sid());   // a logged-out device gets no more notifications (logging in again brings them back)
    hub_end_session();
    hub_json(200, ['ok' => true]);

}
}

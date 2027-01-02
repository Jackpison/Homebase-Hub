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
/* Settings > Security > Encryption: the passphrase, and the wrapped keys (a key itself never reaches the server).
   The core API (web/hub/core/api.php) has made its same-site checks and calls this; each action asks for the login itself and ends the request. */
function api_encryption(string $action): void {
switch ($action) {

/* ---- Backup > Encryption ---- */
case 'bkkey':
    need_admin(false);
    $k = bk_key();
    hub_json(200, ['ok' => true, 'set' => (bool)$k, 'at' => $k ? (int)$k['set'] : 0, 'mode' => bk_key_mode($k), 'available' => function_exists('openssl_encrypt'), 'pp' => hub_pp_on()]);

/* ---- Settings > Security > Encryption: one passphrase. Set it, or remove it; nothing else. ---- */
case 'pp_check':   // the website password, checked like a login (before the browser starts re-locking anything)
    need_post(); need_admin();
    need_password((string)(body()['password'] ?? ''));
    hub_json(200, ['ok' => true]);

case 'pp_set':     // the browser has already wrapped the Info and Links keys with the passphrase; this makes the backup key and the marker
    need_post(); need_admin();
    $b = body(); need_password((string)($b['password'] ?? ''));
    $pp = (string)($b['passphrase'] ?? '');
    if (mb_strlen($pp) < 8) hub_json(400, ['ok' => false, 'error' => 'Use at least 8 characters for the passphrase.']);
    if (function_exists('openssl_encrypt')) bk_key_set($pp, 'own');   // backup files (also the ones sent to Telegram) open with it too
    hub_pp_mark(true);
    hub_act('encryption', 'passphrase set');
    hub_json(200, ['ok' => true, 'backups' => function_exists('openssl_encrypt')]);

case 'pp_clear':   // the browser has already turned the encrypted tabs back into normal private tabs
    need_post(); need_admin();
    need_password((string)(body()['password'] ?? ''));
    if (($use = sv_in_use())) hub_json(409, ['ok' => false, 'inUse' => $use, 'error' => 'These are still locked with your passphrase: ' . implode(', ', $use) . '. Unlock them first, then remove the passphrase.']);
    sv_clear(); bk_key_clear(); hub_pp_mark(false);
    hub_act('encryption', 'passphrase removed');
    hub_json(200, ['ok' => true]);

case 'sv_get':   // the wrapped site key (it locks Files, Cards and Tools presets); the key itself never reaches the server
    need_admin(false);
    hub_json(200, ['ok' => true, 'vault' => sv_get(), 'pp' => hub_pp_on(), 'use' => sv_in_use()]);

case 'sv_save':   // {vault, prev, password}: the browser wrapped the key with the passphrase (and the recovery key); prev = the wrap it replaces
    need_post(); need_admin();
    $b = body(); need_password((string)($b['password'] ?? ''));
    $why = sv_swap(is_array($b['vault'] ?? null) ? $b['vault'] : [], (string)($b['prev'] ?? ''));
    if ($why === 'bad') hub_json(400, ['ok' => false, 'error' => 'That key does not look right. Nothing was changed.']);
    if ($why === 'conflict') hub_json(409, ['ok' => false, 'error' => 'The key changed on another device. Close Settings and try again.']);
    if ($why !== '') hub_json(500, ['ok' => false, 'error' => hub_cant_write(hub_dir('core'))]);
    hub_json(200, ['ok' => true]);

}
}

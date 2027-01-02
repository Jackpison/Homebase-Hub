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
/* Settings > Updates: an uploaded zip, a release from GitHub, Go Back, and files that are not part of this version.
   The core API (web/hub/core/api.php) has made its same-site checks and calls this; each action asks for the login itself and ends the request. */
function api_updates(string $action): void {
switch ($action) {

case 'update_status':
    need_admin(false);
    require_once HUB_CORE . '/lib/update.php';
    hub_json(200, ['ok' => true] + up_status());

case 'update_chunk':   // one piece (about 1 MB) of the zip, sent as the raw request body
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/update.php';
    $ca = up_chunk_args($_GET);
    $r = $ca ? up_chunk($ca[0], $ca[1], $ca[2], (string)file_get_contents('php://input', false, null, 0, 4194305)) : ['ok' => false, 'error' => 'That piece of the upload makes no sense.'];
    hub_json($r['ok'] ? 200 : 400, $r);

case 'update_check':   // checks the uploaded zip completely; changes nothing on the site
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/update.php';
    $b = body(); $r = up_check((string)($b['name'] ?? 'update.zip'));
    hub_json($r['ok'] ? 200 : 400, $r);

case 'gh_check':   // Check Now: looks for a newer version on GitHub (the daily check is a separate switch, off by default)
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/ghupdate.php';
    $b = body(); hub_json(200, gh_check(empty($b['auto'])));

case 'gh_auto':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/ghupdate.php';
    $b = body(); hub_json(200, ['ok' => true] + gh_set_auto(!empty($b['on'])));

case 'gh_install':   // downloads the newest release, checks size and SHA-256, then the same full check as an uploaded zip; changes nothing on the site
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/ghupdate.php';
    $r = gh_install(); hub_json($r['ok'] ? 200 : 400, $r);

case 'update_cancel':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/update.php';
    up_cancel(); hub_json(200, ['ok' => true]);

case 'update_apply':   // applies the checked zip, or goes back to the saved version ({back: true}); needs the password
    need_post(); need_admin();
    $b = body(); need_password((string)($b['password'] ?? ''));
    require_once HUB_CORE . '/lib/update.php';
    if (isset($b['autoUndo'])) { $us = up_state(); $us['autoUndo'] = (bool)$b['autoUndo']; up_state_save($us); }
    $us = up_state(); $r = up_apply(!empty($b['back']), !isset($us['autoUndo']) || !empty($us['autoUndo']));
    $code = $r['ok'] ? 200 : (int)($r['code'] ?? 500); unset($r['code']);   // 409: nothing ready to apply (not a server failure)
    if ($r['ok']) hub_act(!empty($b['back']) ? 'update_back' : 'update', (string)($r['from'] ?? '') . ' to ' . (string)($r['version'] ?? ''));
    hub_json($code, $r);

case 'update_autoundo':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/update.php';
    $b = body(); $us = up_state(); $us['autoUndo'] = !empty($b['on']); up_state_save($us); hub_json(200, ['ok' => true]);

case 'files_scan':   // compares the server with this version's file list
    need_admin(false);
    require_once HUB_CORE . '/lib/update.php';
    hub_json(200, up_scan());

case 'files_delete':   // deletes files from the "not part of this version" list; needs the password
    need_post(); need_admin();
    $b = body(2); need_password((string)($b['password'] ?? ''));
    require_once HUB_CORE . '/lib/update.php';
    $dr = up_delete(is_array($b['paths'] ?? null) ? array_slice($b['paths'], 0, 500) : []);
    hub_act('files_delete', (string)count(is_array($b['paths'] ?? null) ? array_slice($b['paths'], 0, 500) : []) . ' files');
    hub_json(200, $dr);

}
}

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
/* Settings > Backup & Restore > Cloud Backup: an encrypted copy sent to a folder or bucket.
   The core API (web/hub/core/api.php) has made its same-site checks and calls this; each action asks for the login itself and ends the request. */
function api_cloud(string $action): void {
switch ($action) {

/* ---- Settings > Backup & Restore > Cloud Backup (1.77.0): an encrypted copy sent to a WebDAV folder ---- */
case 'cloud_get':
    need_admin(false);
    require_once HUB_CORE . '/lib/cloud.php';
    hub_json(200, cl_view(cl_load()));

case 'cloud_save':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/cloud.php';
    $b = body(); $d = cl_load();
    $type = in_array((string)($b['type'] ?? $d['type']), ['webdav', 's3'], true) ? (string)($b['type'] ?? $d['type']) : 'webdav';
    $url = trim((string)($b['url'] ?? $d['url']));
    if ($url !== '') { [, $why] = $type === 's3' ? cl_s3_endpoint_check($url) : cl_url_check($url); if ($why !== '') hub_json(400, ['ok' => false, 'error' => $why]); }
    $dir = trim((string)($b['dir'] ?? $d['dir']));
    if (cl_dir_parts($dir) === null) hub_json(400, ['ok' => false, 'error' => cl_dir_problem($dir)]);
    $region = trim((string)($b['region'] ?? $d['region'])); $bucket = trim((string)($b['bucket'] ?? $d['bucket']));
    if ($type === 's3') {
        if ($region === '' || !cl_region_ok($region)) hub_json(400, ['ok' => false, 'error' => 'The region looks like us-east-1 or eu-central-1 (letters, numbers and hyphens).']);
        if ($bucket !== '' && !cl_bucket_ok($bucket)) hub_json(400, ['ok' => false, 'error' => 'The bucket name can use lower-case letters, numbers, dots and hyphens only (3 to 63 characters).']);
    }
    if (!empty($b['on']) && !bk_key()) hub_json(400, ['ok' => false, 'error' => 'Cloud Backup is always encrypted: set an encryption passphrase first (Settings, Security, Encryption).'] + cl_view($d));
    $newPass = isset($b['pass']) && $b['pass'] !== '';
    if ($type === $d['type'] && $url !== '' && !$newPass && !cl_pass_fits($d, $type, $url)) hub_json(400, ['ok' => false, 'error' => CL_NEW_SERVER]);
    if ($type !== $d['type'] && !$newPass) { $d['pass'] = ''; $d['user'] = ''; $d['on'] = false; }   // the secret of one kind of server is never sent to the other kind
    $d['type'] = $type; $d['url'] = $url; $d['dir'] = $dir; $d['region'] = $region !== '' ? $region : 'us-east-1'; $d['bucket'] = $bucket;
    if (isset($b['user'])) $d['user'] = substr(trim((string)$b['user']), 0, 200);
    if ($newPass) $d['pass'] = substr((string)$b['pass'], 0, 400);
    if (!empty($b['clearPass'])) { $d['pass'] = ''; $d['on'] = false; }
    $d['on'] = !empty($b['on']) && $d['url'] !== '' && $d['user'] !== '' && $d['pass'] !== '' && ($type !== 's3' || $d['bucket'] !== '');
    $d['every'] = in_array((int)($b['every'] ?? $d['every']), [1, 3, 7], true) ? (int)($b['every'] ?? $d['every']) : 1;
    $d['keep'] = max(1, min(CL_KEEP_MAX, (int)($b['keep'] ?? $d['keep'])));
    $d['check'] = (bool)($b['check'] ?? $d['check']);
    if (!cl_save($d)) hub_json(500, ['ok' => false, 'error' => hub_cant_write(hub_dir('core'))]);
    hub_json(200, cl_view($d));

case 'cloud_clear':   // Disconnect (1.79.6)
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/cloud.php';
    if (!cl_forget()) hub_json(500, ['ok' => false, 'error' => hub_cant_write(hub_dir('core'))]);
    hub_json(200, cl_view(cl_load()) + ['message' => 'Disconnected. The copies already in the cloud were not touched.']);

case 'cloud_list':   // Restore from Cloud (1.79.5): the copies in the saved folder or bucket
    need_admin(false);
    require_once HUB_CORE . '/lib/cloud.php';
    [$ok, $why, $copies] = cl_copies();
    if (!$ok) hub_json(400, ['ok' => false, 'error' => $why]);
    hub_json(200, ['ok' => true, 'copies' => $copies]);

case 'cloud_fetch':   // one copy, still encrypted, to the browser: Import asks for the passphrase there and opens it
    need_admin(false);
    require_once HUB_CORE . '/lib/cloud.php';
    [$ok, $got] = cl_fetch_copy((string)($_GET['name'] ?? ''));
    if (!$ok) hub_json(400, ['ok' => false, 'error' => $got]);
    $size = (int)filesize($got);   // nosemgrep: php.lang.security.injection.tainted-filename.tainted-filename -- $got is our own temp file made by cl_fetch_copy; the name from the browser only picks a listed copy
    header('Content-Type: application/json; charset=utf-8'); header('Content-Length: ' . $size); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
    $fh = @fopen($got, 'rb');   // nosemgrep: php.lang.security.injection.tainted-filename.tainted-filename -- $got is our own temp file made by cl_fetch_copy; the name from the browser only picks a listed copy
    if ($fh) { while (!feof($fh)) { echo fread($fh, 262144); } fclose($fh); }   // nosemgrep: php.lang.security.injection.echoed-request.echoed-request -- the encrypted backup as application/json with nosniff, never shown as a page
    @unlink($got);   // nosemgrep: php.lang.security.injection.tainted-filename.tainted-filename -- $got is our own temp file made by cl_fetch_copy; the name from the browser only picks a listed copy
    exit;

case 'cloud_test':
case 'cloud_run':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/cloud.php';
    $r = $action === 'cloud_test' ? cl_test(body()) : cl_run();
    hub_json($r['ok'] ? 200 : 400, ['ok' => $r['ok'], 'message' => $r['message'], 'error' => $r['ok'] ? '' : $r['message']] + cl_view(cl_load()));

}
}

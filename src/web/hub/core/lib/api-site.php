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
/* What every page asks for: the bar, the app manifest, the changelog, a website's icon, the presets of Tools.
   The core API (web/hub/core/api.php) has made its same-site checks and calls this; each action asks for the login itself and ends the request.
     GET  state                       what the shared bar needs (+ settings when logged in)
     GET  changelog                          the text of web/hub/docs/CHANGELOG.md, for the Changelog section in Settings
     GET  favicon?domain=..&sz=..            Tools > Favicon: a website's icon as a PNG (open to visitors, 60 a visitor per 10 minutes)
     GET  manifest     the web app manifest (public) */
function api_site(string $action, string $method): void {
switch ($action) {

case 'manifest':   // GET: the web app manifest for "Add to Home Screen" (public: name, icons, colours, page names; nothing private)
    if ($method !== 'GET') hub_json(405, ['ok' => false, 'error' => 'Use GET.']);
    header('Content-Type: application/manifest+json; charset=utf-8');
    header('Cache-Control: no-cache');
    echo json_encode(hub_manifest(hub_settings(), hub_site_path((string)($_SERVER['SCRIPT_NAME'] ?? '/web/hub/core/api.php')), HUB_PUBLIC), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit;

case 'sw':   // GET (1.72.0): the service worker of Offline Reading (public: it holds no data; a device registers it only when switched on)
    if ($method !== 'GET') hub_json(405, ['ok' => false, 'error' => 'Use GET.']);
    foreach (hub_sw_headers(hub_site_path((string)($_SERVER['SCRIPT_NAME'] ?? '/web/hub/core/api.php'))) as $h) header($h);
    readfile(HUB_CORE . '/assets/offline-sw.js');
    exit;

case 'state':
    // after the page has its answer: send any Telegram reminders that are due (at most every 10 minutes)
    register_shutdown_function(function () {
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
        else return;   // can't answer first on this server: the cron job does the sending
        try { require_once HUB_CORE . '/lib/notify.php'; nt_tick(); } catch (Throwable $e) {}
        try { require_once HUB_CORE . '/lib/push.php'; pu_tick(); } catch (Throwable $e) {}
    });
    hub_json(200, hub_public_state());

case 'changelog':   // Settings > Updates > What's New: the history of every version (docs/ is closed to browsers, so it is read here, for you only)
    need_admin(false);
    $cl = HUB_DOCS . '/CHANGELOG.md';
    if (!is_file($cl)) hub_json(404, ['ok' => false, 'error' => 'The changelog file is not on your server (web/hub/docs/CHANGELOG.md).']);
    $md = (string)file_get_contents($cl, false, null, 0, 1500000);
    if (!empty($_GET['latest'])) $md = hub_changelog_latest($md);   // Overview's "What's New": the newest version only
    hub_json(200, ['ok' => true, 'version' => HUB, 'md' => $md, 'time' => (int)filemtime($cl)]);

case 'favicon':   // Tools > Favicon: the icon of a website, fetched here because Google's service does not let a browser save its pictures
    if ($method !== 'GET') hub_json(405, ['ok' => false, 'error' => 'Use GET.']);
    $dom = hub_icon_domain($_GET['domain'] ?? ''); $sz = (int)($_GET['sz'] ?? 0);
    if ($dom === null) hub_json(400, ['ok' => false, 'error' => 'Enter a website name like example.com.']);
    if (!in_array($sz, [16, 32, 48, 64, 128, 256, 512], true)) hub_json(400, ['ok' => false, 'error' => 'That size is not offered.']);
    if (!hub_icon_allow()) { header('Retry-After: 600'); hub_json(429, ['ok' => false, 'error' => 'Too many icons in a short time. Try again in a few minutes.']); }
    if (!defined('HUB_TEST_FAVICON') && !function_exists('curl_init')) hub_json(503, ['ok' => false, 'error' => 'This server cannot reach the icon service (PHP has no curl).']);
    @set_time_limit(20);
    $png = hub_icon_fetch($dom, min($sz, 256));   // the service gives at most 256; the browser enlarges it for 512
    if ($png === null) hub_json(502, ['ok' => false, 'error' => 'The icon service did not answer. Try again later.']);
    header('Content-Type: image/png'); header('Content-Length: ' . strlen($png)); header('Cache-Control: public, max-age=86400'); header('X-Content-Type-Options: nosniff');
    echo $png; exit;   // nosemgrep: php.lang.security.injection.echoed-request.echoed-request -- PNG bytes from the icon service, sent as image/png with nosniff, never HTML

case 'presets':   // Tools' saved presets (1.60). GET: all of them; POST {op: add | rename | delete, kind, ...}: one change
    require_once HUB_CORE . '/lib/presets.php';
    if ($method === 'GET') { need_admin(false); hub_json(200, ['ok' => true] + pr_view(pr_load())); }
    need_post(); need_admin();
    [$code, $res] = pr_change(body(1));
    hub_json($code, $res);

}
}

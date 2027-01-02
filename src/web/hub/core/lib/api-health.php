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
/* Settings > Health, and Clean Up.
   The core API (web/hub/core/api.php) has made its same-site checks and calls this; each action asks for the login itself and ends the request. */
function api_health(string $action): void {
switch ($action) {

case 'diag':   // Settings > Health, Check Again: can the server reach other websites? (1.89.1) A press only: opening Health asks nobody
    need_post(); need_admin();
    @set_time_limit(60);
    require_once HUB_CORE . '/lib/health.php';
    hub_json(200, ['ok' => true] + health_reach_test());

/* ---- Health > Clean Up (1.79.0): letting go of what the site has piled up (what there is comes with 'health') ---- */
case 'cleanup_run':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/cleanup.php';
    $kind = (string)(body()['kind'] ?? '');
    if (!in_array($kind, CU_KINDS, true)) hub_json(400, ['ok' => false, 'error' => 'Nothing to clean there.']);
    @set_time_limit(60);
    $r = cu_run($kind);
    hub_act('cleanup', $kind . ': ' . $r['count'] . ' files');
    hub_json(200, ['ok' => true] + $r + ['items' => cu_scan()]);

/* ---- Health ---- */
case 'health':
    need_admin(false);
    require_once HUB_CORE . '/lib/health.php';
    hub_json(200, ['ok' => true] + health_report());

case 'health_verify':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/health.php';
    hub_json(200, ['ok' => true] + health_verify_backup());

case 'health_log_clear':
case 'health_update':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/health.php';
    $b = body();
    if ($action === 'health_log_clear') { if (!health_clear_log((string)($b['file'] ?? ''))) hub_json(400, ['ok' => false, 'error' => 'That log could not be cleared.']); hub_json(200, ['ok' => true]); }
    hub_json(200, ['ok' => true, 'update' => health_check_update(isset($b['url']) ? (string)$b['url'] : null)]);

}
}

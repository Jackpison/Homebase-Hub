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
/**
 * Hub core API (web/hub/core/api.php?action=...)
 *
 *  What each action takes is written at the top of its subject's file (lib/api-<subject>.php); the list of subjects is below.
 *
 * Every POST needs the same-site checks; everything after login also needs X-Hub-CSRF.
 */
require __DIR__ . '/lib/boot.php';
require __DIR__ . '/lib/backup.php';
require_once __DIR__ . '/lib/vault.php';
hub_headers();
header('Content-Type: application/json; charset=utf-8');
hub_same_origin();

$action = (string)($_GET['action'] ?? 'state');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function body(int $maxMB = 1): array {
    $raw = (string)file_get_contents('php://input', false, null, 0, $maxMB * 1048576 + 1);
    if (strlen($raw) > $maxMB * 1048576) hub_json(413, ['ok' => false, 'error' => "That's larger than $maxMB MB."]);
    $j = json_decode($raw, true);
    return is_array($j) ? $j : [];
}
function need_post(): void { global $method; if ($method !== 'POST') hub_json(405, ['ok' => false, 'error' => 'Use POST.']); }
function need_admin(bool $csrf = true): void {
    if (!hub_admin()) hub_json(401, ['ok' => false, 'error' => 'You are logged out. Log in again.']);
    if ($csrf) {
        $t = (string)($_SERVER['HTTP_X_HUB_CSRF'] ?? '');   // header only: a token in the address would end up in server logs
        if ($t === '' || !hash_equals(hub_csrf(), $t)) hub_json(403, ['ok' => false, 'error' => 'Security check failed. Reload the page.']);
    }
}
/** Re-checks the password inside Settings, with the same lockout as the login (so a stolen session can't guess it). */
function need_password(string $pw, string $msg = 'Wrong password.'): array {
    if (($w = hub_rate_wait()) > 0) hub_json(429, ['ok' => false, 'error' => 'Too many wrong tries. Try again in ' . max(1, (int)ceil($w / 60)) . ' minutes.']);
    $a = hub_auth();
    if ($pw === '' || !password_verify($pw, $a['hash'])) { usleep(random_int(300000, 700000)); hub_rate_fail(); hub_json(401, ['ok' => false, 'error' => $msg]); }
    return $a;
}

/* Each subject has its own file, lib/api-<subject>.php, with one function, api_<subject>(). Only the one that is asked for is read. A new action: its name here, its case there. */
const API_ACTIONS = [
    'site' => ['manifest', 'sw', 'state', 'changelog', 'favicon', 'presets'],
    'login' => ['setup', 'login', 'pk_login_begin', 'pk_login_finish', 'login_wait', 'login_code', 'logout'],
    'security' => ['password', 'logoutall', 'twostep_begin', 'twostep_enable', 'twostep_disable', 'recovery_new', 'pk_list',
        'pk_register_begin', 'pk_register_finish', 'pk_rename', 'pk_delete', 'approval', 'approval_on', 'approval_off',
        'approval_untrust', 'activity', 'activity_clear', 'session_revoke'],
    'encryption' => ['bkkey', 'pp_check', 'pp_set', 'pp_clear', 'sv_get', 'sv_save'],
    'notifications' => ['notify', 'notify_save', 'notify_find', 'notify_test', 'notify_run', 'notify_backup', 'notify_today', 'tg_hook', 'push',
        'push_on', 'push_off', 'push_save', 'push_test', 'push_act', 'notelog', 'notelog_add', 'notelog_clear'],
    'settings' => ['settings', 'features_off', 'logo', 'overview'],
    'backup' => ['backup_overview', 'backup', 'restore', 'backup_test', 'version_restore', 'export', 'reset_all'],
    'cloud' => ['cloud_get', 'cloud_save', 'cloud_clear', 'cloud_list', 'cloud_fetch', 'cloud_test', 'cloud_run'],
    'updates' => ['update_status', 'update_chunk', 'update_check', 'gh_check', 'gh_auto', 'gh_install', 'update_cancel', 'update_apply',
        'update_autoundo', 'files_scan', 'files_delete'],
    'health' => ['diag', 'cleanup_run', 'health', 'health_verify', 'health_log_clear', 'health_update'],
];
$subject = '';
foreach (API_ACTIONS as $name => $actions) if (in_array($action, $actions, true)) { $subject = $name; break; }
if ($subject === '') hub_json(400, ['ok' => false, 'error' => 'Unknown action.']);
$part = __DIR__ . '/lib/api-' . $subject . '.php';
// for a moment during an update this file is the new one and its parts are not there yet: the pages try a 503 again by themselves
if (!is_file($part)) { header('Retry-After: 2'); hub_json(503, ['ok' => false, 'error' => 'The site is being updated. Try again in a moment.']); }
require $part;
match ($subject) {
    'site' => api_site($action, $method),
    'login' => api_login($action),
    'security' => api_security($action),
    'encryption' => api_encryption($action),
    'notifications' => api_notifications($action),
    'settings' => api_settings($action),
    'backup' => api_backup($action),
    'cloud' => api_cloud($action),
    'updates' => api_updates($action),
    'health' => api_health($action),
};

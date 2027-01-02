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
/* Settings > Backup & Restore: making, testing and restoring a backup, earlier versions, exports, Start Over.
   The core API (web/hub/core/api.php) has made its same-site checks and calls this; each action asks for the login itself and ends the request.
     GET  backup_overview                    parts, tabs and earlier versions for the Backup panel
     GET  backup?parts=...&links=..&info=..  downloads the backup file  (t = security token)
     POST restore    {backup, pick, mode}
     POST version_restore {app, id} */
/** Earlier versions of every part, newest first. */
function versions_list(): array {
    $map = ['links' => [hub_dir('links') . '/backups', 'bookmarks-*.php'], 'info' => [hub_dir('info') . '/versions', '*.php'],
            'cards' => [hub_dir('cards') . '/versions', '*.php'], 'tasks' => [hub_dir('tasks') . '/versions', '*.php'], 'home' => [hub_dir('home') . '/versions', '*.php']];
    $out = [];
    foreach ($map as $app => [$dir, $pat]) {
        foreach (glob("$dir/$pat") ?: [] as $f) $out[] = ['app' => $app, 'id' => basename($f), 'time' => filemtime($f), 'size' => filesize($f)];
    }
    usort($out, function ($a, $b) { return $b['time'] - $a['time']; });
    return array_slice($out, 0, 80);
}

function api_backup(string $action): void {
switch ($action) {

case 'backup_overview':
    need_admin(false);
    hub_json(200, ['ok' => true, 'parts' => bk_overview(), 'versions' => versions_list()]);

case 'backup':
    need_admin();
    $pick = [];
    $parts = explode(',', (string)($_GET['parts'] ?? implode(',', BK_PARTS)));
    foreach (array_merge(BK_PARTS, BK_OPTIONAL) as $p) if (in_array($p, $parts, true)) $pick[$p] = true;
    foreach (['links', 'info'] as $p) {
        $ids = trim((string)($_GET[$p . '_tabs'] ?? ''));
        if ($ids !== '' && isset($pick[$p])) $pick[$p] = array_values(array_filter(explode(',', $ids), static fn(string $x): bool => $x !== ''));
    }
    if (!$pick) hub_json(400, ['ok' => false, 'error' => 'Pick at least one part.']);
    try { $data = bk_export($pick, !empty($_GET['enc']) && bk_key()); }   // the Telegram bot token only goes into encrypted files
    catch (Exception $e) { hub_json(400, ['ok' => false, 'error' => $e->getMessage()]); }
    $name = preg_replace('/[^a-z0-9]+/', '-', strtolower(hub_settings()['siteName'])) . '-backup-' . (count(array_intersect_key($pick, array_flip(BK_PARTS))) < count(BK_PARTS) || array_filter($pick, 'is_array') ? 'partial-' : '') . date('Y-m-d-His') . '.json';
    $json = json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_PRETTY_PRINT);
    if (!empty($_GET['enc'])) {   // encrypted with the backup passphrase (Backup > Encryption)
        if (!bk_key()) hub_json(400, ['ok' => false, 'error' => 'Set a backup passphrase first (Backup > Encryption).']);
        try { $json = bk_encrypt($json); } catch (Exception $e) { hub_json(500, ['ok' => false, 'error' => $e->getMessage()]); }
        $name = preg_replace('/\.json$/', '.enc.json', $name);
    }
    header('Content-Disposition: attachment; filename="' . $name . '"');
    hub_act('backup', (!empty($_GET['enc']) ? 'downloaded, locked: ' : 'downloaded: ') . implode(', ', array_keys($pick)));
    if (count(array_intersect_key($pick, array_flip(BK_PARTS))) === count(BK_PARTS) && !array_filter($pick, 'is_array')) hub_settings_update(function ($s) { $s['backupLast'] = time(); return $s; });
    echo $json;   // nosemgrep: php.lang.security.injection.echoed-request.echoed-request -- the backup as a JSON download (attachment), never shown as a page
    exit;

case 'restore':
    need_post(); need_admin();
    $b = body(40);
    $parts = bk_normalize($b['backup'] ?? null);
    if (!$parts) hub_json(400, ['ok' => false, 'error' => "This file isn't a site, Links, Info or Cards backup."]);
    $pick = is_array($b['pick'] ?? null) ? $b['pick'] : array_fill_keys(array_keys($parts), true);
    $mode = ($b['mode'] ?? '') === 'merge' ? 'merge' : 'replace';
    try { $done = bk_import($parts, $pick, $mode); }
    catch (Throwable $e) { hub_json(400, ['ok' => false, 'error' => $e->getMessage()]); }
    if (!$done) hub_json(400, ['ok' => false, 'error' => 'Nothing was restored: none of the parts you picked are in this file.']);
    hub_alert('restore', implode(', ', $done));
    hub_json(200, ['ok' => true, 'restored' => $done]);

case 'backup_test':   // Test a Backup (1.89.18): the file is sent the way a restore sends it, every part is opened, nothing is changed
    need_post(); need_admin();
    $parts = bk_normalize(body(40)['backup'] ?? null);
    if (!$parts) hub_json(400, ['ok' => false, 'error' => "This file isn't a site, Links, Info or Cards backup."]);
    hub_json(200, ['ok' => true, 'result' => bk_test($parts), 'now' => array_map(static fn(array $p): string => (string)($p['summary'] ?? ''), bk_overview())]);

case 'version_restore':
    need_post(); need_admin();
    $b = body(); $app = (string)($b['app'] ?? ''); $id = basename((string)($b['id'] ?? ''));
    $where = ['links' => [hub_dir('links') . '/backups', bk_links_file(), '/^bookmarks-[0-9-]+\.php$/'],
              'info'  => [hub_dir('info') . '/versions', hub_jpath(bk_info_file()), '/^[0-9-]+\.php$/'],
              'cards' => [hub_dir('cards') . '/versions', hub_jpath(bk_cards_file()), '/^[0-9-]+\.php$/'],
              'tasks' => [hub_dir('tasks') . '/versions', hub_jpath(bk_tasks_file()), '/^[0-9-]+\.php$/'],
              'home'  => [hub_dir('home') . '/versions', hub_jpath(bk_home_file()), '/^[0-9-]+\.php$/']];
    if (!isset($where[$app]) || !preg_match($where[$app][2], $id) || !is_file($where[$app][0] . '/' . $id)) hub_json(404, ['ok' => false, 'error' => 'That version is gone.']);
    [$dir, $target] = $where[$app];
    // keep what's there now, so this restore can be undone too
    if (is_file($target)) @copy($target, hub_version_path($dir, $app === 'links' ? 'bookmarks-' : ''));   // a free name: never the version being restored
    $content = (string)file_get_contents($dir . '/' . $id);
    if ($app === 'links') {   // an earlier version of this site: Links' encrypted tabs keep the key this site uses now
        $old = hub_read_guarded($dir . '/' . $id); $now = hub_read_guarded($target);
        $curV = hub_norm_vault(is_array($now) ? ($now['settings']['vault'] ?? null) : null);
        if (is_array($old) && $curV) {
            if (!is_array($old['settings'] ?? null)) $old['settings'] = [];
            $old['settings']['vault'] = $curV;
            foreach (['dark', 'light', 'sizes'] as $k) if (array_key_exists($k, $old['settings']) && !$old['settings'][$k]) unset($old['settings'][$k]);
            if (hub_write_guarded($target, $old)) { hub_act('version_restore', $app); hub_json(200, ['ok' => true]); }
        }
    }
    if (!hub_write($target, $content)) hub_json(500, ['ok' => false, 'error' => 'Could not restore.']);
    hub_act('version_restore', $app);
    hub_json(200, ['ok' => true]);

case 'export':   // Settings > Backup > Export Data: one page's own data, to be turned into a CSV or JSON file in the browser
    need_admin(false);
    $ea = (string)($_GET['app'] ?? '');
    $ef = ['links' => hub_dir('links') . '/bookmarks.php', 'cards' => hub_dir('cards') . '/cards.php', 'tasks' => hub_dir('tasks') . '/tasks.php'][$ea] ?? '';
    if ($ef === '') hub_json(400, ['ok' => false, 'error' => 'Choose Links, Cards or Tasks.']);
    hub_json(200, ['ok' => true, 'app' => $ea, 'data' => hub_read_guarded($ef) ?: new stdClass()]);

case 'reset_all':   // Backup > Start Over: everything back to a new site, except your password and two-step login
    need_post(); need_admin();
    $b = body();
    if (($b['confirm'] ?? '') !== 'ERASE') hub_json(400, ['ok' => false, 'error' => 'Type ERASE to confirm.']);
    need_password((string)($b['password'] ?? ''));
    require_once HUB_CORE . '/lib/backup.php';
    $erased = bk_reset_all(); hub_act('reset', 'everything erased');
    hub_json(200, ['ok' => true, 'erased' => $erased]);

}
}

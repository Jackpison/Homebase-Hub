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
/* Saving Settings, the pages that are turned off, the logo, and Overview.
   The core API (web/hub/core/api.php) has made its same-site checks and calls this; each action asks for the login itself and ends the request.
     POST settings   {settings} */
/** Image type from the file's own first bytes (never from what the upload claims). */
function image_ext(string $bin): string {
    if (strncmp($bin, "\x89PNG", 4) === 0) return 'png';
    if (strncmp($bin, "\xFF\xD8\xFF", 3) === 0) return 'jpg';
    if (strncmp($bin, 'GIF8', 4) === 0) return 'gif';
    if (strncmp($bin, 'RIFF', 4) === 0 && substr($bin, 8, 4) === 'WEBP') return 'webp';
    if (strncmp($bin, "\x00\x00\x01\x00", 4) === 0) return 'ico';
    return '';
}

function api_settings(string $action): void {
switch ($action) {

case 'settings':
    need_post(); need_admin();
    $in = body(2)['settings'] ?? null;
    if (!is_array($in)) hub_json(400, ['ok' => false, 'error' => 'Nothing to save.']);
    // only what Settings edits; the backup date and logo always come from the file as it is now
    unset($in['backupLast'], $in['siteMade'], $in['logo']);
    $changed = [];
    unset($in['langMsg']);
    if (($in['lang'] ?? '') === 'auto') $in['langMsg'] = hub_lang_asked((string)($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? ''));   // messages have no browser to ask later
    $s = hub_settings_update(function ($cur) use ($in, &$changed) {
        $changed = [];
        foreach ($in as $k => $v) if (!array_key_exists($k, $cur) || $cur[$k] !== $v) { if ($k !== 'langMsg') $changed[] = (string)$k; }
        return array_replace($cur, $in);
    });
    if ($changed) hub_act('settings', implode(', ', $changed));   // which settings, never their values
    hub_json(200, ['ok' => true, 'state' => array_merge(hub_public_state(), ['siteName' => $s['siteName']])]);

case 'features_off':   // (1.79.0) Settings > Features: {off: ['telegram', 'files', ...]} turns those off for real; the rest stay on
    need_post(); need_admin();
    $off = hub_clean_off(body()['off'] ?? []);
    if (in_array('telegram', $off, true)) { require_once HUB_CORE . '/lib/approval.php'; if (ap_on()) hub_json(400, ['ok' => false, 'error' => 'Telegram Login Approval uses Telegram. Turn it off first (Security, Sign-In), or you could not log in.']); }
    hub_settings_update(function ($s) use ($off) { $s['off'] = $off; return $s; });
    hub_act('features', $off ? 'off: ' . implode(', ', $off) : 'all on');
    hub_json(200, ['ok' => true, 'state' => hub_public_state()]);

case 'logo':   // POST {data: "data:image/png;base64,..."} sets the site logo; POST {remove: true} removes it
    need_post(); need_admin();
    $b = body(1); $s = hub_settings();
    $dir = HUB_MEDIA . '/brand';
    $path = '';
    if (empty($b['remove'])) {
        if (!preg_match('#^data:image/(png|jpeg|webp|gif|x-icon|vnd\.microsoft\.icon);base64,([A-Za-z0-9+/=]+)$#', (string)($b['data'] ?? ''), $m)) hub_json(400, ['ok' => false, 'error' => 'Pick a PNG, JPG, WebP or GIF image.']);
        $bin = base64_decode($m[2], true);
        $ext = $bin === false ? '' : image_ext($bin);
        if ($ext === '' || strlen($bin) > 400000) hub_json(400, ['ok' => false, 'error' => 'That image is not usable (max 400 KB).']);
        if (!is_dir($dir)) @mkdir($dir, 0755, true);
        $path = HUB_LAYOUT_HERE['media'] . '/brand/logo-' . dechex(time()) . bin2hex(random_bytes(2)) . '.' . $ext;
        if (!hub_write(HUB_PUBLIC . '/' . $path, $bin)) hub_json(500, ['ok' => false, 'error' => 'Could not save the logo. PHP cannot write to ' . HUB_LAYOUT_HERE['media'] . '/brand: give that folder write permission (755, or 775) in your hosting file manager.']);
    }
    foreach (glob($dir . '/logo-*') ?: [] as $f) if ($path === '' || basename($f) !== basename($path)) @unlink($f);   // old logos, only now
    hub_settings_update(function ($s) use ($path) { $s['logo'] = $path; return $s; });
    hub_act('logo', $path === '' ? 'removed' : 'changed');
    hub_json(200, ['ok' => true, 'state' => hub_public_state()]);

case 'overview':   // Settings > Overview: where things stand
    need_admin(false);
    require_once HUB_CORE . '/lib/overview.php';
    hub_json(200, hub_overview());

}
}

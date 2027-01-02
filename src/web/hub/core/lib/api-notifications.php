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
/* Settings > Notifications: Telegram and your devices, and the messages kept in Logs.
   The core API (web/hub/core/api.php) has made its same-site checks and calls this; each action asks for the login itself and ends the request.
     GET  push         Notifications on devices: this site's key, the devices and what is sent; POST push_on {sub}, push_off {id}, push_save, push_test {id},
                       push_act {do,id,due} (the Done and Tomorrow buttons on a notification) */
function api_notifications(string $action): void {
switch ($action) {

/* ---- Settings > Notifications: Telegram ---- */
case 'notify':
    need_admin(false);
    require_once HUB_CORE . '/lib/notify.php';
    hub_json(200, nt_view(nt_load()));

case 'notify_save':
case 'notify_find':
case 'notify_test':
case 'notify_run':
case 'notify_backup':
case 'notify_today':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/notify.php';
    $b = body(); $d = nt_load();
    $tok = trim((string)($b['token'] ?? ''));
    if ($tok !== '' && !nt_token_ok($tok)) hub_json(400, ['ok' => false, 'error' => 'That doesn\'t look like a bot token. It looks like 123456789:AAE… and comes from @BotFather.']);
    if ($tok !== '' && $tok !== $d['token']) { $d['token'] = $tok; $d['chat'] = ''; $d['chatName'] = ''; }
    if ($url = nt_site_url()) $d['url'] = $url;
    if ($action === 'notify_save') {
        if (!empty($b['clearToken'])) { $d['token'] = ''; $d['chat'] = ''; $d['chatName'] = ''; $d['on'] = false; }
        if (isset($b['chat'])) { $c = trim((string)$b['chat']); if ($c !== '' && !preg_match('/^-?\d{3,20}$/', $c)) hub_json(400, ['ok' => false, 'error' => 'The chat ID is a number, like 123456789.']); if ($c !== $d['chat']) $d['chatName'] = ''; $d['chat'] = $c; }
        foreach (['on', 'tasks', 'timed', 'backup', 'login', 'secsum', 'bkEnc'] as $k) if (isset($b[$k])) $d[$k] = !empty($b[$k]);
        if (isset($b['bkEvery'])) $d['bkEvery'] = in_array((int)$b['bkEvery'], [0, 1, 3, 7, 14, 30], true) ? (int)$b['bkEvery'] : 0;
        if (isset($b['hour'])) $d['hour'] = max(0, min(23, (int)$b['hour']));
        if ($d['on'] && ($d['token'] === '' || $d['chat'] === '')) $d['on'] = false;
        nt_save_keys($d, NT_USER_KEYS);
        $did = !empty($b['clearToken']) ? 'bot removed' : ($tok !== '' ? 'bot token saved' : (isset($b['chat']) ? 'chat connected' : (isset($b['hour']) ? 'daily message time changed' : (isset($b['on']) ? ($d['on'] ? 'messages on' : 'messages off') : ''))));
        if ($did !== '') hub_act('telegram', $did);
        hub_json(200, nt_view($d));
    }
    if ($d['token'] === '') hub_json(400, ['ok' => false, 'error' => 'Add the bot token first.']);
    if ($action === 'notify_find') {   // the chats that wrote to the bot recently (you send it /start first)
        nt_save_keys($d, NT_USER_KEYS);
        $r = nt_tg($d['token'], 'getUpdates', ['limit' => 50, 'allowed_updates' => ['message']]);
        if (empty($r['ok'])) hub_json(400, ['ok' => false, 'error' => 'Telegram: ' . ($r['description'] ?? 'no answer')]);
        $chats = [];
        foreach ($r['result'] ?? [] as $u) {
            $c = $u['message']['chat'] ?? null; if (!is_array($c) || !isset($c['id'])) continue;
            $chats[(string)$c['id']] = ['id' => (string)$c['id'], 'name' => trim(($c['title'] ?? '') ?: (($c['first_name'] ?? '') . ' ' . ($c['last_name'] ?? '')) . (isset($c['username']) ? ' (@' . $c['username'] . ')' : ''))];
        }
        if (count($chats) === 1) { $one = reset($chats); $d['chat'] = $one['id']; $d['chatName'] = $one['name']; nt_save_keys($d, NT_USER_KEYS); }
        hub_json(200, ['ok' => true, 'chats' => array_values($chats)] + nt_view($d));
    }
    if ($d['chat'] === '') hub_json(400, ['ok' => false, 'error' => 'Find your chat first (send /start to your bot, then click Find My Chat).']);
    if ($action === 'notify_test') {
        $r = nt_send($d, '✅ ' . say('<b>{name}</b>: reminders will arrive in this chat.', ['name' => nt_h(hub_settings()['siteName'])]));
        if (empty($r['ok'])) hub_json(400, ['ok' => false, 'error' => 'Telegram: ' . ($r['description'] ?? 'no answer')]);
        if (isset($b['chatName']) && $d['chatName'] === '') $d['chatName'] = mb_substr(strip_tags((string)$b['chatName']), 0, 80);
        nt_save_keys($d, NT_USER_KEYS); nt_menu($d);
        hub_act('telegram', 'test message sent');
        hub_json(200, ['ok' => true] + nt_view($d));
    }
    if ($action === 'notify_today') {   // Send Today's Tasks Now: the daily list, at once (even when nothing is due)
        $r = nt_send($d, (string)nt_digest($d, true));
        if (empty($r['ok'])) hub_json(400, ['ok' => false, 'error' => 'Telegram: ' . ($r['description'] ?? 'no answer')]);
        hub_act('telegram', 'today\'s tasks sent');
        hub_json(200, ['ok' => true, 'note' => 'Sent. Check Telegram.'] + nt_view($d));
    }
    if ($action === 'notify_backup') {
        @set_time_limit(240); @ignore_user_abort(true);   // finish and remember the backup even if the browser stopped waiting
        $r = nt_backup_send($d); $d = nt_save_keys($d, array_merge(NT_USER_KEYS, ['bkLast', 'bkError']));
        if (empty($r['ok'])) hub_json(400, ['ok' => false, 'error' => 'Telegram: ' . ($r['description'] ?? 'no answer')] + nt_view($d));
        hub_act('backup', 'sent to Telegram');
        hub_json(200, ['ok' => true, 'note' => 'Backup sent. Check Telegram.', 'backupLast' => time()] + nt_view($d));
    }
    $r = nt_run(true);
    hub_json($r['ok'] ? 200 : 400, ['ok' => $r['ok'], 'note' => $r['note'], 'error' => $r['ok'] ? '' : $r['note']] + nt_view(nt_load()));

/* ---- Settings > Notifications: Telegram's instant replies (webhook) ---- */
case 'tg_hook':
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/notify.php';
    $b = body(); $d = nt_load();
    if ($d['token'] === '') hub_json(400, ['ok' => false, 'error' => 'Add the bot token first.']);
    if ($url = nt_site_url()) $d['url'] = $url;
    $r = nt_hook_set($d, !empty($b['on'])); nt_save_keys($d, NT_USER_KEYS);
    if (empty($r['ok'])) hub_json(400, ['ok' => false, 'error' => 'Telegram: ' . ($r['description'] ?? 'no answer')] + nt_view($d));
    if ($d['hook']) nt_menu($d);
    hub_json(200, ['ok' => true] + nt_view($d));

/* ---- Settings > Notifications: your devices (1.89.10) ---- */
case 'push':
    need_admin(false);
    require_once HUB_CORE . '/lib/push.php';
    hub_json(200, pu_view(pu_ready()));

case 'push_on':     // {sub: what the browser gave}: this browser gets notifications
case 'push_off':    // {id}: that device gets no more
case 'push_save':   // {tasks, timed, backup, login, secsum}: what is sent (the hour is saved with notify_save, for both)
case 'push_test':   // {id}: one test to that device
case 'push_act':    // {do: done|tomorrow, id, due}: a button on a notification (from web/hub/share-sw.js)
    need_post(); need_admin($action !== 'push_act');
    if (!hub_csrf_ok()) hub_json(403, ['ok' => false, 'error' => 'Security check failed.']);   // a notification's button has no page, so no token: there the browser itself vouches for this site
    require_once HUB_CORE . '/lib/push.php';
    $b = body(); $pid = (string)($b['id'] ?? '');
    if ($action === 'push_act') {
        if (!preg_match('/^[a-z0-9]{6,16}$/', $pid) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($b['due'] ?? ''))) hub_json(400, ['ok' => false, 'error' => 'That task was not understood.']);
        hub_json(200, ['ok' => true, 'note' => ($b['do'] ?? '') === 'tomorrow' ? nt_bot_snooze($pid, (string)$b['due'], nt_snooze_until(nt_load(), 'tm')) : nt_bot_done($pid, (string)$b['due'], 'paid')]);
    }
    if ($action === 'push_on') {
        if (pu_ready()['key'] === '') hub_json(400, ['ok' => false, 'error' => 'This server cannot send notifications: PHP needs the curl and openssl extensions.']);
        $known = pu_load()['devices'];
        $pid = pu_add((array)($b['sub'] ?? []), (string)($_SERVER['HTTP_USER_AGENT'] ?? ''), act_sid());
        if ($pid === '') hub_json(400, ['ok' => false, 'error' => 'This browser gave an address the site cannot use.']);
        if (!in_array($pid, array_column($known, 'id'), true) && empty($b['again'])) hub_act('push', 'on for ' . nt_device((string)($_SERVER['HTTP_USER_AGENT'] ?? '')));
        hub_json(200, ['id' => $pid] + pu_view(pu_load()));
    }
    if ($action === 'push_off') { pu_drop(function ($x) use ($pid) { return $x['id'] === $pid; }); hub_act('push', 'off for one device'); }
    if ($action === 'push_save') pu_update(function (&$d) use ($b) {
        foreach (PU_FLAGS as $k) if (isset($b[$k])) $d[$k] = !empty($b[$k]);
    });
    if ($action === 'push_test') {
        $r = pu_send(pu_msg(say('Notifications Work'), say('Reminders and alerts will look like this.'), 'web/settings/#notifications', 'test', 600, 'high'), function ($x) use ($pid) { return $x['id'] === $pid; });
        if (!$r['sent']) hub_json(400, ['ok' => false, 'error' => $r['error'] !== '' ? $r['error'] : 'This device is no longer registered. Turn notifications on again.', 'gone' => $r['gone'] > 0] + pu_view(pu_load()));
    }
    hub_json(200, pu_view(pu_load()));

case 'notelog':   // (1.79.12) Logs > Notifications: the messages every device showed
    need_admin(false);
    require_once HUB_CORE . '/lib/notelog.php';
    hub_json(200, ['ok' => true, 'items' => nl_list()]);

case 'notelog_add':   // a logged-in browser sends the messages it showed ({items: [...]}, at most 50)
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/notelog.php';
    $nli = body()['items'] ?? [];
    hub_json(200, ['ok' => true, 'added' => nl_add(is_array($nli) ? $nli : [])]);

case 'notelog_clear':   // Logs > Notifications > Clear for every device
    need_post(); need_admin();
    require_once HUB_CORE . '/lib/notelog.php';
    $before = (int)(body()['before'] ?? 0);   // (1.80.8) with a time (ms): only the lines older than it go
    hub_json(200, ['ok' => true, 'cleared' => $before > 0 ? nl_prune($before) : nl_clear()]);

}
}

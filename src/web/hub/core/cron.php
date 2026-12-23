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
 * The schedule (Settings > Telegram > Run It on a Schedule). Run it every 5 minutes from a cron job in your hosting panel:
 *   php /path/to/site/web/hub/core/cron.php                         (command line, preferred)
 *   curl -s "https://your-site/web/hub/core/cron.php?key=..."        (by address: the key is shown in Settings > Telegram)
 * Each run: new bot messages (when instant replies are off), the calendars you follow in Tasks, then reminders (Telegram and Phone Notifications) and backups.
 */
require __DIR__ . '/lib/notify.php';
if (PHP_SAPI !== 'cli') {
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Robots-Tag: noindex');
    $d = nt_load();
    if (!hash_equals((string)$d['key'], (string)($_GET['key'] ?? ''))) { http_response_code(403); exit("Wrong or missing key.\n"); }
}
@set_time_limit(240);
$out = [];
$tgOff = hub_feature_off('telegram');   // (1.79.0) turned off in Settings > Features: no bot, no reminders, no Telegram backups
if (!$tgOff) try { $n = nt_poll(); if ($n) $out[] = "Bot: $n message" . ($n === 1 ? '' : 's') . '.'; } catch (Throwable $e) { $out[] = 'Bot: ' . $e->getMessage(); }
// (1.72.0) the calendars you follow in Tasks: fetched again every 6 hours (nothing happens while you follow none)
try { require_once HUB_WEB . '/tasks/lib.php'; $n = tasks_subs_tick((string)(hub_settings()['tz'] ?? 'UTC')); if ($n) $out[] = "Calendars: $n fetched."; } catch (Throwable $e) { $out[] = 'Calendars: ' . $e->getMessage(); }
try { require_once __DIR__ . '/lib/ghupdate.php'; gh_tick(); } catch (Throwable $e) { $out[] = 'GitHub check: ' . $e->getMessage(); }   // does nothing unless the daily check was switched on
if (!$tgOff) { $r = nt_run(false); $out[] = $r['note']; } else $out[] = 'Telegram is turned off.';
try { require_once __DIR__ . '/lib/push.php'; if (pu_on()) $out[] = 'Phone Notifications: ' . pu_run()['note']; } catch (Throwable $e) { $out[] = 'Phone Notifications: ' . $e->getMessage(); }
// (1.77.0) Cloud Backup: an encrypted copy sent to your WebDAV folder, once a day at most (nothing happens while it is off)
try { require_once __DIR__ . '/lib/cloud.php'; $c = cl_tick(); if ($c) $out[] = 'Cloud Backup: ' . $c['message']; } catch (Throwable $e) { $out[] = 'Cloud Backup: ' . $e->getMessage(); }
$h = hub_dir('core') . '/cron-last.txt'; @file_put_contents($h, (string)time());   // Health shows when the schedule last ran
echo implode("\n", $out), "\n";

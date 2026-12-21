<?php
declare(strict_types=1);
// 1.86.19: a brand-new site is not told "a backup is due" on its first day. The reminder counts from the last full backup, or else from
// the day the password was first set (siteMade). A site from before 1.86.19 has no siteMade and is due as before. Runs on its own copy
// of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/lib.php';
require $site . '/web/hub/core/lib/boot.php';

$now = 2000000000; $day = 86400;
t('a new site (made today, no backup) is not due', !hub_backup_due(['backupEvery' => 7, 'backupLast' => 0, 'siteMade' => $now - 3600], $now));
t('...six days later it still is not', !hub_backup_due(['backupEvery' => 7, 'backupLast' => 0, 'siteMade' => $now - 6 * $day], $now));
t('...seven days after it was made, with no backup, it is due', hub_backup_due(['backupEvery' => 7, 'backupLast' => 0, 'siteMade' => $now - 7 * $day], $now));
t('a site from before 1.86.19 (no siteMade, no backup) is due, as before', hub_backup_due(['backupEvery' => 7, 'backupLast' => 0], $now));
t('a backup counts from its own day, not the day the site was made', !hub_backup_due(['backupEvery' => 7, 'backupLast' => $now - 2 * $day, 'siteMade' => $now - 90 * $day], $now)
  && hub_backup_due(['backupEvery' => 7, 'backupLast' => $now - 8 * $day, 'siteMade' => $now - 90 * $day], $now));
t('reminders off (0 days) is never due', !hub_backup_due(['backupEvery' => 0, 'backupLast' => 0, 'siteMade' => 0], $now));
t('hub_backup_from: the backup if there is one, else the day the site was made', hub_backup_from(['backupLast' => 5, 'siteMade' => 9]) === 5 && hub_backup_from(['backupLast' => 0, 'siteMade' => 9]) === 9);
$api = (string)file_get_contents($site . '/web/hub/core/api.php');
t('setup writes the day the site was made', strpos($api, "\$s['siteMade'] = time();") !== false);
t('Settings cannot change siteMade (the server keeps it, like backupLast)', strpos($api, "unset(\$in['backupLast'], \$in['siteMade'], \$in['logo'])") !== false);

t('hub_clean_settings keeps siteMade, as a whole number from 0', hub_clean_settings(['siteMade' => '123'])['siteMade'] === 123 && hub_clean_settings(['siteMade' => -5])['siteMade'] === 0);

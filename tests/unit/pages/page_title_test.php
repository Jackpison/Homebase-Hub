<?php
declare(strict_types=1);
// 1.84.14: Tasks and Files have a Page Title in their Settings, as Home, Links, Info and Cards do. The server keeps it as plain text on one
// line, 60 characters at most; anything else is dropped. Runs on its own copy of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/boot.php';
require_once $site . '/web/tasks/lib.php';
require_once $site . '/web/files/lib.php';

/* ---------- Tasks ---------- */
t('Tasks: no title means the default (empty: the page shows "Tasks")', tasks_clean_settings([])['title'] === '');
t('Tasks: a title is kept', tasks_clean_settings(['title' => 'My Bills'])['title'] === 'My Bills');
t('Tasks: spaces around it go, line breaks and tabs become spaces', tasks_clean_settings(['title' => "  Bills\nand\tRent  "])['title'] === 'Bills and Rent');
t('Tasks: 60 characters at most, counted as letters (not bytes)', mb_strlen(tasks_clean_settings(['title' => str_repeat('ä', 90)])['title']) === 60);
t('Tasks: not text (a number, a list) or broken text is dropped',
  tasks_clean_settings(['title' => 42])['title'] === '' && tasks_clean_settings(['title' => ['x']])['title'] === '' && tasks_clean_settings(['title' => "\xC3\x28"])['title'] === '');
t('Tasks: the other settings are unchanged by it', tasks_clean_settings(['title' => 'X', 'week' => 'mon'])['week'] === 'mon');

/* ---------- Files ---------- */
t('Files: no title means the default (empty: the page shows "Files")', fl_settings_clean([])['title'] === '' && fl_settings_default()['title'] === '');
t('Files: a title is kept, trimmed, on one line', fl_settings_clean(['title' => " Family\r\nPhotos "])['title'] === 'Family Photos');
t('Files: 60 characters at most', mb_strlen(fl_settings_clean(['title' => str_repeat('ü', 61)])['title']) === 60);
t('Files: not text or broken text is dropped', fl_settings_clean(['title' => 7])['title'] === '' && fl_settings_clean(['title' => "\xFF"])['title'] === '');
t('Files: saving the title keeps the rest', fl_settings_clean(['title' => 'A', 'trashDays' => 7])['trashDays'] === 7);

/* ---------- the pages show it ---------- */
$tj = (string)file_get_contents($site . '/web/tasks/assets/tasks/20-loading-and-saving.js');
$fj = (string)file_get_contents($site . '/web/files/assets/files.js');
t('the Tasks page names its tab with the title', strpos($tj, 'document.title=SET.title||tr("Tasks")') !== false);
t('the Files page names its tab with the title', strpos($fj, 'document.title = (j.settings && j.settings.title) || tr("Files")') !== false);

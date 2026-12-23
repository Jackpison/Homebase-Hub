<?php
// 1.61.5: a page with nothing on it says what to do and offers the first step (Links, Cards, Files; Tasks already did).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/lib.php';
$src = fn(string $p) => (string)file_get_contents($site . '/web/' . $p);
t('an empty Links tab offers "Add Your First Links" and (1.86.21) "Import From Your Browser" (to a logged-in person only)', str_contains($src('links/assets/links.js'), 'Add Your First Links') && str_contains($src('links/assets/links.js'), 'Import From Your Browser') && preg_match('/S\.auth && !S\.editing \? h\(.div., \{ class: .firstbtns. \}/', $src('links/assets/links.js')) === 1);
t('an empty Cards page offers "Add Your First Card"', str_contains($src('cards/assets/cards.js'), 'Add Your First Card'));
t('an empty Files page offers "Upload Your First File"', str_contains($src('files/assets/files.js'), 'Upload Your First File'));
t('an empty Tasks page already offers its first step', str_contains($src('tasks/assets/tasks.js'), 'No Tasks Yet'));

// 1.89.9: no setup code: a new site only asks for a password, and says nothing about a file
require_once $site . '/web/hub/core/lib/boot.php';
$st = hub_public_state();
t('a new site says it needs setting up, and writes no code file', $st['setup'] === true && !isset($st['setupFile']) && !is_file(hub_dir('core') . '/SETUP-CODE.php'));
$api = (string)file_get_contents($site . '/web/hub/core/api.php'); $su = explode("case 'login':", explode("case 'setup':", $api)[1])[0];
t('setup asks for a password only, refuses when one is set, and is safe when two people press the button at once', !str_contains($su, "\$b['code']") && str_contains($su, 'hub_auth() !== null') && str_contains($su, "hub_auth_file(), 'x'") && str_contains($su, 'HUB_MIN_PASSWORD'));

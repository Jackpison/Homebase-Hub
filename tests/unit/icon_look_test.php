<?php
declare(strict_types=1);
// 1.84.14: Appearance > Look > Icons. The tile (ico, 0 to 6: iPhone and Android are 5 and 6), the shape (ics, 0 to 2) and the line (icw, 0 to 2) are kept with the other
// Look choices in "ui"; 0 is the built-in look and is not stored; anything else is dropped. Runs on its own copy of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/lib.php';
require $site . '/web/hub/core/lib/boot.php';
require_once $site . '/web/hub/core/lib/settings.php';

t('every tile, shape and line choice is kept', hub_clean_ui(['ico' => 6, 'ics' => 2, 'icw' => 2]) === ['ico' => 6, 'ics' => 2, 'icw' => 2] && hub_clean_ui(['ico' => 5])['ico'] === 5);
t('a choice sent as text ("3") is kept as a number', hub_clean_ui(['ico' => '3'])['ico'] === 3);
t('0 (Color, Rounded, Classic) is not stored', hub_clean_ui(['ico' => 0, 'ics' => 0, 'icw' => 0]) === []);
t('a number past the last choice is dropped', hub_clean_ui(['ico' => 7, 'ics' => 3, 'icw' => 9]) === []);
t('not a whole number is dropped', hub_clean_ui(['ico' => 1.5, 'ics' => 'circle', 'icw' => [1], 'x' => 1]) === []);
t('the icon choices sit beside the older Look choices', hub_clean_ui(['btn' => 2, 'ico' => 1]) === ['btn' => 2, 'ico' => 1]);
t('Settings saves them inside ui', hub_clean_settings(['ui' => ['ico' => 2, 'icw' => 1]])['ui'] === ['ico' => 2, 'icw' => 1]);
$js = (string)file_get_contents($site . '/web/hub/core/assets/shell/10-look-before-paint.js');
t('every page puts them on the page before it is drawn', strpos($js, 'ico: 6, ics: 2, icw: 2') !== false);

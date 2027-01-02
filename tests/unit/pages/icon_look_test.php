<?php
declare(strict_types=1);
// 1.84.14: Appearance > Look > Icons. The tile (ico, 0 to 6: iPhone and Android are 5 and 6), the shape (ics, 0 to 2) and the line (icw, 0 to 2) are kept with the other
// Look choices in "ui"; 0 is the built-in look and is not stored; anything else is dropped. Runs on its own copy of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/boot.php';
require_once $site . '/web/hub/core/lib/settings.php';

t('every tile, shape and line choice is kept', hub_clean_ui(['ico' => 6, 'ics' => 2, 'icw' => 2]) === ['ico' => 6, 'ics' => 2, 'icw' => 2] && hub_clean_ui(['ico' => 5])['ico'] === 5);
t('a choice sent as text ("3") is kept as a number', hub_clean_ui(['ico' => '3'])['ico'] === 3);
t('0 (Color, Rounded, Classic) is not stored', hub_clean_ui(['ico' => 0, 'ics' => 0, 'icw' => 0]) === []);
t('a number past the last choice is dropped', hub_clean_ui(['ico' => 9, 'ics' => 3, 'icw' => 9]) === []);
t('(1.87.1) Glass (7) and Neon (8) are kept', hub_clean_ui(['ico' => 7]) === ['ico' => 7] && hub_clean_ui(['ico' => 8]) === ['ico' => 8]);
t('not a whole number is dropped', hub_clean_ui(['ico' => 1.5, 'ics' => 'circle', 'icw' => [1], 'x' => 1]) === []);
t('the icon choices sit beside the older Look choices', hub_clean_ui(['btn' => 2, 'ico' => 1]) === ['btn' => 2, 'ico' => 1]);
t('Settings saves them inside ui', hub_clean_settings(['ui' => ['ico' => 2, 'icw' => 1]])['ui'] === ['ico' => 2, 'icw' => 1]);
$js = (string)file_get_contents($site . '/web/hub/core/assets/shell/10-look-before-paint.js');
t('every page puts them on the page before it is drawn', strpos($js, 'ico: 8, ics: 2, icw: 2') !== false);

/* the bug of 1.84.14: Settings kept its own list of Look choices without the three Icons ones, so choosing Bold showed no Save and was
   never saved. The server, the page look and Settings must name the same choices with the same last number. */
$php = (string)file_get_contents($site . '/web/hub/core/lib/settings.php');
$frame = (string)file_get_contents($site . '/web/hub/core/assets/admin/00-frame.js');
preg_match("/foreach \\(\\['btn' => [^\\]]*\\]/", $php, $m1);
$server = [];
if ($m1) { preg_match_all("/'([a-z]+)' => (\\d+)/", $m1[0], $mm, PREG_SET_ORDER); foreach ($mm as $x) $server[$x[1]] = (int)$x[2]; }
$tops = function (string $src, string $before): array {
    $out = [];
    $i = strpos($src, $before); if ($i === false) return $out;
    if (!preg_match('/\{ btn: [^}]*\}/', substr($src, $i), $m)) return $out;
    preg_match_all('/([a-z]+): (\d+)/', $m[0], $mm, PREG_SET_ORDER); foreach ($mm as $x) $out[$x[1]] = (int)$x[2];
    return $out;
};
$page = $tops($js, 'var UI_TOP =');
$loader = (string)file_get_contents($site . '/web/hub/core/assets/shell/75-settings-loader-and-clicks.js');
preg_match('/function canonUi[^\n]*/', $frame, $cu);
t('the server knows the three Icons choices', ($server['ico'] ?? 0) === 8 && ($server['ics'] ?? 0) === 2 && ($server['icw'] ?? 0) === 2);
t('every page puts the same Look choices on the page as the server keeps', $page === $server, json_encode([$page, $server]) ?: '');
t('Settings has no list of its own: it counts and saves with the same list every page uses (a change shows Save Settings)',
  isset($cu[0]) && strpos($cu[0], 'var top = K.UI_TOP;') !== false && strpos($cu[0], 'btn: 4') === false && strpos($loader, 'UI_TOP: UI_TOP') !== false);

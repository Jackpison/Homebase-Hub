<?php
// 1.84.11: two Links on the same GitHub Pages host (name.github.io/ProjectA, name.github.io/ProjectB) kept ONE icon file, so the last icon fetched
// showed on both. Each project is its own site now; every other host still has one file.
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/boot.php';
require $site . '/web/links/lib.php';
$a = icon_file_key('jackpison.github.io', '/Homebase-Hub'); $b = icon_file_key('jackpison.github.io', '/RcloneExplorer/'); $c = icon_file_key('jackpison.github.io', '/Market-Prism/');
t('three projects on one GitHub Pages host get three different icon files', count(array_unique([$a, $b, $c])) === 3, implode(",", [$a, $b, $c]));
t('the file name is the host and the project, in lower case', $a === 'jackpison.github.io-homebase-hub' && $b === 'jackpison.github.io-rcloneexplorer', "$a $b");
t('the same project in another case, with a sub-page or a trailing slash, is the same file',
    icon_file_key('jackpison.github.io', '/homebase-hub/') === $a && icon_file_key('jackpison.github.io', '/Homebase-Hub/docs/page.html') === $a);
t('the main page of the host has no project in its name', icon_file_key('jackpison.github.io', '/') === 'jackpison.github.io' && icon_file_key('jackpison.github.io') === 'jackpison.github.io');
t('GitLab Pages work the same', icon_file_key('me.gitlab.io', '/proj') === 'me.gitlab.io-proj');
t('any other host keeps one file whatever the path', icon_file_key('example.com', '/a') === 'example.com' && icon_file_key('example.com', '/b/c') === 'example.com');
t('a port is kept; odd characters are replaced', icon_file_key('example.com', '', 8080) === 'example.com_8080' && icon_file_key('jackpison.github.io', '/a b%2F') === 'jackpison.github.io-a_b_2f');
t('a very long project name is cut', strlen(icon_file_key('x.github.io', '/' . str_repeat('a', 300))) <= 60);
// the page script picks its group of links by the same rule
$js = (string)file_get_contents($site . '/web/links/assets/links/30-icons-and-import.js');
t('the page script keys the bulk icon fetch by site and project too', strpos($js, 'const iconKey = ') !== false && strpos($js, 'hs = iconKey(l.url)') !== false);

<?php
// (1.90.0) The language setting: only a language the site has, or "auto"; anything else is English. Every visitor's browser gets it.
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/boot.php';

$in = hub_settings_default();
t('a new site is in English', $in['lang'] === 'en' && hub_clean_settings($in)['lang'] === 'en');
t('settings from before this version stay in English', hub_clean_settings(array_diff_key($in, ['lang' => 1]))['lang'] === 'en');
$ok = true;
foreach ([...HUB_LANGS, 'auto'] as $l) $ok = $ok && hub_clean_settings(['lang' => $l] + $in)['lang'] === $l && ($l === 'auto' || is_file($site . '/web/hub/core/assets/lang/' . $l . '.js'));
t('each language, and "auto", is kept and has its file', $ok && count(HUB_LANGS) >= 20);
foreach (['xx', '../en', 'SV', '', null, ['sv'], 7] as $l) t('not a language: ' . json_encode($l), hub_clean_settings(['lang' => $l] + $in)['lang'] === 'en');
t('visitors get the language with the rest of the look', strpos((string)file_get_contents($site . '/web/hub/core/lib/settings.php'), "'lang' => \$s['lang']") !== false);

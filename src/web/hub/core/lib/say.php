<?php
declare(strict_types=1);
/**
 * The texts the server writes itself, in the site's language (1.90.0): Telegram messages and the bot's answers, notifications on your
 * devices, and what a backup or a login tells you there. The English text is the key, as in the pages (shell/12-language.js):
 *   say('Overdue')                                       the text in the site's language, else the same English
 *   say('{n} Hour|{n} Hours', ['n' => 3])                the form the language uses for that number
 * One file per language, lib/lang/<code>.json, read only here: a browser never gets it. A name, title or note somebody typed is never put
 * through say(); it goes in as {name}. In a Telegram message what is filled in is escaped first (nt_h). Commands and what you type to the
 * bot stay in English, and so do the logs.
 */
require_once __DIR__ . '/boot.php';

/** The language of these texts. "Same as the browser" has no browser here: the one used when that was chosen counts (langMsg). */
function say_lang(): string {
    $s = hub_settings(); $l = $s['lang'] === 'auto' ? $s['langMsg'] : $s['lang'];
    return in_array($l, HUB_LANGS, true) ? $l : 'en';
}
/** The lines of a language file, read once. */
function say_file(string $lang): array {
    static $read = [];
    if ($lang === 'en') return [];
    if (!isset($read[$lang])) { $j = json_decode((string)@file_get_contents(__DIR__ . '/lang/' . $lang . '.json'), true); $read[$lang] = is_array($j) ? $j : []; }
    return $read[$lang];
}
/** Which form of a text with numbers: the rules of each language for whole numbers (Unicode CLDR). */
function say_form(string $lang, int $n): int {
    $n = abs($n); $t = $n % 10; $h = $n % 100;
    switch ($lang) {
        case 'fr': case 'pt-BR': case 'hi': case 'bn': return $n < 2 ? 0 : 1;
        case 'ru': case 'uk': return $t === 1 && $h !== 11 ? 0 : ($t >= 2 && $t <= 4 && ($h < 12 || $h > 14) ? 1 : 2);
        case 'pl': return $n === 1 ? 0 : ($t >= 2 && $t <= 4 && ($h < 12 || $h > 14) ? 1 : 2);
        case 'cs': return $n === 1 ? 0 : ($n >= 2 && $n <= 4 ? 1 : 2);
        case 'ro': return $n === 1 ? 0 : ($n === 0 || ($h >= 1 && $h <= 19) ? 1 : 2);
        case 'id': case 'vi': case 'th': case 'ja': case 'ko': case 'zh-Hans': case 'zh-Hant': return 0;
    }
    return $n === 1 ? 0 : 1;
}
function say(string $text, array $vars = []): string {
    $lang = say_lang(); $own = say_file($lang)[$text] ?? null; $out = $own ?? $text;
    if (isset($vars['n']) && strpos($text, '|') !== false) {
        $f = explode('|', $out);
        $out = $f[min(say_form($own === null ? 'en' : $lang, (int)$vars['n']), count($f) - 1)];
    }
    return (string)preg_replace_callback('/\{(\w+)\}(\.(?!\.))?/', function ($m) use ($vars) {
        if (!isset($vars[$m[1]])) return $m[0];
        $v = (string)$vars[$m[1]];
        return $v . (isset($m[2]) && substr($v, -1) !== '.' ? '.' : '');   // "30. Dez." at the end of a sentence brings its own full stop
    }, $out);
}
/** A date: 'day' Sat, 10 Oct; 'date' Sat, 10 Oct 2026; 'long' Saturday, 10 Oct 2026; 'plain' 10 Oct 2026; 'time' 9:30 PM; 'full' long and time. */
function say_date(string $kind, int $ts): string {
    if ($kind === 'full') return say_date('long', $ts) . ', ' . say_date('time', $ts);
    $L = say_file(say_lang());
    if (!$L) return date(['day' => 'D, j M', 'date' => 'D, j M Y', 'long' => 'l, j M Y', 'plain' => 'j M Y', 'time' => 'g:i A'][$kind], $ts);
    $w = (int)date('w', $ts); $m = (int)date('n', $ts) - 1;
    return strtr($L['_' . $kind], ['{D}' => $L['_short'][$w], '{l}' => $L['_days'][$w], '{j}' => date('j', $ts), '{M}' => ($kind === 'long' ? $L['_monthsLong'] ?? $L['_months'] : $L['_months'])[$m], '{Y}' => (string)((int)date('Y', $ts) + ($L['_era'] ?? 0)),
        '{H}' => date('H', $ts), '{g}' => date('g', $ts), '{i}' => date('i', $ts), '{a}' => $L['_ampm'][(int)date('G', $ts) < 12 ? 0 : 1] ?? '']);
}
/** The name of a weekday, 0 is Sunday. */
function say_day(int $w, bool $short = false): string {
    $L = say_file(say_lang());
    return $L ? ($short ? $L['_namesShort'] ?? $L['_short'] : $L['_names'] ?? $L['_days'])[$w] : date($short ? 'D' : 'l', (int)strtotime('2026-01-04 12:00') + 86400 * $w);
}
/** "Mon, Wed and Fri" */
function say_list(array $names): string {
    [$two, $mid, $end] = say_file(say_lang())['_and'] ?? [' and ', ', ', ' and '];
    $last = array_pop($names);
    return $names ? implode($mid, $names) . (count($names) > 1 ? $end : $two) . $last : (string)$last;
}
/**
 * A finished English message, such as why a backup failed. Settings shows the same ones, so their lines are in its language file
 * (assets/lang/settings); this reads them the way trm() does in the page: the whole line, else the line it was made from ("Saved {name}."),
 * else each sentence on its own. What has no line stays in English.
 */
function say_made(string $msg): string {
    static $files = [];
    $lang = say_lang(); $msg = trim($msg);
    if ($lang === 'en' || $msg === '') return $msg;
    if (!isset($files[$lang])) {
        $all = [];
        foreach (['settings/', ''] as $dir) {
            $t = (string)@file_get_contents(HUB_CORE . '/assets/lang/' . $dir . $lang . '.js'); $a = strpos($t, '{'); $b = strrpos($t, '}');
            if ($a !== false && $b !== false) $all += (array)json_decode(substr($t, $a, $b - $a + 1), true);
        }
        $made = [];
        foreach ($all as $k => $v) {
            $k = (string)$k; $plain = (string)preg_replace('/\{\w+\}/', '', $k);
            if (!is_string($v) || strpos($k, '{') === false || strpos($k, '|') !== false || !preg_match('/[a-z]{3}/i', $plain)) continue;
            $made[$k] = strlen($plain);
        }
        arsort($made); $files[$lang] = [$all, array_keys($made)];
    }
    [$all, $made] = $files[$lang];
    $line = function (string $m) use ($all, $made): ?string {
        if (is_string($all[$m] ?? null)) return strip_tags($all[$m]);
        foreach ($made as $k) {
            preg_match_all('/\{(\w+)\}/', $k, $names);
            $re = '/^' . preg_replace_callback('/\\\\\{(\w+)\\\\\}/', function ($x) { return $x[1] === 'n' ? '(\d+)' : '(.+?)'; }, preg_quote($k, '/')) . '$/su';
            if (!preg_match($re, $m, $g) || preg_match('/[.!?] [A-Z0-9]/', implode("\n", array_slice($g, 1)))) continue;
            $v = array_combine(array_map(function ($x) { return '{' . $x . '}'; }, $names[1]), array_slice($g, 1));
            return strtr(strip_tags($all[$k]), $v);
        }
        return null;
    };
    if (($hit = $line($msg)) !== null) return $hit;
    preg_match_all('/.+?[.!?](?= [A-Z0-9])|.+$/su', $msg, $m);
    return implode(' ', array_map(function ($p) use ($line) { return $line(trim($p)) ?? trim($p); }, $m[0]));
}

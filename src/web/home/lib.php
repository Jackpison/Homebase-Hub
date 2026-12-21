<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli' && isset($_SERVER['SCRIPT_FILENAME']) && @realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) { http_response_code(404); exit; }   // an include file: never run on its own, even where .htaccess is ignored
/* Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */

require_once __DIR__ . '/config.php';

require_once __DIR__ . '/../hub/core/lib/boot.php';   // Hub: shared login + private data folder
define('DATA_DIR', hub_dir('home'));
const SITE_FILE  = DATA_DIR . '/site.json';
const POOL_FILE  = DATA_DIR . '/photos.json';
const CACHE_DIR  = DATA_DIR . '/cache';
const LOCK_FILE  = DATA_DIR . '/refill.lock';
const UPLOAD_DIR = HUB_MEDIA . '/home/uploads';   // your own pictures and videos live in web/hub/media (before 1.29.3 they sat next to the page)
const ICON_DIR   = HUB_MEDIA . '/home/icons';
const PHOTO_DIR  = HUB_MEDIA . '/home/photos';
/** An address, from the start page, for a saved file: "photos/x.jpg" is stored that way, the page finds it in web/hub/media/home. */
function media_url(string $u): string { return preg_match('~^(photos|uploads|icons)/~', $u) ? '../hub/media/home/' . $u : $u; }

const BG_TYPES = [
    'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp',
    'image/gif'  => 'gif', 'image/avif' => 'avif',
    'video/mp4'  => 'mp4', 'video/webm' => 'webm',
];
const PHOTO_TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];

/* Background sources. kw = uses your keywords, key = which API key it needs, video = clips instead of photos. */
const SOURCES = [
    'picsum'        => ['name' => 'Lorem Picsum',                 'about' => 'Random photos'],
    'bing'          => ['name' => 'Bing daily wallpapers',        'about' => 'The latest Bing homepage photos'],
    'wikimedia'     => ['name' => 'Wikimedia picture of the day', 'about' => 'Award-winning photos from Wikimedia Commons'],
    'wallhaven'     => ['name' => 'Wallhaven',                    'about' => 'Community wallpapers matching your keywords', 'kw' => true],
    'unsplash'      => ['name' => 'Unsplash',                     'about' => 'Photos matching your keywords', 'kw' => true, 'key' => 'unsplash'],
    'pixabay'       => ['name' => 'Pixabay photos',               'about' => 'Photos matching your keywords. 1280px, a little soft on big screens', 'kw' => true, 'key' => 'pixabay'],
    'pixabay_video' => ['name' => 'Pixabay videos',               'about' => 'Short looping clips matching your keywords', 'kw' => true, 'key' => 'pixabay', 'video' => true],
];
const API_KEYS = [
    'unsplash' => ['name' => 'Unsplash', 'url' => 'https://unsplash.com/oauth/applications', 'help' => 'Create an app, then copy its Access Key.'],
    'pixabay'  => ['name' => 'Pixabay',  'url' => 'https://pixabay.com/api/docs/',          'help' => 'Log in; your key is shown on that page. Used for photos and videos.'],
];
const ROTATE_CHOICES = [0, 1, 5, 15, 30];
const BG_REMEMBER = 30;   // each browser remembers this many backgrounds it showed last, and shows them again only when nothing else is left
/* The Starter theme: backgrounds that come with the app (web/home/starter/), in the order a new site shows them.
   An entry may be a video with a 'poster' (its still picture); the owner chose photos only, to keep updates small (25 Oct 2026). */
const STARTER = [
    ['file' => 'mountains.jpg',      'type' => 'image', 'credit' => 'Photo from Unsplash', 'poster' => ''],
    ['file' => 'abstract.webp',      'type' => 'image', 'credit' => 'Photo from Unsplash', 'poster' => ''],
    ['file' => 'forest-lake.jpg',    'type' => 'image', 'credit' => 'Photo from Unsplash', 'poster' => ''],
];
// Themes: 'starter', 'online', and "t:<id>" for a theme you made from your uploads.
const MAX_THEMES = 8;
const MAX_THEME_ITEMS = 60;

/* ================= storage ================= */

function ensure_dir(string $dir): void
{
    if (!is_dir($dir)) @mkdir($dir, 0755, true);   // (1.86.20) quiet: a folder PHP cannot make is reported by the save that follows, by name
}
/** Home's data files, through the core's one way of storing data (1.59): guarded JSON, written whole or not at all. */
function read_json(string $file): ?array { return hub_jread($file); }
function write_json(string $file, array $data): void
{
    ensure_dir(dirname($file));
    $json = (string) json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    if (substr($file, 0, strlen(DATA_DIR)) === DATA_DIR && substr($file, -5) === '.json' && strpos($file, '/cache/') === false) { hub_jput($file, $json); return; }
    hub_write($file, $json);   // caches: plain JSON, still written safely (a temporary file, then renamed)
}
function new_id(): string
{
    return bin2hex(random_bytes(5));
}

function default_site(): array
{
    return [
        'title'   => 'Home',
        'icon'    => '',
        'private' => false,   // (1.61.0) Hide From Visitors: visitors get a log-in screen and nothing else
        'linksMoved' => 0,   // when Home's old links (up to 1.50) were copied to Links; 1.53 removed Home's own copy
        'bg' => [
            'sources'      => ['picsum' => true, 'bing' => true, 'wikimedia' => true, 'wallhaven' => true, 'unsplash' => false, 'pixabay' => false, 'pixabay_video' => false],
            'keys'         => ['unsplash' => '', 'pixabay' => ''],
            'query'        => 'mountains, ocean, forest',
            'uploadChance' => 0.35,
            'videoChance'  => 0.3,
            'dim'          => 0.25,
            'motion'       => true,
            'rotate'       => 0,
            'custom'       => [],
            'theme'        => 'starter',   // a new site starts with the Starter photos; the Animated Designs (1.74.0) are one click away in Background
            'tabsOff'      => [],          // (1.83.3) Background tabs switched off: any of animated, sources, uploads (animated also keeps the designs out of the rotation)
            'designs'      => [],          // (1.74.0) per design: ['on' => in the rotation, 'opts' => your options]; missing = on, with the design's own settings
            'starterOff'   => false,
            'themes'       => [],          // your own themes: [{id, name, items: ['uploads/…']}]
        ],
        'panel' => ['opacity' => 0.40, 'blur' => 22, 'tint' => 'light'],
        'widgets' => clean_widgets([]),
    ];
}
function load_site(): array
{
    $s = read_json(SITE_FILE);
    return $s ? clean_site($s) : default_site();
}

/* ================= text helpers ================= */

function str_clip($v, int $max): string
{
    $v = trim(preg_replace('/\s+/u', ' ', (string) $v) ?? '');
    if (function_exists('mb_substr')) return mb_substr($v, 0, $max);
    preg_match('/^.{0,' . $max . '}/us', $v, $m);
    return $m[0] ?? '';
}
function clean_url($v): ?string
{
    $v = trim((string) $v);
    if ($v === '') return null;
    if (!preg_match('~^https?://~i', $v)) $v = 'https://' . $v;
    if (!filter_var($v, FILTER_VALIDATE_URL)) return null;
    return in_array(strtolower((string) parse_url($v, PHP_URL_SCHEME)), ['http', 'https'], true) ? $v : null;
}
function is_icon_path($v): bool
{
    return is_string($v) && (bool) preg_match('~^icons/[a-f0-9]{16}\.(png|jpg|gif|webp|ico)$~', $v);
}
/** "mountains, ocean forest" → ["mountains", "ocean forest"] (max MAX_KEYWORDS). */
function keywords(string $q): array
{
    $out = [];
    foreach (explode(',', $q) as $k) {
        $k = str_clip($k, 40);
        if ($k !== '' && !in_array(strtolower($k), array_map('strtolower', $out), true)) $out[] = $k;
        if (count($out) >= MAX_KEYWORDS) break;
    }
    return $out ?: ['landscape'];
}

/* ================= sanitizing the whole site ================= */

/** One of Home's old links (up to 1.50), made safe: only read to copy it to Links once (home_move_links). */
function clean_link($l): ?array
{
    if (!is_array($l)) return null;
    $url  = clean_url($l['url'] ?? '');
    $name = str_clip($l['name'] ?? '', 60);
    if (!$url) return null;
    if ($name === '') $name = (string) parse_url($url, PHP_URL_HOST);
    $id = preg_match('/^[a-z0-9]{1,16}$/', (string) ($l['id'] ?? '')) ? $l['id'] : new_id();

    $ic   = is_array($l['icon'] ?? null) ? $l['icon'] : [];
    $type = in_array($ic['type'] ?? '', ['auto', 'emoji', 'image'], true) ? $ic['type'] : 'auto';
    $val  = '';
    if ($type === 'emoji') $val = str_clip($ic['value'] ?? '', 8);
    if ($type === 'image') $val = is_icon_path($ic['value'] ?? '') ? $ic['value'] : '';
    if ($type !== 'auto' && $val === '') $type = 'auto';
    return ['id' => $id, 'name' => $name, 'url' => $url, 'icon' => ['type' => $type, 'value' => $val]];
}

function clean_site(array $in): array
{
    $def = default_site();
    $b = is_array($in['bg'] ?? null) ? $in['bg'] : [];
    $sources = [];
    foreach (SOURCES as $k => $_) $sources[$k] = (bool) ($b['sources'][$k] ?? $def['bg']['sources'][$k]);
    foreach (is_array($b['sources'] ?? null) ? $b['sources'] : [] as $k => $v) {
        if (preg_match('/^c[a-z0-9]{4,12}$/', (string) $k)) $sources[$k] = (bool) $v;   // custom sources
    }
    $keys = [];
    foreach (API_KEYS as $k => $_) {
        $keys[$k] = substr(preg_replace('/[^A-Za-z0-9_\-]/', '', (string) ($b['keys'][$k] ?? '')) ?? '', 0, 120);
    }
    $rotate = (int) ($b['rotate'] ?? 0);
    $custom = [];
    foreach (array_slice(is_array($b['custom'] ?? null) ? $b['custom'] : [], 0, MAX_CUSTOM_SOURCES) as $c) {
        if ($cc = clean_custom($c)) $custom[] = $cc;
    }
    $pn = is_array($in['panel'] ?? null) ? $in['panel'] : [];
    return [
        'title'   => str_clip($in['title'] ?? $def['title'], 80) ?: 'Home',
        'icon'    => is_icon_path($in['icon'] ?? '') ? $in['icon'] : '',
        'private' => !empty($in['private']),
        'bg'      => [
            'sources'      => $sources,
            'keys'         => $keys,
            'query'        => implode(', ', keywords((string) ($b['query'] ?? $def['bg']['query']))),
            'uploadChance' => max(0, min(1, (float) ($b['uploadChance'] ?? $def['bg']['uploadChance']))),
            'videoChance'  => max(0, min(1, (float) ($b['videoChance'] ?? $def['bg']['videoChance']))),
            'dim'          => max(0, min(0.8, (float) ($b['dim'] ?? $def['bg']['dim']))),
            'motion'       => (bool) ($b['motion'] ?? true),
            'rotate'       => in_array($rotate, ROTATE_CHOICES, true) ? $rotate : 0,
            'custom'       => $custom,
            'starterOff'   => $starterOff = (bool) ($b['starterOff'] ?? false),
            'themes'       => $themes = clean_themes($b['themes'] ?? []),
            'tabsOff'      => $tabsOff = clean_tabs_off($b['tabsOff'] ?? []),
            'designs'      => clean_designs($b['designs'] ?? []),
            'theme'        => ($themeIn = ((string) ($b['theme'] ?? '') === 'designs' && in_array('animated', $tabsOff, true)) ? 'online' : (string) ($b['theme'] ?? '')) !== '' && theme_ok($themeIn, $starterOff, $themes) ? $themeIn : 'online',
        ],
        'panel' => [
            'opacity' => max(0, min(1, (float) ($pn['opacity'] ?? $def['panel']['opacity']))),
            'blur'    => max(0, min(40, (int) ($pn['blur'] ?? $def['panel']['blur']))),
            'tint'    => in_array($pn['tint'] ?? '', GLASS_TINTS, true) ? $pn['tint'] : 'light',   // 1.51.2: Light (see-through), Dark or Solid
        ],
        'linksMoved' => max(0, (int) ($in['linksMoved'] ?? 0)),
        'widgets' => clean_widgets($in['widgets'] ?? []),
    ];
}

/** What the page sends when you save, made safe: the "moved" mark of Home's old links always stays as saved on the server. */
function site_from_page(array $in, array $cur): array
{
    $in['linksMoved'] = $cur['linksMoved'];
    return clean_site($in);
}

/* ================= widgets (1.51) ================= */

/** The widgets Home can show, in their default order. Private ones load their data only for a logged-in browser. */
const WIDGET_IDS = ['today', 'countdown', 'note', 'tools', 'calendar', 'pad', 'quote', 'worldclock', 'weather', 'bills', 'recent', 'files', 'status', 'most', 'focus', 'habits', 'search', 'year', 'convert'];   // (1.72.0) four; (1.82.6) six more
// Weather stays off until you turn it on and type your town: only then does your server ask Open-Meteo for the forecast.
const WIDGET_ON  = ['today' => true, 'countdown' => true, 'note' => true, 'tools' => true, 'calendar' => true, 'pad' => false,
                    'quote' => true, 'worldclock' => false, 'weather' => false, 'bills' => false, 'recent' => false, 'files' => false, 'status' => false,
                    'most' => false, 'focus' => false, 'habits' => false, 'search' => false, 'year' => false, 'convert' => false];
const WORLD_CLOCKS = 3;                     // places in World Clock
const WIDGET_STYLES = ['dock', 'glance'];
const CARDS_POS = ['bottom', 'left', 'right'];   // (1.82.0) where the Glance cards sit
const CLOCK_POS = ['center', 'left', 'right'];   // (1.82.0) where the clock sits
const GRID_COLS = 24;                              // (1.82.1) the invisible page grid: 24 columns by 16 rows; a free widget sits in one cell
const GRID_ROWS = 16;
const CARD_SCALE = [0.7, 2.0];                    // (1.82.1) how small and how big a card can be made
const CLOCK_SCALE = [0.5, 2.5];
const WIDGET_TINTS = ['glass', 'dark', 'light', 'solid'];   // (1.82.1) Widgets > Look > Card Style: glass follows Settings > Appearance > Glass
const WIDGET_CORNERS = ['round', 'soft', 'square'];
const GLASS_TINTS = ['light', 'dark', 'solid'];   // Home Settings > Glass > Tint   // Glass Dock, or Glance and Expand
const PAD_MAX = 20000;                      // characters kept in the Scratch Pad

/** (1.82.1) A cell of the page grid: whole numbers inside it, or nothing. */
function clean_cell($c): ?array
{
    if (!is_array($c) || !isset($c['x'], $c['y']) || !is_numeric($c['x']) || !is_numeric($c['y'])) return null;
    $o = ['x' => max(0, min(GRID_COLS - 1, (int) round((float) $c['x']))), 'y' => max(0, min(GRID_ROWS - 1, (int) round((float) $c['y'])))];
    $z = clean_scale($c['s'] ?? 1, CARD_SCALE);
    if ($z !== 1.0) $o['s'] = $z;   // (1.82.1) a card you resized
    return $o;
}

/** (1.82.1) A size factor inside its limits, in steps of 0.05; 1 is the usual size. */
function clean_scale($v, array $lim): float
{
    return is_numeric($v) ? round(max($lim[0], min($lim[1], (float) $v)) * 20) / 20 : 1.0;
}

const MAX_LAYOUTS = 6;
/** (1.82.3) Where things sit and how they look: the part of the Widgets settings that a saved layout keeps. */
function clean_layout($in): array
{
    $in = is_array($in) ? $in : [];
    $pp = is_array($in['pos'] ?? null) ? $in['pos'] : [];
    $cards = [];
    foreach (is_array($pp['cards'] ?? null) ? $pp['cards'] : [] as $id => $c) { $c = in_array($id, WIDGET_IDS, true) ? clean_cell($c) : null; if ($c) $cards[$id] = $c; }
    $lk = is_array($in['look'] ?? null) ? $in['look'] : [];
    $hex = fn($v) => preg_match('/^#[0-9a-fA-F]{6}$/', (string) $v) ? strtolower((string) $v) : '';
    $acc = [];
    foreach (is_array($lk['cardAccent'] ?? null) ? $lk['cardAccent'] : [] as $id => $c) if (in_array($id, WIDGET_IDS, true) && $hex($c) !== '') $acc[$id] = $hex($c);   // (1.82.3) a colour for one card
    return [
        'cardsPos' => in_array($in['cardsPos'] ?? '', CARDS_POS, true) ? $in['cardsPos'] : 'bottom',
        'clockPos' => in_array($in['clockPos'] ?? '', CLOCK_POS, true) ? $in['clockPos'] : 'center',
        'pos'      => ['clock' => clean_cell($pp['clock'] ?? null), 'cards' => (object) $cards, 'clockScale' => clean_scale($pp['clockScale'] ?? 1, CLOCK_SCALE)],
        'look'     => ['tint' => in_array($lk['tint'] ?? '', WIDGET_TINTS, true) ? $lk['tint'] : 'glass', 'corner' => in_array($lk['corner'] ?? '', WIDGET_CORNERS, true) ? $lk['corner'] : 'round', 'accent' => $hex($lk['accent'] ?? ''), 'cardAccent' => (object) $acc],
    ];
}

/** Home's widget settings, cleaned: a style, the clock on or off, every known widget once (in your order, unknown ones dropped,
 *  missing ones added at the end), the countdown (a name and a date) and the pinned note (an Info tab and box). */
function clean_widgets($in): array
{
    $in = is_array($in) ? $in : [];
    $list = []; $seen = [];
    foreach (is_array($in['list'] ?? null) ? $in['list'] : [] as $w) {
        $id = is_array($w) ? (string) ($w['id'] ?? '') : '';
        if (!in_array($id, WIDGET_IDS, true) || isset($seen[$id])) continue;
        $seen[$id] = true; $list[] = ['id' => $id, 'on' => (bool) ($w['on'] ?? false)];
    }
    foreach (WIDGET_IDS as $id) if (!isset($seen[$id])) $list[] = ['id' => $id, 'on' => WIDGET_ON[$id]];
    $cd = is_array($in['countdown'] ?? null) ? $in['countdown'] : [];
    $date = (string) ($cd['date'] ?? '');
    $okDate = preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $m) && checkdate((int) $m[2], (int) $m[3], (int) $m[1]);
    $nt = is_array($in['note'] ?? null) ? $in['note'] : [];
    $idOk = fn($v) => is_string($v) && preg_match('/^[A-Za-z0-9_-]{1,40}$/', $v) ? $v : '';
    $zones = [];
    foreach (is_array($in['zones'] ?? null) ? $in['zones'] : [] as $z) {
        $tz = is_array($z) ? (string) ($z['tz'] ?? '') : '';
        if (count($zones) < WORLD_CLOCKS && preg_match('~^(UTC|[A-Z][A-Za-z_]+(/[A-Za-z0-9_+-]+){1,2})$~', $tz))
            $zones[] = ['tz' => $tz, 'name' => str_clip($z['name'] ?? '', 30)];
    }
    $we = is_array($in['weather'] ?? null) ? $in['weather'] : [];
    $lay = clean_layout($in);
    $layouts = [];
    foreach (is_array($in['layouts'] ?? null) ? $in['layouts'] : [] as $l) {   // (1.82.3) saved layouts: a name and the places, sizes and look
        $nm = is_array($l) ? str_clip($l['name'] ?? '', 30) : '';
        if ($nm !== '' && count($layouts) < MAX_LAYOUTS) $layouts[] = ['name' => $nm] + clean_layout($l);
    }
    return [
        'style'     => in_array($in['style'] ?? '', WIDGET_STYLES, true) ? $in['style'] : 'dock',
        'show'      => (bool) ($in['show'] ?? true),   // Widgets > Show Widgets (1.51.1): off hides every widget; the clock has its own switch
        'clock'     => (bool) ($in['clock'] ?? true),
        'cardsPos'  => $lay['cardsPos'],
        'clockPos'  => $lay['clockPos'],
        'list'      => $list,
        'pos'       => $lay['pos'],   // (1.82.1) free places on the page grid; none: the usual layout
        'look'      => $lay['look'],
        'layouts'   => $layouts,
        'countdown' => ['name' => str_clip($cd['name'] ?? '', 40), 'date' => $okDate ? $date : '', 'time' => $okDate && preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', (string) ($cd['time'] ?? '')) ? (string) $cd['time'] : ''],   // (1.79.0) time: optional, for the live seconds
        'note'      => ['tab' => $idOk($nt['tab'] ?? ''), 'box' => $idOk($nt['box'] ?? '')],
        'zones'     => $zones,
        'weather'   => ['town' => str_clip(preg_replace('/\s+/u', ' ', (string) ($we['town'] ?? '')) ?? '', 60), 'unit' => ($we['unit'] ?? '') === 'f' ? 'f' : 'c'],
    ];
}

/* ---------- Weather (off until you turn it on) ----------
   Your server, not the browser, asks Open-Meteo (free, no key): once to find the town, then for the forecast at most every
   30 minutes. Nothing is asked while Weather is off or has no town. The answer is kept in site-data/home/weather.php. */
const WEATHER_TTL = 1800;
function weather_file(): string { return DATA_DIR . '/weather.json'; }
/** WMO weather codes (Open-Meteo) in plain words, and which picture: sun, partly, cloud, fog, rain, snow, storm. */
function weather_text(int $c): array
{
    return match (true) {
        $c === 0 => ['Clear', 'sun'], $c === 1 => ['Mostly clear', 'sun'], $c === 2 => ['Partly cloudy', 'partly'], $c === 3 => ['Cloudy', 'cloud'],
        $c === 45 || $c === 48 => ['Fog', 'fog'],
        $c >= 51 && $c <= 57 => ['Drizzle', 'rain'], $c >= 61 && $c <= 67 => ['Rain', 'rain'], $c >= 80 && $c <= 82 => ['Showers', 'rain'],
        $c >= 71 && $c <= 77 || $c === 85 || $c === 86 => ['Snow', 'snow'],
        $c >= 95 => ['Thunderstorm', 'storm'],
        default => ['Unknown', 'cloud'],
    };
}
/** The place from Open-Meteo's geocoding answer: ['name', 'lat', 'lon'], or null when the town was not found. */
function weather_parse_place(string $json): ?array
{
    $r = json_decode($json, true)['results'][0] ?? null;
    if (!is_array($r) || !is_numeric($r['latitude'] ?? null) || !is_numeric($r['longitude'] ?? null)) return null;
    $name = implode(', ', array_filter([str_clip($r['name'] ?? '', 60), str_clip($r['admin1'] ?? '', 60) ?: str_clip($r['country'] ?? '', 60)]));
    return ['name' => $name, 'lat' => round((float) $r['latitude'], 3), 'lon' => round((float) $r['longitude'], 3)];
}
/** Now and the next three days from Open-Meteo's forecast answer, or null when it is not a forecast. */
function weather_parse_forecast(string $json): ?array
{
    $j = json_decode($json, true);
    $cur = $j['current'] ?? null; $d = $j['daily'] ?? null;
    if (!is_array($cur) || !is_numeric($cur['temperature_2m'] ?? null) || !is_array($d) || !is_array($d['time'] ?? null)) return null;
    $days = [];
    foreach (array_slice($d['time'], 0, 3) as $i => $t) {
        if (!is_string($t) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $t)) continue;
        [$text, $pic] = weather_text((int) ($d['weather_code'][$i] ?? -1));
        $days[] = ['date' => $t, 'max' => (int) round((float) ($d['temperature_2m_max'][$i] ?? 0)), 'min' => (int) round((float) ($d['temperature_2m_min'][$i] ?? 0)), 'text' => $text, 'pic' => $pic];
    }
    [$text, $pic] = weather_text((int) ($cur['weather_code'] ?? -1));
    return ['temp' => (int) round((float) $cur['temperature_2m']), 'text' => $text, 'pic' => $pic, 'day' => !empty($cur['is_day']), 'days' => $days];
}
/**
 * The weather for Home's widget. $w is the widget setting {town, unit}; $fetch(url) returns the body or null (tests pass their own).
 * A fresh saved answer is used as it is; when Open-Meteo can't be reached, an older one is shown with 'stale'.
 */
function weather_get(array $w, ?callable $fetch = null): array
{
    $town = (string) ($w['town'] ?? ''); $unit = ($w['unit'] ?? 'c') === 'f' ? 'f' : 'c';
    if ($town === '') return ['error' => 'Type your town in Edit › Settings › Widgets.'];
    $key = mb_strtolower($town) . '|' . $unit;
    $cache = read_json(weather_file()) ?? [];
    if (($cache['key'] ?? '') === $key && is_array($cache['data'] ?? null) && (int) ($cache['saved'] ?? 0) > time() - WEATHER_TTL) return $cache['data'];
    $fetch ??= function (string $url): ?string { $r = http_get($url, ['Accept: application/json'], 300_000, 10); return isset($r['error']) || $r['status'] !== 200 ? null : $r['body']; };
    $old = fn(string $why) => ($cache['key'] ?? '') === $key && is_array($cache['data'] ?? null) ? $cache['data'] + ['stale' => true] : ['error' => $why];
    $place = ($cache['town'] ?? '') === mb_strtolower($town) && is_array($cache['place'] ?? null) ? $cache['place'] : null;
    if (!$place) {
        $body = $fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&format=json&name=' . rawurlencode($town));
        if ($body === null) return $old('Couldn\'t reach Open-Meteo. Try again later.');
        $place = weather_parse_place($body);
        if (!$place) return ['error' => 'Open-Meteo doesn\'t know the town "' . $town . '". Check the spelling in Edit › Settings › Widgets.'];
    }
    $body = $fetch('https://api.open-meteo.com/v1/forecast?latitude=' . $place['lat'] . '&longitude=' . $place['lon']
        . '&current=temperature_2m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3'
        . ($unit === 'f' ? '&temperature_unit=fahrenheit' : ''));
    $fc = $body === null ? null : weather_parse_forecast($body);
    if (!$fc) return $old('Couldn\'t get the forecast from Open-Meteo. Try again later.');
    $data = $fc + ['place' => $place['name'], 'unit' => $unit === 'f' ? '°F' : '°C', 'saved' => time()];
    write_json(weather_file(), ['key' => $key, 'town' => mb_strtolower($town), 'place' => $place, 'saved' => time(), 'data' => $data]);
    return $data;
}

/** The Scratch Pad: one text, saved by itself while you type (logged in only; stored in site-data/home/pad.php). */
function pad_file(): string { return DATA_DIR . '/pad.json'; }
function pad_read(): array
{
    $p = hub_jread(pad_file()) ?? [];
    return ['text' => is_string($p['text'] ?? null) ? $p['text'] : '', 'saved' => (int) ($p['saved'] ?? 0)];
}
function pad_write(string $text): array
{
    $text = function_exists('mb_substr') ? mb_substr($text, 0, PAD_MAX) : substr($text, 0, PAD_MAX);
    $p = ['text' => str_replace("\r\n", "\n", $text), 'saved' => time()];
    if (!hub_jput(pad_file(), json_encode($p, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE))) throw new RuntimeException(hub_cant_write(dirname(pad_file())));
    return $p;
}

/**
 * Home's links move to Links (1.51): the first time Home loads after the update, every link of Home's two columns is copied once
 * into a "From Home" category at the top of the first tab of Links that is not encrypted (a new tab "From Home" when there is
 * none). Links keeps an earlier version first; uploaded icons are copied to Links' icons; then Home's own copy is removed from
 * site.json (since 1.53; 1.51 and 1.52 kept it, and a site that moved them then loses that copy here, once) and the move is marked
 * (linksMoved). Nothing is lost if anything goes wrong: then nothing is written and it tries again. A 1.50 site that updates
 * straight to 1.53 or later still gets its links moved.
 * Returns how many links were copied (0 when there was nothing to do).
 */
function home_move_links(): int
{
    $raw = read_json(SITE_FILE);
    if (!$raw) return 0;
    if (!empty($raw['linksMoved'])) {   // moved by 1.51 or 1.52: their copy goes now
        if (array_key_exists('columns', $raw)) { unset($raw['columns']); write_json(SITE_FILE, $raw); }
        return 0;
    }
    $links = [];
    foreach (is_array($raw['columns'] ?? null) ? $raw['columns'] : [] as $col)
        foreach (is_array($col) ? $col : [] as $l) if (count($links) < 50 && ($cl = clean_link($l))) $links[] = $cl;
    if (!$links) { $raw['linksMoved'] = time(); unset($raw['columns']); write_json(SITE_FILE, $raw); return 0; }

    $dir = hub_dir('links'); $file = $dir . '/bookmarks.php';
    $lk = @fopen($dir . '/links.lock', 'c'); if (!$lk) return 0;
    flock($lk, LOCK_EX);
    try {
        $data = is_file($file) ? hub_read_guarded($file) : ['settings' => new stdClass(), 'tabs' => []];
        if (!is_array($data) || !is_array($data['tabs'] ?? null)) return 0;   // unreadable: never write over it
        $out = [];
        foreach ($links as $l) {
            $one = ['title' => $l['name'], 'url' => $l['url']];
            if ($l['icon']['type'] === 'image' && is_icon_path($l['icon']['value'])) {
                $name = basename($l['icon']['value']); $to = HUB_MEDIA . '/links/icons';
                if (!is_dir($to)) @mkdir($to, 0755, true);
                if (is_file(ICON_DIR . '/' . $name) && (is_file($to . '/' . $name) || @copy(ICON_DIR . '/' . $name, $to . '/' . $name))) $one['icon'] = 'icons/' . $name;
            }
            $out[] = $one;
        }
        $t = null;
        foreach ($data['tabs'] as $i => $tab) if (is_array($tab) && empty($tab['enc']) && is_array($tab['categories'] ?? null)) { $t = $i; break; }
        if ($t === null) { $data['tabs'][] = ['id' => 'fromhome', 'title' => 'From Home', 'categories' => []]; $t = count($data['tabs']) - 1; }
        $have = [];
        foreach ($data['tabs'][$t]['categories'] as $c) foreach (is_array($c['links'] ?? null) ? $c['links'] : [] as $x) $have[(string) ($x['url'] ?? '')] = true;
        $out = array_values(array_filter($out, fn($x) => !isset($have[$x['url']])));   // already in that tab: not twice
        if ($out) {
            if (is_file($file)) {   // an earlier version first, like every save of Links
                $bd = $dir . '/backups'; if (!is_dir($bd)) @mkdir($bd, 0700, true);
                if (!@copy($file, hub_version_path($bd, 'bookmarks-'))) return 0;
            }
            array_unshift($data['tabs'][$t]['categories'], ['id' => 'fromhome' . substr(new_id(), 0, 4), 'title' => 'From Home', 'col' => 0, 'links' => $out]);
            if (!hub_write_guarded($file, $data)) return 0;
        }
    } finally { flock($lk, LOCK_UN); fclose($lk); }
    $raw['linksMoved'] = time(); unset($raw['columns']);
    write_json(SITE_FILE, $raw);
    return count($out);
}

/* Home, parts 2 to 4: the rest of the engine, loaded in this order (the order the code was in when it was one file). */
require_once __DIR__ . '/lib-sources.php';
require_once __DIR__ . '/lib-files.php';
require_once __DIR__ . '/lib-pool.php';

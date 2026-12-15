<?php
/* Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */
declare(strict_types=1);
if (!defined('DATA_DIR')) { http_response_code(404); exit; }   // only lib.php loads this file

/**
 * Home, part 2 of 4 (split out of lib.php in 1.84.10; lib.php loads it, in this order): custom sources, which background comes next, and the Animated Designs. */

/* ================= custom sources ================= */

/** A custom source: a JSON API (list of photos) or an address that returns a different image each time. */
function clean_custom($c): ?array
{
    if (!is_array($c)) return null;
    $path = fn($v) => substr(preg_replace('/[^A-Za-z0-9_.\-]/', '', (string) $v) ?? '', 0, 80);
    $url = trim((string) ($c['url'] ?? ''));
    $test = str_replace(['{keyword}', '{random}', '{page}', '{width}'], ['x', '1', '1', '1'], $url);
    if (!clean_url($test) || !preg_match('~^https?://~i', $url)) return null;
    $headers = [];
    foreach (preg_split('/\r?\n/', (string) ($c['headers'] ?? '')) as $line) {
        if (preg_match('/^\s*([A-Za-z0-9\-]{1,60})\s*:\s*([^\r\n]{1,400})$/', $line, $m)) $headers[] = $m[1] . ': ' . trim($m[2]);
        if (count($headers) >= 6) break;
    }
    $id = preg_match('/^[a-z0-9]{4,12}$/', (string) ($c['id'] ?? '')) ? $c['id'] : substr(new_id(), 0, 8);
    return [
        'id'      => $id,
        'name'    => str_clip($c['name'] ?? '', 40) ?: 'Custom source',
        'kind'    => ($c['kind'] ?? '') === 'image' ? 'image' : 'json',
        'url'     => substr($url, 0, 600),
        'headers' => implode("\n", $headers),
        'list'    => $path($c['list'] ?? ''),
        'image'   => $path($c['image'] ?? ''),
        'credit'  => $path($c['credit'] ?? ''),
        'link'    => $path($c['link'] ?? ''),
        'type'    => ($c['type'] ?? '') === 'video' ? 'video' : 'image',
    ];
}

/** Built-in sources plus the custom ones, in one list keyed by source id. */
function all_sources(array $site): array
{
    static $memo = [];   // asked many times per page: built once per set of custom sources
    $mk = md5(serialize($site['bg']['custom'] ?? []));
    if (isset($memo[$mk])) return $memo[$mk];
    if (count($memo) > 4) $memo = [];
    $all = SOURCES;
    foreach ($site['bg']['custom'] ?? [] as $c) {
        $all['c' . $c['id']] = [
            'name' => $c['name'], 'custom' => true,
            'about' => ($c['kind'] === 'image' ? 'Image address on ' : 'JSON API on ') . (parse_url(str_replace(['{keyword}', '{random}', '{page}', '{width}'], 'x', $c['url']), PHP_URL_HOST) ?: ''),
            'kw' => str_contains($c['url'], '{keyword}'), 'video' => $c['type'] === 'video',
        ];
    }
    return $memo[$mk] = $all;
}
function custom_def(string $src, array $site): ?array
{
    foreach ($site['bg']['custom'] ?? [] as $c) if ('c' . $c['id'] === $src) return $c;
    return null;
}

function source_ready(string $k, array $site): bool
{
    if (empty($site['bg']['sources'][$k])) return false;
    if (!isset(all_sources($site)[$k])) return false;
    if (!empty(SOURCES[$k]['key'])) return ($site['bg']['keys'][SOURCES[$k]['key']] ?? '') !== '';
    return true;
}
function ready_sources(array $site): array
{
    return array_values(array_filter(array_keys(all_sources($site)), fn($k) => source_ready($k, $site)));
}
function source_target(string $src, array $site): int
{
    return empty(all_sources($site)[$src]['video']) ? PHOTOS_PER_SOURCE : VIDEOS_PER_SOURCE;
}

/** True when some ready source has fewer saved photos than it should (and did not fail in the last 30 minutes). */
function pool_needs_refill(array $site, ?array $pool = null): bool
{
    $pool = $pool ?? pool_load();
    $bySrc = [];
    foreach ($pool['items'] as $i) $bySrc[$i['src'] ?? ''][] = $i;
    foreach (ready_sources($site) as $src) {
        $e = $pool['errors'][$src] ?? null;
        if ($e && ($e['time'] ?? 0) >= time() - 1800) continue;
        $mine = 0;
        foreach ($bySrc[$src] ?? [] as $i) if (pool_item_valid($i, $site)) $mine++;
        if ($mine < source_target($src, $site)) return true;
    }
    return false;
}

/** What visitors receive. No API keys, no admin details. */
function public_payload(): array
{
    $s = load_site();
    $ready = ready_sources($s);
    $pool = pool_load();
    $photos = [];
    $need = false;
    $bySrc = [];
    foreach ($pool['items'] as $i) $bySrc[$i['src'] ?? ''][] = $i;   // grouped once, not scanned again for every source
    foreach ($ready as $src) {
        $mine = array_values(array_filter($bySrc[$src] ?? [], fn($i) => pool_item_valid($i, $s)));
        $e = $pool['errors'][$src] ?? null;
        // short of photos, and not a source that failed in the last 30 minutes
        if (count($mine) < source_target($src, $s) && (!$e || ($e['time'] ?? 0) < time() - 1800)) $need = true;
        foreach ($mine as $i) $photos[] = pool_public($i);
    }
    $theme = $s['bg']['theme'] ?? 'online';
    $uploads = array_map(fn($u) => ['url' => $u['url'], 'type' => $u['type'], 'credit' => 'Your upload', 'own' => true], list_uploads());
    $own = theme_items($theme, $s['bg']['themes'] ?? [], $uploads, $s);
    if ($theme !== 'online' && $theme !== 'mix') { $photos = []; $need = false; }   // Starter and your own themes use only their own backgrounds: nothing is downloaded
    return [
        'title'   => $s['title'],
        'icon'    => '',   // no separate start page icon: the site logo is used
        'private' => !empty($s['private']),
        'panel'   => $s['panel'],
        'clockPos' => $s['widgets']['clockPos'],   // where the clock sits is for everyone too
        'clockCell' => $s['widgets']['pos']['clock'],   // (1.82.1) and its free place on the grid
        'clockScale' => $s['widgets']['pos']['clockScale'],   // and its size
        'clock'   => $s['widgets']['clock'],   // the big clock and greeting are for everyone; the widgets themselves are not
        'bg'      => [
            'uploadChance' => $s['bg']['uploadChance'],
            'videoChance'  => $s['bg']['videoChance'],
            'dim'          => $s['bg']['dim'],
            'motion'       => $s['bg']['motion'],
            'rotate'       => $s['bg']['rotate'],
            'theme'        => $theme,
            'dv'           => (int) @filemtime(__DIR__ . '/designs/manifest.json'),   // changes with a new release: the designs' files are fetched again
            'own'          => $own,   // the theme's backgrounds, in order (empty for Online Photos)
            'photos'       => $photos,
            'refill'       => $need,
        ],
        'uploads'     => $uploads,
        'hasPassword' => hub_auth() !== null,
        'widgets'     => hub_admin() ? $s['widgets'] : null,   // which widgets, and their countdown and note: only for a logged-in browser
    ];
}

/* ================= which background next ================= */

/** Your own themes, cleaned: an id, a name, and uploads that still exist (a deleted upload drops out of every theme). */
function clean_themes($in): array
{
    $out = []; $ids = [];
    foreach (is_array($in) ? array_slice($in, 0, MAX_THEMES) : [] as $t) {
        if (!is_array($t) || !preg_match('/^[a-f0-9]{8}$/', (string) ($t['id'] ?? '')) || isset($ids[$t['id']])) continue;
        $items = [];
        foreach (is_array($t['items'] ?? null) ? $t['items'] : [] as $u) {
            if (is_string($u) && preg_match('~^design:[a-z0-9-]{3,30}$~', $u) && isset(designs_registry()[substr($u, 7)]) && !in_array($u, $items, true)) $items[] = $u;   // (1.74.0) an animated design in a theme
            if (is_string($u) && preg_match('~^uploads/[a-f0-9]{16}\.(jpg|png|webp|gif|avif|mp4|webm)$~', $u) && is_file(UPLOAD_DIR . '/' . substr($u, 8)) && !in_array($u, $items, true)) $items[] = $u;
            if (count($items) >= MAX_THEME_ITEMS) break;
        }
        $ids[$t['id']] = true;
        $out[] = ['id' => $t['id'], 'name' => str_clip($t['name'] ?? '', 40) ?: 'My Theme', 'items' => $items];
    }
    return $out;
}
/** Whether a theme value names one that exists: Starter (unless removed), Online Photos, or one of your own ("t:<id>"). */
function theme_ok(string $theme, bool $starterOff, array $themes): bool
{
    if ($theme === 'starter') return !$starterOff;
    if ($theme === 'online' || $theme === 'mix') return true;   // (1.74.1) Mix Everything: Starter (if kept), your uploads, the designs and the online photos together
    if ($theme === 'designs') return designs_registry() !== [];
    return str_starts_with($theme, 't:') && in_array(substr($theme, 2), array_column($themes, 'id'), true);
}
/** The backgrounds of the theme in use: Starter's own plus your uploads, or the uploads you chose for your theme. */
function theme_items(string $theme, array $themes, array $uploads, array $site = []): array
{
    if ($theme === 'starter') return array_merge(starter_list(), $uploads);
    if ($theme === 'designs') return designs_items($site);
    if ($theme === 'mix') return array_merge(empty($site['bg']['starterOff']) ? starter_list() : [], $uploads, designs_items($site));
    if (!str_starts_with($theme, 't:')) return [];
    foreach ($themes as $t) if ('t:' . $t['id'] === $theme) {
        $byUrl = array_column($uploads, null, 'url');
        return array_values(array_filter(array_map(fn($u) => str_starts_with($u, 'design:') ? design_item(substr($u, 7), $site) : ($byUrl[$u] ?? null), $t['items'])));
    }
    return [];
}

/* ================= animated designs (1.74.0) =================
   Backgrounds drawn live in the browser (React Bits components, run without React): the list, their settings and the limits of each
   option are in designs/designs.json; the code of each is designs/<id>.js, loaded only for the one on screen. */
function designs_registry(): array
{
    static $r = null;
    if ($r === null) { $j = json_decode((string) @file_get_contents(__DIR__ . '/designs/designs.json'), true); $r = is_array($j) ? $j : []; }
    return $r;
}
function design_hex($v): ?string { return is_string($v) && preg_match('/^#[0-9a-fA-F]{6}$/', $v) ? strtolower($v) : null; }
/** Your options for one design: only the ones it lists, each inside its limits (a colour, 1 to max colours, a number on its step, one of its choices). */
function design_clean_opts(string $id, $in): array
{
    $out = []; $in = is_array($in) ? $in : [];
    foreach (designs_registry()[$id]['options'] ?? [] as $o) {
        $k = $o['k']; if (!array_key_exists($k, $in)) continue;
        $v = $in[$k];
        if ($o['type'] === 'color') { if (($c = design_hex($v)) !== null) $out[$k] = $c; }
        elseif ($o['type'] === 'colors') {
            $l = array_values(array_filter(array_map('design_hex', is_array($v) ? array_slice($v, 0, (int) $o['max']) : [])));
            if ($l) $out[$k] = $l;
        } elseif ($o['type'] === 'range') {
            if (is_numeric($v)) { $n = max($o['min'], min($o['max'], (float) $v)); $out[$k] = round(round(($n - $o['min']) / $o['step']) * $o['step'] + $o['min'], 4) + 0; }
        } elseif ($o['type'] === 'choice') { if (is_string($v) && in_array($v, $o['choices'], true)) $out[$k] = $v; }
    }
    return $out;
}
/** (1.83.3) Background tabs the person switched off: only animated, sources and uploads, each once, in that order. */
function clean_tabs_off($in): array
{
    $in = is_array($in) ? $in : [];
    return array_values(array_filter(['animated', 'sources', 'uploads'], fn($t) => in_array($t, $in, true)));
}
function clean_designs($in): array
{
    $out = [];
    foreach (is_array($in) ? $in : [] as $id => $d) {
        if (!is_string($id) || !isset(designs_registry()[$id]) || !is_array($d)) continue;
        $removed = ($d['removed'] ?? false) === true;   // (1.83.3) a removed design is out of the list and out of the rotation until it is restored
        $out[$id] = ['on' => !$removed && ($d['on'] ?? true) !== false, 'opts' => design_clean_opts($id, $d['opts'] ?? [])] + ($removed ? ['removed' => true] : []);
    }
    return $out;
}
/** One design as a background the page can show: the design's own settings with your options on top. */
function design_item(string $id, array $site): ?array
{
    $d = designs_registry()[$id] ?? null; if (!$d) return null;
    $mine = $site['bg']['designs'][$id]['opts'] ?? [];
    return ['url' => 'design:' . $id, 'type' => 'design', 'credit' => 'From React Bits', 'link' => $d['link'], 'src' => 'design',
            'design' => ['id' => $id, 'props' => array_merge($d['defaults'], design_clean_opts($id, $mine)), 'desktop' => (bool) $d['desktop'], 'gpu' => (string) $d['gpu'],
                         'still' => (bool) $d['still'], 'dpr' => (bool) $d['dpr']]];
}
/** The Animated Designs theme: every design that is on (all of them until you switch one off), in the list's order. */
function designs_items(array $site): array
{
    $out = [];
    if (in_array('animated', $site['bg']['tabsOff'] ?? [], true)) return [];   // (1.83.3) Animated Designs switched off in Background
    foreach (array_keys(designs_registry()) as $id) {
        if (($site['bg']['designs'][$id]['on'] ?? true) === false) continue;
        if ($i = design_item($id, $site)) $out[] = $i;
    }
    return $out;
}

/** The Starter theme's backgrounds whose files are here (a video arrives one release after its still picture). */
function starter_list(): array
{
    $out = [];
    foreach (STARTER as $i) {
        if (!is_file(__DIR__ . '/starter/' . $i['file'])) continue;
        $o = ['url' => 'starter/' . $i['file'], 'type' => $i['type'], 'credit' => $i['credit'], 'link' => '', 'src' => 'starter'];
        if ($i['poster'] !== '' && is_file(__DIR__ . '/starter/' . $i['poster'])) $o['poster'] = 'starter/' . $i['poster'];
        $out[] = $o;
    }
    return $out;
}

/** A short tag for a background's address (FNV-1a, 32 bits, hex). app.js has the same one (bgTag), so both remember the same pictures. */
function bg_tag(string $url): string
{
    $h = 0x811c9dc5;
    foreach (unpack('C*', $url) ?: [] as $b) { $h ^= $b; $h = ($h * 0x01000193) & 0xFFFFFFFF; }
    return dechex($h);
}
/** The tags in the hl_seen cookie (oldest first, newest last), at most BG_REMEMBER. */
function bg_seen_list(string $cookie): array
{
    $t = array_values(array_filter(explode('.', $cookie), fn($x) => (bool) preg_match('/^[0-9a-f]{1,8}$/', $x)));
    return array_slice($t, -BG_REMEMBER);
}
/** A background from $list this browser has not seen lately; when it has seen them all, the one it saw longest ago. */
function bg_pick_fresh(array $list, array $seen): ?array
{
    if (!$list) return null;
    $pos = array_flip($seen);
    $fresh = array_values(array_filter($list, fn($i) => !isset($pos[bg_tag((string) $i['url'])])));
    if ($fresh) return $fresh[array_rand($fresh)];
    usort($list, fn($a, $b) => $pos[bg_tag((string) $a['url'])] <=> $pos[bg_tag((string) $b['url'])]);
    return $list[0];
}

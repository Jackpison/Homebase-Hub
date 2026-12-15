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
 * Home, part 3 of 4 (split out of lib.php in 1.84.10; lib.php loads it, in this order): file types, reaching other websites, and the lists of photos each source gives. */

/* ================= files ================= */

function detect_mime(string $path): string
{
    $head = (string) file_get_contents($path, false, null, 0, 16);
    if (substr($head, 0, 4) === "\x00\x00\x01\x00") return 'image/x-icon';
    if (class_exists('finfo')) return (string) (new finfo(FILEINFO_MIME_TYPE))->file($path);
    if (function_exists('mime_content_type')) return (string) mime_content_type($path);
    $img = @getimagesize($path);
    if ($img && !empty($img['mime'])) return $img['mime'];
    if (substr($head, 4, 4) === 'ftyp') return 'video/mp4';
    if (substr($head, 0, 4) === "\x1A\x45\xDF\xA3") return 'video/webm';
    return 'application/octet-stream';
}

/** "8M" / "2G" / "512K" (php.ini sizes) -> bytes; 0 = no limit */
function ini_bytes(string $v): int
{
    $v = trim($v); if ($v === '' || $v === '-1') return 0;
    $n = (float) $v; $u = strtolower(substr($v, -1));
    return (int) ($n * (['g' => 1073741824, 'm' => 1048576, 'k' => 1024][$u] ?? 1));
}
/**
 * The biggest piece one request may carry on this server: the smaller of upload_max_filesize and post_max_size,
 * minus room for the rest of the request. Bigger files are sent in pieces of this size (upload_chunk).
 */
function upload_piece_bytes(): int
{
    $lims = array_filter([ini_bytes((string) ini_get('upload_max_filesize')), ini_bytes((string) ini_get('post_max_size'))]);
    $max = $lims ? min($lims) : 8 * 1048576;
    return max(256 * 1024, min(8 * 1048576, $max - 128 * 1024));
}
/** A request bigger than post_max_size arrives with no fields and no files at all: say so plainly. */
function upload_too_big_for_host(): bool
{
    $post = ini_bytes((string) ini_get('post_max_size'));
    return $post > 0 && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > $post;
}
function list_uploads(): array
{
    if (!is_dir(UPLOAD_DIR)) return [];
    $exts = array_values(BG_TYPES);
    $out = [];
    foreach (scandir(UPLOAD_DIR) as $f) {
        if (!preg_match('/^[a-f0-9]{16}\.([a-z0-9]+)$/', $f, $m) || !in_array($m[1], $exts, true)) continue;
        $out[] = [
            'file' => $f, 'url' => 'uploads/' . $f,
            'type' => in_array($m[1], ['mp4', 'webm'], true) ? 'video' : 'image',
            'time' => filemtime(UPLOAD_DIR . '/' . $f),
        ];
    }
    usort($out, fn($a, $b) => $b['time'] <=> $a['time']);
    return $out;
}

function prune_icons(array $site): void
{
    if (!is_dir(ICON_DIR)) return;
    if (empty((read_json(SITE_FILE) ?? [])['linksMoved'])) return;   // Home's old links are not in Links yet: their icons are still needed
    $used = [$site['icon']];
    foreach (scandir(ICON_DIR) as $f) {
        if (!preg_match('/^[a-f0-9]{16}\.[a-z]+$/', $f)) continue;
        if (!in_array('icons/' . $f, $used, true) && filemtime(ICON_DIR . '/' . $f) < time() - 3600) @unlink(ICON_DIR . '/' . $f);
    }
}

/* ================= outbound HTTP ================= */

/**
 * GET a web address → ['status', 'body', 'url', 'type'] or ['error' => message], through the site's one checked fetcher
 * (hub_fetch in core/boot.php: public internet only, every redirect checked). By default the answer comes back in ['body'] (held
 * in memory, so keep $maxBytes small). With $saveTo it is written straight into that file instead, as it arrives, and ['body'] is
 * empty: a 25 MB photo or a 32 MB clip then never sits in PHP's memory.
 */
function http_get(string $url, array $headers = [], int $maxBytes = 2_000_000, int $timeout = 12, ?string $saveTo = null): array
{
    // Only a plain download (no API key in a header) may be retried without checking the https certificate; hub_fetch also
    // never does it for an address with a key in it.
    $plain = !preg_grep('/^(?!accept:)/i', $headers);
    $r = hub_fetch($url, ['headers' => $headers, 'ua' => 'HomeLinks/3.0 (personal start page; https://' . ($_SERVER['HTTP_HOST'] ?? 'localhost') . ')',
        'max' => $maxBytes, 'timeout' => $timeout, 'save' => $saveTo, 'insecure' => $plain]);
    return isset($r['error']) ? ['error' => $r['error']] : $r;
}

/** GET JSON → [data|null, error|null] with a readable error. */
function http_json(string $url, array $headers = [], int $timeout = 25): array
{
    $r = http_get($url, array_merge(['Accept: application/json'], $headers), 6_000_000, $timeout);
    if (isset($r['error'])) return [null, $r['error']];
    $j = json_decode($r['body'], true);
    if ($r['status'] !== 200) {
        $msg = $j['error']['message'] ?? $j['error']['code'] ?? $j['msg'] ?? $j['errors'][0] ?? $j['error'] ?? null;
        $hint = [401 => 'key rejected', 403 => 'access refused; check the API key if this source uses one', 429 => 'rate limit reached, try later'][$r['status']] ?? '';
        return [null, 'HTTP ' . $r['status'] . ($hint ? " ($hint)" : '') . (is_string($msg) ? ': ' . str_clip($msg, 120) : '')];
    }
    return is_array($j) ? [$j, null] : [null, 'Unexpected reply'];
}

/* ================= source lists ================= */

/**
 * Candidates from a source: list of [url, alt?, credit, link, kw, type, ping?] and an error string.
 * Lists are cached so APIs are only asked occasionally.
 */
function source_list(string $src, array $site, string $kw): array
{
    if ($src === 'picsum') {
        $items = [];
        for ($i = 0; $i < 6; $i++) {
            $items[] = ['url' => 'https://picsum.photos/' . PHOTO_MAX_WIDTH . '/' . (int) round(PHOTO_MAX_WIDTH * 9 / 16) . '?random=' . bin2hex(random_bytes(4)),
                        'credit' => 'Photo from Lorem Picsum', 'link' => 'https://picsum.photos', 'kw' => '', 'type' => 'image', 'unique' => '1'];
        }
        return [$items, null];
    }
    if ($c = custom_def($src, $site)) return custom_list($c, $kw);
    $keyName = SOURCES[$src]['key'] ?? '';
    $key = $keyName ? ($site['bg']['keys'][$keyName] ?? '') : '';
    $ttl = ['bing' => 21600, 'wikimedia' => 86400, 'wallhaven' => 3600, 'unsplash' => 3600, 'pixabay' => 86400, 'pixabay_video' => 86400][$src] ?? 3600;
    $file = CACHE_DIR . '/' . $src . '-' . substr(md5($kw . '|' . $key), 0, 10) . '.json';
    $cache = read_json($file);
    if ($cache && ($cache['time'] ?? 0) > time() - $ttl && !empty($cache['items'])) return [$cache['items'], null];

    $items = []; $err = null;
    $big = function_exists('imagecreatefromjpeg'); // can we shrink large originals?

    switch ($src) {
        case 'bing':
            foreach ([0, 8] as $idx) {
                [$j, $e] = http_json("https://www.bing.com/HPImageArchive.aspx?format=js&idx=$idx&n=8&mkt=en-US");
                $err = $err ?? $e;
                foreach ($j['images'] ?? [] as $im) {
                    if (empty($im['urlbase'])) continue;
                    $items[] = [
                        'url'    => 'https://www.bing.com' . $im['urlbase'] . ($big ? '_UHD.jpg' : '_1920x1080.jpg'),
                        'alt'    => 'https://www.bing.com' . $im['urlbase'] . '_1920x1080.jpg',
                        'credit' => str_clip(preg_replace('/\s*\(©.*\)$/', '', (string) ($im['copyright'] ?? 'Bing')), 90),
                        'link'   => (string) ($im['copyrightlink'] ?? 'https://www.bing.com'),
                    ];
                }
            }
            if ($items) $err = null;
            break;

        case 'wikimedia':
            for ($i = 0; $i < 8; $i++) {
                $d = date('Y/m/d', time() - random_int(1, 730) * 86400);
                [$j, $e] = http_json("https://en.wikipedia.org/api/rest_v1/feed/featured/$d", [], 15);
                if (!$j) [$j, $e] = http_json("https://api.wikimedia.org/feed/v1/wikipedia/en/featured/$d", [], 15);
                if (!$j) { $err = $e; continue; }
                $im = $j['image'] ?? null;
                $w = (int) ($im['image']['width'] ?? 0); $h = (int) ($im['image']['height'] ?? 1);
                $orig = (string) ($im['image']['source'] ?? '');
                $thumb = (string) ($im['thumbnail']['source'] ?? '');
                if (!$im || !$orig || $w < 1600 || $w / max(1, $h) < 1.25) continue;
                // Wikimedia only serves standard thumbnail widths (1280, 1920, 3840…).
                $step = ($big && $w >= 3840) ? 3840 : ($w >= 1920 ? 1920 : 0);
                $re = '~/\d+px-([^/]+)$~';
                $items[] = [
                    'url'    => ($step && preg_match($re, $thumb)) ? preg_replace($re, '/' . $step . 'px-$1', $thumb) : $orig,
                    'alt'    => ($w >= 1920 && preg_match($re, $thumb)) ? preg_replace($re, '/1920px-$1', $thumb) : $orig,
                    'credit' => 'Wikimedia Commons: ' . str_clip(strip_tags(html_entity_decode((string) ($im['artist']['text'] ?? $im['description']['text'] ?? ''), ENT_QUOTES)), 70),
                    'link'   => (string) ($im['file_page'] ?? 'https://commons.wikimedia.org'),
                ];
            }
            if ($items) $err = null;
            elseif (!$err) $err = 'No landscape photos on the days checked. It will try other days next time.';
            break;

        case 'wallhaven':
            $q = $kw !== '' ? '&q=' . urlencode($kw) : '';
            [$j, $err] = http_json('https://wallhaven.cc/api/v1/search?categories=100&purity=100&sorting=random&atleast=1920x1080&ratios=16x9,16x10,21x9&seed=' . bin2hex(random_bytes(3)) . $q);
            foreach ($j['data'] ?? [] as $im) {
                if (empty($im['path']) || ($im['file_size'] ?? 0) > 15_000_000 || ($im['dimension_x'] ?? 0) > 6000) continue;
                $items[] = ['url' => (string) $im['path'], 'credit' => 'Wallpaper from Wallhaven', 'link' => (string) ($im['url'] ?? 'https://wallhaven.cc')];
            }
            if (!$items && !$err) $err = "Wallhaven found nothing for “{$kw}”.";
            break;

        case 'unsplash':
            [$j, $err] = http_json('https://api.unsplash.com/photos/random?count=30&orientation=landscape&content_filter=high&query=' . urlencode($kw ?: 'landscape'),
                ['Authorization: Client-ID ' . $key, 'Accept-Version: v1']);
            foreach (is_array($j) ? $j : [] as $im) {
                if (empty($im['urls']['raw'])) continue;
                $items[] = [
                    'url'    => $im['urls']['raw'] . '&w=' . PHOTO_MAX_WIDTH . '&q=80&fm=jpg&fit=max',
                    'credit' => 'Photo by ' . ($im['user']['name'] ?? 'Unknown') . ' on Unsplash',
                    'link'   => ($im['user']['links']['html'] ?? 'https://unsplash.com') . '?utm_source=home_links&utm_medium=referral',
                    'ping'   => $im['links']['download_location'] ?? '',
                ];
            }
            if (!$items && !$err) $err = "Unsplash found nothing for “{$kw}”.";
            break;

        case 'pixabay':
            [$j, $err] = http_json('https://pixabay.com/api/?image_type=photo&orientation=horizontal&min_width=1920&safesearch=true&order=popular&per_page=60&page=' . random_int(1, 3)
                . '&key=' . urlencode($key) . '&q=' . urlencode($kw));
            foreach ($j['hits'] ?? [] as $im) {
                if (empty($im['largeImageURL'])) continue;
                $items[] = ['url' => (string) $im['largeImageURL'], 'credit' => 'Photo by ' . ($im['user'] ?? 'Unknown') . ' on Pixabay', 'link' => (string) ($im['pageURL'] ?? 'https://pixabay.com')];
            }
            if (!$items && !$err) $err = "Pixabay found no photos for “{$kw}”.";
            break;

        case 'pixabay_video':
            [$j, $err] = http_json('https://pixabay.com/api/videos/?video_type=film&safesearch=true&order=popular&per_page=60&page=' . random_int(1, 3)
                . '&key=' . urlencode($key) . '&q=' . urlencode($kw));
            foreach ($j['hits'] ?? [] as $v) {
                $d = (int) ($v['duration'] ?? 0);
                if ($d < 4 || $d > VIDEO_MAX_SECONDS) continue;
                // Pick the best rendition that is at most 1920px wide and under 30 MB.
                $best = null;
                foreach (['large', 'medium', 'small'] as $q) {
                    $r = $v['videos'][$q] ?? null;
                    if (!$r || empty($r['url']) || ($r['width'] ?? 0) <= ($r['height'] ?? 0)) continue;
                    if (($r['width'] ?? 0) > 1920 || ($r['size'] ?? 0) > 30_000_000) continue;
                    $best = $r; break;
                }
                if (!$best) continue;
                $items[] = ['url' => (string) $best['url'], 'credit' => 'Video by ' . ($v['user'] ?? 'Unknown') . ' on Pixabay', 'link' => (string) ($v['pageURL'] ?? 'https://pixabay.com'), 'type' => 'video'];
            }
            if (!$items && !$err) $err = "Pixabay found no short clips for “{$kw}”.";
            break;
    }
    foreach ($items as &$it) { $it['kw'] = $kw; $it['type'] = $it['type'] ?? 'image'; }
    unset($it);
    $items = array_values(array_filter($items, fn($i) => str_starts_with($i['url'], 'https://')));
    write_json($file, ['time' => $items ? time() : time() - $ttl + 600, 'items' => $items]); // retry failures after 10 min
    return [$items, $err];
}

/** Read "a.b.0.c" out of nested arrays. */
function get_path($data, string $path)
{
    if ($path === '') return $data;
    foreach (explode('.', $path) as $k) {
        if (!is_array($data) || !array_key_exists($k, $data)) return null;
        $data = $data[$k];
    }
    return $data;
}

function custom_url(array $c, string $kw): string
{
    return str_replace(
        ['{keyword}', '{random}', '{page}', '{width}'],
        [urlencode($kw ?: 'landscape'), bin2hex(random_bytes(4)), (string) random_int(1, 5), (string) PHOTO_MAX_WIDTH],
        $c['url']
    );
}

/** Candidates from a custom source. Cached for an hour like the built-in ones. */
function custom_list(array $c, string $kw, bool $useCache = true): array
{
    $name = $c['name'];
    if ($c['kind'] === 'image') {
        $items = [];
        for ($i = 0; $i < 6; $i++) {
            $u = custom_url($c, $kw);
            $items[] = ['url' => $u, 'credit' => 'From ' . $name, 'link' => '', 'kw' => $kw, 'type' => $c['type'], 'unique' => bin2hex(random_bytes(4))];
        }
        return [$items, null];
    }
    $file = CACHE_DIR . '/c' . $c['id'] . '-' . substr(md5($kw . '|' . json_encode($c)), 0, 10) . '.json';
    $cache = $useCache ? read_json($file) : null;
    if ($cache && ($cache['time'] ?? 0) > time() - 3600 && !empty($cache['items'])) return [$cache['items'], null];

    [$j, $err] = http_json(custom_url($c, $kw), $c['headers'] !== '' ? explode("\n", $c['headers']) : []);
    $items = [];
    if ($j !== null) {
        $list = get_path($j, $c['list']);
        if (!is_array($list)) {
            $err = $c['list'] === '' ? 'The reply is not a list. Set "List of items" to the field that holds the list.' : "Couldn't find a list at “{$c['list']}”.";
        } else {
            if (!array_is_list($list)) $list = [$list]; // a single object (e.g. "photo of the day")
            foreach ($list as $it) {
                $u = get_path($it, $c['image']);
                if (!is_string($u) || !preg_match('~^https?://~i', $u)) continue;
                $cr = $c['credit'] !== '' ? get_path($it, $c['credit']) : null;
                $ln = $c['link'] !== '' ? get_path($it, $c['link']) : null;
                $items[] = [
                    'url'    => str_replace('http://', 'https://', $u),
                    'credit' => is_scalar($cr) && $cr !== '' ? str_clip((string) $cr, 90) : 'From ' . $name,
                    'link'   => is_string($ln) && preg_match('~^https?://~i', $ln) ? $ln : '',
                    'kw'     => $kw, 'type' => $c['type'],
                ];
            }
            if (!$items) $err = "Found " . count($list) . " items, but no image address at “{$c['image']}”.";
        }
    }
    if ($useCache) write_json($file, ['time' => $items ? time() : time() - 3000, 'items' => $items]);
    return [$items, $err];
}

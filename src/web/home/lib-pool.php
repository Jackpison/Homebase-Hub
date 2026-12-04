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
 * Home, part 4 of 4 (split out of lib.php in 1.84.10; lib.php loads it, in this order): the local pool of photos and videos. */

/* ================= local photo/video pool ================= */

function pool_load(): array
{
    $p = read_json(POOL_FILE) ?? [];
    return [
        'items'  => is_array($p['items'] ?? null) ? $p['items'] : [],
        'errors' => is_array($p['errors'] ?? null) ? $p['errors'] : [],
        'used'   => is_array($p['used'] ?? null) ? $p['used'] : [],   // originals already shown out, so they aren't downloaded again
    ];
}

/** Read-modify-write the pool under a lock, so visitors and downloads never overwrite each other. */
function pool_update(callable $fn)
{
    ensure_dir(DATA_DIR);
    return hub_with_lock(POOL_FILE . '.lock', function () use ($fn) {
        $pool = pool_load();
        $result = $fn($pool);
        $pool['used'] = array_slice($pool['used'], -800);
        write_json(POOL_FILE, $pool);
        return $result;
    });
}

function pool_public(array $i): array
{
    $o = ['url' => 'photos/' . $i['file'], 'type' => $i['type'] ?? 'image', 'credit' => $i['credit'], 'link' => $i['link'], 'src' => $i['src']];
    if ($o['type'] === 'image' && is_file(PHOTO_DIR . '/' . photo_portrait_name($i['file']))) $o['p'] = 1;   // a phone-shaped copy exists
    return $o;
}

/**
 * The phone-shaped copy of a background photo: the middle 3:4 slice of it, at the photo's own height ("name-p.jpg").
 * On a phone held upright the browser shows only that middle slice of a landscape photo anyway (object-fit: cover, centered),
 * so the copy looks exactly the same there while being about half the bytes. Landscape screens keep using the full photo.
 */
function photo_portrait_name(string $file): string { return preg_replace('/\.(jpe?g|png|webp)$/i', '-p.jpg', $file); }
/** Delete a photo and its phone-shaped copy. */
function photo_unlink(string $file): void { @unlink(PHOTO_DIR . '/' . $file); @unlink(PHOTO_DIR . '/' . photo_portrait_name($file)); }
function photo_make_portrait(string $file): bool
{
    if (!function_exists('imagecreatetruecolor') || !preg_match('/\.(jpe?g|png|webp)$/i', $file)) return false;
    $path = PHOTO_DIR . '/' . $file; $out = PHOTO_DIR . '/' . photo_portrait_name($file);
    $sz = @getimagesize($path); if (!$sz) return false;
    [$w, $h] = $sz; if ($w < 1 || $h < 1 || $w / $h < 1.15) return false;
    $dh = min($h, 1400); $dw = (int) round($dh * 0.75); $sw = (int) round($h * 0.75); $sx = (int) floor(($w - $sw) / 2);
    $limit = memory_bytes();
    if ($limit !== PHP_INT_MAX && memory_get_usage() + (int) (($w * $h * 4 + $dw * $dh * 4 + 3_000_000) * 1.25) > $limit * 0.8) return false;   // too tight: the full photo is used instead
    $img = match ($sz[2]) { IMAGETYPE_JPEG => @imagecreatefromjpeg($path), IMAGETYPE_PNG => @imagecreatefrompng($path), IMAGETYPE_WEBP => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($path) : false, default => false };
    if (!$img) return false;
    $c = imagecreatetruecolor($dw, $dh); $ok = $c && imagecopyresampled($c, $img, 0, 0, $sx, 0, $dw, $dh, $sw, $h);
    imagedestroy($img);
    if (!$ok) return false;
    imageinterlace($c, true); $saved = @imagejpeg($c, $out, 80); imagedestroy($c);
    if (!$saved) { @unlink($out); return false; }
    @chmod($out, 0644); return true;
}

/** Keyword sources only count photos for current keywords. */
function pool_item_valid(array $i, array $site): bool
{
    static $kwMemo = [];
    $all = all_sources($site);
    if (!isset($all[$i['src'] ?? ''])) return false;
    if (!empty($all[$i['src']]['kw'])) {
        $q = (string) $site['bg']['query'];
        if (!isset($kwMemo[$q])) { if (count($kwMemo) > 4) $kwMemo = []; $kwMemo[$q] = array_flip(array_map('strtolower', keywords($q))); }
        if (!isset($kwMemo[$q][strtolower($i['kw'] ?? '')])) return false;
    }
    return is_file(PHOTO_DIR . '/' . ($i['file'] ?? ''));   // the disk last: the cheap checks first
}

/** Remove entries that no longer match (keywords changed, source removed) and stray files. */
function pool_cleanup(array &$pool, array $site): void
{
    $keep = [];
    foreach ($pool['items'] as $i) {
        if (!pool_item_valid($i, $site)) { photo_unlink($i['file']); continue; }
        $keep[] = $i;
    }
    $pool['items'] = $keep;
    if (is_dir(PHOTO_DIR)) {
        $known = array_flip(array_column($keep, 'file'));
        foreach (scandir(PHOTO_DIR) as $f) {
            // the phone copy ("name-p.jpg") belongs to its photo: it stays while the photo does
            $parent = preg_match('/^([a-z0-9_]+-[a-f0-9]{16})-p\.jpg$/', $f, $pm) ? null : $f;
            $isP = $parent === null;
            if ($isP ? !(isset($known[$pm[1] . '.jpg']) || isset($known[$pm[1] . '.png']) || isset($known[$pm[1] . '.webp'])) : (preg_match('/^[a-z0-9_]+-[a-f0-9]{16}\.(jpg|png|webp|mp4|webm)$/', $f) && !isset($known[$f]))) {
              if (filemtime(PHOTO_DIR . '/' . $f) < time() - 900) @unlink(PHOTO_DIR . '/' . $f);
            }
        }
    }
}

function memory_bytes(): int
{
    $v = trim((string) ini_get('memory_limit'));
    if ($v === '' || $v === '-1') return PHP_INT_MAX;
    $n = (int) $v;
    return match (strtolower(substr($v, -1))) { 'g' => $n << 30, 'm' => $n << 20, 'k' => $n << 10, default => $n };
}

/**
 * Shrink to PHOTO_MAX_WIDTH and re-save as JPEG, when GD is there and the memory limit leaves room for it.
 * GD holds a picture as 4 bytes per pixel, so a 4500x3000 photo needs about 54 MB just to be opened, and the small copy comes on top.
 * The copy is made with imagecopyresampled() into an image of the final size: imagescale() with the bicubic filter quietly builds a
 * second, half-scaled picture on the way (1920 x the full height x 4 bytes), and that extra was what ran the memory out. When the
 * limit is too tight, the photo is kept as it is: a big file is better than a crashed page.
 */
function shrink_photo(string $path, int $w, int $h, string $mime): string
{
    if ($w <= PHOTO_MAX_WIDTH || $h < 1 || !function_exists('imagecreatefromjpeg')) return $path;
    $dw = PHOTO_MAX_WIDTH; $dh = max(1, (int) round($h * $dw / $w));
    $need = (int) (($w * $h * 4 + $dw * $dh * 4 + 3_000_000) * 1.25);   // the open picture + the small copy + libjpeg's own room, with a margin
    $limit = memory_bytes();
    if ($limit !== PHP_INT_MAX && memory_get_usage() + $need > $limit * 0.8) return $path;
    gc_collect_cycles();
    $img = match ($mime) {
        'image/jpeg' => @imagecreatefromjpeg($path),
        'image/png'  => @imagecreatefrompng($path),
        'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($path) : false,
        default      => false,
    };
    if (!$img) return $path;
    $small = imagecreatetruecolor($dw, $dh);
    if (!$small) { imagedestroy($img); return $path; }
    $ok = imagecopyresampled($small, $img, 0, 0, 0, 0, $dw, $dh, $w, $h);
    imagedestroy($img);
    if (!$ok) { imagedestroy($small); return $path; }
    $out = preg_replace('/\.(png|webp)$/', '.jpg', $path);
    imageinterlace($small, true);
    $saved = @imagejpeg($small, $out, 82);
    imagedestroy($small);
    if (!$saved) { @unlink($out !== $path ? $out : ''); return $path; }   // could not write the small copy: keep the original
    if ($out !== $path) @unlink($path);
    return $out;
}

/** Download one candidate into photos/. Returns [entry|null, error|null]. */
function pool_download(string $src, array $c, array $site): array
{
    $isVideo = ($c['type'] ?? 'image') === 'video';
    $last = null;
    foreach (array_unique(array_filter([$c['url'], $c['alt'] ?? null])) as $url) {
        $tmp = tempnam(sys_get_temp_dir(), 'pho');
        if ($tmp === false) { $last = 'Can\'t make a temporary file'; continue; }
        // The download goes straight into the file: a 25 MB photo or a 32 MB clip never sits in PHP's memory, which is
        // what leaves room to open and shrink the picture afterwards.
        $r = http_get($url, [$isVideo ? 'Accept: video/mp4,video/*' : 'Accept: image/jpeg,image/png,image/webp,image/*'], $isVideo ? 32_000_000 : 25_000_000, $isVideo ? 90 : 45, $tmp);
        if (isset($r['error'])) { @unlink($tmp); $last = $r['error']; continue; }
        if ($r['status'] !== 200) { @unlink($tmp); $last = 'Download failed (HTTP ' . $r['status'] . ')'; continue; }
        unset($r);
        $mime = detect_mime($tmp);
        ensure_dir(PHOTO_DIR);
        if ($isVideo) {
            $ext = ['video/mp4' => 'mp4', 'video/webm' => 'webm'][$mime] ?? null;
            if (!$ext) { @unlink($tmp); $last = 'Not a usable video'; continue; }
            $file = PHOTO_DIR . '/' . $src . '-' . bin2hex(random_bytes(8)) . '.' . $ext;
            if (!@rename($tmp, $file)) { if (!@copy($tmp, $file)) { @unlink($tmp); $last = 'Can\'t save the file (check the photos folder permissions)'; continue; } @unlink($tmp); }
        } else {
            $size = @getimagesize($tmp);
            if (!isset(PHOTO_TYPES[$mime]) || !$size) { @unlink($tmp); $last = 'Not a usable image'; continue; }
            [$w, $h] = $size;
            if ($w < 1200 || $w / max(1, $h) < 1.15) { @unlink($tmp); return [null, null]; } // portrait or tiny: skip quietly
            $file = PHOTO_DIR . '/' . $src . '-' . bin2hex(random_bytes(8)) . '.' . PHOTO_TYPES[$mime];
            if (!@rename($tmp, $file)) { if (!@copy($tmp, $file)) { @unlink($tmp); $last = 'Can\'t save the file (check the photos folder permissions)'; continue; } @unlink($tmp); }
            $file = shrink_photo($file, $w, $h, $mime);
        }
        @chmod($file, 0644);
        if (!$isVideo) photo_make_portrait(basename($file));
        if (!empty($c['ping'])) http_get($c['ping'], ['Authorization: Client-ID ' . ($site['bg']['keys']['unsplash'] ?? '')], 50_000, 5); // Unsplash asks for this
        return [[
            'file' => basename($file), 'src' => $src, 'type' => $isVideo ? 'video' : 'image', 'kw' => $c['kw'] ?? '',
            'origin' => $c['url'] . (!empty($c['unique']) ? '#' . $c['unique'] : ''), 'credit' => $c['credit'], 'link' => $c['link'], 'time' => time(), 'views' => 0, 'seen' => 0,
        ], null];
    }
    return [null, $last];
}

/** Download one new item for a source and add it to the pool. Returns [entry|null, error|null]. */
function pool_add_one(string $src, array $site): array
{
    $pool = pool_load();
    $kws = !empty(all_sources($site)[$src]['kw']) ? keywords($site['bg']['query']) : [''];
    $count = array_fill_keys($kws, 0);
    foreach ($pool['items'] as $i) if ($i['src'] === $src && isset($count[$i['kw'] ?? ''])) $count[$i['kw']]++;
    asort($count);
    $kw = (string) array_key_first($count);   // keyword with the fewest saved items

    [$list, $err] = source_list($src, $site, $kw);
    if (!$list) return [null, $err ?: 'No photos available'];
    $skip = array_flip(array_merge(array_column($pool['items'], 'origin'), $pool['used']));
    $fresh = array_values(array_filter($list, fn($c) => !empty($c['unique']) || !isset($skip[$c['url']])));
    if (!$fresh) return [null, null]; // everything here was already used; wait for new ones
    shuffle($fresh);
    $lastErr = null;
    foreach (array_slice($fresh, 0, 3) as $c) {
        [$item, $e] = pool_download($src, $c, $site);
        if ($item) {
            pool_update(function (&$p) use ($item) { $p['items'][] = $item; $p['errors'][$item['src']] = null; });
            return [$item, null];
        }
        $lastErr = $e ?? $lastErr;
    }
    return [null, $lastErr];
}

/** Top up the pool for at most $seconds. Only one refill runs at a time. */
function pool_refill(array $site, int $seconds = 25, ?string $only = null): array
{
    ensure_dir(DATA_DIR);
    $lock = fopen(LOCK_FILE, 'c');
    if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) return ['added' => [], 'busy' => true, 'error' => null];
    @set_time_limit($seconds + 120);
    ignore_user_abort(true);
    if (memory_bytes() < (256 << 20)) @ini_set('memory_limit', '256M');   // picture work is the heaviest thing this site does; hosts that forbid it keep their own limit

    pool_update(function (&$p) use ($site) { pool_cleanup($p, $site); });
    $start = time();
    $ready = $only ? [$only] : ready_sources($site);
    $added = []; $failed = []; $errors = [];
    while (time() - $start < $seconds) {
        $pool = pool_load();
        $counts = [];
        foreach ($ready as $s) {
            if (isset($failed[$s])) continue;
            $n = count(array_filter($pool['items'], fn($i) => $i['src'] === $s && pool_item_valid($i, $site)));
            if ($n < source_target($s, $site) || $only) $counts[$s] = $n / source_target($s, $site);
        }
        if (!$counts) break;
        asort($counts);
        $s = (string) array_key_first($counts);
        [$item, $err] = pool_add_one($s, $site);
        gc_collect_cycles();   // give back what the last picture used before the next one
        if ($item) {
            $added[] = pool_public($item);
            if ($only) break;
        } else {
            $failed[$s] = true;
            $errors[$s] = $err;
            if ($err) pool_update(function (&$p) use ($s, $err) { $p['errors'][$s] = ['msg' => $err, 'time' => time()]; });
        }
    }
    flock($lock, LOCK_UN);
    fclose($lock);
    return ['added' => $added, 'busy' => false, 'error' => $only ? ($errors[$only] ?? null) : null];
}

/** Count a view. After MAX_VIEWS the file is deleted so a fresh one can take its place. */
function pool_seen(string $url): array
{
    if (!preg_match('~^photos/([a-z0-9_]+-[a-f0-9]{16}\.(jpg|png|webp|mp4|webm))$~', $url, $m)) return ['removed' => false];
    $file = $m[1];
    // Each visitor counts once per photo, so one browser (or a script) can't wear out every photo and use up API quotas.
    $who = substr(hash('sha256', 'seen|' . hub_rate_key()), 0, 12);
    return pool_update(function (&$p) use ($file, $who) {
        foreach ($p['items'] as $k => &$i) {
            if ($i['file'] !== $file) continue;
            if (($i['seen'] ?? 0) > time() - 20) return ['removed' => false]; // same view reported twice
            $by = is_array($i['by'] ?? null) ? $i['by'] : [];
            if (in_array($who, $by, true)) return ['removed' => false, 'views' => $i['views'] ?? 0];
            $i['by'] = array_slice(array_merge($by, [$who]), -MAX_VIEWS);
            $i['views'] = ($i['views'] ?? 0) + 1;
            $i['seen'] = time();
            if ($i['views'] >= MAX_VIEWS) {
                photo_unlink($file);
                $p['used'][] = $i['origin'];
                array_splice($p['items'], $k, 1);
                return ['removed' => true];
            }
            return ['removed' => false, 'views' => $i['views']];
        }
        return ['removed' => false];
    });
}

function pool_stats(array $site): array
{
    $pool = pool_load();
    $out = [];
    foreach (all_sources($site) as $k => $_) {
        $out[$k] = [
            'count'  => count(array_filter($pool['items'], fn($i) => $i['src'] === $k && pool_item_valid($i, $site))),
            'target' => source_target($k, $site),
            'error'  => $pool['errors'][$k]['msg'] ?? null,
        ];
    }
    return $out;
}

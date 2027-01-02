<?php
declare(strict_types=1);
// The core API is split by subject (1.90.3): api.php knows every action, lib/api-<subject>.php answers it. The two must agree, and a part that is
// not there yet (the moment during an update when api.php is new and its parts still arrive) gives a clear 503, never a crash.
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
$core = $site . '/web/hub/core'; $api = (string)file_get_contents("$core/api.php");
preg_match('/const API_ACTIONS = \[\n(.*?)\n\];/s', $api, $m); preg_match_all("/^    '(\w+)' => \[(.*?)\],$/ms", $m[1] ?? '', $rows, PREG_SET_ORDER);
$bad = []; $all = []; $open = [];
foreach ($rows as [, $subject, $list]) {
    preg_match_all("/'(\w+)'/", $list, $names); $src = (string)@file_get_contents("$core/lib/api-$subject.php"); preg_match_all("/^case '(\w+)':/m", $src, $cases);
    $a = $names[1]; $c = $cases[1]; $all = array_merge($all, $a); sort($a); sort($c);
    if ($a !== $c) $bad[] = $subject . ': ' . implode(', ', array_merge(array_diff($a, $c), array_diff($c, $a)));
    if (strpos($src, "function api_$subject(string \$action") === false || strpos($api, "'$subject' => api_$subject(\$action") === false) $bad[] = "$subject has no api_$subject()";
    // opened on its own it only defines functions: nothing outside them
    if (trim((string)preg_replace(['~/\*.*?\*/~s', '~^function .*?^}$(\n^}$)?~ms', '~^<\?php\s+declare\(strict_types=1\);~'], '', $src)) !== '') $open[] = $subject;
}
t('every action is in one subject, and that file answers exactly those (' . count($all) . ' actions, ' . count($rows) . ' subjects)', count($rows) >= 10 && count($all) >= 85 && !$bad && count($all) === count(array_unique($all)), implode(' | ', $bad));
$files = array_map(fn($f) => substr(basename($f, '.php'), 4), glob("$core/lib/api-*.php") ?: []); $subjects = array_column($rows, 1); sort($subjects);
t('no lib/api-*.php is left over', $files === $subjects, implode(', ', array_merge(array_diff($files, $subjects), array_diff($subjects, $files))));
t('a subject file does nothing by itself', !$open, implode(', ', $open));

$tmp = sys_get_temp_dir() . '/hub-api-' . bin2hex(random_bytes(4)); mkdir("$tmp/web/hub", 0700, true);
exec('cp -r ' . escapeshellarg($core) . ' ' . escapeshellarg("$tmp/web/hub/core"));
$ask = function (string $action) use ($tmp): array {
    $code = '$_GET = ["action" => $argv[1]]; $_SERVER["REQUEST_METHOD"] = "GET"; $_SERVER["HTTP_HOST"] = "localhost"; $_SERVER["REMOTE_ADDR"] = "127.0.0.1"; register_shutdown_function(function () { echo "\n", http_response_code(); }); require ' . var_export("$tmp/web/hub/core/api.php", true) . ';';
    exec(escapeshellarg(PHP_BINARY) . ' -r ' . escapeshellarg($code) . ' ' . escapeshellarg($action) . ' 2>&1', $out); $st = (int)array_pop($out); return [$st, implode("\n", $out)];
};
[$st, $out] = $ask('health'); t('a visitor asking for Health is told to log in', $st === 401 && is_array(json_decode($out, true)), "$st $out");
[$st, $out] = $ask('no_such_thing'); t('an unknown action is a 400', $st === 400 && strpos($out, 'Unknown action.') !== false, "$st $out");
unlink("$tmp/web/hub/core/lib/api-health.php");
[$st, $out] = $ask('health'); $j = json_decode($out, true);
t('a part that has not arrived yet: 503 and "being updated", no PHP error', $st === 503 && ($j['ok'] ?? null) === false && strpos((string)($j['error'] ?? ''), 'being updated') !== false, "$st $out");
exec('rm -rf ' . escapeshellarg($tmp));

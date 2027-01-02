<?php
// A tiny test helper: t('what should happen', $ok). The script's exit code is 1 when any check failed.
$GLOBALS['__t'] = ['pass' => 0, 'fail' => 0];
function t(string $name, bool $ok, string $extra = ''): void {
    $GLOBALS['__t'][$ok ? 'pass' : 'fail']++;
    echo ($ok ? 'PASS ' : 'FAIL ') . $name . ($ok || $extra === '' ? '' : '  [' . $extra . ']') . "\n";
}
/** The core API as one text: api.php and its subjects, lib/api-*.php (split in 1.90.3), for the checks that read the code. */
function core_api_src(string $site): string {
    return implode("\n", array_map('file_get_contents', array_merge([$site . '/web/hub/core/api.php'], glob($site . '/web/hub/core/lib/api-*.php') ?: [])));
}
register_shutdown_function(function () { $r = $GLOBALS['__t']; echo $r['pass'] . '/' . ($r['pass'] + $r['fail']) . ' passed' . "\n"; if ($r['fail']) exit(1); });

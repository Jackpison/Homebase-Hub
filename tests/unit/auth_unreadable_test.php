<?php
declare(strict_types=1);
// 1.86.20: a login file PHP can't read (a host move or an upload as another user changed its owner) must not make the site look new:
// no Set Up, no "No password is set yet", and setup is refused. The login answer says what to fix instead. Runs on its own copy of src/ (run.php).
// The unreadable part needs a user that file permissions apply to: as root (who reads everything) it says so and checks the rest.
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/lib.php';
require $site . '/web/hub/core/lib/boot.php';
require_once $site . '/web/hub/core/lib/auth.php';
require_once $site . '/web/hub/core/lib/settings.php';

$f = hub_auth_file();
@unlink($f); unset($GLOBALS['__hub_auth']);
t('a new site (no login file) is not "unreadable", and asks for setup', !hub_auth_unreadable() && hub_check_login('x')['code'] === 409 && !empty(hub_check_login('x')['setup']));
hub_write_guarded($f, hub_new_auth('correct horse battery 9')); unset($GLOBALS['__hub_auth']);
t('a readable login file is not "unreadable", and the right password logs in', !hub_auth_unreadable() && hub_check_login('correct horse battery 9')['ok'] === true);
$msg = hub_auth_unreadable_msg();
t('the message names the file and what to do, in one line', strpos($msg, '/core/auth.php') !== false && strpos($msg, '755') !== false && strpos($msg, "\n") === false && strlen($msg) < 300, $msg);
$api = (string)file_get_contents($site . '/web/hub/core/api.php');
t('setup is refused while the login file is there but unreadable', strpos($api, "if (hub_auth_unreadable()) hub_json(500, ['ok' => false, 'error' => hub_auth_unreadable_msg()]);") !== false);
t('the site state does not offer Set Up then', strpos((string)file_get_contents($site . '/web/hub/core/lib/settings.php'), "'setup' => hub_auth() === null && !hub_auth_unreadable()") !== false);

chmod($f, 0000); clearstatcache(); unset($GLOBALS['__hub_auth']);
if (function_exists('posix_geteuid') && posix_geteuid() === 0) {
    echo "(as root every file is readable: the unreadable case runs on CI, and was checked by hand on Apache)\n";
} else {
    $r = hub_check_login('correct horse battery 9');
    t('an unreadable login file is reported as such (500, the message), not as a new site', hub_auth_unreadable() && $r['code'] === 500 && empty($r['setup']) && $r['error'] === $msg, json_encode($r));
}
chmod($f, 0600);

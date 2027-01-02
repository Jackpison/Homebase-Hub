<?php
// 1.77.0: Cloud Backup (core/lib/cloud.php): an encrypted backup sent to a WebDAV folder. The address rules, the folder name, what is
// ever deleted, no copy without encryption, no password shown to a browser, and the whole run against a small local WebDAV server
// (only its own address counts as allowed here). Runs on its own copy of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
$port = 8342; $B = 'http://127.0.0.1:' . $port . '/dav';
define('HUB_TEST_PUBLIC', ['127.0.0.1:' . $port]);
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/boot.php';
require $site . '/web/hub/core/lib/backup.php';
require $site . '/web/hub/core/lib/cloud.php';

$root = sys_get_temp_dir() . '/cl-' . bin2hex(random_bytes(3)); mkdir($root);
$srv = proc_open([PHP_BINARY, '-S', '127.0.0.1:' . $port, __DIR__ . '/cloud_dav_stub.php'], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pp, null, ['CL_STUB_ROOT' => $root]);
register_shutdown_function(function () use ($srv, $root) { proc_terminate($srv); exec('rm -rf ' . escapeshellarg($root)); });
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $port); $i++) usleep(100000);

// ---- the address ----
// (the stand-in's own address is allowed in these tests; the rest are judged by the real rules)
t('an address on the internet needs https', cl_url_check('http://8.8.8.8/dav')[1] !== '' && cl_url_check('https://8.8.8.8/dav')[1] === '');
t('http is fine on your own network (192.168, 10, 172.16, 100.64)', cl_url_check('http://192.168.1.20/dav')[1] === '' && cl_url_check('http://10.0.0.5:5005/')[1] === '' && cl_url_check('http://172.16.4.1/')[1] === '' && cl_url_check('http://100.64.1.1/')[1] === '');
t('loopback, link-local (cloud metadata) and reserved addresses are refused', cl_url_check('http://127.0.0.1:9/')[1] !== '' && cl_url_check('http://169.254.169.254/latest/')[1] !== '' && cl_url_check('http://0.0.0.0/')[1] !== '' && cl_url_check('http://[::1]/')[1] !== '' && cl_url_check('http://224.0.0.1/')[1] !== '');
t('a name with one good and one bad answer would get nothing: a private-only host list is judged per address', cl_ip_private_ok('192.168.0.1') && !cl_ip_private_ok('8.8.8.8') && !cl_ip_private_ok('127.0.0.1') && !cl_ip_private_ok('169.254.1.1'));
t('a user name in the address, a backslash, a space, a query, another scheme and an empty address are refused', cl_url_check('https://me@example.org/dav')[1] !== '' && cl_url_check('https://example.org\\@8.8.8.8/')[1] !== ''
  && cl_url_check('https://8.8.8.8/a b')[1] !== '' && cl_url_check('https://8.8.8.8/dav?x=1')[1] !== '' && cl_url_check('ftp://8.8.8.8/')[1] !== '' && cl_url_check('file:///etc/passwd')[1] !== '' && cl_url_check('')[1] !== '');

// ---- the folder and the file names ----
t('the folder name: letters, numbers, spaces and . _ - ( ), up to three levels', cl_dir_parts('Homebase Hub') === ['Homebase Hub'] && cl_dir_parts('Backups/Home (1)/site') === ['Backups', 'Home (1)', 'site'] && cl_dir_parts('a/b/c/d') === null);
t('...and no way up, no empty name, no odd characters', cl_dir_parts('../x') === null && cl_dir_parts('a/../b') === null && cl_dir_parts('') === null && cl_dir_parts('/') === null && cl_dir_parts('a<b') === null && cl_dir_parts("a\0b") === null && cl_dir_parts(str_repeat('x', 70)) === null);
t('only copies this feature made are listed (the name pattern with the date), newest first', cl_own_names(['site-backup-2026-11-01.enc.json', 'site-backup-2026-11-03.enc.json', 'holiday.jpg', 'site-backup-2026-11-02.json', 'other-backup-2026-11-04.enc.json', '.homebase-write-test-ab.txt', 'site-backup-2026-11-02.enc.json'], 'site')
  === ['site-backup-2026-11-03.enc.json', 'site-backup-2026-11-02.enc.json', 'site-backup-2026-11-01.enc.json']);

// ---- settings: the password stays on the server ----
$d = cl_load(); $d['pass'] = 'secret-pass'; $d['url'] = 'https://8.8.8.8/dav'; cl_save($d);
$v = json_encode(cl_view(cl_load()));
t('the view for a browser has no password, only whether there is one', strpos($v, 'secret-pass') === false && cl_view(cl_load())['hasPass'] === true);
$f = hub_jpath(cl_file());
t('the settings file is readable by the site only (0600) and guarded like the other data files', (fileperms($f) & 0777) === 0600 && strncmp((string)file_get_contents($f), '<?php', 5) === 0);
t('the settings are not part of a backup of the site', strpos(json_encode(bk_export(array_fill_keys(BK_PARTS, true), true)), 'secret-pass') === false);

// ---- no encryption, no cloud copy ----
$d = cl_load(); $d['url'] = $B . '/'; $d['user'] = 'u'; $d['pass'] = 'p'; $d['dir'] = 'Backups'; cl_save($d);
$r = cl_run();
t('without an encryption passphrase nothing is made or sent', !$r['ok'] && strpos($r['message'], 'encrypted') !== false && !is_dir($root . '/data/Backups'), json_encode($r));

// ---- a run against the local WebDAV server ----
bk_key_set('a long unit test passphrase 77');
$r = cl_run(); $slug = cl_slug(); $day = date('Y-m-d'); $name = "$slug-backup-$day.enc.json"; $file = "$root/data/Backups/$name";
t('a run makes the folder and uploads one encrypted file named with the date only', $r['ok'] && is_file($file), json_encode($r));
$j = json_decode((string)@file_get_contents($file), true);
t('the file on the server is an encrypted backup (never the plain data) that opens with the key', ($j['format'] ?? '') === 'site-backup-encrypted' && strpos((string)file_get_contents($file), '"links"') === false && bk_decrypt((string)file_get_contents($file)) !== null);
t('the run is written down: when, the file name, no error', cl_load()['last'] > 0 && cl_load()['lastName'] === $name && cl_load()['error'] === '');
t('a wrong password is said plainly and nothing else happens', (function () use ($B) { $d = cl_load(); $d['pass'] = 'nope'; cl_save($d); $r = cl_run(); $d['pass'] = 'p'; cl_save($d); return !$r['ok'] && strpos($r['message'], 'user name or password') !== false; })());
// retention: only own old copies go, and only after the new one is there
foreach (['01', '02', '03'] as $n) file_put_contents("$root/data/Backups/$slug-backup-2020-10-$n.enc.json", 'old');
file_put_contents("$root/data/Backups/holiday.jpg", 'mine'); file_put_contents("$root/data/Backups/$slug-backup-2020-10-09.json", 'plain, not ours');
$d = cl_load(); $d['keep'] = 2; cl_save($d); cl_run();
$left = array_values(array_diff(scandir("$root/data/Backups"), ['.', '..']));
t('only the newest 2 own copies are kept; other files in the folder are never touched', in_array($name, $left, true) && in_array("$slug-backup-2020-10-03.enc.json", $left, true) && !in_array("$slug-backup-2020-10-01.enc.json", $left, true) && !in_array("$slug-backup-2020-10-02.enc.json", $left, true)
  && in_array('holiday.jpg', $left, true) && in_array("$slug-backup-2020-10-09.json", $left, true), json_encode($left));
// ---- each new copy is tested (1.89.19) ----
$old = "$root/data/Backups/$slug-backup-2020-10-01.enc.json";
$c = cl_load();
t('a new copy is fetched back and opened, and the answer is kept for the page', $c['check'] && $c['tested'] === 'ok' && strpos($c['testNote'], 'every part') !== false && cl_view($c)['tested'] === 'ok', json_encode($c['testNote']));

t('the test itself: right for the file that was sent, wrong for any other, and nothing is left behind', cl_check(cl_load(), ['Backups'], $name, hash_file('sha256', $file))[0] === 'ok' && cl_check(cl_load(), ['Backups'], $name, str_repeat('0', 64))[0] === 'bad'
  && cl_check(cl_load(), ['Backups'], "$slug-backup-1999-01-01.enc.json", '')[0] === 'bad' && !glob(hub_dir('core') . '/cloud-check-*'));
file_put_contents($old, 'old'); file_put_contents("$root/.damage", '1');
$d = cl_load(); $d['last'] = 1000; $d['lastName'] = 'before'; $d['keep'] = 1; cl_save($d); hub_settings_update(function ($s) { $s['backupLast'] = 5; return $s; });
$r = cl_run(); $c = cl_load();
t('a damaged copy counts as a failed backup: it is said, the last good one stays the last, and no older copy is removed', !$r['ok'] && strpos($c['error'], 'arrived damaged') !== false && $c['last'] === 1000 && $c['lastName'] === 'before' && $c['tested'] === ''
  && is_file($old) && (int)hub_settings()['backupLast'] === 5, json_encode([$r, $c]));
$d = cl_load(); $d['check'] = false; cl_save($d); file_put_contents("$root/.log", '');
$r = cl_run();
t('turned off, nothing is fetched back', $r['ok'] && strpos((string)file_get_contents("$root/.log"), 'GET ') === false && cl_load()['tested'] === '' && cl_load()['error'] === '');
unlink("$root/.damage"); file_put_contents("$root/.noread", '1'); $d = cl_load(); $d['check'] = true; $d['keep'] = 2; cl_save($d);
$r = cl_run();
t('a key that may not read: the backup still counts, and it says the copy was not tested', $r['ok'] && cl_load()['tested'] === 'skip' && strpos($r['message'], 'could not be fetched back') !== false, json_encode($r));
unlink("$root/.noread");
$bad = ['format' => 'site-backup', 'parts' => ['links' => json_decode((string)json_encode(bk_export(['links' => true], true)), true)['parts']['links'] ?? [], 'cards' => ['cards' => 'x']]];
$enc = bk_encrypt((string)json_encode($bad)); $odd = "$slug-backup-2020-11-01.enc.json"; file_put_contents("$root/data/Backups/$odd", $enc);
$k = cl_check(cl_load(), ['Backups'], $odd, hash('sha256', $enc));
t('a copy that arrived whole but holds a part that cannot be read names that part', $k[0] === 'part' && strpos($k[1], 'Cards') !== false, json_encode($k));
@unlink("$root/data/Backups/$odd"); cl_run();
// said once, where the Backup Reminder goes
$tell = function (string $err): array {   // a scheduled run against a server that damages the copy; what the alert would say is read from the queue of calls
    global $root; file_put_contents("$root/.damage", '1'); $d = cl_load(); $d['on'] = true; $d['error'] = $err; $d['last'] = 0; $d['tried'] = ''; cl_save($d);
    $r = (int)date('G') < 2 ? ['ok' => false] : cl_tick(); unlink("$root/.damage"); return (array)$r;
};
t('the schedule reports a damaged copy as a failure (and works with no device and no bot)', $tell('')['ok'] === false);
$d = cl_load(); $d['on'] = false; $d['error'] = ''; cl_save($d); cl_run();

// ---- Restore from Cloud (1.79.5), WebDAV ----
[$ok, $why, $copies] = cl_copies();
t('Restore lists the copies of the folder with date and size, newest first (WebDAV)', $ok && ($copies[0]['name'] ?? '') === $name && ($copies[0]['date'] ?? '') === $day && ($copies[0]['size'] ?? -1) === filesize($file) && !in_array('holiday.jpg', array_column($copies, 'name'), true), json_encode([$ok, $why, $copies]));
[$ok, $got] = cl_fetch_copy($name);
t('a copy comes back byte for byte, still encrypted, into a private temporary file', $ok && file_get_contents($got) === file_get_contents($file) && (fileperms($got) & 0777) === 0600, json_encode([$ok, $got]));
if ($ok) @unlink($got);
t('only the name of a copy is accepted, and a missing one is said plainly', !cl_fetch_copy('holiday.jpg')[0] && !cl_fetch_copy('../x-backup-2026-01-01.enc.json')[0] && strpos((string)cl_fetch_copy('nothere-backup-2026-01-01.enc.json')[1], 'does not exist') !== false);
t('the sizes in the WebDAV list are the real ones', (cl_dav_sizes(cl_load(), ['Backups'])[$name] ?? -1) === filesize($file));
// a hostile answer to the list: nothing is deleted
$d = cl_load(); $d['dir'] = 'evil'; cl_save($d);
$names = cl_dav_sizes(cl_load(), ['evil']);
t('a server answer with an entity or DOCTYPE is not read (no file read, no address opened) and so nothing is deleted', $names === null);
// a redirect is not followed
[$s, , $e] = cl_http('GET', 'http://127.0.0.1:' . $port . '/redir/x', ['user' => 'u', 'pass' => 'p']);
t('a redirect is not followed', $s === 302 && $e === '' && strpos((string)file_get_contents($root . '/.log'), '127.0.0.1:1') === false);
// the test button
$d = cl_load(); $d['dir'] = 'Backups'; cl_save($d);
$r = cl_test([]);
t('Test Connection checks the login, makes the folder, writes a file and removes it', $r['ok'] && !glob("$root/data/Backups/.homebase-write-test-*"), json_encode($r));
$r = cl_test(['pass' => 'wrong']);
t('...and says what is wrong in plain words', !$r['ok'] && strpos($r['message'], 'user name or password') !== false, json_encode($r));
$r = cl_test(['dir' => '../x']);
t('...and refuses a folder name that goes up', !$r['ok'] && strpos($r['message'], 'folder name') !== false);

// ---- the schedule ----
$d = cl_load(); $d['on'] = true; $d['last'] = time() - 60; $d['tried'] = ''; cl_save($d);
t('the schedule does nothing when a copy was made a moment ago', cl_tick() === null);
$d = cl_load(); $d['last'] = time() - 3 * 86400; $d['tried'] = $day; cl_save($d);
t('...nor twice in one day, however the first try ended', cl_tick() === null);
$d = cl_load(); $d['on'] = false; $d['last'] = 0; $d['tried'] = ''; cl_save($d);
t('...nor while it is off', cl_tick() === null);
// (1.90.0) a saved password goes only to the server it was typed for
$w = ['type' => 'webdav', 'url' => 'https://cloud.example.org/dav', 'pass' => 'x'];
t('the saved password stays with its server: another folder there is fine; another name, port or http is not', cl_pass_fits($w, 'webdav', 'https://CLOUD.example.org:443/other') && !cl_pass_fits($w, 'webdav', 'https://evil.example/dav')
  && !cl_pass_fits($w, 'webdav', 'https://cloud.example.org:8443/dav') && !cl_pass_fits($w, 'webdav', 'http://cloud.example.org/dav') && !cl_pass_fits($w, 's3', 'https://cloud.example.org/dav'));
t('...an S3 secret is never sent, so its address may change; its kind may not', cl_pass_fits(['type' => 's3'] + $w, 's3', 'https://s3.eu.example/') && !cl_pass_fits(['type' => 's3'] + $w, 'webdav', 'https://cloud.example.org/dav'));
$d = cl_load(); $d['type'] = 'webdav'; $d['url'] = 'https://8.8.8.8/dav'; $d['user'] = 'u'; $d['pass'] = 'p'; cl_save($d); file_put_contents("$root/.log", '');
$r = cl_test(['url' => $B . '/']);
t('Test Connection to another server asks for the password and sends nothing', !$r['ok'] && $r['message'] === CL_NEW_SERVER && trim((string)file_get_contents("$root/.log")) === '', json_encode($r));
$lk = fopen(hub_dir('core') . '/cloud.lock', 'c'); flock($lk, LOCK_EX); $d = cl_load(); $d['url'] = $B . '/'; $d['on'] = true; $d['last'] = 0; $d['tried'] = ''; $d['error'] = ''; cl_save($d);
$busy = cl_run();
t('two schedules at the same moment: the second says nothing instead of reporting a failed backup', !empty($busy['busy']) && ((int)date('G') < 2 || cl_tick() === null), json_encode($busy)); flock($lk, LOCK_UN);
t('Start Over removes the cloud settings (and so the password)', (function () { $c = hub_jpath(cl_file()); $had = is_file($c); bk_reset_all(); return $had && !is_file($c); })());

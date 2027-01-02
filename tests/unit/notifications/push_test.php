<?php
// Notifications on your devices: the encryption (against the example in the standard), the signed note, what is sent and when, and which devices
// are removed. The push service is push_stub.php.
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
$port = random_int(20000, 32000);   // below the ports the system gives to ordinary connections (32768 and up): waiting for the stand-in could connect to itself there
$log = tempnam(sys_get_temp_dir(), 'pu');
define('HUB_TEST_PUBLIC', ['127.0.0.1:' . $port]);
require $site . '/web/hub/core/lib/push.php';
require_once HUB_WEB . '/tasks/lib.php';
$srv = proc_open([PHP_BINARY, '-S', '127.0.0.1:' . $port, __DIR__ . '/push_stub.php'], [1 => ['file', '/dev/null', 'w'], 2 => ['file', '/dev/null', 'w']], $pp, null, ['PU_STUB_LOG' => $log] + getenv());
register_shutdown_function(function () use ($srv, $log) { proc_terminate($srv); @unlink($log); });
for ($i = 0; $i < 50 && !@fsockopen('127.0.0.1', $port); $i++) usleep(100000);

function ec_key(string $d): OpenSSLAsymmetricKey { return openssl_pkey_new(['ec' => ['curve_name' => 'prime256v1', 'd' => $d]]); }
/** What a browser does with a notification: the other half of pu_encrypt, written apart from it. */
function opened(string $body, OpenSSLAsymmetricKey $me, string $auth): ?array {
    $salt = substr($body, 0, 16); $from = substr($body, 21, 65); $c = substr($body, 86);
    $ikm = hash_hkdf('sha256', openssl_pkey_derive(pu_public_key($from), $me), 32, "WebPush: info\0" . pu_raw_public($me) . $from, $auth);
    $t = openssl_decrypt(substr($c, 0, -16), 'aes-128-gcm', hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salt), OPENSSL_RAW_DATA, hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salt), substr($c, -16));
    return $t === false ? null : json_decode(rtrim($t, "\x02"), true);
}
/** The notifications since the last call: [path, title, text, whole message, headers] */
function got(): array {
    global $log, $me, $auth;
    $out = [];
    foreach (array_filter(explode("\n", (string)file_get_contents($log))) as $l) { $r = json_decode($l, true); $m = opened(base64_decode($r['body']), $me, $auth) ?? []; $out[] = [$r['path'], $m['t'] ?? '?', $m['b'] ?? '?', $m, $r]; }
    file_put_contents($log, '');
    return $out;
}
function titles(): string { return implode('|', array_column(got(), 1)); }

/* ---- the example in RFC 8291, section 5 ---- */
$c = pu_encrypt('When I grow up, I want to be a watermelon', pu_unb64('BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4'), pu_unb64('BTBZMqHH6r4Tts7J_aSIgg'),
    ec_key(pu_unb64('yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw')), pu_unb64('DGv6ra1nlYgDCS1FRnbzlw'));
t('the example in the standard comes out byte for byte', pu_b64((string)$c) === 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN', pu_b64((string)$c));
t('a key that is not a point on the curve is refused', pu_public_key("\x04" . str_repeat('x', 64)) === null && pu_public_key('short') === null && pu_encrypt('x', "\x04" . str_repeat('x', 64), str_repeat('a', 16)) === null);

/* ---- off until a device is added ---- */
t('nothing is written and nothing runs before a device is added', !is_file(hub_jpath(pu_file())) && !pu_on() && pu_run()['note'] === 'No devices.' && !is_file(hub_jpath(pu_file())));
$d = pu_ready();
t('this site gets a key of its own, once', strlen(pu_unb64($d['pub'])) === 65 && pu_ready()['key'] === $d['key'] && strpos($d['key'], 'PRIVATE KEY') !== false);
t('the file answers 404 in a browser and is readable by the site only', strpos((string)file_get_contents(hub_jpath(pu_file())), '<?php') === 0 && (fileperms(hub_jpath(pu_file())) & 0777) === 0600);
t('the private key never goes to the page', strpos((string)json_encode(pu_view($d)), 'PRIVATE') === false);

/* ---- the signed note (VAPID) ---- */
$v = pu_vapid($d, 'https://push.example.com:8443/abc', 1000); preg_match('~^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$~', $v, $m);
$claim = json_decode(pu_unb64($m[2] ?? ''), true); $raw = pu_unb64($m[3] ?? '');
$int = function (string $b): string { $b = ltrim($b, "\0"); if ($b === '' || ord($b[0]) > 127) $b = "\0" . $b; return "\x02" . chr(strlen($b)) . $b; };
$der = $int(substr($raw, 0, 32)) . $int(substr($raw, 32)); $der = "\x30" . chr(strlen($der)) . $der;
t('the note names the push service, ends within a day and says whose site it is', $claim['aud'] === 'https://push.example.com:8443' && $claim['exp'] === 1000 + 43200 && strpos($claim['sub'], 'https://') === 0);
t('its signature fits this site\'s key', strlen($raw) === 64 && openssl_verify($m[1] . '.' . $m[2], $der, pu_public_key(pu_unb64($m[4])), OPENSSL_ALGO_SHA256) === 1);
$bad = 0; for ($i = 0; $i < 300; $i++) if (strlen(pu_unb64(explode('.', substr(pu_vapid($d, 'https://a.b/'), 8))[2])) < 64) $bad++;
t('the signature is always 64 bytes (short numbers are padded)', $bad === 0);

/* ---- devices ---- */
$me = pu_new_key(); $auth = random_bytes(16); $base = 'http://127.0.0.1:' . $port;
$sub = function (string $path) use ($me, $auth, $base): array { return ['endpoint' => $base . $path, 'keys' => ['p256dh' => pu_b64(pu_raw_public($me)), 'auth' => pu_b64($auth)]]; };
$iph = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
foreach (['http://push.example.com/x', 'https://127.0.0.1/x', 'https://10.0.0.1/x', 'https://localhost/x', 'https://a@push.example.com/x', 'file:///etc/passwd', 'https://[::1]/x', "https://push.example.com/\n", ''] as $u)
    t('an address like ' . json_encode($u) . ' is refused', pu_add(['endpoint' => $u] + $sub('/ok'), $iph, 's') === '');
t('wrong keys are refused', pu_add(['keys' => ['p256dh' => 'AAAA', 'auth' => pu_b64($auth)]] + $sub('/ok'), $iph, 's') === '' && !pu_on());
$id = pu_add($sub('/ok1'), $iph, 'login-one-000000');
t('a device is added by name', $id === pu_id($base . '/ok1') && pu_on() && pu_view(pu_load())['devices'][0]['name'] === 'Safari on iPhone');
t('the page is told no address and no key of a device', strpos((string)json_encode(pu_view(pu_load())), '/ok1') === false && strpos((string)json_encode(pu_view(pu_load())), pu_b64($auth)) === false);
$id = pu_add($sub('/ok2'), $iph, 'login-one-000000');
t('the same login with a new address stays one line', count(pu_load()['devices']) === 1 && pu_load()['devices'][0]['id'] === $id);

/* ---- what is due ---- */
$today = date('Y-m-d'); $ago = date('Y-m-d', strtotime('-2 days'));
tasks_modify(function (&$data) use ($today, $ago) {
    $data['tasks'][] = ['id' => 'aaaaaa01', 'name' => 'Pay "Rent" & <b>Water</b>', 'due' => $ago, 'status' => 'active'];
    $data['tasks'][] = ['id' => 'bbbbbb02', 'name' => 'Call Mum', 'due' => $today, 'time' => '00:00', 'status' => 'active'];
    return true;
});
/* one hour for the devices and Telegram (1.89.13): the devices' own hour moves over once, unless Telegram is set up */
nt_update(function (&$x) { $x['hour'] = 9; $x['token'] = $x['chat'] = ''; }); pu_update(function (&$x) { $x['hour'] = 6; });
t('the hour the devices had is the one for both now', pu_view(pu_load())['hour'] === 6 && nt_load()['hour'] === 6 && !array_key_exists('hour', pu_load()));
nt_update(function (&$x) { $x['hour'] = 20; $x['token'] = 'T'; $x['chat'] = '42'; }); pu_update(function (&$x) { $x['hour'] = 6; });
t('...and with Telegram set up, the hour chosen there stays', pu_hour() === 20 && nt_load()['hour'] === 20 && !array_key_exists('hour', pu_load()));
nt_update(function (&$x) { $x['hour'] = 23; $x['token'] = $x['chat'] = ''; });
if ((int)date('G') < 23) { pu_update(function (&$x) { $x['timed'] = false; }); pu_run(); t('before that hour the digest waits', got() === []); }
nt_update(function (&$x) { $x['hour'] = 0; }); pu_update(function (&$x) { $x['backup'] = false; $x['timed'] = true; $x['sent'] = []; });
$r = pu_run(); $g = got();
$dig = array_values(array_filter($g, function ($x) { return $x[3]['g'] === 'digest'; })); $due = array_values(array_filter($g, function ($x) { return $x[3]['g'] === 'task-bbbbbb02'; }));
t('the digest counts and names what is due, in plain text', count($dig) === 1 && $dig[0][1] === '2 Overdue' && strpos($dig[0][2], 'Pay "Rent" & <b>Water</b> · 2 Days Overdue') !== false && $dig[0][3]['u'] === 'web/tasks/', json_encode($g));
t('a task whose time came has its own notification, with what its buttons need', count($due) === 1 && $due[0][1] === 'Call Mum' && $due[0][3]['u'] === 'web/tasks/#task=bbbbbb02' && $due[0][3]['k'] === ['id' => 'bbbbbb02', 'due' => $today, 'done' => 'Done', 'later' => 'Tomorrow'] && $due[0][4]['urgency'] === 'high');
t('it is encrypted, signed and kept for a while by the push service', $due[0][4]['enc'] === 'aes128gcm' && strpos($due[0][4]['auth'], 'vapid t=') === 0 && (int)$due[0][4]['ttl'] > 0 && strpos(base64_decode($due[0][4]['body']), 'Call Mum') === false);
pu_run(); t('each is sent once', got() === []);

/* ---- snooze, the same one as Telegram's ---- */
nt_bot_snooze('bbbbbb02', $today, time() + 3600); pu_run(); t('a snoozed task stays quiet', got() === []);
nt_update(function (&$x) { $x['snooze']['bbbbbb02']['until'] = time() - 5; });
pu_run(); t('and is sent once more when the snooze ends', titles() === 'Call Mum'); pu_run(); t('...once', got() === []);

/* ---- problems ---- */
pu_update(function (&$x) use ($base) { $x['devices'][0]['to'] = $base . '/busy'; $x['sent'] = []; });
$r = pu_run(); got();
t('a push service that is down is an error, the device stays and nothing counts as sent', !$r['ok'] && strpos(pu_load()['lastError'], '503') !== false && count(pu_load()['devices']) === 1 && !pu_load()['sent']);
pu_update(function (&$x) use ($base) { $x['devices'][0]['to'] = $base . '/ok2'; });
pu_run(); t('the next run sends them and clears the problem', count(got()) === 2 && pu_load()['lastError'] === '');
pu_add($sub('/gone'), $iph, 'login-two-000000'); $r = pu_send(pu_msg('Hello', '', 'web/', 'x')); got();
t('a device that is gone is removed', $r['sent'] === 1 && $r['gone'] === 1 && count(pu_load()['devices']) === 1);
pu_update(function (&$x) { $x['devices'][0]['to'] = 'https://127.0.0.1/x'; }); $r = pu_send(pu_msg('Hello', '', 'web/', 'x'));
t('an address inside the server\'s own network is never called, also when it got into the file', $r['sent'] === 0 && strpos($r['error'], 'Could not reach') === 0);
pu_update(function (&$x) use ($base) { $x['devices'][0]['to'] = $base . '/ok2'; });

/* ---- each kind has its switch ---- */
pu_update(function (&$x) { $x['tasks'] = $x['timed'] = false; $x['sent'] = []; }); pu_run(); t('switched off is not sent', got() === []);
pu_update(function (&$x) { $x['backup'] = true; }); pu_run(); $g = got(); t('the backup reminder follows what is due', count($g) === (hub_backup_due(hub_settings(), time()) ? 1 : 0), json_encode($g));
hub_jput(act_file(), (string)json_encode([['t' => time() - 60, 'ev' => 'failed', 'ip' => '203.0.113.9'], ['t' => time() - 50, 'ev' => 'login', 'ip' => '203.0.113.9']]));
pu_update(function (&$x) { $x['secsum'] = true; $x['backup'] = false; }); pu_run(); $g = got();
t('the security summary counts wrong passwords', count($g) === 1 && strpos($g[0][2], '1 wrong password or paused login in the last 24 hours. 1 login that worked.') === 0, json_encode($g));

/* ---- login alerts, and logins that end ---- */
$ctx = ['what' => 'login', 'extra' => '', 'time' => time(), 'ip' => '203.0.113.9', 'country' => 'IN', 'ua' => $iph];
pu_security($ctx); $g = got();
t('a login alert says what, from where and on what', count($g) === 1 && $g[0][1] === 'New Login' && strpos($g[0][2], 'Safari on iPhone · 203.0.113.9 (IN)') !== false, json_encode($g));
pu_update(function (&$x) { $x['login'] = false; }); pu_security($ctx); t('login alerts off: nothing', got() === []);
pu_update(function (&$x) { $x['login'] = true; });
pu_add($sub('/ok3'), 'curl/8', 'login-two-000000'); pu_add($sub('/ok4'), 'curl/8', 'login-three-0000');
pu_login_ended('login-three-0000'); t('logging a device out removes it, and only it', count(pu_load()['devices']) === 2);
pu_login_ended(''); t('an unknown login removes nothing', count(pu_load()['devices']) === 2);
pu_others_ended('login-one-000000', 'login-one-new000');
pu_send(pu_msg('Hello', '', 'web/', 'x')); t('after a new password the other devices get nothing more', implode(' ', array_column(got(), 0)) === '/ok2');
pu_security(['what' => 'password'] + $ctx); $g = array_column(got(), 0); sort($g);
t('...except the alert about it, and then they are gone', $g === ['/ok2', '/ok3'] && array_column(pu_load()['devices'], 'sid') === ['login-one-new000']);

/* ---- the rest of the site knows ---- */
require_once $site . '/web/hub/core/lib/health.php'; require_once $site . '/web/hub/core/lib/backup.php';
t('Health: notifications on a device need the schedule', health_uses_schedule(nt_load()));

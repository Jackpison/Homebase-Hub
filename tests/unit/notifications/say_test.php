<?php
// (1.90.0) The messages the server sends, in the languages of the site (lib/say.php, lib/lang/): every language has every text, with its
// filled-in words and number forms; Telegram accepts each message in each language; the bot still reads the same commands.
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
define('NT_TEST_API', 'http://127.0.0.1:' . getenv('NT_STUB_PORT'));
require $site . '/web/hub/core/lib/notify.php';
require_once $site . '/web/hub/core/lib/push.php'; require_once $site . '/web/hub/core/lib/approval.php'; require_once HUB_WEB . '/tasks/lib.php';
function calls(): array { return array_map(function ($l) { return json_decode($l, true); }, array_filter(explode("\n", (string)@file_get_contents((string)getenv('NT_STUB_LOG'))))); }
function html_ok(string $m): bool { return !preg_match('~<(?!/?(b|i|a|u|s|code|pre)\b)~', $m) && !preg_match('/&(?!(amp|lt|gt|quot|#\d+);)/', $m); }
function in_lang(string $l): void { hub_settings_update(function ($s) use ($l) { $s['lang'] = $l; return $s; }); }
$lib = $site . '/web/hub/core/lib/';

/* ---- the files ---- */
$src = '';
foreach (['hub/core/lib/notify.php', 'hub/core/lib/push.php', 'hub/core/lib/approval.php', 'hub/core/lib/cloud.php', 'tasks/lib.php'] as $f) $src .= file_get_contents($site . '/web/' . $f);
$src .= core_api_src($site);
preg_match_all("/\bsay\('((?:\\\\.|[^'\\\\])*)'/", $src, $m);
$used = array_unique(array_merge(array_map('stripslashes', $m[1]), array_values(NT_COMMANDS), ['Cloud Backup Failed', 'Cloud Backup Has a Problem', 'A script or bot', 'A browser', 'Unknown device']));
$have = array_map(function ($f) { return basename($f, '.json'); }, glob($lib . 'lang/*.json') ?: []); $want = HUB_LANGS; sort($have); sort($want);
t('there is a file for each language of the site', $have === $want, implode(' ', array_merge(array_diff($want, $have), array_diff($have, $want))));
$three = ['pl', 'uk', 'ru', 'cs', 'ro']; $one = ['id', 'vi', 'th', 'ja', 'ko', 'zh-Hans', 'zh-Hant']; $bad = [];
$marks = function (string $x): array { preg_match_all('/\{\w+\}|\/[a-z]{3,}\b/', $x, $m); $m = array_unique($m[0]); sort($m); return $m; };
foreach (HUB_LANGS as $l) {
    $L = array_filter(say_file($l), function ($k) { return $k[0] !== '_'; }, ARRAY_FILTER_USE_KEY);
    foreach (array_diff($used, array_keys($L)) as $k) $bad[] = "$l has no: $k";
    foreach (array_diff(array_keys($L), $used) as $k) $bad[] = "$l, not used: $k";
    foreach ($L as $k => $v) {
        $k = (string)$k; $forms = explode('|', $v); $n = strpos($k, '|') === false ? 1 : (in_array($l, $three, true) ? 3 : (in_array($l, $one, true) ? 1 : 2));
        if (count($forms) !== $n) $bad[] = "$l, " . count($forms) . " forms: $k";
        foreach ($forms as $f) if (trim($f) === '' || $marks($f) !== $marks($k) || substr_count($f, '<b>') !== substr_count(explode('|', $k)[0], '<b>') || substr_count($f, '<b>') !== substr_count($f, '</b>') || strpos($f, '&') !== false || preg_match('~<(?!/?b>)~', $f)) $bad[] = "$l: $f";
    }
}
t('every language has every text, no other, with its filled-in words, commands, bold and number forms (' . count($used) . ' texts)', !$bad, implode("\n", array_slice($bad, 0, 12)));
if (class_exists('MessageFormatter')) {   // the number rules against the ones PHP's intl has
    $bad = [];
    foreach (HUB_LANGS as $l) {
        $f = new MessageFormatter(str_replace('-', '_', $l), '{0,plural,one{0}few{1}many{2}other{9}}');
        for ($n = 0; $n < 230; $n++) { $x = (int)$f->format([$n]); $x = $x === 9 ? (in_array($l, $one, true) ? 0 : (in_array($l, $three, true) ? 2 : 1)) : $x; if ($x !== say_form($l, $n)) { $bad[] = "$l $n"; break; } }
    }
    t('each language picks the right form for 0 to 229', !$bad, implode(', ', $bad));
}

/* ---- which language ---- */
t('a new site writes in English', say_lang() === 'en' && say('Overdue') === 'Overdue' && say('{n} Hour|{n} Hours', ['n' => 3]) === '3 Hours');
in_lang('de'); t('the site in German: its messages too', say('Overdue') === 'Überfällig' && say('A text nobody translated {x}.', ['x' => 1]) === 'A text nobody translated 1.');
in_lang('auto'); t('"Same as the browser": the browser that chose it counts', say_lang() === 'en');
hub_settings_update(function ($s) { $s['langMsg'] = 'fr'; return $s; }); t('...French there, French messages', say_lang() === 'fr');
t('a browser\'s own list of languages is read like the page reads it', hub_lang_asked('xx,nn-NO;q=0.9,de;q=0.8') === 'nb' && hub_lang_asked('zh-TW,en') === 'zh-Hant' && hub_lang_asked('zh-CN') === 'zh-Hans'
    && hub_lang_asked('pt-PT') === 'pt-BR' && hub_lang_asked('en-GB,de') === 'en' && hub_lang_asked('') === 'en' && hub_lang_asked('../x') === 'en');

/* ---- how it reads ---- */
$at = (int)strtotime('2026-10-10 21:30');
foreach (['en' => ['Sat, 10 Oct 2026', '9:30 PM', 'Every Mon, Wed and Fri', 'Monthly on the 2nd Tuesday'], 'de' => ['Sa., 10. Okt. 2026', '21:30', 'Jeden Mo, Mi und Fr', null], 'ja' => ['2026年10月10日(土)', '21:30', null, null], 'ru' => ['сб, 10 окт. 2026 г.', '21:30', null, null], 'th' => ['เสาร์ 10 ต.ค. 2569', '21:30', null, null]] as $l => $w) {
    in_lang($l); $got = [say_date('date', $at), say_date('time', $at), tasks_repeat_label(['n' => 1, 'unit' => 'week', 'wd' => [1, 3, 5]]), tasks_repeat_label(['n' => 1, 'unit' => 'month', 'on' => 'nth', 'nth' => 2, 'dow' => 2])];
    foreach ($w as $i => $x) if ($x !== null) t("$l writes: $x", $got[$i] === $x, $got[$i]);
}
in_lang('de');
t('a date with a full stop does not end a sentence with two', nt_bot_done('zzzzzz99', '2026-10-10', 'paid') === say('That task no longer exists.') && say('Done: {name}. Next date: {date}.', ['name' => 'A', 'date' => '10. Okt.']) === 'Erledigt: A. Nächstes Datum: 10. Okt.');
t('a name with curly brackets stays as it was typed', say('Added: {name}', ['name' => '{date} {n}']) === 'Hinzugefügt: {date} {n}', say('Added: {name}', ['name' => '{date} {n}']));
t('a device is named in the language', nt_device_text('Mozilla/5.0 (iPhone) Version/18.0 Safari/604.1') === 'Safari auf iPhone' && nt_device_text('curl/8') === 'Ein Skript oder Bot');

/* ---- a finished English message (why a backup failed) ---- */
t('a message Settings knows is said in the language', say_made('The backup could not be made.') !== 'The backup could not be made.', say_made('The backup could not be made.'));
t('...one with something filled in keeps it', strpos(say_made('Could not reach example.com.'), 'example.com') !== false);
t('...and one nobody translated stays as it is', say_made('Quite unknown: 42') === 'Quite unknown: 42' && say_made('') === '');

/* ---- every message in every language ---- */
nt_update(function (&$d) { $d['on'] = $d['login'] = $d['secsum'] = $d['tasks'] = $d['timed'] = $d['backup'] = true; $d['token'] = '123456789:' . str_repeat('a', 35); $d['chat'] = '42'; $d['url'] = 'https://hub.example/'; $d['hour'] = 0; });
hub_settings_update(function ($s) { $s['siteName'] = 'Tom & Jerry'; $s['backupEvery'] = 7; $s['backupLast'] = time() - 40 * 86400; return $s; });
hub_jput(act_file(), (string)json_encode([['t' => time() - 60, 'ev' => 'failed', 'ip' => ''], ['t' => time() - 50, 'ev' => 'login', 'ip' => '203.0.113.9']]));
$fresh = function (): void {
    tasks_modify(function (&$data) {
        $d = function (int $n) { return date('Y-m-d', (int)strtotime(($n < 0 ? '' : '+') . $n . ' days')); };
        $data['tasks'] = [['id' => 'aaaaaa01', 'name' => 'Rent <b> & "co"', 'due' => $d(-5), 'status' => 'active', 'price' => 900, 'mode' => 'online', 'repeat' => ['n' => 1, 'unit' => 'month', 'on' => 'last']],
            ['id' => 'bbbbbb02', 'name' => 'Call', 'due' => $d(0), 'time' => '00:00', 'status' => 'active', 'mode' => 'offline', 'repeat' => ['n' => 2, 'unit' => 'week', 'wd' => [2, 4]]],
            ['id' => 'cccccc03', 'name' => 'Gym', 'due' => $d(3), 'status' => 'active'], ['id' => 'dddddd04', 'name' => 'Gym bag', 'due' => $d(1), 'status' => 'active']];
        return true;
    });
};
$bad = []; $long = []; $n0 = count(calls());
$msg = function (string $x) { return ['message' => ['message_id' => 1, 'text' => $x, 'chat' => ['id' => '42']]]; };
$btn = function (string $x) { return ['callback_query' => ['id' => 'q', 'data' => $x, 'message' => ['message_id' => 7, 'text' => 'x', 'chat' => ['id' => '42']]]]; };
foreach (['en', ...HUB_LANGS] as $l) {
    in_lang($l); $fresh(); $n = count(calls()); $today = date('Y-m-d');
    nt_update(function (&$d) { $d['sent'] = []; $d['snooze'] = []; }); nt_run();
    foreach (['login', 'locked', 'password', 'logoutall', 'twostep_on', 'twostep_off', 'recovery', 'restore', 'other'] as $w) nt_security(['what' => $w, 'extra' => $w === 'restore' ? 'Links, Tasks' : '', 'time' => time(), 'ip' => $w === 'login' ? '' : '203.0.113.9', 'country' => 'IN', 'ua' => $w === 'login' ? '' : 'Chrome/1 Windows']);
    foreach (['/help', '/today', '/week', '/next', '/status', '/add', '/add Milk 2 tomorrow 9.30pm', '/done', '/done gym', '/done nothing', '/snooze', '/snooze gym', '/snooze nothing', '/snooze Call 2h', '/done Milk', 'hello'] as $x) nt_handle_update($msg($x));
    nt_handle_update($btn('ts:aaaaaa01:' . date('Y-m-d', (int)strtotime('-5 days')))); nt_handle_update($btn('ap:ok:0123456789abcdef'));
    $new = array_slice(calls(), $n); $read = count(array_filter($new, function ($c) { return $c['method'] === 'sendMessage'; }));
    if ($read < 27) $bad[] = "$l: only $read messages";
    foreach ($new as $c) {
        $x = (string)($c['p']['text'] ?? '');
        if ($c['method'] === 'sendMessage' && (!html_ok($x) || mb_strlen($x) > 4000) || preg_match('/\{\w+\}/', $x) || strpos($x, 'Array') !== false) $bad[] = "$l: $x";
        foreach ($c['p']['reply_markup']['inline_keyboard'] ?? [] as $row) foreach ($row as $b) if (mb_strlen($b['text']) > 34) $long[] = "$l: " . $b['text'];
        foreach ($c['p']['commands'] ?? [] as $k) if (mb_strlen($k['description']) > 256) $long[] = "$l: " . $k['description'];
        if ($c['method'] === 'answerCallbackQuery' && mb_strlen($x) >= 190) $long[] = "$l: $x";
    }
    if (!array_filter(tasks_read()['tasks'], function ($t) { return $t['name'] === 'Milk' && $t['status'] === 'done'; })) $bad[] = "$l: /add and /done did not work";
    foreach ([pu_digest(), pu_secsum_msg(), pu_backup_msg(hub_settings()), pu_due_now(nt_due_lists()[3][0] ?? ['id' => 'x', 'due' => $today, 'name' => 'X', 'time' => '09:00', 'price' => null, 'curx' => 'INR', 'repeat' => ['n' => 1, 'unit' => 'none']])] as $p)
        if (!$p || trim($p['show']['t']) === '' || preg_match('/\{\w+\}|<b>Rent|<\/?b>(?! &)/', $p['show']['t'] . strtr($p['show']['b'], ['Rent <b> & "co"' => ''])) || (isset($p['show']['k']) && ($l !== 'en') === ($p['show']['k']['later'] === 'Tomorrow'))) $bad[] = "$l: " . json_encode($p, JSON_UNESCAPED_UNICODE);
}
t('every message, in English and the ' . count(HUB_LANGS) . ' languages, is one Telegram accepts, with everything filled in, and /add and /done work in each', !$bad, implode("\n", array_slice($bad, 0, 6)));
t('no button or command is too long', !$long, implode("\n", $long));
if (getenv('SAY_DUMP')) file_put_contents((string)getenv('SAY_DUMP'), json_encode(array_slice(calls(), $n0), JSON_UNESCAPED_UNICODE));

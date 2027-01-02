<?php
// 1.89.18: Test a Backup (bk_test, backup.php): every part of a backup file is opened the way a restore would, what is in it is counted,
// a damaged part is named, and nothing on the site changes.
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/boot.php';
require_once $site . '/web/hub/core/lib/backup.php';

$link = fn(int $i) => ['id' => 'l' . $i, 'title' => 'L' . $i, 'url' => 'https://example.com/' . $i];
hub_write_guarded(bk_links_file(), ['settings' => ['title' => 'x'], 'tabs' => [['id' => 'aaaaaaaa', 'title' => 'One', 'categories' => [['id' => 'c', 'title' => 'C', 'links' => [$link(1), $link(2), ['divider' => true]]]]]]]);
hub_jput(bk_info_file(), json_encode(['tabs' => [['id' => 'bbbbbbbb', 'name' => 'T', 'boxes' => []]], 'page' => ['title' => 'I']]));
hub_jput(bk_cards_file(), json_encode(['cards' => [['bank' => 'B', 'name' => 'N']], 'people' => ['Me']]));
require_once HUB_WEB . '/tasks/lib.php';
hub_jput(bk_tasks_file(), json_encode(tasks_clean(['tasks' => [['id' => 'cccccccccc', 'name' => 'Pay', 'due' => '2027-01-05']], 'settings' => []])));

$file = fn(array $pick) => json_decode(json_encode(bk_export($pick)), true);
$by = fn(array $r) => array_column($r, null, 'part');
$all = function () { $o = []; $it = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(hub_data_root(), FilesystemIterator::SKIP_DOTS)); foreach ($it as $f) $o[$f->getPathname()] = md5_file($f->getPathname()); ksort($o); return $o; };

$bk = $file(array_fill_keys(BK_PARTS, true)); unset($bk['parts']['home']);
$before = $all(); $r = $by(bk_test($bk['parts'])); $after = $all();
t('a good backup: every part works', $r && !array_filter($r, fn($x) => !$x['ok']), json_encode($r));
t('...and says what is in it, in the words of the overview', $r['links']['text'] === '1 tab, 2 links' && $r['links']['text'] === bk_overview()['links']['summary'] && $r['cards']['text'] === '1 card, 1 holder' && $r['tasks']['text'] === '1 task', json_encode($r));
t('...and the test changes no file of the site', $before === $after);
t('parts that are not in the file are not listed', array_keys($by(bk_test($file(['tasks' => true])['parts']))) === ['tasks']);

$bad = $bk['parts']; $bad['links']['data'] = ['tabs' => 'no']; $bad['cards'] = ['x' => 1]; $bad['tasks'] = 'text'; $bad['info'] = ['tabs' => [7]];
$r = $by(bk_test($bad));
t('damaged parts are named, the good ones still pass', !$r['links']['ok'] && !$r['cards']['ok'] && !$r['tasks']['ok'] && !$r['info']['ok'] && $r['settings']['ok'], json_encode($r));
$bad = $bk['parts']; $bad['links']['data']['tabs'] = array_fill(0, 21, ['id' => 'x']);
t('more tabs than Links can hold is a problem, as in a restore', !$by(bk_test($bad))['links']['ok']);
$bad = $bk['parts']; $bad['links']['data']['tabs'][] = ['id' => 'dddddddd', 'title' => 'S', 'enc' => 'enc1:' . str_repeat('A', 40)];
t('an encrypted tab without its key is a problem', !$by(bk_test($bad))['links']['ok'] && strpos($by(bk_test($bad))['links']['text'], 'key') !== false);
$bad = $bk['parts']; unset($bad['sitevault']); $bad['cards'] = ['enc' => 'enc1:' . base64_encode(random_bytes(40)), 'kid' => str_repeat('a', 16)];
$threw = ''; try { bk_import($bad, ['cards' => true]); } catch (Exception $e) { $threw = $e->getMessage(); }
$x = $by(bk_test($bad))['cards'];
t('locked Cards without their key: the test and a restore give the same reason', !$x['ok'] && $threw === $x['text'] . ' Nothing was restored.', $threw . ' / ' . $x['text']);

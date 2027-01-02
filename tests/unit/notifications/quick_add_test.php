<?php
declare(strict_types=1);
// 1.90.0: a task typed in plain words ("this needs to be done at 9.30pm"), as Telegram and Home's Quick Add read it. The same list is
// checked against the Tasks page in tests/browser/tasks_more_test.py, so both read every line the same way.
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/notify.php';
$list = json_decode((string)file_get_contents(__DIR__ . '/../../fixtures/quick_add.json'), true);
$bad = [];
foreach ($list['cases'] as $c) {
    $p = nt_parse_add($c['text'], $list['now']) ?? [];
    $got = ['text' => $c['text'], 'name' => $p['name'] ?? '', 'due' => $p['due'] ?? '', 'time' => $p['time'] ?? '', 'repeat' => $p['repeat'] ?? null, 'price' => $p['price'] ?? null, 'cur' => $p['cur'] ?? ''];
    if ($got != $c) $bad[] = json_encode(['want' => $c, 'got' => $got], JSON_UNESCAPED_UNICODE);
}
t('every way of writing a task is read as listed (' . count($list['cases']) . ' lines)', count($list['cases']) > 80 && !$bad, implode("\n", $bad));
t('5/12 is 5 December, or 12 May when Tasks Settings writes dates that way', nt_parse_add('Rent 5/12', $list['now'])['due'] === '2026-12-05' && nt_parse_add('Rent 5/12', $list['now'], true)['due'] === '2027-05-12');
t('only a date or a time and no name: nothing to add', nt_parse_add('tomorrow 9pm') === null);

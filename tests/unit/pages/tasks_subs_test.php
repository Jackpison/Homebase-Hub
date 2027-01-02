<?php
// 1.72.0: calendars you follow in Tasks. An .ics file is read into events in the site's time zone: all-day and timed events, repeating
// events worked out (weekly on weekdays, the last Friday, a count, an end date), skipped and moved dates, cancelled events left out,
// folded lines and escaped text. The address: webcal:// becomes https://, only web addresses are taken, and it is never shown in full.
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/tasks/lib.php';

$ics = implode("\r\n", [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Test//EN',
    'BEGIN:VEVENT', 'UID:a1', 'DTSTART;VALUE=DATE:20261110', 'SUMMARY:Bin day\, green bin', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:a2', 'DTSTART:20261111T183000Z', 'SUMMARY:Call with S', ' am (folded)', 'BEGIN:VALARM', 'TRIGGER:-PT15M', 'END:VALARM', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:a3', 'DTSTART;TZID=Europe/London:20261112T090000', 'SUMMARY:London meeting', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:w1', 'DTSTART;VALUE=DATE:20261102', 'RRULE:FREQ=WEEKLY;BYDAY=MO,TH;COUNT=4', 'SUMMARY:Swim', 'EXDATE;VALUE=DATE:20261105', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:m1', 'DTSTART;VALUE=DATE:20261127', 'RRULE:FREQ=MONTHLY;BYDAY=-1FR;UNTIL=20270301', 'SUMMARY:Book club', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:m1', 'RECURRENCE-ID;VALUE=DATE:20261225', 'DTSTART;VALUE=DATE:20261223', 'SUMMARY:Book club (moved)', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:c1', 'DTSTART;VALUE=DATE:20261115', 'STATUS:CANCELLED', 'SUMMARY:Cancelled party', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:o1', 'DTSTART;VALUE=DATE:20250101', 'SUMMARY:Long ago', 'END:VEVENT',
    'END:VCALENDAR', '']);
$ev = tasks_ics_parse($ics, 'Asia/Kolkata', '2026-11-01', '2027-03-31');
$by = []; foreach ($ev as $e) $by[$e['s']][] = $e['d'] . ($e['t'] !== '' ? ' ' . $e['t'] : '');
t('an all-day event, with an escaped comma', ($by['Bin day, green bin'] ?? null) === ['2026-11-10']);
t('a UTC time is shown in the site time zone (18:30 UTC = 00:00 the next day in India); a folded line is joined; an alarm inside is skipped', ($by['Call with Sam (folded)'] ?? null) === ['2026-11-12 00:00']);
t('a time in another zone (09:00 London = 14:30 India)', ($by['London meeting'] ?? null) === ['2026-11-12 14:30']);
t('weekly on Mon and Thu, 4 times, one date skipped (EXDATE)', ($by['Swim'] ?? null) === ['2026-11-02', '2026-11-09', '2026-11-12']);
t('the last Friday of each month until 1 March, with 25 Dec moved to 23 Dec', ($by['Book club'] ?? null) === ['2026-11-27', '2027-01-29', '2027-02-26'] && ($by['Book club (moved)'] ?? null) === ['2026-12-23']);
t('a cancelled event is left out, and so is one before the window', !isset($by['Cancelled party']) && !isset($by['Long ago']));
t('events come earliest first', array_column($ev, 'd') === array_values(array_map(function ($e) { return $e['d']; }, $ev)) && $ev[0]['d'] === '2026-11-02');
t('at most the given number of events', count(tasks_ics_parse($ics, 'Asia/Kolkata', '2026-11-01', '2027-03-31', 3)) === 3);
t('a daily rule with an interval: every 2 days', tasks_rrule_dates('2026-11-01', 'FREQ=DAILY;INTERVAL=2;COUNT=3', '2026-01-01', '2027-01-01', 100) === ['2026-11-01', '2026-11-03', '2026-11-05']);
t('a monthly rule on the 15th', tasks_rrule_dates('2026-11-15', 'FREQ=MONTHLY;BYMONTHDAY=15;COUNT=2', '2026-01-01', '2027-12-31', 100) === ['2026-11-15', '2026-12-15']);
t('not a calendar at all: no events', tasks_ics_parse('<html>nope</html>', 'UTC', '2026-01-01', '2027-01-01') === []);

t('webcal:// becomes https://', tasks_sub_url('webcal://example.com/cal.ics') === 'https://example.com/cal.ics');
t('only web addresses: not file://, javascript: or a space', tasks_sub_url('file:///etc/passwd') === '' && tasks_sub_url('javascript:alert(1)') === '' && tasks_sub_url('https://a b') === '');
$shown = tasks_sub_show('https://calendar.google.com/calendar/ical/me%40gmail.com/private-0123456789abcdef0123/basic.ics');
t('the address is shown with its middle (where the secret is) hidden', $shown === 'https://calendar.google.com/…/basic.ics' && strpos($shown, 'private') === false);
t('a last part that looks like a key is hidden too', tasks_sub_show('https://x.example/c/0123456789abcdef0123456789abcdef') === 'https://x.example/…');

// 1.90.0: how long an event is, where it is, Outlook's own time zone names, what a wrong address says, and saving one change at a time
$long = implode("\r\n", ['BEGIN:VCALENDAR', 'X-WR-CALNAME:Family\, and friends',
    'BEGIN:VEVENT', 'UID:h1', 'DTSTART;VALUE=DATE:20261029', 'DTEND;VALUE=DATE:20261103', 'SUMMARY:Holiday', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:o1', 'DTSTART;TZID=W. Europe Standard Time:20261110T093000', 'DTEND;TZID=W. Europe Standard Time:20261110T100000', 'LOCATION:Room 4\, first floor', 'SUMMARY:Berlin call', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:o2', 'DTSTART;TZID="Pacific Standard Time":20261110T090000', 'DURATION:PT1H30M', 'SUMMARY:Seattle call', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:n1', 'DTSTART:20261112T220000Z', 'DTEND:20261113T010000Z', 'SUMMARY:Night train', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:c1', 'DTSTART:20261116T080000Z', 'DTEND:20261118T160000Z', 'SUMMARY:Conference', 'END:VEVENT',
    'BEGIN:VEVENT', 'UID:w1', 'DTSTART;VALUE=DATE:20261121', 'DTEND;VALUE=DATE:20261123', 'RRULE:FREQ=WEEKLY;COUNT=2', 'SUMMARY:Weekend away', 'END:VEVENT',
    'END:VCALENDAR', '']);
$x = []; foreach (tasks_ics_parse($long, 'UTC', '2026-11-01', '2026-12-31') as $e) $x[$e['s']][] = $e;
t('an event of several days is there on each of them, also when it began before', array_column($x['Holiday'], 'd') === ['2026-11-01', '2026-11-02'] && array_column($x['Holiday'], 'm') === ['4/5', '5/5'], json_encode($x['Holiday']));
t('a Windows time zone name (Outlook) is understood: 09:30 in Berlin is 08:30 UTC; the end time and the place are kept', $x['Berlin call'] === [['d' => '2026-11-10', 't' => '08:30', 's' => 'Berlin call', 'e' => '09:00', 'l' => 'Room 4, first floor']], json_encode($x['Berlin call']));
t('an end written as a duration, a time zone in quotes', $x['Seattle call'] === [['d' => '2026-11-10', 't' => '17:00', 's' => 'Seattle call', 'e' => '18:30']], json_encode($x['Seattle call']));
t('an event that ends that night stays on its day', $x['Night train'] === [['d' => '2026-11-12', 't' => '22:00', 's' => 'Night train', 'e' => '01:00']], json_encode($x['Night train']));
t('a timed event over days: its time on the first', array_column($x['Conference'], 't') === ['08:00', '', ''] && $x['Conference'][2]['m'] === '3/3', json_encode($x['Conference']));
t('a repeating event of two days', array_column($x['Weekend away'], 'd') === ['2026-11-21', '2026-11-22', '2026-11-28', '2026-11-29']);
t('the name a calendar gives itself', tasks_ics_name($long) === 'Family, and friends' && tasks_ics_name('BEGIN:VCALENDAR') === '');
t('Outlook\'s page link is turned into its calendar link', tasks_sub_url('https://outlook.live.com/owa/calendar/1/2/cid-3/calendar.html') === 'https://outlook.live.com/owa/calendar/1/2/cid-3/calendar.ics');
$g = 'https://calendar.google.com/calendar/';
t('a wrong Google link says which one to copy', strpos(tasks_sub_why($g . 'u/0?cid=abc', 200, true), 'Secret address in iCal format') !== false && strpos(tasks_sub_why($g . 'ical/me/public/basic.ics', 404), 'not public') !== false && strpos(tasks_sub_why('https://x.example/a.ics', 404), '404') !== false);
$one = function (string $id) { return ['id' => $id, 'name' => $id, 'url' => "https://x.example/$id.ics", 'color' => '#4cc9f0', 'at' => time(), 'good' => 5, 'error' => '', 'events' => []]; };
tasks_subs_modify(function (&$l) use ($one) { $l = [$one('aaaaaaaa'), $one('bbbbbbbb')]; });
tasks_subs_modify(function (&$l) use ($one) { $l[] = $one('cccccccc'); });
t('one change at a time: the others stay', array_column(tasks_subs_load(), 'id') === ['aaaaaaaa', 'bbbbbbbb', 'cccccccc'] && tasks_subs_load()[0]['good'] === 5);
[$from, $to] = tasks_subs_window('UTC');
t('the calendars cover all of this month and the last, and a year ahead', $from === (new DateTimeImmutable('first day of last month', new DateTimeZone('UTC')))->format('Y-m-d') && $to > gmdate('Y-m-d', time() + 365 * 86400));

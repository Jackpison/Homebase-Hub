<?php
declare(strict_types=1);
// Website pictures and the live demo only: invented widgets for Home (a countdown, a pinned note, World Clock, and a forecast written as if the server had saved it). Usage: php seed_home.php /path/to/site dock|glance
require $argv[1] . '/web/home/lib.php';
$info = hub_read_guarded(hub_dir('info') . '/info.php'); $tab = $info['tabs'][0]; $box = $tab['boxes'][0];
$d = fn($n) => date('Y-m-d', strtotime("$n days"));
$s = load_site();
$s['widgets'] = clean_widgets(['style' => $argv[2], 'clock' => true, 'list' => array_map(fn($id) => ['id' => $id, 'on' => true], ['today', 'countdown', 'weather', 'note', 'calendar', 'worldclock', 'quote', 'tools', 'pad']),
  'countdown' => ['name' => 'Goa Trip', 'date' => $d(12)], 'note' => ['tab' => $tab['id'], 'box' => $box['id']],
  'zones' => [['tz' => 'Europe/London', 'name' => 'London'], ['tz' => 'America/New_York', 'name' => 'New York']], 'weather' => ['town' => 'Bengaluru', 'unit' => 'c']]);
write_json(SITE_FILE, clean_site($s));
$days = [[$d(0), 29, 19, 'Partly cloudy', 'partly'], [$d(1), 27, 19, 'Rain', 'rain'], [$d(2), 28, 18, 'Mostly clear', 'sun']];
write_json(weather_file(), ['key' => 'bengaluru|c', 'town' => 'bengaluru', 'place' => ['name' => 'Bengaluru, Karnataka', 'lat' => 12.97, 'lon' => 77.59], 'saved' => time() + 86400,
  'data' => ['temp' => 27, 'text' => 'Partly cloudy', 'pic' => 'partly', 'day' => true, 'place' => 'Bengaluru, Karnataka', 'unit' => '°C', 'saved' => time() + 86400,
             'days' => array_map(fn($x) => ['date' => $x[0], 'max' => $x[1], 'min' => $x[2], 'text' => $x[3], 'pic' => $x[4]], $days)]]);
pad_write("Ask about the rent receipt.");

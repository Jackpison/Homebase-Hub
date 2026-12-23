<?php
declare(strict_types=1);
// Website pictures and the live demo only: invented visit counts for Links. Usage: php seed_visits.php /path/to/site
require $argv[1] . '/web/links/lib.php';
$d = hub_read_guarded(hub_dir('links') . '/bookmarks.php');
foreach (['https://news.ycombinator.com' => 14, 'https://github.com' => 23, 'https://www.wikipedia.org' => 6, 'https://stackoverflow.com' => 9, 'https://www.openstreetmap.org' => 3, 'http://192.168.1.1' => 4, 'https://bandcamp.com' => 2] as $u => $n)
    for ($i = 0; $i < $n; $i++) visits_add($u, 'shot' . $i, $d, false, time() - 3600 * $i);

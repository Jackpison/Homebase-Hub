<?php
declare(strict_types=1);
// The live demo only: runs once in the visitor's browser, after the first setup: the visitor's time zone. seed_demo.php and the others follow (see seed() in sw.js).
$zone = trim((string)@file_get_contents('/seed/zone.txt'));
require '/site/web/hub/core/lib/boot.php';
date_default_timezone_set(in_array($zone, timezone_identifiers_list(), true) ? $zone : 'UTC');
$s = hub_settings();
if (in_array($zone, timezone_identifiers_list(), true)) $s['tz'] = $zone;
hub_settings_save($s);
echo 'ready';

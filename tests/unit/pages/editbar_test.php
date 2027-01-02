<?php
// 1.53.5: the edit bar's look per page (Settings of each page > Edit Bar), kept in the site settings as editBar.
// Only "text" (icons and text) is stored; icons only is the default and stores nothing. Runs on its own copy of src/ (run.php).
[$self, $site] = $argv + [1 => ''];
require __DIR__ . '/../lib.php';
require $site . '/web/hub/core/lib/boot.php';

t('a site without the setting: every page shows icons only', hub_settings()['editBar'] === []);
$c = hub_clean_settings(['editBar' => ['links' => 'text', 'cards' => 'icons', 'tasks' => 'TEXT', 'tools' => 'text', 'evil' => 'text', 'home' => ['text']]]);
t('only "text" is kept, only for pages that have an edit bar (Home, Links, Info, Cards, Tasks)', $c['editBar'] === ['links' => 'text'], json_encode($c['editBar']));
t('a damaged value is ignored, never an error', hub_clean_settings(['editBar' => 'text'])['editBar'] === [] && hub_clean_settings(['editBar' => null])['editBar'] === []);
$s = hub_settings_update(function ($cur) { $cur['editBar'] = ['info' => 'text', 'home' => 'text']; return $cur; });
unset($GLOBALS['__hub_settings']);
t('it is saved and read back', hub_settings()['editBar'] === ['home' => 'text', 'info' => 'text'], json_encode(hub_settings()['editBar']));
$pub = json_decode(json_encode(hub_public_state()), true);
t('every page receives it (it is not private), also when nothing is set (an empty object)', ($pub['editBar'] ?? null) === ['home' => 'text', 'info' => 'text']
  && json_encode(hub_public_state_empty_editbar()) === '{}');
function hub_public_state_empty_editbar() { hub_settings_update(function ($cur) { $cur['editBar'] = []; return $cur; }); unset($GLOBALS['__hub_settings']); return hub_public_state()['editBar']; }
$js = (string)file_get_contents($site . '/web/hub/core/assets/shell.js');
t('the Settings page has no pencil', strpos($js, "var HAS_EDIT = APP !== 'settings';") !== false);
foreach (['home/index.php', 'links/index.html', 'info/index.html', 'cards/index.html', 'tasks/index.html'] as $f) {
    $h = (string)file_get_contents($site . '/web/' . $f);
    // (1.86.5) a page whose window comes from the shared builder (HUB.settingsWindow) names the Edit Bar row in its script; the builder draws the choice and Save
    $built = ['home/index.php' => 'home/assets/app.js', 'cards/index.html' => 'cards/assets/cards.js', 'info/index.html' => 'info/assets/info.js', 'links/index.html' => 'links/assets/links.js', 'tasks/index.html' => 'tasks/assets/tasks.js'][$f] ?? null;
    if ($built !== null) {
        $pj = (string)file_get_contents($site . '/web/' . $built);
        $ok = preg_match_all('/\{ ?std: ?["\']editbar["\']/', $pj) === 1 && substr_count($pj, 'HUB.settingsWindow(') === 1 && strpos($h, 'data-ix-editbar') === false && substr_count($h, 'data-hub-main') === 1;
    } else {
        $ok = substr_count($h, 'data-ix-editbar') === 1 && substr_count($h, 'data-ix-save') === 1 && substr_count($h, 'data-hub-main') === 1;
    }
    t("$f: its Settings has the Edit Bar choice, saved with its Save button, and its Settings item stays in the pencil menu", $ok);
}
$fj = (string)file_get_contents($site . '/web/files/assets/files.js');
t('(1.86.6) Files takes its Settings parts from the shared builder, Edit Bar included', strpos($fj, 'HUB.settingsParts([') !== false && preg_match('/std: "editbar", id: "deb"/', $fj) === 1 && strpos($fj, '"data-ix-editbar"') === false);
t('(1.86.5) the shared builder draws the Edit Bar choice and a Save button that the shell saves with', strpos($js, 'data-ix-editbar><option value="icons">\' + tr(\'Icons Only\') + \'</option><option value="text">\' + tr(\'Icons and Text\') + \'</option></select>') !== false
  && strpos($js, 'data-ix-save>\' + esc(tr(f.saveText') !== false);
// 1.53.8: Trust This Browser starts unticked, also on the "Approve in Telegram" step (the browser test sees only the code step)
t('Trust This Browser is never ticked by itself (code step and Approve in Telegram)', strpos($js, '<input type="checkbox" id="ix-ltrust">') !== false
  && strpos($js, "(trust === true ? ' checked' : '')") !== false && strpos($js, 'approvalWait(j.approval, pw, twoStep && $(\'#ix-ltrust\').checked') !== false);

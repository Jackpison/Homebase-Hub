<?php
// Router for `php -S`: stands in for a browser's push service. Writes each notification (headers and body) to PU_STUB_LOG.
// /ok... is taken (201), /gone... answers 410 (that device is no longer there), /busy... answers 503.
$path = (string)parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
file_put_contents((string)getenv('PU_STUB_LOG'), json_encode(['path' => $path, 'auth' => $_SERVER['HTTP_AUTHORIZATION'] ?? '', 'enc' => $_SERVER['HTTP_CONTENT_ENCODING'] ?? '',
    'ttl' => $_SERVER['HTTP_TTL'] ?? '', 'urgency' => $_SERVER['HTTP_URGENCY'] ?? '', 'body' => base64_encode((string)file_get_contents('php://input'))]) . "\n", FILE_APPEND);
http_response_code(strpos($path, '/gone') === 0 ? 410 : (strpos($path, '/busy') === 0 ? 503 : 201));

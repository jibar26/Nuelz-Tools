<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$pdo = get_pdo();
json_out([
    'ok' => true,
    'service' => 'nuelz-toolz-cpanel-php',
    'zeroFileStorage' => true,
    'database' => $pdo ? 'mysql' : 'stateless-fallback',
]);

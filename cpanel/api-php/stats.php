<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$pdo = get_pdo();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    if (!$pdo) json_out(['stats' => []]);
    $rows = $pdo->query('SELECT tool_id, uses_count FROM tool_usage_stats ORDER BY uses_count DESC LIMIT 150')->fetchAll();
    json_out(['stats' => $rows]);
}

if ($method === 'POST') {
    $body = read_json_body();
    $toolId = strtolower(trim((string)($body['tool_id'] ?? '')));
    if (!preg_match('/^[a-z0-9-]{2,64}$/', $toolId)) {
        json_out(['error' => 'tool_id tidak valid.'], 400);
    }
    if (!$pdo) json_out(['ok' => true, 'stored' => false]);
    $stmt = $pdo->prepare('INSERT INTO tool_usage_stats (tool_id, uses_count) VALUES (:id, 1) ON DUPLICATE KEY UPDATE uses_count = uses_count + 1');
    $stmt->execute([':id' => $toolId]);
    json_out(['ok' => true, 'stored' => true]);
}

json_out(['error' => 'Method tidak diizinkan.'], 405);

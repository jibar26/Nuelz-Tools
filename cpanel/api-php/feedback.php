<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') {
    json_out(['error' => 'Method tidak diizinkan.'], 405);
}

$body = read_json_body();
$allowedCats = ['suggestion', 'bug', 'praise'];
$category = in_array($body['category'] ?? '', $allowedCats, true) ? (string)$body['category'] : 'suggestion';
$message = mb_substr(trim((string)($body['message'] ?? '')), 0, 1000);
$toolId = !empty($body['tool_id']) ? mb_substr(trim((string)$body['tool_id']), 0, 64) : null;

if (mb_strlen($message) < 5) {
    json_out(['error' => 'Pesan minimal 5 karakter.'], 400);
}

$pdo = get_pdo();
if (!$pdo) json_out(['ok' => true, 'stored' => false]);

$stmt = $pdo->prepare('INSERT INTO tool_feedback (category, message, tool_id) VALUES (:cat, :msg, :tid)');
$stmt->execute([':cat' => $category, ':msg' => $message, ':tid' => $toolId]);
json_out(['ok' => true, 'stored' => true], 201);

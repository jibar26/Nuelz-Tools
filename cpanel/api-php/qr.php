<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$pdo = get_pdo();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$allowedThemes = ['rose-berry', 'tulip-magenta', 'marigold-sunset', 'sage-botanical'];

if ($method === 'GET') {
    $slug = strtolower(trim((string)($_GET['slug'] ?? '')));
    if (!preg_match('/^[a-z0-9-]{4,24}$/', $slug)) {
        json_out(['error' => 'Slug QR tidak valid.'], 400);
    }
    if (!$pdo) json_out(['error' => 'Database MySQL belum dikonfigurasi.'], 503);

    $upd = $pdo->prepare('UPDATE floral_qr_links SET views = views + 1 WHERE slug = :slug');
    $upd->execute([':slug' => $slug]);

    $sel = $pdo->prepare('SELECT slug, target_url, flower_theme, title, views, created_at FROM floral_qr_links WHERE slug = :slug LIMIT 1');
    $sel->execute([':slug' => $slug]);
    $row = $sel->fetch();
    if (!$row) json_out(['error' => 'Tautan QR tidak ditemukan.'], 404);
    $row['storage'] = 'database';
    json_out($row, 200);
}

if ($method === 'POST') {
    $body = read_json_body();
    $targetUrl = trim((string)($body['target_url'] ?? ''));
    $theme = in_array($body['flower_theme'] ?? '', $allowedThemes, true) ? (string)$body['flower_theme'] : 'rose-berry';
    $title = mb_substr(trim((string)($body['title'] ?? '')), 0, 120);

    if ($targetUrl === '' || strlen($targetUrl) > 2048 || !is_safe_http_url($targetUrl)) {
        json_out(['error' => 'URL tujuan harus berupa tautan http:// atau https:// yang valid.'], 400);
    }
    if (!$pdo) json_out(['error' => 'Database MySQL belum dikonfigurasi.'], 503);

    $slug = random_slug(8);
    $ins = $pdo->prepare('INSERT INTO floral_qr_links (slug, target_url, flower_theme, title) VALUES (:slug, :url, :theme, :title)');
    $ins->execute([':slug' => $slug, ':url' => $targetUrl, ':theme' => $theme, ':title' => $title]);

    json_out([
        'slug' => $slug,
        'target_url' => $targetUrl,
        'flower_theme' => $theme,
        'title' => $title,
        'views' => 0,
        'storage' => 'database',
    ], 201);
}

json_out(['error' => 'Method tidak diizinkan.'], 405);

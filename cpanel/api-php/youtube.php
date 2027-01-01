<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$rawUrl = trim((string)($_GET['url'] ?? ''));
$lang = preg_replace('/[^a-zA-Z-]/', '', (string)($_GET['lang'] ?? 'id')) ?: 'id';

$videoId = null;
if (preg_match('/^[a-zA-Z0-9_-]{11}$/', $rawUrl)) {
    $videoId = $rawUrl;
} elseif (preg_match('/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/', $rawUrl, $m)) {
    $videoId = $m[1];
}

if (!$videoId) {
    json_out(['error' => 'URL YouTube tidak valid.'], 400);
}

$thumbnails = [
    ['quality' => 'Max HD (1280×720)', 'url' => "https://i.ytimg.com/vi/{$videoId}/maxresdefault.jpg"],
    ['quality' => 'Standard (640×480)', 'url' => "https://i.ytimg.com/vi/{$videoId}/sddefault.jpg"],
    ['quality' => 'High (480×360)', 'url' => "https://i.ytimg.com/vi/{$videoId}/hqdefault.jpg"],
];

$title = "YouTube Video ({$videoId})";
$author = 'YouTube';
$ctx = stream_context_create(['http' => ['timeout' => 8, 'header' => "User-Agent: Mozilla/5.0\r\n"]]);

$oembed = @file_get_contents('https://www.youtube.com/oembed?url=' . urlencode("https://www.youtube.com/watch?v={$videoId}") . '&format=json', false, $ctx);
if ($oembed) {
    $meta = json_decode($oembed, true);
    if (!empty($meta['title'])) $title = $meta['title'];
    if (!empty($meta['author_name'])) $author = $meta['author_name'];
}

$transcript = [];
$transcriptLang = '';
$note = '';
$html = @file_get_contents("https://www.youtube.com/watch?v={$videoId}&hl={$lang}", false, $ctx);
if ($html && preg_match('/"captionTracks":(\[.*?\])/', $html, $cm)) {
    $tracks = json_decode($cm[1], true) ?: [];
    $chosen = null;
    foreach ($tracks as $t) {
        if (($t['languageCode'] ?? '') === $lang) { $chosen = $t; break; }
    }
    if (!$chosen && count($tracks) > 0) $chosen = $tracks[0];
    if ($chosen && str_starts_with((string)($chosen['baseUrl'] ?? ''), 'https://www.youtube.com/api/timedtext')) {
        $transcriptLang = (string)($chosen['name']['simpleText'] ?? $chosen['languageCode'] ?? '');
        $xml = @file_get_contents($chosen['baseUrl'], false, $ctx);
        if ($xml && preg_match_all('/<text start="([^"]+)"(?: dur="([^"]+)")?[^>]*>([\s\S]*?)<\/text>/', $xml, $segs, PREG_SET_ORDER)) {
            foreach ($segs as $seg) {
                $txt = trim(strip_tags(html_entity_decode($seg[3], ENT_QUOTES | ENT_XML1, 'UTF-8')));
                if ($txt !== '') {
                    $transcript[] = [
                        'start' => (float)$seg[1],
                        'duration' => (float)($seg[2] ?: 3),
                        'text' => $txt,
                    ];
                }
            }
        }
    }
} else {
    $note = 'Subtitle publik tidak tersedia untuk video ini atau dibatasi YouTube.';
}

json_out([
    'videoId' => $videoId,
    'title' => $title,
    'author' => $author,
    'thumbnails' => $thumbnails,
    'transcript' => $transcript,
    'transcriptLanguage' => $transcriptLang,
    'transcriptAvailable' => count($transcript) > 0,
    'note' => $note ?: null,
]);

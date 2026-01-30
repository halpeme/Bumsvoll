<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST');
header('Access-Control-Allow-Headers: Content-Type');

// Determine which game's highscores to use
// Check GET first, then POST body
$game = isset($_GET['game']) ? $_GET['game'] : 'beer';

// For POST requests, also check the JSON body
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $postData = json_decode(file_get_contents('php://input'), true);
    if (isset($postData['game'])) {
        $game = $postData['game'];
    }
}

$validGames = ['beer', 'beerjump'];
if (!in_array($game, $validGames)) {
    $game = 'beer';
}

$file = $game === 'beerjump' ? 'highscores_beerjump.json' : 'highscores.json';

// ===== FILE LOCKING HELPERS =====
function readJsonFileLocked($filepath) {
    if (!file_exists($filepath)) {
        return [];
    }
    $handle = fopen($filepath, 'r');
    if (!$handle) {
        return [];
    }
    flock($handle, LOCK_SH); // Shared lock for reading
    $content = fread($handle, filesize($filepath) ?: 1);
    flock($handle, LOCK_UN);
    fclose($handle);
    $data = json_decode($content, true);
    return is_array($data) ? $data : [];
}

function writeJsonFileLocked($filepath, $data) {
    $handle = fopen($filepath, 'c'); // Create if not exists
    if (!$handle) {
        return false;
    }
    flock($handle, LOCK_EX); // Exclusive lock for writing
    ftruncate($handle, 0);
    fwrite($handle, json_encode($data));
    fflush($handle);
    flock($handle, LOCK_UN);
    fclose($handle);
    return true;
}

// ===== RATE LIMITING =====
function checkRateLimit($ip, $maxRequests = 10, $windowSeconds = 3600) {
    $rateLimitDir = __DIR__ . '/rate_limits';
    if (!is_dir($rateLimitDir)) {
        mkdir($rateLimitDir, 0755, true);
    }

    $rateLimitFile = $rateLimitDir . '/' . md5($ip) . '.json';
    $now = time();
    $requests = [];

    if (file_exists($rateLimitFile)) {
        $data = json_decode(file_get_contents($rateLimitFile), true);
        if (is_array($data)) {
            // Filter out expired entries
            $requests = array_filter($data, function($timestamp) use ($now, $windowSeconds) {
                return ($now - $timestamp) < $windowSeconds;
            });
        }
    }

    if (count($requests) >= $maxRequests) {
        return false; // Rate limit exceeded
    }

    // Add current request
    $requests[] = $now;
    file_put_contents($rateLimitFile, json_encode(array_values($requests)));

    return true;
}

// Initialize file if not exists
if (!file_exists($file)) {
    file_put_contents($file, json_encode([]));
}

// Handle GET request (Fetch scores)
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $scores = readJsonFileLocked($file);

    // Filter for daily scores if requested
    if (isset($_GET['daily']) && $_GET['daily'] === 'true') {
        $today = date('Y-m-d');
        $scores = array_filter($scores, function ($s) use ($today) {
            return isset($s['date']) && $s['date'] === $today;
        });
        $scores = array_values($scores); // Re-index array
    }

    // Filter for recent scores if requested
    if (isset($_GET['recent']) && $_GET['recent'] === 'true') {
        // Sort by timestamp descending (most recent first)
        usort($scores, function ($a, $b) {
            $timestampA = isset($a['timestamp']) ? $a['timestamp'] : null;
            $timestampB = isset($b['timestamp']) ? $b['timestamp'] : null;

            // Both have timestamps - compare them
            if ($timestampA !== null && $timestampB !== null) {
                return $timestampB - $timestampA;
            }

            // Only A has timestamp - A is more recent
            if ($timestampA !== null && $timestampB === null) {
                return -1;
            }

            // Only B has timestamp - B is more recent
            if ($timestampA === null && $timestampB !== null) {
                return 1;
            }

            // Neither has timestamp - fallback to date comparison
            $dateA = isset($a['date']) ? $a['date'] : '';
            $dateB = isset($b['date']) ? $b['date'] : '';

            $dateComparison = strcmp($dateB, $dateA); // Descending (most recent first)

            if ($dateComparison !== 0) {
                return $dateComparison;
            }

            // Same date, no timestamp - sort by score
            return $b['score'] - $a['score'];
        });
        echo json_encode(array_slice($scores, 0, 10));
        exit;
    }

    // Sort by score descending
    usort($scores, function ($a, $b) {
        return $b['score'] - $a['score'];
    });

    echo json_encode(array_slice($scores, 0, 10));
    exit;
}

// Handle POST request (Submit score)
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    // Check rate limit (10 submissions per hour per IP)
    $clientIP = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? $_SERVER['REMOTE_ADDR'] ?? 'unknown';
    if (!checkRateLimit($clientIP)) {
        http_response_code(429);
        echo json_encode(['error' => 'Too many requests. Please try again later.']);
        exit;
    }

    // Reuse the $postData from above if it exists, otherwise decode
    $input = isset($postData) ? $postData : json_decode(file_get_contents('php://input'), true);

    if (!isset($input['name']) || !isset($input['score'])) {
        http_response_code(400);
        echo json_encode(['error' => 'Missing name or score']);
        exit;
    }

    $name = htmlspecialchars(substr(strip_tags(trim($input['name'])), 0, 15), ENT_QUOTES, 'UTF-8'); // Sanitize, encode & limit length
    $score = intval($input['score']);

    if (empty($name) || $score < 0 || $score > 1000000) { // Max 1 million
        http_response_code(400);
        echo json_encode(['error' => 'Invalid input']);
        exit;
    }

    // ===== PROFANITY FILTER =====
    // Normalize leetspeak and special characters
    function normalizeName($str)
    {
        $replacements = [
            '0' => 'o',
            '1' => 'i',
            '3' => 'e',
            '4' => 'a',
            '5' => 's',
            '7' => 't',
            '8' => 'b',
            '@' => 'a',
            '$' => 's',
            '!' => 'i',
            '+' => 't',
            '(' => 'c',
            ')' => 'o',
            '|' => 'l',
            '/' => 'l',
            '\\' => 'l',
            '*' => '',
            '.' => '',
            '_' => '',
            '-' => '',
            ' ' => ''
        ];
        $str = strtolower($str);
        $str = strtr($str, $replacements);
        // Remove repeated characters (fuuuck -> fuck)
        $str = preg_replace('/(.)\1{2,}/', '$1', $str);
        return $str;
    }

    // Simplified bad word list - essential terms only
    $badWords = [
        // Nazi/Political (keep all - zero tolerance)
        'hitler',
        'nazi',
        'heil',
        'nsdap',
        'hakenkreuz',
        'swastika',

        // Worst German profanity
        'hurensohn',
        'fotze',
        'wichser',
        'arschloch',
        'missgeburt',

        // Worst English profanity  
        'fuck',
        'cunt',
        'nigger',
        'nigga',
        'faggot',
        'retard',

        // Racist slurs (German + English)
        'kanake',
        'neger',
        'judensau',
        'chink',
        'spic',
        'kike',

        // Violence/Crime
        'rape',
        'pedo',
        'terrorist',
        'kys',

        // Common trolling
        'sex',
        'porn',
        'penis',
        'vagina'
    ];

    $normalizedName = normalizeName($name);

    foreach ($badWords as $word) {
        if (strpos($normalizedName, $word) !== false) {
            http_response_code(400);
            echo json_encode(['error' => 'Invalid name', 'profanity' => true]);
            exit;
        }
    }
    // ===== END PROFANITY FILTER =====

    $scores = readJsonFileLocked($file);

    $scores[] = [
        'name' => $name,
        'score' => $score,
        'date' => date('Y-m-d'),
        'timestamp' => time()
    ];

    // Sort all scores by score descending
    usort($scores, function ($a, $b) {
        return $b['score'] - $a['score'];
    });

    // Get cutoff date (7 days ago)
    $cutoffDate = date('Y-m-d', strtotime('-7 days'));

    // Build final list: keep scores that are either:
    // 1. In top 10 all-time (never deleted), OR
    // 2. From the last 7 days (to preserve daily leaderboards)
    $keepScores = [];

    foreach ($scores as $idx => $s) {
        $isTop10 = $idx < 10;
        $isRecent = isset($s['date']) && $s['date'] >= $cutoffDate;

        if ($isTop10 || $isRecent) {
            $keepScores[] = $s;
        }
    }

    writeJsonFileLocked($file, $keepScores);

    echo json_encode(['success' => true, 'scores' => array_slice($keepScores, 0, 10)]);
    exit;
}
?>
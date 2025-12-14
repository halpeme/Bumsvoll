<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST');
header('Access-Control-Allow-Headers: Content-Type');

// Determine which game's highscores to use
$game = isset($_GET['game']) ? $_GET['game'] : 'beer';
$validGames = ['beer', 'beerjump'];
if (!in_array($game, $validGames)) {
    $game = 'beer';
}

$file = $game === 'beerjump' ? 'highscores_beerjump.json' : 'highscores.json';

// Initialize file if not exists
if (!file_exists($file)) {
    file_put_contents($file, json_encode([]));
}

// Handle GET request (Fetch scores)
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $scores = json_decode(file_get_contents($file), true);
    if (!$scores)
        $scores = [];

    // Filter for daily scores if requested
    if (isset($_GET['daily']) && $_GET['daily'] === 'true') {
        $today = date('Y-m-d');
        $scores = array_filter($scores, function ($s) use ($today) {
            return isset($s['date']) && $s['date'] === $today;
        });
        $scores = array_values($scores); // Re-index array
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
    $input = json_decode(file_get_contents('php://input'), true);

    if (!isset($input['name']) || !isset($input['score'])) {
        http_response_code(400);
        echo json_encode(['error' => 'Missing name or score']);
        exit;
    }

    $name = substr(strip_tags(trim($input['name'])), 0, 15); // Sanitize & limit length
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

    // Extensive bad word list (German + English + Bavarian)
    $badWords = [
        // === GERMAN - Nazi/Political ===
        'hitler',
        'nazi',
        'nsdap',
        'heil',
        'reich',
        'drittes',
        'fuhrer',
        'führer',
        'hakenkreuz',
        'swastika',
        'goebels',
        'goebbels',
        'himmler',
        'mengele',
        'ss',
        'gestapo',
        'auschwitz',
        'holocaust',
        'vergasen',
        'juden',

        // === GERMAN - General Profanity ===
        'arsch',
        'arschloch',
        'arschgeige',
        'arschgesicht',
        'arschkriecher',
        'scheiße',
        'scheisse',
        'scheiss',
        'beschissen',
        'anscheissen',
        'fick',
        'ficken',
        'ficker',
        'gefickt',
        'verfickt',
        'abgefuckt',
        'fickfehler',
        'hurensohn',
        'hure',
        'nutte',
        'dirne',
        'prostituierte',
        'bordsteinschwalbe',
        'fotze',
        'muschi',
        'möse',
        'mose',
        'votze',
        'fott',
        'wichser',
        'wichsen',
        'gewichst',
        'wichse',
        'schwanz',
        'pimmel',
        'lansen',
        'johannes',
        'glied',
        'titten',
        'brüste',
        'möpse',

        // === GERMAN - Insults ===
        'schwuchtel',
        'schwuler',
        'schwul',
        'lesbe',
        'homo',
        'tunte',
        'warmer',
        'missgeburt',
        'fehlgeburt',
        'abtreibung',
        'spast',
        'spasti',
        'spastiker',
        'behindert',
        'behinderter',
        'krüppel',
        'mongo',
        'mongole',
        'downie',
        'idiot',
        'vollidiot',
        'volldepp',
        'depp',
        'dummkopf',
        'blödmann',
        'dödel',
        'pisser',
        'pisse',
        'anpissen',
        'kacke',
        'kackbratze',
        'kacknoob',
        'schlampe',
        'flittchen',
        'luder',
        'bastard',
        'bankert',
        'wechselbalg',
        'penner',
        'obdachloser',
        'hartzer',
        'assi',
        'asozial',
        'asozialer',
        'asi',
        'dreck',
        'dreckig',
        'drecksau',
        'dreckstück',
        'dreckskerl',
        'sau',
        'sauhund',
        'saukerl',
        'saumensch',
        'schwein',
        'ferkel',
        'miststück',
        'mistkerl',
        'trottel',
        'volltrottel',
        'vollhorst',
        'horst',
        'vollpfosten',
        'pfosten',
        'spacko',
        'spacken',
        'lappen',
        'lusche',
        'wixer',
        'opfer',
        'loser',
        'versager',
        'hackfresse',
        'fratze',
        'fresse',
        'schnauze',

        // === GERMAN - Racist/Ethnic Slurs ===
        'kanake',
        'kanacke',
        'kameltreiber',
        'neger',
        'mohr',
        'bimbo',
        'nigger',
        'nigga',
        'jude',
        'judensau',
        'judenpack',
        'saujude',
        'zigeuner',
        'zigo',
        'sinti',
        'polacke',
        'pollack',
        'türke',
        'kümmeltürke',
        'knoblauchfresser',
        'schlitzauge',
        'gelbe',
        'itaker',
        'spaghettifresser',
        'russe',
        'iwan',
        'kartoffel',
        'alman',

        // === BAVARIAN/AUSTRIAN DIALECT ===
        'oaschloch',
        'oarsch',
        'gschissener',
        'gschissene',
        'depp',
        'deif',
        'deifl',
        'saubua',
        'saudackel',
        'saufratze',
        'gstinkerter',
        'brunzkachel',
        'zipfi',
        'zipfe',
        'wappler',
        'tschapperl',
        'dodl',
        'dodel',
        'gfrast',
        'grattler',
        'beidl',
        'schleich',
        'hurnbeidl',
        'graffl',
        'zuagroaster',

        // === ENGLISH - Sexual ===
        'fuck',
        'fucker',
        'fucking',
        'fucked',
        'motherfucker',
        'fuckface',
        'clusterfuck',
        'shit',
        'shitty',
        'bullshit',
        'shithead',
        'shitface',
        'dipshit',
        'horseshit',
        'ass',
        'asshole',
        'asswipe',
        'asshat',
        'jackass',
        'dumbass',
        'fatass',
        'smartass',
        'bitch',
        'bitchy',
        'sonofabitch',
        'cunt',
        'twat',
        'dick',
        'dickhead',
        'dickface',
        'dickwad',
        'cock',
        'cocksucker',
        'cockhead',
        'penis',
        'dong',
        'schlong',
        'wiener',
        'willy',
        'pussy',
        'vagina',
        'vag',
        'cooch',
        'boob',
        'tits',
        'titty',
        'titties',
        'nipple',
        'whore',
        'slut',
        'skank',
        'tramp',
        'hoe',
        'hooker',
        'jizz',
        'cum',
        'semen',
        'sperm',
        'ejaculate',
        'blowjob',
        'handjob',
        'rimjob',
        'boner',
        'erection',
        'orgasm',
        'masturbate',
        'jerkoff',
        'wank',
        'fap',

        // === ENGLISH - Insults ===
        'bastard',
        'damn',
        'dammit',
        'crap',
        'piss',
        'pissed',
        'fag',
        'faggot',
        'queer',
        'homo',
        'dyke',
        'tranny',
        'retard',
        'retarded',
        'tard',
        'spaz',
        'spastic',
        'moron',
        'imbecile',
        'dimwit',
        'dolt',
        'dunce',
        'douche',
        'douchebag',
        'scumbag',
        'sleazebag',
        'dirtbag',
        'jerk',
        'creep',
        'perv',
        'pervert',
        'sicko',
        'psycho',
        'weirdo',
        'loser',
        'noob',
        'newb',
        'scrub',

        // === ENGLISH - Racist/Ethnic Slurs ===
        'nigger',
        'nigga',
        'negro',
        'coon',
        'darkie',
        'spook',
        'spic',
        'wetback',
        'beaner',
        'chink',
        'gook',
        'slant',
        'zipperhead',
        'kike',
        'heeb',
        'yid',
        'wop',
        'dago',
        'guido',
        'cracker',
        'honky',
        'redneck',
        'hillbilly',
        'trailer trash',
        'raghead',
        'towelhead',
        'sandnigger',
        'camel jockey',
        'paki',
        'curry',

        // === ENGLISH - Violence/Crime ===
        'rape',
        'rapist',
        'molest',
        'molester',
        'pedo',
        'pedophile',
        'paedo',
        'paedophile',
        'nonce',
        'porn',
        'porno',
        'xxx',
        'kill',
        'murder',
        'murderer',
        'suicide',
        'kys',
        'terrorist',
        'terror',
        'bomb',
        'bomber',
        'isis',
        'alqaeda',
        'jihad',
        'hamas',
        'drugs',
        'cocaine',
        'heroin',
        'meth',
        'crack',
        'shooting',
        'shooter',
        'gunman',

        // === INTERNET SLANG ===
        'stfu',
        'gtfo',
        'foff',
        'wtf',
        'lmfao',
        'thot',
        'simp',
        'incel',
        'cuck',
        'beta',
        'autist',
        'autistic'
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

    $scores = json_decode(file_get_contents($file), true);
    if (!$scores)
        $scores = [];

    $scores[] = [
        'name' => $name,
        'score' => $score,
        'date' => date('Y-m-d')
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

    file_put_contents($file, json_encode($keepScores));

    echo json_encode(['success' => true, 'scores' => array_slice($keepScores, 0, 10)]);
    exit;
}
?>
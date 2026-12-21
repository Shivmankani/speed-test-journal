<?php
declare(strict_types=1);
// Usage: php db/seed.php   (creates data/journal.sqlite and adds sample rows for a 'demo' owner)
require __DIR__ . '/../src/bootstrap.php';
$pdo = db();
seed_samples($pdo, 'demo');
echo "Database ready. Demo rows: " . $pdo->query("SELECT COUNT(*) FROM readings WHERE owner_id = 'demo'")->fetchColumn() . "\n";

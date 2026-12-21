<?php
declare(strict_types=1);
require __DIR__ . '/../src/bootstrap.php';

start_session();
$pdo = db();
current_owner($pdo);      // creates the session owner and seeds sample readings on first visit
$token = csrf_token();

header("Content-Security-Policy: default-src 'self'; connect-src 'self' https://cdnjs.cloudflare.com; img-src 'self' data:; style-src 'self'; script-src 'self'");
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="csrf-token" content="<?= e($token) ?>">
<title>Internet Speed Test Journal</title>
<link rel="stylesheet" href="css/style.css">
</head>
<body>
<header class="site-header">
  <h1>Internet Speed Test Journal</h1>
  <p>Log your speed readings and see when and where your connection slows down.</p>
  <nav aria-label="Page sections">
    <a href="#summary">Summary</a><a href="#add">Add reading</a><a href="#history">History</a><a href="#limits">Limits</a>
  </nav>
</header>
<main>
  <noscript><p class="empty">This journal needs JavaScript to load and save readings.</p></noscript>

  <section id="summary" aria-labelledby="h-summary">
    <h2 id="h-summary">Summary</h2>
    <dl id="stats" class="stats"></dl>
  </section>

  <div class="two-col">
    <section id="add" aria-labelledby="h-add">
      <h2 id="h-add"><span id="form-title">Add a reading</span></h2>
      <form id="form" novalidate>
        <label for="datetime">Date and time</label>
        <input id="datetime" name="taken_at" type="datetime-local" required>
        <p class="field-error" id="err-taken_at"></p>
        <div class="row">
          <div><label for="down">Download (Mbps)</label>
          <input id="down" name="down_mbps" type="number" min="0.1" max="10000" step="0.1" required>
          <p class="field-error" id="err-down_mbps"></p></div>
          <div><label for="up">Upload (Mbps)</label>
          <input id="up" name="up_mbps" type="number" min="0.1" max="10000" step="0.1" required>
          <p class="field-error" id="err-up_mbps"></p></div>
          <div><label for="ping">Ping (ms)</label>
          <input id="ping" name="ping_ms" type="number" min="1" max="2000" step="1" required>
          <p class="field-error" id="err-ping_ms"></p></div>
        </div>
        <label for="isp">ISP</label>
        <input id="isp" name="isp" type="text" maxlength="40" required placeholder="e.g. PTCL">
        <p class="field-error" id="err-isp"></p>
        <label for="location">Location</label>
        <input id="location" name="location" type="text" maxlength="40" required placeholder="e.g. Hostel">
        <p class="field-error" id="err-location"></p>
        <label for="method">How was it measured?</label>
        <select id="method" name="method"><option>Manual</option><option>Browser</option></select>
        <button type="submit" id="save-btn">Save reading</button>
        <button type="button" id="run-test" class="secondary">Run browser test</button>
        <button type="button" id="cancel-edit" class="secondary" hidden>Cancel edit</button>
        <p id="msg" role="status" aria-live="polite"></p>
      </form>
    </section>

    <section id="chart-box" aria-labelledby="h-chart">
      <h2 id="h-chart">Speed over time</h2>
      <div id="chart" role="img" aria-label="Line chart of download and upload speed over time"></div>
      <p class="legend"><span class="key down"></span>Download <span class="key up"></span>Upload</p>
    </section>
  </div>

  <section id="history" aria-labelledby="h-history">
    <h2 id="h-history">History</h2>
    <form id="filters" class="filters" aria-label="Filter readings">
      <div><label for="f-isp">ISP</label><select id="f-isp"></select></div>
      <div><label for="f-loc">Location</label><select id="f-loc"></select></div>
      <div><label for="f-from">From</label><input id="f-from" type="date"></div>
      <div><label for="f-to">To</label><input id="f-to" type="date"></div>
      <button type="reset" id="reset" class="secondary">Clear filters</button>
    </form>
    <p id="count" aria-live="polite"></p>
    <div id="state" class="state" role="status" aria-live="polite" hidden></div>
    <div class="table-wrap">
      <table>
        <thead><tr><th scope="col">When</th><th scope="col">Down</th><th scope="col">Up</th><th scope="col">Ping</th><th scope="col">ISP</th><th scope="col">Location</th><th scope="col">Method</th><th scope="col"><span class="sr">Actions</span></th></tr></thead>
        <tbody id="rows"></tbody>
      </table>
    </div>
  </section>

  <section id="limits" aria-labelledby="h-limits">
    <h2 id="h-limits">Measurement limits and privacy</h2>
    <p>One reading is not the truth about your connection. Results change with time of day, Wi-Fi signal, other devices, the test server and caching. Compare readings taken the same way, and repeat tests before drawing conclusions.</p>
    <p>Your journal is now stored in a database on the server and tied to your browser session. Other sessions cannot see or change your readings. Only your preferred measuring method is kept in browser storage.</p>
  </section>
</main>
<footer><p>Web Engineering Assignment 2, idea #36.</p></footer>
<script src="js/app.js"></script>
</body>
</html>

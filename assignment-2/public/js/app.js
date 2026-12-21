"use strict";
// Internet Speed Test Journal, Assignment 2: data now lives on the server (PHP + SQLite)
// and is read and written with fetch() and async/await.
const API = "api.php";
const CSRF = document.querySelector('meta[name="csrf-token"]').content;
const PREF_KEY = "speedJournal.preferredMethod"; // the only thing kept in browser storage
const FIELDS = ["taken_at", "down_mbps", "up_mbps", "ping_ms", "isp", "location", "method"];
const $ = s => document.querySelector(s);

let state = { records: [], total: 0, isps: [], locations: [], summary: null };
let editingId = null;

/* ---------- fetch helper ---------- */
async function api(method, params, body) {
  const qs = params && Object.keys(params).length ? "?" + new URLSearchParams(params) : "";
  const opts = { method, credentials: "same-origin", headers: { Accept: "application/json" } };
  if (method !== "GET") {
    opts.headers["Content-Type"] = "application/json";
    opts.headers["X-CSRF-Token"] = CSRF;
    opts.body = JSON.stringify(body || {});
  }
  let res;
  try { res = await fetch(API + qs, opts); }
  catch (e) { throw { status: 0, message: "Network error: could not reach the server." }; }
  let data = null;
  try { data = await res.json(); } catch (e) { /* non-JSON error page */ }
  if (!res.ok) throw { status: res.status, message: (data && data.error) || "Request failed (" + res.status + ").", errors: data && data.errors };
  return data;
}

/* ---------- UI state: loading / error / empty ---------- */
function showState(text, isError, retry) {
  const box = $("#state");
  box.hidden = !text; box.className = "state" + (isError ? " error" : "");
  box.textContent = text || "";
  if (text && retry) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = "Retry"; b.addEventListener("click", retry);
    box.appendChild(b);
  }
}
function say(text, isError) { const m = $("#msg"); m.textContent = text; m.className = isError ? "error" : ""; }
function clearFieldErrors() {
  document.querySelectorAll(".field-error").forEach(p => { p.textContent = ""; });
  document.querySelectorAll("input.invalid").forEach(i => i.classList.remove("invalid"));
}
function showFieldErrors(errors) {
  for (const k in errors) {
    const p = $("#err-" + k); if (p) p.textContent = errors[k];
    const input = document.querySelector('[name="' + k + '"]'); if (input) input.classList.add("invalid");
  }
}

/* ---------- loading data ---------- */
function filterParams() {
  const p = {};
  const map = { isp: "#f-isp", location: "#f-loc", from: "#f-from", to: "#f-to" };
  for (const k in map) { const v = $(map[k]).value; if (v) p[k] = v; }
  return p;
}
async function loadList() {
  const wrap = document.querySelector(".table-wrap");
  wrap.setAttribute("aria-busy", "true");
  showState("Loading readings...", false);
  try {
    state = await api("GET", filterParams());
    showState("");
    render();
  } catch (err) {
    showState(err.message, true, loadList);
  } finally {
    wrap.removeAttribute("aria-busy");
  }
}

/* ---------- rendering (textContent only, so user text is never parsed as HTML) ---------- */
function fillSelect(sel, values, label) {
  const keep = sel.value;
  sel.innerHTML = "";
  [""].concat(values).forEach(v => {
    const o = document.createElement("option");
    o.value = v; o.textContent = v || label; sel.appendChild(o);
  });
  sel.value = values.includes(keep) ? keep : "";
}
function renderStats() {
  const box = $("#stats"), s = state.summary;
  box.innerHTML = "";
  const add = (t, v) => {
    const d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = t; dd.textContent = v; d.append(dt, dd); box.appendChild(d);
  };
  if (!s) { add("Readings", "0"); add("Average download", "No data"); add("Average ping", "No data"); add("Best / worst download", "No data"); return; }
  add("Readings", s.count);
  add("Average download", s.avg_down.toFixed(1) + " Mbps");
  add("Average ping", s.avg_ping + " ms");
  add("Best / worst download", s.best + " / " + s.worst + " Mbps");
}
function renderTable() {
  const body = $("#rows"), list = state.records;
  body.innerHTML = "";
  $("#count").textContent = "Showing " + list.length + " of " + state.total + " readings.";
  if (!list.length) {
    const tr = body.insertRow(), td = tr.insertCell();
    td.colSpan = 8; td.className = "empty";
    td.textContent = state.total ? "No readings match these filters. Clear the filters to see all." : "No readings yet. Add your first reading above.";
    return;
  }
  list.slice().reverse().forEach(r => {
    const tr = body.insertRow();
    if (r.id === editingId) tr.className = "editing";
    [r.taken_at.replace("T", " "), r.down_mbps, r.up_mbps, r.ping_ms, r.isp, r.location, r.method]
      .forEach(v => { tr.insertCell().textContent = v; });
    const cell = tr.insertCell();
    const edit = document.createElement("button");
    edit.type = "button"; edit.className = "edit"; edit.textContent = "Edit";
    edit.setAttribute("aria-label", "Edit reading from " + r.taken_at);
    edit.addEventListener("click", () => startEdit(r));
    const del = document.createElement("button");
    del.type = "button"; del.textContent = "Delete";
    del.setAttribute("aria-label", "Delete reading from " + r.taken_at);
    del.addEventListener("click", () => removeReading(r));
    cell.append(edit, del);
  });
}
function renderChart() {
  const box = $("#chart"), list = state.records;
  if (!list.length) { box.innerHTML = '<p class="empty">Nothing to chart yet.</p>'; return; }
  const W = 600, H = 260, P = 40, NS = "http://www.w3.org/2000/svg";
  const max = Math.max(...list.map(r => Math.max(r.down_mbps, r.up_mbps))) * 1.1;
  const t0 = new Date(list[0].taken_at).getTime(), span = (new Date(list[list.length - 1].taken_at).getTime() - t0) || 1;
  const x = r => list.length === 1 ? W / 2 : P + (new Date(r.taken_at).getTime() - t0) / span * (W - 2 * P);
  const y = v => H - P - v / max * (H - 2 * P);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  const mk = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text) e.textContent = text;
    svg.appendChild(e); return e;
  };
  mk("line", { x1: P, y1: H - P, x2: W - P, y2: H - P, stroke: "#53666d" });
  mk("line", { x1: P, y1: P, x2: P, y2: H - P, stroke: "#53666d" });
  mk("text", { x: 4, y: P + 4, "font-size": 12 }, max.toFixed(0));
  mk("text", { x: 4, y: H - P, "font-size": 12 }, "0");
  mk("text", { x: P, y: H - 10, "font-size": 12 }, list[0].taken_at.slice(5, 10));
  mk("text", { x: W - P, y: H - 10, "font-size": 12, "text-anchor": "end" }, list[list.length - 1].taken_at.slice(5, 10));
  [["down_mbps", "line-down", "dot-down"], ["up_mbps", "line-up", "dot-up"]].forEach(([k, line, dot]) => {
    if (list.length > 1) mk("polyline", { points: list.map(r => x(r) + "," + y(r[k])).join(" "), class: line });
    list.forEach(r => mk("circle", { cx: x(r), cy: y(r[k]), r: 4, class: dot }));
  });
  box.innerHTML = ""; box.appendChild(svg);
}
function render() {
  fillSelect($("#f-isp"), state.isps, "All ISPs");
  fillSelect($("#f-loc"), state.locations, "All locations");
  renderStats(); renderTable(); renderChart();
}

/* ---------- create / update ---------- */
function formData() {
  return {
    taken_at: $("#datetime").value, down_mbps: $("#down").value, up_mbps: $("#up").value, ping_ms: $("#ping").value,
    isp: $("#isp").value.trim(), location: $("#location").value.trim(), method: $("#method").value
  };
}
function setEditing(r) {
  editingId = r ? r.id : null;
  $("#form-title").textContent = r ? "Edit reading" : "Add a reading";
  $("#save-btn").textContent = r ? "Update reading" : "Save reading";
  $("#cancel-edit").hidden = !r;
  if (r) {
    $("#datetime").value = r.taken_at; $("#down").value = r.down_mbps; $("#up").value = r.up_mbps;
    $("#ping").value = r.ping_ms; $("#isp").value = r.isp; $("#location").value = r.location; $("#method").value = r.method;
    $("#add").scrollIntoView({ behavior: "smooth" });
  } else {
    $("#form").reset(); applyPreferredMethod();
  }
  clearFieldErrors();
}
function startEdit(r) { say(""); setEditing(r); renderTable(); }

$("#form").addEventListener("submit", async e => {
  e.preventDefault();
  clearFieldErrors(); say("");
  const btn = $("#save-btn"), label = btn.textContent;
  btn.disabled = true; btn.textContent = "Saving...";
  try {
    const wasEdit = editingId !== null;
    const data = formData();
    if (wasEdit) await api("PUT", { id: editingId }, data); else await api("POST", null, data);
    savePreferredMethod(data.method);
    setEditing(null);
    await loadList();
    say(wasEdit ? "Reading updated." : "Reading saved.");
  } catch (err) {
    if (err.errors) showFieldErrors(err.errors);
    say(err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = editingId !== null ? "Update reading" : "Save reading";
  }
});
$("#cancel-edit").addEventListener("click", () => { setEditing(null); say(""); renderTable(); });

async function removeReading(r) {
  if (!confirm("Delete the reading from " + r.taken_at.replace("T", " ") + "?")) return;
  try {
    await api("DELETE", { id: r.id });
    if (editingId === r.id) setEditing(null);
    await loadList();
    say("Reading deleted.");
  } catch (err) { say(err.message, true); }
}

/* ---------- browser-measured test (approximate, same as Assignment 1) ---------- */
$("#run-test").addEventListener("click", async () => {
  const url = "https://cdnjs.cloudflare.com/ajax/libs/jquery/3.7.1/jquery.min.js?nocache=";
  const btn = $("#run-test");
  btn.disabled = true; say("Testing... this takes a few seconds.");
  try {
    let t = performance.now();
    await fetch(url + Date.now() + "a", { method: "HEAD", cache: "no-store" });
    const ping = Math.max(1, Math.round(performance.now() - t));
    t = performance.now();
    const buf = await (await fetch(url + Date.now() + "b", { cache: "no-store" })).arrayBuffer();
    const secs = (performance.now() - t) / 1000;
    const mbps = Math.max(0.1, Math.round(buf.byteLength * 8 / secs / 1e5) / 10);
    const now = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    $("#datetime").value = now; $("#down").value = mbps; $("#ping").value = Math.min(ping, 2000);
    $("#method").value = "Browser";
    say("Result filled in: " + mbps + " Mbps down, " + ping + " ms. Browser tests cannot measure upload, so enter it yourself. Treat the result as approximate.");
  } catch (err) {
    say("Browser test failed (offline or blocked). Enter your reading manually.", true);
  } finally { btn.disabled = false; }
});

/* ---------- non-sensitive preference in browser storage ---------- */
function savePreferredMethod(m) { try { localStorage.setItem(PREF_KEY, m); } catch (e) {} }
function applyPreferredMethod() {
  try { const m = localStorage.getItem(PREF_KEY); if (m === "Manual" || m === "Browser") $("#method").value = m; } catch (e) {}
}

/* ---------- filters (server-side) ---------- */
["#f-isp", "#f-loc", "#f-from", "#f-to"].forEach(s => $(s).addEventListener("input", loadList));
$("#filters").addEventListener("reset", () => setTimeout(loadList, 0));

applyPreferredMethod();
loadList();

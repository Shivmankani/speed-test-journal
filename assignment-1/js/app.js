"use strict";
// Internet Speed Test Journal - all logic runs in the browser.
const SAMPLE = [
  {id:1,datetime:"2026-10-01T09:00",down:42.5,up:11.2,ping:28,isp:"PTCL",location:"Hostel",method:"Manual"},
  {id:2,datetime:"2026-10-01T21:30",down:18.3,up:6.1,ping:64,isp:"PTCL",location:"Hostel",method:"Manual"},
  {id:3,datetime:"2026-10-03T14:15",down:55.0,up:20.4,ping:22,isp:"Nayatel",location:"Library",method:"Browser"},
  {id:4,datetime:"2026-10-05T08:45",down:12.7,up:3.9,ping:110,isp:"Jazz 4G",location:"Bus",method:"Manual"},
  {id:5,datetime:"2026-10-07T20:00",down:36.8,up:9.7,ping:35,isp:"PTCL",location:"Home",method:"Browser"},
  {id:6,datetime:"2026-10-09T11:20",down:61.2,up:24.0,ping:19,isp:"Nayatel",location:"Library",method:"Manual"}
];
const $ = s => document.querySelector(s);
let records = load();

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem("speedJournal"));
    if (Array.isArray(saved)) return saved;
  } catch (e) { /* storage unavailable or corrupt */ }
  return SAMPLE.slice();
}
function save() {
  try { localStorage.setItem("speedJournal", JSON.stringify(records)); } catch (e) {}
}
function visible() {
  const isp = $("#f-isp").value, loc = $("#f-loc").value, from = $("#f-from").value, to = $("#f-to").value;
  return records.filter(r => (!isp || r.isp === isp) && (!loc || r.location === loc) &&
      (!from || r.datetime.slice(0, 10) >= from) && (!to || r.datetime.slice(0, 10) <= to))
    .sort((a, b) => a.datetime.localeCompare(b.datetime));
}
function fillSelect(sel, key, label) {
  const keep = sel.value;
  const values = [...new Set(records.map(r => r[key]))].sort();
  sel.innerHTML = "";
  [""].concat(values).forEach(v => {
    const o = document.createElement("option");
    o.value = v; o.textContent = v || label;
    sel.appendChild(o);
  });
  sel.value = values.includes(keep) ? keep : "";
}
function renderStats(list) {
  const box = $("#stats");
  box.innerHTML = "";
  const add = (t, v) => {
    const d = document.createElement("div"), dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = t; dd.textContent = v; d.append(dt, dd); box.appendChild(d);
  };
  if (!list.length) { add("Readings", "0"); add("Average download", "No data"); add("Average ping", "No data"); add("Best / worst download", "No data"); return; }
  const avg = k => list.reduce((s, r) => s + r[k], 0) / list.length;
  const downs = list.map(r => r.down);
  add("Readings", list.length);
  add("Average download", avg("down").toFixed(1) + " Mbps");
  add("Average ping", avg("ping").toFixed(0) + " ms");
  add("Best / worst download", Math.max(...downs) + " / " + Math.min(...downs) + " Mbps");
}
function renderTable(list) {
  const body = $("#rows");
  body.innerHTML = "";
  $("#count").textContent = "Showing " + list.length + " of " + records.length + " readings.";
  if (!list.length) {
    const tr = body.insertRow(), td = tr.insertCell();
    td.colSpan = 8; td.className = "empty";
    td.textContent = records.length ? "No readings match these filters. Clear the filters to see all." : "No readings yet. Add your first reading above.";
    return;
  }
  list.slice().reverse().forEach(r => {
    const tr = body.insertRow();
    [r.datetime.replace("T", " "), r.down, r.up, r.ping, r.isp, r.location, r.method]
      .forEach(v => { tr.insertCell().textContent = v; });
    const b = document.createElement("button");
    b.type = "button"; b.textContent = "Delete";
    b.setAttribute("aria-label", "Delete reading from " + r.datetime);
    b.addEventListener("click", () => { records = records.filter(x => x.id !== r.id); save(); render(); });
    tr.insertCell().appendChild(b);
  });
}
function renderChart(list) {
  const box = $("#chart");
  if (!list.length) { box.innerHTML = '<p class="empty">Nothing to chart yet.</p>'; return; }
  const W = 600, H = 260, P = 40, NS = "http://www.w3.org/2000/svg";
  const max = Math.max(...list.map(r => Math.max(r.down, r.up))) * 1.1;
  const t0 = new Date(list[0].datetime).getTime(), span = (new Date(list[list.length - 1].datetime).getTime() - t0) || 1;
  const x = r => list.length === 1 ? W / 2 : P + (new Date(r.datetime).getTime() - t0) / span * (W - 2 * P);
  const y = v => H - P - v / max * (H - 2 * P);
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  const mk = (tag, attrs, text) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text) e.textContent = text;
    svg.appendChild(e); return e;
  };
  mk("line", {x1: P, y1: H - P, x2: W - P, y2: H - P, stroke: "#53666d"});
  mk("line", {x1: P, y1: P, x2: P, y2: H - P, stroke: "#53666d"});
  mk("text", {x: 4, y: P + 4, "font-size": 12}, max.toFixed(0));
  mk("text", {x: 4, y: H - P, "font-size": 12}, "0");
  mk("text", {x: P, y: H - 10, "font-size": 12}, list[0].datetime.slice(5, 10));
  mk("text", {x: W - P, y: H - 10, "font-size": 12, "text-anchor": "end"}, list[list.length - 1].datetime.slice(5, 10));
  [["down", "line-down", "dot-down"], ["up", "line-up", "dot-up"]].forEach(([k, line, dot]) => {
    if (list.length > 1) mk("polyline", {points: list.map(r => x(r) + "," + y(r[k])).join(" "), class: line});
    list.forEach(r => mk("circle", {cx: x(r), cy: y(r[k]), r: 4, class: dot}));
  });
  box.innerHTML = ""; box.appendChild(svg);
}
function render() {
  fillSelect($("#f-isp"), "isp", "All ISPs");
  fillSelect($("#f-loc"), "location", "All locations");
  const list = visible();
  renderStats(list); renderTable(list); renderChart(list);
}
function say(text, isError) {
  const m = $("#msg"); m.textContent = text; m.className = isError ? "error" : "";
}
$("#form").addEventListener("submit", e => {
  e.preventDefault();
  const rec = {
    id: Date.now(), datetime: $("#datetime").value,
    down: parseFloat($("#down").value), up: parseFloat($("#up").value), ping: parseInt($("#ping").value, 10),
    isp: $("#isp").value.trim(), location: $("#location").value.trim(), method: $("#method").value
  };
  if (!rec.isp || !rec.location) return say("ISP and location cannot be blank.", true);
  if ([rec.down, rec.up, rec.ping].some(n => Number.isNaN(n) || n <= 0)) return say("Speeds and ping must be positive numbers.", true);
  if (new Date(rec.datetime) > new Date()) return say("The date cannot be in the future.", true);
  if (records.some(r => r.datetime === rec.datetime && r.isp === rec.isp && r.location === rec.location))
    return say("A reading for that time, ISP and location already exists.", true);
  records.push(rec); save(); render();
  e.target.reset();
  say("Reading saved.");
});
// Browser-measured test: times a download of a small public file. Approximate only.
$("#run-test").addEventListener("click", async () => {
  const url = "https://cdnjs.cloudflare.com/ajax/libs/jquery/3.7.1/jquery.min.js?nocache=";
  const btn = $("#run-test");
  btn.disabled = true; say("Testing... this takes a few seconds.");
  try {
    let t = performance.now();
    await fetch(url + Date.now() + "a", {method: "HEAD", cache: "no-store"});
    const ping = Math.max(1, Math.round(performance.now() - t));
    t = performance.now();
    const buf = await (await fetch(url + Date.now() + "b", {cache: "no-store"})).arrayBuffer();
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
["#f-isp", "#f-loc", "#f-from", "#f-to"].forEach(s => $(s).addEventListener("input", render));
$("#filters").addEventListener("reset", () => setTimeout(render, 0));
render();

import { useCallback, useEffect, useState } from 'react';

const blank = { takenAt: '', down: '', up: '', ping: '', isp: '', location: '', method: 'manual' };
const LABELS = { takenAt: 'Date and time', down: 'Download Mbps', up: 'Upload Mbps', ping: 'Ping ms', isp: 'ISP', location: 'Location' };
const local = d => new Date(new Date(d) - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16);

async function api(path, token, method = 'GET', body) {
  const res = await fetch('/api' + path, { method, body: body && JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) } });
  if (res.ok) return res.status === 204 ? null : path.includes('.csv') ? res.blob() : res.json();
  const data = await res.json().catch(() => ({}));
  throw Object.assign(new Error(data.error || 'Cannot reach the server'), { status: res.status });
}

function Field({ label, ...props }) { return <label>{label}<input {...props} /></label>; }

function Login({ onLogin }) {
  const [f, setF] = useState({ email: '', password: '' });
  const [msg, setMsg] = useState('');
  const go = async path => {
    setMsg('Please wait…');
    try { onLogin(await api('/auth/' + path, null, 'POST', f)); } catch (e) { setMsg(e.message); }
  };
  return <form onSubmit={e => { e.preventDefault(); go('login'); }}>
    {['email', 'password'].map(k => <Field key={k} label={k} type={k} required value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} />)}
    <button>Log in</button><button type="button" onClick={() => go('register')}>Register</button>
    <p role="status">{msg}</p>
  </form>;
}

function Chart({ data }) {
  const max = Math.max(1, ...data.flatMap(r => [r.down, r.up]));
  const points = k => data.map((r, i) => `${data.length > 1 ? i * 600 / (data.length - 1) : 300},${155 - r[k] / max * 150}`).join(' ');
  return <figure><svg viewBox="-5 0 610 160" role="img" aria-label="Speed history">
    {['down', 'up'].map(k => <g key={k} className={k}><polyline points={points(k)} />
      {points(k).split(' ').map((p, i) => <circle key={i} cx={p.split(',')[0]} cy={p.split(',')[1]} r="3" />)}</g>)}
  </svg><figcaption>Blue: download. Orange: upload. Peak {max} Mbps.</figcaption></figure>;
}

export default function App() {
  const [session, setSession] = useState(null);
  const [data, setData] = useState({ readings: [], byIsp: [] });
  const [filter, setFilter] = useState({ isp: '', location: '', from: '', to: '' });
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [status, setStatus] = useState('');
  const token = session?.token;
  const qs = new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString();

  const run = async (fn, done = '') => {
    setStatus('Loading…');
    try { await fn(); setStatus(done); }
    catch (e) { if (e.status === 401) setSession(null); setStatus('Error: ' + e.message); }
  };
  const load = useCallback(async () => setData(await api('/readings?' + qs, token)), [qs, token]);
  useEffect(() => { if (token) run(load); }, [load, token]);

  if (!session) return <main><h1>Internet Speed Test Journal</h1><Login onLogin={s => { setStatus(''); setSession(s); }} /></main>;

  const save = e => { e.preventDefault(); run(async () => {
    await api('/readings' + (editing ? '/' + editing : ''), token, editing ? 'PUT' : 'POST', { ...form, takenAt: new Date(form.takenAt) });
    setForm(blank); setEditing(null); await load();
  }, 'Saved'); };
  const measure = () => run(async () => {
    let t = performance.now();
    await fetch('/test.bin?p=' + Date.now(), { method: 'HEAD', cache: 'no-store' });
    const ping = Math.round(performance.now() - t);
    t = performance.now();
    const blob = await (await fetch('/test.bin?d=' + Date.now(), { cache: 'no-store' })).blob();
    const down = +(blob.size * 8 / (performance.now() - t) / 1000).toFixed(2);
    setForm(f => ({ ...f, down, ping, method: 'browser', takenAt: local(Date.now()) }));
  }, 'Estimate only (small file, local server is not your ISP). Enter upload manually.');
  const exportCsv = () => run(async () => {
    const url = URL.createObjectURL(await api('/readings/export.csv?' + qs, token));
    Object.assign(document.createElement('a'), { href: url, download: 'readings.csv' }).click();
    URL.revokeObjectURL(url);
  });

  return <main>
    <h1>Internet Speed Test Journal</h1>
    <p>{session.user.email} ({session.user.role}) <button onClick={() => { setSession(null); setData({ readings: [], byIsp: [] }); }}>Log out</button></p>
    <p role="status">{status} {status.startsWith('Error') && <button onClick={() => run(load)}>Retry</button>}</p>
    <form onSubmit={save}>
      {Object.entries(LABELS).map(([k, label]) => <Field key={k} label={label} required value={form[k]} step="any"
        type={k === 'takenAt' ? 'datetime-local' : ['down', 'up', 'ping'].includes(k) ? 'number' : 'text'}
        onChange={e => setForm({ ...form, [k]: e.target.value })} />)}
      <button>{editing ? 'Update' : 'Add'} reading</button><button type="button" onClick={measure}>Browser test</button>
      {editing && <button type="button" onClick={() => { setEditing(null); setForm(blank); }}>Cancel</button>}
    </form>
    <h2>Filters</h2>
    <div className="box">{Object.keys(filter).map(k => <Field key={k} label={k} type={['from', 'to'].includes(k) ? 'date' : 'text'} value={filter[k]} onChange={e => setFilter({ ...filter, [k]: e.target.value })} />)}
      <button onClick={exportCsv}>Export CSV</button></div>
    {!data.readings.length ? <p>No readings match.</p> : <>
      <Chart data={data.readings} />
      <h2>ISP comparison</h2>
      <ul>{data.byIsp.map(s => <li key={s._id}>{s._id}: {s.count} readings, avg {s.down.toFixed(1)} Mbps, avg ping {s.ping.toFixed(0)} ms, best {s.best}, worst {s.worst}</li>)}</ul>
      <div className="scroll"><table><thead><tr>{Object.values(LABELS).map(l => <th key={l}>{l}</th>)}<th>Actions</th></tr></thead>
        <tbody>{data.readings.map(r => <tr key={r._id}>{Object.keys(LABELS).map(k => <td key={k}>{k === 'takenAt' ? new Date(r[k]).toLocaleString() : r[k]}</td>)}
          <td><button onClick={() => { setEditing(r._id); setForm({ ...r, takenAt: local(r.takenAt) }); }}>Edit</button>
            <button onClick={() => window.confirm('Delete this reading?') && run(async () => { await api('/readings/' + r._id, token, 'DELETE'); await load(); }, 'Deleted')}>Delete</button></td></tr>)}</tbody></table></div></>}
  </main>;
}

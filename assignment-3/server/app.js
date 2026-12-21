import express from 'express';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const num = (min, max) => ({ type: Number, required: true, min, max });
const text = { type: String, required: true, trim: true, maxlength: 60 };

export const User = mongoose.model('User', new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^\S+@\S+\.\S+$/ },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' }
}));
const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  takenAt: { type: Date, required: true },
  down: num(0, 10000), up: num(0, 10000), ping: num(0, 5000),
  isp: text, location: text,
  method: { type: String, enum: ['manual', 'browser'], required: true }
});
schema.index({ owner: 1, takenAt: 1, isp: 1, location: 1 }, { unique: true });
export const Reading = mongoose.model('Reading', schema);

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
const fail = (status, message) => Object.assign(new Error(message), { status });
const FIELDS = ['takenAt', 'down', 'up', 'ping', 'isp', 'location', 'method'];
const pick = body => Object.fromEntries(FIELDS.filter(k => body?.[k] !== undefined && body[k] !== '').map(k => [k, body[k]]));
const token = u => ({ token: jwt.sign({ id: u.id }, process.env.JWT_SECRET, { expiresIn: '2h' }), user: { email: u.email, role: u.role } });

const auth = wrap(async (req, res, next) => {
  try {
    const { id } = jwt.verify((req.headers.authorization || '').slice(7), process.env.JWT_SECRET);
    req.user = await User.findById(id);
  } catch { /* handled below */ }
  if (!req.user) throw fail(401, 'Please log in');
  next();
});

// owner filter: users see their own records, admin sees all
function query(req) {
  const q = req.user.role === 'admin' ? {} : { owner: req.user._id };
  const { isp, location, from, to } = req.query;
  if (isp) q.isp = String(isp);
  if (location) q.location = String(location);
  if (from || to) {
    q.takenAt = {};
    for (const [op, v, end] of [['$gte', from, 'T00:00:00'], ['$lte', to, 'T23:59:59']]) {
      if (!v) continue;
      const d = new Date(v + end);
      if (isNaN(d)) throw fail(400, 'Invalid date');
      q.takenAt[op] = d;
    }
  }
  return q;
}
async function own(req) {
  const r = mongoose.isValidObjectId(req.params.id) && await Reading.findById(req.params.id);
  if (!r) throw fail(404, 'Reading not found');
  if (req.user.role !== 'admin' && !r.owner.equals(req.user._id)) throw fail(403, 'Not your reading');
  return r;
}

export const app = express();
app.use(express.json({ limit: '10kb' }));

app.post('/api/auth/register', wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || password.length < 8 || password.length > 72)
    throw fail(400, 'Email and a password of 8-72 characters are required');
  const u = await User.create({ email, passwordHash: await bcrypt.hash(password, 10) });
  res.status(201).json(token(u));
}));
app.post('/api/auth/login', wrap(async (req, res) => {
  const u = await User.findOne({ email: String(req.body?.email).toLowerCase() });
  if (!u || !await bcrypt.compare(String(req.body?.password), u.passwordHash)) throw fail(401, 'Wrong email or password');
  res.json(token(u));
}));

app.get('/api/readings', auth, wrap(async (req, res) => {
  const q = query(req);
  const [readings, byIsp] = await Promise.all([
    Reading.find(q).sort({ takenAt: 1 }),
    Reading.aggregate([{ $match: q }, { $group: { _id: '$isp', count: { $sum: 1 }, down: { $avg: '$down' }, ping: { $avg: '$ping' }, best: { $max: '$down' }, worst: { $min: '$down' } } }, { $sort: { down: -1 } }])
  ]);
  res.json({ readings, byIsp });
}));
app.get('/api/readings/export.csv', auth, wrap(async (req, res) => {
  // prefix formula characters so spreadsheets do not execute them
  const cell = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
  const rows = (await Reading.find(query(req)).sort({ takenAt: 1 }))
    .map(r => FIELDS.map(k => cell(k === 'takenAt' ? r[k].toISOString() : r[k])).join(','));
  res.type('text/csv').send([FIELDS.join(','), ...rows].join('\n'));
}));
app.post('/api/readings', auth, wrap(async (req, res) => {
  res.status(201).json(await Reading.create({ ...pick(req.body), owner: req.user._id }));
}));
app.put('/api/readings/:id', auth, wrap(async (req, res) => {
  const r = await own(req);
  res.json(await r.set(pick(req.body)).save());
}));
app.delete('/api/readings/:id', auth, wrap(async (req, res) => {
  await (await own(req)).deleteOne();
  res.status(204).end();
}));

app.use((err, req, res, next) => {
  const status = err.code === 11000 ? 409 : ['ValidationError', 'CastError'].includes(err.name) ? 400 : err.status || 500;
  res.status(status).json({ error: status === 409 ? 'That record already exists' : status === 500 ? 'Server error' : err.message });
});

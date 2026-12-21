import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User, Reading } from './app.js';
await mongoose.connect(process.env.MONGO_URI);
const make = async (email, password, role) => User.findOneAndUpdate({ email },
  { email, role, passwordHash: await bcrypt.hash(password, 10) }, { upsert: true, new: true });
await make(process.env.ADMIN_EMAIL, process.env.ADMIN_PASSWORD, 'admin');
const demo = await make('demo@example.com', 'demo12345', 'user');
await Reading.deleteMany({ owner: demo._id });
await Reading.insertMany([[24, 8, 31], [18, 6, 45], [42, 12, 22], [9, 3, 80], [35, 10, 28], [27, 9, 33]]
  .map(([down, up, ping], i) => ({ owner: demo._id, takenAt: new Date(2026, 10, i + 1, 20), down, up, ping,
    isp: i % 2 ? 'PTCL' : 'StormFiber', location: i < 3 ? 'Hostel' : 'Home', method: 'manual' })));
console.log('Seeded');
await mongoose.disconnect();

import 'dotenv/config';
import mongoose from 'mongoose';
import { app } from './app.js';
if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET missing');
await mongoose.connect(process.env.MONGO_URI);
app.listen(5000, () => console.log('API on http://localhost:5000'));

import mongoose from 'mongoose';

// Host part only, so logs never show the password
const where = (uri = '') => uri.replace(/\/\/[^@/]*@/, '//***@').split('?')[0];

export async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is not set. Add it to the environment (on Render: Environment → Add variable).');
  if (/127\.0\.0\.1|localhost/.test(uri) && process.env.RENDER)
    throw new Error(`MONGO_URI points at this machine (${where(uri)}). On Render use a hosted database such as MongoDB Atlas.`);
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  } catch (e) {
    throw new Error(`${e.message} (connecting to ${where(uri)}). If this is Atlas, allow access from anywhere (0.0.0.0/0) under Network Access.`);
  }
  console.log('MongoDB connected:', where(uri));
}

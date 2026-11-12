
import dns from 'node:dns';
import mongoose from 'mongoose';

export async function connectDB(uri) {
  if (!uri) {
    throw new Error('MongoDB URI is not configured.');
  }

  // Use custom DNS servers when configured in server/.env.
  const dnsServers = (process.env.DNS_SERVERS || '')
    .split(',')
    .map((server) => server.trim())
    .filter(Boolean);

  if (dnsServers.length > 0) {
    dns.setServers(dnsServers);
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 15000
  });

  console.log('MongoDB connected successfully.');

  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}

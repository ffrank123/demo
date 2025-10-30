import { createClient } from 'redis';

export async function getRedisClient() {
  const url = process.env.REDIS_URL || `redis://:${process.env.REDIS_PASSWORD || ''}@${process.env.REDIS_HOST || 'redis'}:${process.env.REDIS_PORT || '6379'}`;
  const client = createClient({ url });
  client.on('error', (err) => console.error('Redis error', err));
  await client.connect();
  return client;
}



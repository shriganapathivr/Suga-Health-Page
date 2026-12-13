import 'dotenv/config';
import { PrismaClient } from './generated/prisma/client.ts';
import { PrismaPg } from '@prisma/adapter-pg';

export const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });

// Next number of a running ID such as ORD-1001. Safe under concurrent requests.
export async function nextNumber(tx, key, start) {
  const row = await tx.counter.upsert({
    where: { key },
    create: { key, value: start },
    update: { value: { increment: 1 } }
  });
  return row.value;
}

import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { subjects } from './schema/core';

const slugs = [
  'programming',
  'software-development',
  'electronics',
  'circuit-design',
  'automotive',
  'mechanical-systems',
  'garments',
  'fashion-design',
  'industrial-design',
  'manufacturing',
  'quality-control',
  'project-management',
];
const names = [
  'Programming',
  'Software Development',
  'Electronics',
  'Circuit Design',
  'Automotive',
  'Mechanical Systems',
  'Garments',
  'Fashion Design',
  'Industrial Design',
  'Manufacturing',
  'Quality Control',
  'Project Management',
];

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required');
const client = postgres(process.env.DATABASE_URL, { max: 1 });
try {
  const db = drizzle(client);
  await db
    .insert(subjects)
    .values(
      slugs.map((slug, i) => ({ slug, name: names[i], sortOrder: i + 1 })),
    )
    .onConflictDoNothing({ target: subjects.slug });
} finally {
  await client.end();
}

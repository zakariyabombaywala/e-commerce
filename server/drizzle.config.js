import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  dialect: 'turso', // libSQL: local SQLite file in dev, Turso in production
  schema: './src/db/schema.js',
  out: './drizzle',
  dbCredentials: {
    url: process.env.DATABASE_URL || 'file:data/vestra.db',
    authToken: process.env.DATABASE_AUTH_TOKEN,
  },
})

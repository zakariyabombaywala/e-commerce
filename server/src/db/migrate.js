import { migrate } from 'drizzle-orm/libsql/migrator'
import { db, client } from './index.js'

await migrate(db, { migrationsFolder: 'drizzle' })
console.log('✓ Database migrated')
client.close()

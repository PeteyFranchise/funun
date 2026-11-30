import { Client } from 'pg'
import { readFileSync } from 'node:fs'

const M = process.env.MIGRATIONS_DIR ?? new URL('../../supabase/migrations/', import.meta.url).pathname
const files = ['067_split_sheet_song_attachment.sql', '254_split_sheet_attachments_name_their_songs.sql']
const c = new Client({
  host: process.env.PGHOST ?? '/private/tmp/pgtest',
  port: Number(process.env.PGPORT ?? 54329),
  user: 'postgres',
  database: process.env.PGDATABASE ?? 'd21test',
})
await c.connect()

for (const f of files) {
  const sql = readFileSync(M + f, 'utf8')
  try {
    await c.query(sql)
    console.log('APPLIED  ' + f)
  } catch (e) {
    console.log('FAILED   ' + f)
    console.log('   ' + e.message)
    if (e.position) {
      const upto = sql.slice(0, Number(e.position))
      console.log('   at line ' + upto.split('\n').length + ': ' + sql.split('\n')[upto.split('\n').length - 1].trim().slice(0, 110))
    }
    await c.end()
    process.exit(1)
  }
}
await c.end()

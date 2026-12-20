import { createHash } from 'node:crypto'
import { cpSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'

cpSync('public', 'dist', { recursive: true })

// Every change to a shipped file must trigger a new worker installation.
const assets = readdirSync('dist', { recursive: true })
  .filter(path => path !== 'sw.js' && statSync('dist/' + path).isFile())
  .map(path => path.replaceAll('\\', '/'))
  .sort()
const hash = createHash('sha256')
for (const path of ['sw.js', ...assets]) hash.update(path).update(readFileSync('dist/' + path))
const version = hash.digest('hex').slice(0, 16)
const worker = readFileSync('dist/sw.js', 'utf8')
writeFileSync('dist/sw.js', `${worker}
const CACHE = "appmuscu-${version}";
const ASSETS = ${JSON.stringify(assets)};
`)

// Copies the static files (public/) into the build output (dist/).
import { cpSync } from 'node:fs'

cpSync('public', 'dist', { recursive: true })

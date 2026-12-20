// Empties the build output, so files removed from src/ or public/ do not linger in dist/.
import { rmSync } from 'node:fs'

rmSync('dist', { recursive: true, force: true })

import { execSync } from 'node:child_process'

const steps = ['apply.mjs', 'probe-track-id-constraint.mjs']
for (const s of steps) {
  console.log('── ' + s + ' ──')
  execSync('node ' + new URL(s, import.meta.url).pathname, { stdio: 'inherit' })
}

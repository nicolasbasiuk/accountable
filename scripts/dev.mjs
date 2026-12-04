// npm run dev: starts the backend and the frontend together, and stops them together (R1, R3).
// Always on the local file, with the teammates, even with Supabase's settings in the environment.
import { API_PORT, Problem, WEB_PORT, checkVersions, install, isFree, main, readOpenRouter, startBackend, startFrontend, stop, waitFor, withoutSupabase } from './lib.mjs'

const running = []
let closing = false

async function close(exitCode) {
  if (closing) return
  closing = true
  await Promise.all(running.map(({ child }) => stop(child)))
  process.exit(exitCode)
}

function keep(name, child) {
  running.push({ name, child })
  const stopped = () => {
    if (!closing) console.error(`The ${name} stopped, so Accountable is closing.`)
    void close(1)
  }
  child.once('exit', stopped)
  child.once('error', stopped)
  return child
}

/** Whether a half is ready. If it never is, says which and closes. One that stopped has been named already. */
async function ready(name, url, child) {
  if (await waitFor(url, child)) return !closing // Stopped meanwhile, there must be no other half to leave behind.
  if (!closing) console.error(`The ${name} wasn't ready within a minute, so Accountable is closing.`)
  await close(1)
  return false
}

await main(async () => {
  checkVersions()
  await install()
  for (const [name, port, setting] of [['backend', API_PORT, 'ACCOUNTABLE_API_PORT'], ['frontend', WEB_PORT, 'ACCOUNTABLE_WEB_PORT']]) {
    if (!(await isFree(port))) {
      throw new Problem(`Port ${port}, which the ${name} needs, is already in use. Close the program using it (perhaps Accountable is already running), or set ${setting} to another port.`)
    }
  }

  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => void close(0))

  // From the settings file, only the copilot's two (R1, K9).
  const env = { ...withoutSupabase(process.env), ...readOpenRouter() }
  const backend = keep('backend', startBackend(API_PORT, { env }))
  if (!(await ready('backend', `http://127.0.0.1:${API_PORT}/api/health`, backend))) return
  const frontend = keep('frontend', startFrontend({ env }))
  if (!(await ready('frontend', `http://127.0.0.1:${WEB_PORT}/`, frontend))) return
  console.log(`Accountable is running. Open http://localhost:${WEB_PORT} in your browser. Press Ctrl+C here to stop it.`)
})

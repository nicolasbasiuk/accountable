// npm start: builds the app and runs it the way Render does, against Supabase, with the settings in .env (R8).
// Its migrations and changes go to the team's real database, so no test or check runs it with the real settings.
import { Problem, SUPABASE_SETTINGS, build, checkVersions, install, isFree, main, startBackend, stop, waitFor } from './lib.mjs'

let server
let closing = false

async function close(exitCode) {
  if (closing) return
  closing = true
  await stop(server)
  process.exit(exitCode)
}

/** Reads .env from the folder it runs in: npm runs it in the repo's root, and the tests in a folder of their own. */
function loadSettings() {
  try {
    process.loadEnvFile() // A setting already in the environment wins.
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}

function checkSettings() {
  const missing = SUPABASE_SETTINGS.filter((name) => !process.env[name]?.trim())
  if (missing.length === 0) return
  const one = missing.length === 1
  const names = one ? missing[0] : `${missing.slice(0, -1).join(', ')} and ${missing.at(-1)}`
  throw new Problem(
    `npm start needs ${names} in .env, and ${one ? "it's" : "they're"} missing or empty. Fill ${one ? 'it' : 'them'} in from Supabase, as .env.example shows, then try again.`,
  )
}

async function checkPort(port) {
  if (!(await isFree(port))) {
    throw new Problem(`Port ${port}, which Accountable needs, is already in use. Close the program using it (perhaps Accountable is already running), or set ACCOUNTABLE_START_PORT to another port.`)
  }
}

await main(async () => {
  checkVersions()
  loadSettings()
  checkSettings()
  await install()
  const port = Number(process.env.ACCOUNTABLE_START_PORT ?? 8080)
  await checkPort(port)
  build()

  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => void close(0))
  let running = false
  const stopped = () => {
    if (!closing) console.error(running ? 'The server stopped, so Accountable is closing.' : 'The server stopped while starting. The reason is above.')
    void close(1)
  }
  server = startBackend(port)
  server.once('exit', stopped)
  server.once('error', stopped)

  if (!(await waitFor(`http://127.0.0.1:${port}/api/health`, server))) {
    if (!closing) console.error("The server wasn't ready within a minute, so Accountable is closing.")
    await close(1)
    return
  }
  running = true
  console.log(`Accountable is running against Supabase, with the team's real data. Open http://localhost:${port} in your browser. Press Ctrl+C here to stop it.`)
})

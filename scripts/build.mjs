// npm run build, and Render's build: installs what's missing, then builds the frontend into frontend/dist (R8, R9).
import { build, checkVersions, install, main } from './lib.mjs'

await main(async () => {
  checkVersions()
  await install()
  build()
})

import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

// npm run adds the installed openpencil-mcp-http to the editor's PATH.
const executable = process.env.OPENPENCIL_BIN || (
  process.platform === 'darwin'
    ? '/Applications/OpenPencil.app/Contents/MacOS/OpenPencil'
    : 'OpenPencil'
)
const file = fileURLToPath(new URL('./AWE.fig', import.meta.url))
const editor = spawn(executable, [file], { stdio: 'inherit' })
editor.on('error', error => {
  console.error(error.message, 'Set OPENPENCIL_BIN to the OpenPencil executable.')
  process.exitCode = 1
})
editor.on('exit', code => { process.exitCode = code ?? 1 })

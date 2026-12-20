import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite'

const local = (path: string) => fileURLToPath(new URL(path, import.meta.url))

// Run a separate instance of the existing server. No fallback to the user's live port or DB.
async function backend(vite: ViteDevServer | PreviewServer) {
  mkdirSync(local('./.local'), { recursive: true })
  const port = 3211
  const base = 'http://127.0.0.1:' + port
  const child = spawn(process.execPath, [local('../server/main.mjs')], {
    windowsHide: true,
    env: { ...process.env, GAME_PORT: String(port), GAME_DB: local('./.local/dev.sqlite') },
    stdio: ['ignore','pipe','inherit']
  })
  const stop = () => { if (child.exitCode === null) child.kill() }
  process.once('exit', stop)
  vite.httpServer?.once('close', stop)
  await new Promise<void>((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', () => reject(new Error('vNext API 启动失败，请检查 3211 端口和 Node 版本')))
    child.stdout.once('data', () => resolve())
  })
  // Only expose the read interface used by this slice. Preserve server Host/Origin checks.
  vite.middlewares.use('/api/saves', async (req, res) => {
    if (req.method !== 'GET') { res.writeHead(405).end(); return }
    try {
      if (child.exitCode !== null || child.killed) throw new Error('service stopped')
      const reply = await fetch(base + '/api/saves', { signal: AbortSignal.timeout(2500) })
      res.writeHead(reply.status, { 'Content-Type':'application/json', 'Cache-Control':'no-store' })
      res.end(await reply.text())
    } catch { res.writeHead(503).end() }
  })
}

const address = { host:'127.0.0.1', port:5174, strictPort:true }
export default defineConfig({
  server: address, preview: address,
  plugins:[{name:'isolated-game-service', configureServer:backend, configurePreviewServer:backend}],
  build:{target:'es2022', rollupOptions:{output:{manualChunks:{phaser:['phaser']}}}}
})

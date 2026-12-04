/// <reference types="vitest/config" />
import { execSync } from 'node:child_process'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export function normalizeGitRemoteToWebUrl(rawRemote: string): string {
  const trimmed = rawRemote.trim()
  if (!trimmed) {
    return ''
  }
  const sshMatch = /^git@([^:]+):(.+?)(?:\.git)?$/.exec(trimmed)
  if (sshMatch) {
    return `https://${sshMatch[1]}/${sshMatch[2]}`
  }
  if (trimmed.startsWith('ssh://')) {
    return trimmed.replace(/^ssh:\/\/(?:[^@]+@)?/, 'https://').replace(/\.git$/, '')
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed.replace(/\.git$/, '')
  }
  return ''
}

function readOriginWebUrl(): string {
  try {
    const raw = execSync('git remote get-url origin', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return normalizeGitRemoteToWebUrl(raw)
  } catch {
    return ''
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  define: {
    __NIRVYX_REPO_URL__: JSON.stringify(readOriginWebUrl()),
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
})

import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
  versionDate?: string;
};

function resolveBasePath(): string {
  if (process.env.VITE_BASE_PATH) {
    return process.env.VITE_BASE_PATH;
  }
  const repo = process.env.GITHUB_REPOSITORY;
  if (repo && repo.includes('/')) {
    const repoName = repo.split('/')[1];
    // User/organization pages (<username>.github.io) serve at root
    if (repoName.endsWith('.github.io')) {
      return '/';
    }
    return `/${repoName}/`;
  }
  return './';
}

export default defineConfig({
  base: resolveBasePath(),
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_VERSION_DATE__: JSON.stringify(pkg.versionDate || new Date().toISOString().slice(0, 10)),
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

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
});

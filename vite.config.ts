import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative paths, so the same build works on Vercel and under a GitHub Pages folder.
export default defineConfig({ base: './', plugins: [react()] });

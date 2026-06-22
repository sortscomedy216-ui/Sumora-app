import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import fs from 'fs';

// Automatically prepare Capacitor Assets source files on Vite load
try {
  const assetsDir = path.resolve(__dirname, 'assets');
  if (!fs.existsSync(assetsDir)) {
    fs.mkdirSync(assetsDir, { recursive: true });
  }
  const srcLogo = path.resolve(__dirname, 'logo.svg');
  if (fs.existsSync(srcLogo)) {
    fs.copyFileSync(srcLogo, path.resolve(assetsDir, 'logo.svg'));
    fs.copyFileSync(srcLogo, path.resolve(assetsDir, 'icon-only.svg'));
    fs.copyFileSync(srcLogo, path.resolve(assetsDir, 'icon.svg'));
    fs.copyFileSync(srcLogo, path.resolve(assetsDir, 'splash.svg'));
    fs.copyFileSync(srcLogo, path.resolve(assetsDir, 'splash-dark.svg'));
    
    // Ensure public folder copy exists for web favicon routing
    const publicDir = path.resolve(__dirname, 'public');
    if (!fs.existsSync(publicDir)) {
      fs.mkdirSync(publicDir, { recursive: true });
    }
    fs.copyFileSync(srcLogo, path.resolve(publicDir, 'logo.svg'));
  }
} catch (err) {
  console.error('[Vite Config] Non-blocking asset sync warning:', err);
}

export default defineConfig(() => {
  return {
    base: process.env.VITE_BASE_PATH || './',
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

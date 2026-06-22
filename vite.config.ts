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
  const srcLogo = path.resolve(__dirname, 'src/logo_drive.png');
  if (fs.existsSync(srcLogo)) {
    fs.copyFileSync(srcLogo, path.resolve(assetsDir, 'icon-only.png'));
    fs.copyFileSync(srcLogo, path.resolve(assetsDir, 'icon.png'));
    fs.copyFileSync(srcLogo, path.resolve(assetsDir, 'splash.png'));
    fs.copyFileSync(srcLogo, path.resolve(assetsDir, 'splash-dark.png'));
    
    // Ensure public folder copy exists for web favicon routing
    const publicDir = path.resolve(__dirname, 'public');
    if (!fs.existsSync(publicDir)) {
      fs.mkdirSync(publicDir, { recursive: true });
    }
    fs.copyFileSync(srcLogo, path.resolve(publicDir, 'logo_drive.png'));

    // Convert to Base64 and write src/logo_base64.ts for absolute cross-platform inline loading
    const logoBuffer = fs.readFileSync(srcLogo);
    const base64String = logoBuffer.toString('base64');
    const tsContent = `export const LOGO_BASE64 = "data:image/png;base64,${base64String}";\n`;
    fs.writeFileSync(path.resolve(__dirname, 'src/logo_base64.ts'), tsContent);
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

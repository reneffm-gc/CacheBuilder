import fs from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const FENGARI_SUBMODULES = [
  'fengari/src/fengaricore.js',
  'fengari/src/lua.js',
  'fengari/src/lauxlib.js',
  'fengari/src/lbaselib.js',
  'fengari/src/ltablib.js',
  'fengari/src/lstrlib.js',
  'fengari/src/lmathlib.js',
  'fengari/src/lutf8lib.js',
];

function patchFengariForBrowser(code: string): string {
  return code
    .replace(/process\.env\.FENGARICONF/g, 'undefined')
    .replace(/typeof\s+process\s*===\s*["']undefined["']/g, 'true')
    .replace(/typeof\s+process\s*!==\s*["']undefined["']/g, 'false');
}

function isFengariSource(id: string): boolean {
  const normalized = id.replace(/\\/g, '/');
  return normalized.includes('/node_modules/fengari/src/') && normalized.endsWith('.js');
}

function fengariBrowserPlugin(): Plugin {
  return {
    name: 'fengari-browser-compat',
    enforce: 'pre',
    transform(code, id) {
      if (!isFengariSource(id)) return null;
      const patched = patchFengariForBrowser(code);
      return patched === code ? null : { code: patched, map: null };
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    ...(mode === 'test' ? [] : [fengariBrowserPlugin()]),
  ],
  define:
    mode === 'test'
      ? {}
      : {
          'process.env.FENGARICONF': 'undefined',
        },
  optimizeDeps: {
    include: FENGARI_SUBMODULES,
    esbuildOptions: {
      define: {
        'process.env.FENGARICONF': 'undefined',
      },
      plugins: [
        {
          name: 'fengari-browser-compat-esbuild',
          setup(build) {
            build.onLoad({ filter: /[\\/]node_modules[\\/]fengari[\\/]src[\\/].*\.js$/ }, async (args) => {
              const source = await fs.promises.readFile(args.path, 'utf8');
              return {
                contents: patchFengariForBrowser(source),
                loader: 'js',
              };
            });
          },
        },
      ],
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
}));

import {copyFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

const pages = [
  'final.html',
  'snowman.html',
  'world.html',
  'vr.html',
  'ar.html',
  'physics.html',
  'camp.html',
];

function rewriteRoot(req, _res, next) {
  const raw = req.url ?? '/';
  const queryAt = raw.indexOf('?');
  const path = queryAt === -1 ? raw : raw.slice(0, queryAt);
  const search = queryAt === -1 ? '' : raw.slice(queryAt);

  if (path === '/' || path === '/index.html') {
    req.url = '/final.html' + search;
  }

  next();
}

export default {
  root: '',
  plugins: [
    {
      name: 'final-as-index',
      configureServer(server) {
        server.middlewares.use(rewriteRoot);
      },
      configurePreviewServer(server) {
        server.middlewares.use(rewriteRoot);
      },
      closeBundle() {
        const outDir = resolve(root, 'dist');
        copyFileSync(resolve(outDir, 'final.html'), resolve(outDir, 'index.html'));
      },
    },
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: Object.fromEntries(
        pages.map((name) => [name.replace('.html', ''), resolve(root, name)])
      ),
    },
  },
  base: './',
};

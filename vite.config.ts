import { globSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { defineConfig } from 'vite';

// 루트 index.html + src 하위 모든 index.html 자동 탐색
const htmlFiles = [
  'index.html',
  ...globSync('src/**/index.html', { cwd: import.meta.dirname }),
];

const input = Object.fromEntries(
  htmlFiles.map((file) => {
    // 예: 'index.html' -> 'main', 'src/first/index.html' -> 'src/first'
    const name =
      file === 'index.html'
        ? 'main'
        : relative('.', file).replace(/\/index\.html$/, '').replace(/\\index\.html$/, '');

    return [name, resolve(import.meta.dirname, file)];
  }),
);

export default defineConfig({
  base: '/Science-Project/',
  build: {
    rolldownOptions: {
      input,
    },
  },
  server: {
    port: 8080,
    open: true,
  },
  assetsInclude: ["**/*.wasm"],
});

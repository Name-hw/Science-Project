const pages = import.meta.glob('./**/index.html', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const listEl = document.querySelector<HTMLDivElement>('#page-list');

if (listEl) {
  Object.entries(pages)
    .sort(([a], [b]) => a.localeCompare(b)) // 폴더 이름순 정렬
    .forEach(([path, htmlContent]) => {
      const folderPath = path.replace(/^\.\//, '').replace(/\/index\.html$/, '');
      const titleMatch = htmlContent.match(/<title>(.*?)<\/title>/i);
      const title = titleMatch?.[1]?.trim() || folderPath;

      const btn = document.createElement('a');
      btn.href = `./src/${folderPath}/index.html`;
      btn.className = 'page-button';
      btn.innerHTML = `
        <span class="btn-title">${title}</span>
        <span class="btn-path">${folderPath}</span>
      `;

      listEl.appendChild(btn);
    });
}

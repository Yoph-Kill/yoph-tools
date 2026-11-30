/* Help library: renders the hub and every article page from HELP. */
const HELPUI = (() => {
  const root = document.getElementById('help');
  const slug = document.body.dataset.help || '';

  const articles = () => HELP.sections.flatMap(section =>
    section.articles.map(article => Object.assign({ section: section.title }, article)));

  const pageOf = article => 'help-' + article.slug + '.html';

  function navHTML(active) {
    return `<nav class="help-nav" aria-label="Help topics">` + HELP.sections.map(section => `
      <div class="group">
        <div class="group-title">${section.title}</div>
        ${section.articles.map(article => `<a href="${pageOf(article)}" data-nav="${article.slug}"
          class="${article.slug === active ? 'on' : ''}">${article.title}</a>`).join('')}
      </div>`).join('') + '</nav>';
  }

  function hubHTML() {
    return `<div class="page-head"><h1>Help</h1></div>
      <p class="help-lede">Guides for every part of the suite. Start with the basics, or go straight to the tool you are using.</p>
      <input class="input help-search" id="help-search" type="search" placeholder="Search help" aria-label="Search help">
      <div id="help-list">
        ${HELP.sections.map(section => `
          <div data-section="${section.id}">
            <div class="section-title">${section.title}</div>
            <div class="help-cards">
              ${section.articles.map(article => `<a class="help-card" href="${pageOf(article)}"
                data-text="${(article.title + ' ' + article.summary + ' ' + section.title).toLowerCase()}">
                <div class="ic">${UI.icon(article.icon || 'help')}</div>
                <div class="name">${article.title}</div>
                <div class="desc">${article.summary}</div>
              </a>`).join('')}
            </div>
          </div>`).join('')}
      </div>
      <div class="help-empty" id="help-empty" hidden>Nothing matches that search.</div>`;
  }

  function articleHTML(article) {
    const list = articles();
    const index = list.findIndex(item => item.slug === article.slug);
    const prev = list[index - 1];
    const next = list[index + 1];
    return `<div class="help-shell">
      <aside>
        <input class="input help-search" id="help-search" type="search" placeholder="Search help" aria-label="Search help">
        ${navHTML(article.slug)}
      </aside>
      <article class="help-article">
        <div class="help-crumb"><a href="help.html">Help</a>${UI.icon('right', 12)}<span>${article.section}</span></div>
        <h1>${article.title}</h1>
        <p class="help-lede">${article.summary}</p>
        <div class="help-prose">${article.body}</div>
        <nav class="help-pager">
          ${prev ? `<a href="${pageOf(prev)}"><span class="dir">Previous</span><span>${prev.title}</span></a>` : '<span class="spacer"></span>'}
          ${next ? `<a class="next" href="${pageOf(next)}"><span class="dir">Next</span><span>${next.title}</span></a>` : ''}
        </nav>
      </article>
    </div>`;
  }

  function wireSearch() {
    const input = document.getElementById('help-search');
    if (!input) return;
    input.addEventListener('input', () => {
      const query = input.value.trim().toLowerCase();
      if (slug) {
        for (const link of root.querySelectorAll('[data-nav]')) {
          link.hidden = Boolean(query) && !link.textContent.toLowerCase().includes(query);
        }
        for (const group of root.querySelectorAll('.help-nav .group')) {
          const links = [...group.querySelectorAll('[data-nav]')];
          group.hidden = links.length > 0 && links.every(link => link.hidden);
        }
        return;
      }
      let shown = 0;
      for (const card of root.querySelectorAll('.help-card')) {
        const hit = !query || card.dataset.text.includes(query);
        card.hidden = !hit;
        if (hit) shown++;
      }
      for (const block of root.querySelectorAll('#help-list [data-section]')) {
        block.hidden = [...block.querySelectorAll('.help-card')].every(card => card.hidden);
      }
      const empty = document.getElementById('help-empty');
      if (empty) empty.hidden = shown > 0;
    });
  }

  function render() {
    if (slug) {
      const article = articles().find(item => item.slug === slug);
      if (!article) { location.replace('help.html'); return; }
      document.title = article.title + ' — Yoph Suite help';
      root.className = 'help-article-wrap';
      root.innerHTML = articleHTML(article);
    } else {
      root.innerHTML = hubHTML();
    }
    wireSearch();
  }

  return { render };
})();

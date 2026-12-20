(() => {
  'use strict';

  let requestSequence = 0;

  function makeCard(item) {
    const card = document.createElement('article');
    card.className = 'news-card';

    const meta = document.createElement('div');
    meta.className = 'news-card-meta';

    const category = document.createElement('span');
    category.className = 'pill';
    category.textContent = item.category || 'Update';

    const date = document.createElement('time');
    date.textContent = item.published_at
      ? new Date(item.published_at).toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        })
      : '';

    meta.append(category, date);

    const title = document.createElement('h3');
    title.textContent = item.title || '';

    const summary = document.createElement('p');
    summary.textContent = item.summary || '';

    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'news-read-more';
    link.textContent = 'Read update →';

    link.addEventListener('click', () => {
      const existing = card.querySelector('.news-full');

      if (existing) {
        existing.remove();
        link.textContent = 'Read update →';
        return;
      }

      const full = document.createElement('p');
      full.className = 'news-full';
      full.textContent = item.content || '';
      card.append(full);
      link.textContent = 'Show less ↑';
    });

    card.append(meta, title, summary, link);
    return card;
  }

  async function loadNewsFeeds() {
    const requestId = ++requestSequence;
    const targets = [...document.querySelectorAll('#news-feed, #home-news-feed')];
    if (!targets.length) return;

    try {
      const response = await fetch('/api/news', {
        headers: { 'Accept': 'application/json' },
        cache: 'no-store'
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data.error || 'News is temporarily unavailable.');
      }

      if (requestId !== requestSequence) return;

      const articles = Array.isArray(data.articles) ? data.articles : [];

      targets.forEach(target => {
        target.replaceChildren();

        const isHomeFeed = target.id === 'home-news-feed';
        const requestedLimit = Number(target.dataset.newsLimit || 3);
        const limit = Number.isFinite(requestedLimit)
          ? Math.max(1, Math.min(12, Math.floor(requestedLimit)))
          : 3;
        const subset = isHomeFeed ? articles.slice(0, limit) : articles;

        if (!subset.length) {
          target.append(elementEmpty());
          return;
        }

        subset.forEach(article => target.append(makeCard(article)));
      });
    } catch {
      if (requestId !== requestSequence) return;

      targets.forEach(target => {
        target.replaceChildren(elementEmpty('News updates are temporarily unavailable.'));
      });
    }
  }

  function elementEmpty(message = 'No news updates have been published yet.') {
    const paragraph = document.createElement('p');
    paragraph.className = 'news-empty';
    paragraph.textContent = message;
    return paragraph;
  }

  document.addEventListener('DOMContentLoaded', loadNewsFeeds);
  document.addEventListener('veltron:cms-rendered', loadNewsFeeds);
})();

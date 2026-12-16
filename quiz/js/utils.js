(function (Quiz) {
  const { CONFIG } = Quiz;
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /** Compare commands ignoring case and extra whitespace. */
  function normalizeCommand(str) {
    return String(str).trim().toLowerCase().replace(/\s+/g, ' ');
  }

  /** Tiny element factory: el('div', 'class-a class-b', '<b>html</b>'). */
  function el(tag, className = '', html = '') {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (html) node.innerHTML = html;
    return node;
  }

  /** Fisher-Yates shuffle of [0..n-1] that is never the identity order. */
  function shuffledIndices(n) {
    const idx = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [idx[i], idx[j]] = [idx[j], idx[i]];
    }
    if (n > 1 && idx.every((v, i) => v === i)) [idx[0], idx[1]] = [idx[1], idx[0]];
    return idx;
  }

  /** Filename for the fake terminal tab: the source file's name, or the module id. */
  function tabTitleFor(q) {
    return q.source ? q.source.split('/').pop() : q.moduleId;
  }

  /** HTML for the "source file" label in the review list (a GitHub link when known). */
  function sourceLinkHtml(q) {
    if (!q.source) return `<span class="review-item__source">${escapeHtml(q.moduleId)}</span>`;
    return `<a class="review-item__source" href="${escapeHtml(CONFIG.sourceUrl(q.source))}" target="_blank" rel="noopener">${escapeHtml(q.source)} ↗</a>`;
  }

  Object.assign(Quiz, { escapeHtml, normalizeCommand, el, shuffledIndices, tabTitleFor, sourceLinkHtml });
})(window.Quiz = window.Quiz || {});

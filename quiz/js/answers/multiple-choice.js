(function (Quiz) {
  const { el, escapeHtml } = Quiz;
  const { choiceState } = Quiz;
  function renderMultipleChoice(q, saved, ctx) {
    const list = el('div', 'choice-list');
    const submitted = Boolean(saved?.submitted);

    q.options.forEach((text, idx) => {
      const cls = choiceState({ isCorrect: idx === q.correct, isSelected: saved?.answer === idx, submitted });
      const btn = el('button', `choice${cls}`, `
        <span class="choice__badge">${idx + 1}</span>
        <span class="choice__text">${escapeHtml(text)}</span>`);
      btn.type = 'button';
      btn.disabled = submitted;
      btn.addEventListener('click', () => ctx.select(q, idx));
      list.appendChild(btn);
    });
    return list;
  }

  Object.assign(Quiz, { renderMultipleChoice });
})(window.Quiz = window.Quiz || {});

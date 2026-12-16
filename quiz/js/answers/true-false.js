(function (Quiz) {
  const { el } = Quiz;
  const { choiceState } = Quiz;
  const CHOICES = [
    { value: true,  label: 'TRUE',  sub: 'Statement is accurate',  key: '1' },
    { value: false, label: 'FALSE', sub: 'Statement is incorrect', key: '2' }
  ];

  function renderTrueFalse(q, saved, ctx) {
    const grid = el('div', 'choice-grid');
    const submitted = Boolean(saved?.submitted);

    CHOICES.forEach((c) => {
      const cls = choiceState({ isCorrect: c.value === q.correct, isSelected: saved?.answer === c.value, submitted });
      const btn = el('button', `choice choice--tf${cls}`, `
        <div>
          <div class="choice__label">${c.label}</div>
          <div class="choice__sub">${c.sub}</div>
        </div>
        <kbd>${c.key}</kbd>`);
      btn.type = 'button';
      btn.disabled = submitted;
      btn.addEventListener('click', () => ctx.select(q, c.value));
      grid.appendChild(btn);
    });
    return grid;
  }

  Object.assign(Quiz, { renderTrueFalse });
})(window.Quiz = window.Quiz || {});

(function (Quiz) {
  const { state } = Quiz;
  const { el, normalizeCommand } = Quiz;
  function renderCommand(q, saved, ctx) {
    const submitted = Boolean(saved?.submitted);
    const result = submitted && state.instantFeedback ? (saved.isCorrect ? ' cli--ok' : ' cli--bad') : '';

    const root = el('div', '', `
      <div class="cli${result}">
        <div class="cli__top"><span>student@obs-lab:~/workspace</span><span>bash</span></div>
        <div class="cli__row">
          <span class="cli__prompt">$</span>
          <input class="cli__input" type="text" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" />
        </div>
      </div>
      <div class="cli__foot">
        <span>Press <kbd>Enter</kbd> to submit command</span>
        <span>Extra spaces are normalized</span>
      </div>`);

    const input = root.querySelector('input');
    input.placeholder = q.placeholder || 'Type command here...';
    input.value = saved ? saved.answer : '';
    input.disabled = submitted;
    if (submitted) return root;

    setTimeout(() => input.focus(), 40);

    input.addEventListener('input', () => {
      const typed = normalizeCommand(input.value);
      if (typed) {
        state.userAnswers[q.id] = {
          answer: input.value,
          isCorrect: q.acceptedAnswers.some((a) => normalizeCommand(a) === typed),
          submitted: false
        };
      } else {
        delete state.userAnswers[q.id];
      }
      ctx.refresh(q);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation(); // keep the global Enter shortcut from also advancing to the next question
      if (state.userAnswers[q.id] && !state.userAnswers[q.id].submitted) ctx.submit();
    });
    return root;
  }

  Object.assign(Quiz, { renderCommand });
})(window.Quiz = window.Quiz || {});

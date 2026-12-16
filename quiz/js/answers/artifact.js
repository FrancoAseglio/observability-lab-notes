(function (Quiz) {
  const { state } = Quiz;
  const { el, escapeHtml } = Quiz;

  function evaluateArtifact(q, answer) {
    const text = String(answer ?? '');
    return q.checks.map((check) => new RegExp(check.pattern, 'im').test(text));
  }

  function renderArtifact(q, saved, ctx) {
    const submitted = Boolean(saved?.submitted);
    const root = el('div', 'artifact-editor');
    const label = el('label', 'artifact-editor__label', 'Write the complete artifact');
    const input = document.createElement('textarea');
    input.className = 'artifact-editor__input';
    input.rows = 16;
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', `${q.category} complete artifact`);
    input.placeholder = q.placeholder || '# Write your complete artifact here';
    input.value = saved?.answer || '';
    input.disabled = submitted;
    label.append(input);

    const note = el('p', 'artifact-editor__note',
      'Tab inserts two spaces. After submitting, review the rubric and model solution; equivalent valid syntax may not match every check.');
    root.append(label, note);

    if (submitted && state.instantFeedback) {
      root.append(renderRubric(q, saved.answer));
    }

    if (!submitted) {
      input.addEventListener('input', () => {
        const answer = input.value;
        if (answer.trim()) {
          const checks = evaluateArtifact(q, answer);
          state.userAnswers[q.id] = {
            answer,
            isCorrect: checks.every(Boolean),
            submitted: false
          };
        } else {
          delete state.userAnswers[q.id];
        }
        ctx.refresh(q);
      });
      input.addEventListener('keydown', (event) => {
        if (event.key !== 'Tab' || event.shiftKey) return;
        event.preventDefault();
        input.setRangeText('  ', input.selectionStart, input.selectionEnd, 'end');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }

    return root;
  }

  function renderRubric(q, answer) {
    const results = evaluateArtifact(q, answer);
    const list = el('ul', 'artifact-rubric');
    q.checks.forEach((check, i) => {
      const passed = results[i];
      list.append(el('li', `artifact-rubric__item${passed ? ' artifact-rubric__item--pass' : ' artifact-rubric__item--miss'}`,
        `<span>${passed ? 'PASS' : 'CHECK'}</span>${escapeHtml(check.label)}`));
    });
    return list;
  }

  Object.assign(Quiz, { evaluateArtifact, renderArtifact });
})(window.Quiz = window.Quiz || {});

(function (Quiz) {
  const { state, els } = Quiz;
  const { ASSESSMENT_AREAS, TYPE_LABELS } = Quiz;
  const { el, escapeHtml, sourceLinkHtml } = Quiz;
  const { formatCorrectAnswer } = Quiz;
  const { evaluateArtifact } = Quiz;
  const { showScoreBadge } = Quiz;

  function openStudyScreen() {
    els.startScreen.classList.add('hidden');
    els.quizScreen.classList.add('hidden');
    els.resultsScreen.classList.add('hidden');
    els.studyScreen.classList.remove('hidden');
    showScoreBadge(false);
    els.studySearch.value = '';
    populateFilters();
    renderStudyQuestions();
    els.studySearch.focus();
  }

  function populateFilters() {
    els.studyModuleFilter.replaceChildren();
    addOption(els.studyModuleFilter, '', 'All modules');
    state.modules.forEach((module) => addOption(els.studyModuleFilter, module.id, module.title));

    els.studyAreaFilter.replaceChildren();
    addOption(els.studyAreaFilter, '', 'All knowledge types');
    ASSESSMENT_AREAS.forEach((area) => addOption(els.studyAreaFilter, area.id, area.label));
  }

  function addOption(select, value, label) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.append(option);
  }

  function renderStudyQuestions() {
    const query = els.studySearch.value.trim().toLowerCase();
    const moduleId = els.studyModuleFilter.value;
    const areaId = els.studyAreaFilter.value;
    const allQuestions = state.modules.flatMap((module) =>
      module.questions.map((question) => ({ module, question }))
    );
    const filtered = allQuestions.filter(({ module, question }) => {
      if (moduleId && module.id !== moduleId) return false;
      if (areaId && question.assessmentArea !== areaId) return false;
      if (!query) return true;
      const searchText = [
        module.title,
        module.short,
        question.category,
        question.prompt,
        question.code,
        question.explanation,
        formatCorrectAnswer(question),
        ...(question.checks || []).map((check) => check.label)
      ].join(' ').toLowerCase();
      return searchText.includes(query);
    });

    els.studyResultCount.textContent =
      `Showing ${filtered.length} of ${allQuestions.length} question${allQuestions.length === 1 ? '' : 's'}`;
    els.studyEmptyState.classList.toggle('hidden', filtered.length > 0);
    els.studyList.replaceChildren(...filtered.map(studyCard));
  }

  function studyCard({ module, question }) {
    const area = ASSESSMENT_AREAS.find((item) => item.id === question.assessmentArea);
    const answer = question.type === 'artifact'
      ? `<pre>${escapeHtml(question.canonicalAnswer)}</pre>`
      : `<p>${escapeHtml(formatCorrectAnswer(question))}</p>`;
    const rubric = question.type === 'artifact'
      ? `<div class="study-card__rubric">
          <strong>Rubric checks</strong>
          <ul>${question.checks.map((check) => `<li>${escapeHtml(check.label)}</li>`).join('')}</ul>
        </div>`
      : '';
    const code = question.code
      ? `<pre class="study-card__code">${escapeHtml(question.code)}</pre>`
      : '';

    return el('article', 'study-card', `
      <div class="study-card__meta">
        <span>${escapeHtml(module.short)}</span>
        <span>${escapeHtml(question.category)}</span>
        <span>${escapeHtml(area.label)}</span>
        <span>${escapeHtml(question.difficulty)}</span>
        <span>${escapeHtml(TYPE_LABELS[question.type])}</span>
      </div>
      <div class="study-card__source">${sourceLinkHtml(question)}</div>
      <h2 class="study-card__prompt">${escapeHtml(question.prompt)}</h2>
      ${code}
      <details class="study-card__details">
        <summary>Show correct answer and explanation</summary>
        <div class="study-card__answer">
          <strong>${question.type === 'artifact' ? 'Model solution' : 'Correct answer'}</strong>
          ${answer}
        </div>
        ${rubric}
        <div class="study-card__explanation">
          <strong>Explanation</strong>
          <p>${escapeHtml(question.explanation)}</p>
        </div>
      </details>`);
  }

  Object.assign(Quiz, { openStudyScreen, renderStudyQuestions });
})(window.Quiz = window.Quiz || {});

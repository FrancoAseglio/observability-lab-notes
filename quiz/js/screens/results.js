(function (Quiz) {
  const { state, getMissedQuestions, recordRun } = Quiz;
  const { els } = Quiz;
  const { el, escapeHtml, sourceLinkHtml } = Quiz;
  const { formatCorrectAnswer, formatUserAnswer } = Quiz;
  const { ASSESSMENT_AREAS } = Quiz;
  const { evaluateArtifact } = Quiz;
  const RANKS = [
    { min: 85, cls: 'green',  label: '★ RANK: OBSERVABILITY ARCHITECT', text: 'Outstanding command of the labs: metrics, PromQL, alerts, dashboards, logs, traces and SLOs!' },
    { min: 60, cls: 'primary', label: '◆ RANK: SITE RELIABILITY ENGINEER', text: 'Solid practical foundation! Review the missed lab notes below to sharpen your observability skills.' },
    { min: 0,  cls: 'amber',  label: '▲ RANK: LAB APPRENTICE',     text: 'Great warm-up! Read through the explanations below and hit "Retry Missed Only" to lock in the concepts.' }
  ];

  function showResults() {
    els.quizScreen.classList.add('hidden');
    els.resultsScreen.classList.remove('hidden');

    const total = state.activeQuestions.length;
    const correct = total - getMissedQuestions().length;
    const pct = Math.round((correct / total) * 100);

    els.finalPercent.textContent = `${pct}%`;
    els.finalFraction.textContent = `${correct}/${total}`;

    const rank = RANKS.find((r) => pct >= r.min);
    els.rankBadge.className = `rank-badge rank-badge--${rank.cls}`;
    els.rankBadge.textContent = rank.label;
    els.resultSummaryText.textContent = rank.text;
    if (recordRun(correct, total)) {
      els.resultSummaryText.textContent += ' Full run passed: the PASS stop on the start screen is now lit.';
    }

    renderAssessmentBreakdown();
    renderArtifactAuthoringBreakdown();
    renderBreakdown();

    const missed = getMissedQuestions();
    els.retryMissedBtn.classList.toggle('hidden', missed.length === 0);
    els.missedCountBadge.textContent = missed.length;
    state.showAllInReview = missed.length === 0;
    renderReviewList();
  }

  function renderArtifactAuthoringBreakdown() {
    const artifacts = state.activeQuestions.filter((q) => q.type === 'artifact');
    els.artifactAuthoringSection.classList.toggle('hidden', artifacts.length === 0);
    if (artifacts.length === 0) {
      els.artifactAuthoringGrid.replaceChildren();
      return;
    }

    const evaluations = artifacts.map((q) => ({
      q,
      results: evaluateArtifact(q, state.userAnswers[q.id]?.answer)
    }));
    const passed = evaluations.reduce((sum, item) => sum + item.results.filter(Boolean).length, 0);
    const total = evaluations.reduce((sum, item) => sum + item.results.length, 0);
    const pct = Math.round((passed / total) * 100);
    const fill = pct === 100 ? ' bar__fill--green' : pct >= 50 ? '' : ' bar__fill--amber';
    const cards = [
      el('div', 'breakdown-card', `
        <div class="breakdown-card__row">
          <span class="breakdown-card__name">Overall rubric checks</span>
          <span>${passed}/${total} (${pct}%)</span>
        </div>
        <p class="breakdown-card__description">Partial rubric progress is shown here. A full quiz point requires every check in that artifact to pass.</p>
        <div class="bar"><div class="bar__fill${fill}" style="width: ${pct}%"></div></div>`)
    ];

    evaluations.forEach(({ q, results }) => {
      const checkCount = results.filter(Boolean).length;
      const checkPct = Math.round((checkCount / results.length) * 100);
      const checkFill = checkPct === 100 ? ' bar__fill--green' : checkPct >= 50 ? '' : ' bar__fill--amber';
      cards.push(el('div', 'breakdown-card', `
        <div class="breakdown-card__row">
          <span class="breakdown-card__name">${escapeHtml(q.category)}</span>
          <span>${checkCount}/${results.length} checks</span>
        </div>
        <p class="breakdown-card__description">${checkPct === 100 ? 'All rubric checks passed.' : 'Review the failed checks and model solution below.'}</p>
        <div class="bar"><div class="bar__fill${checkFill}" style="width: ${checkPct}%"></div></div>`));
    });

    els.artifactAuthoringGrid.replaceChildren(...cards);
  }

  function renderAssessmentBreakdown() {
    const stats = Object.fromEntries(
      ASSESSMENT_AREAS.map((area) => [area.id, { total: 0, correct: 0 }])
    );
    state.activeQuestions.forEach((q) => {
      const area = stats[q.assessmentArea];
      area.total += 1;
      if (state.userAnswers[q.id]?.isCorrect) area.correct += 1;
    });

    els.assessmentBreakdownGrid.replaceChildren(
      ...ASSESSMENT_AREAS
        .filter((area) => stats[area.id].total > 0)
        .map((area) => {
          const result = stats[area.id];
          const pct = Math.round((result.correct / result.total) * 100);
          const fill = pct === 100 ? ' bar__fill--green' : pct >= 50 ? '' : ' bar__fill--amber';
          return el('div', 'breakdown-card', `
            <div class="breakdown-card__row">
              <span class="breakdown-card__name">${escapeHtml(area.label)}</span>
              <span>${result.correct}/${result.total} (${pct}%)</span>
            </div>
            <p class="breakdown-card__description">${escapeHtml(area.description)}</p>
            <div class="bar"><div class="bar__fill${fill}" style="width: ${pct}%"></div></div>`);
        })
    );
  }

  function renderBreakdown() {
    const stats = {};
    state.activeQuestions.forEach((q) => {
      const s = (stats[q.category] ||= { total: 0, correct: 0 });
      s.total += 1;
      if (state.userAnswers[q.id]?.isCorrect) s.correct += 1;
    });

    els.categoryBreakdownGrid.replaceChildren(
      ...Object.entries(stats).map(([category, s]) => {
        const pct = Math.round((s.correct / s.total) * 100);
        const fill = pct === 100 ? ' bar__fill--green' : pct >= 50 ? '' : ' bar__fill--amber';
        return el('div', 'breakdown-card', `
          <div class="breakdown-card__row">
            <span class="breakdown-card__name">${escapeHtml(category)}</span>
            <span>${s.correct}/${s.total} (${pct}%)</span>
          </div>
          <div class="bar"><div class="bar__fill${fill}" style="width: ${pct}%"></div></div>`);
      })
    );
  }

  function renderReviewList() {
    const missed = getMissedQuestions();
    const all = state.activeQuestions;
    const list = state.showAllInReview || missed.length === 0 ? all : missed;

    if (missed.length === 0) {
      els.reviewSectionTitle.textContent = `Perfect Score — All ${all.length} Questions Passed`;
      els.toggleReviewFilterBtn.classList.add('hidden');
    } else {
      els.toggleReviewFilterBtn.classList.remove('hidden');
      els.reviewSectionTitle.textContent = state.showAllInReview
        ? `All Questions (${all.length})`
        : `Missed Questions to Review (${missed.length})`;
      els.toggleReviewFilterBtn.textContent = state.showAllInReview
        ? `Show Missed Only (${missed.length})`
        : `Show All Questions (${all.length})`;
    }

    els.reviewList.replaceChildren(...list.map(reviewItem));
  }

  function reviewItem(q) {
    const saved = state.userAnswers[q.id];
    const pass = Boolean(saved?.isCorrect);
    const assessmentArea = ASSESSMENT_AREAS.find((area) => area.id === q.assessmentArea);
    const answers = q.type === 'artifact'
      ? artifactReviewAnswers(q, saved)
      : `
        ${pass ? '' : `<div class="answer--yours"><span>Your answer:</span> ${escapeHtml(formatUserAnswer(q, saved))}</div>`}
        <div class="answer--correct"><span>Correct answer:</span> ${escapeHtml(formatCorrectAnswer(q))}</div>`;
    return el('div', `review-item${pass ? ' is-pass' : ''}`, `
      <div class="review-item__top">
        <div class="review-item__tags">
          <span class="review-item__status">${pass ? 'PASS' : 'MISS'}</span>
          <span class="review-item__category">${escapeHtml(q.category)}</span>
          <span class="review-item__assessment">${escapeHtml(assessmentArea.label)}</span>
        </div>
        ${sourceLinkHtml(q)}
      </div>
      <div class="review-item__prompt">${escapeHtml(q.prompt)}</div>
      <div class="review-item__answers">${answers}</div>
      <p class="review-item__explanation">${escapeHtml(q.explanation)}</p>`);
  }

  function artifactReviewAnswers(q, saved) {
    const results = evaluateArtifact(q, saved?.answer);
    const passed = results.filter(Boolean).length;
    const rubric = q.checks.map((check, i) => `
      <li class="artifact-rubric__item ${results[i] ? 'artifact-rubric__item--pass' : 'artifact-rubric__item--miss'}">
        <span>${results[i] ? 'PASS' : 'CHECK'}</span>${escapeHtml(check.label)}
      </li>`).join('');
    return `
      <div class="answer--yours answer--artifact">
        <span>Your artifact: ${passed}/${results.length} checks passed</span>
        <pre>${escapeHtml(saved?.answer || 'No answer')}</pre>
        <ul class="artifact-rubric">${rubric}</ul>
      </div>
      <div class="answer--correct answer--artifact">
        <span>Model solution:</span>
        <pre>${escapeHtml(q.canonicalAnswer)}</pre>
      </div>`;
  }

  function toggleReviewFilter() {
    state.showAllInReview = !state.showAllInReview;
    renderReviewList();
  }

  Object.assign(Quiz, { showResults, renderReviewList, toggleReviewFilter });
})(window.Quiz = window.Quiz || {});

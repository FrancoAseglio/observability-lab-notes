(function (Quiz) {
  const { state, getPool } = Quiz;
  const { DIFFICULTIES } = Quiz;
  const { els } = Quiz;
  const { el, escapeHtml } = Quiz;
  const { showScoreBadge } = Quiz;
  /** Fills the header badge, the data-error banner and the topic picker. */
  function renderStartScreen(problems = []) {
    const total = state.modules.reduce((sum, m) => sum + m.questions.length, 0);
    els.repoBadge.textContent = `${total} questions • ${state.modules.length} modules`;

    if (problems.length) console.warn('Quiz data problems:\n' + problems.join('\n'));
    els.problemsBanner.classList.toggle('hidden', problems.length === 0);
    els.problemsList.innerHTML = problems.map((p) => `<li>${escapeHtml(p)}</li>`).join('');

    els.difficultyList.replaceChildren(...DIFFICULTIES.map(difficultyChoice));
    buildPipeline();
    refreshModuleChips();
  }

  function difficultyChoice(difficulty) {
    const choice = el('label', 'difficulty-choice');
    const checkbox = el('input');
    checkbox.type = 'checkbox';
    checkbox.value = difficulty;
    checkbox.checked = state.selectedDifficulties.has(difficulty);
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) state.selectedDifficulties.add(difficulty);
      else state.selectedDifficulties.delete(difficulty);
      refreshModuleChips();
    });

    choice.append(
      checkbox,
      el('span', 'difficulty-choice__name', escapeHtml(difficulty)),
      el('span', 'difficulty-choice__count')
    );
    return choice;
  }

  // ---- Syllabus pipeline ---------------------------------------------------
  // The modules are stops on a line that snakes across rows. An SVG track is
  // drawn through the real dot positions; the stretch between two included
  // stops is highlighted and "flows". A detail strip shows the hovered stop.

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MIN_STOP_WIDTH = 132;        // px per stop before the line wraps to a new row
  const FINISH = '__finish__';
  const pipe = { stops: null, track: null, detail: null, hoverId: null, observer: null };

  function buildPipeline() {
    pipe.track = document.createElementNS(SVG_NS, 'svg');
    pipe.track.setAttribute('class', 'pipeline__track');
    pipe.track.setAttribute('aria-hidden', 'true');
    pipe.stops = el('div', 'pipeline__stops');
    pipe.stops.append(...state.modules.map(pipelineStep), finishStep());
    pipe.detail = el('div', 'pipeline__detail');
    pipe.detail.setAttribute('aria-live', 'polite');
    els.moduleList.replaceChildren(pipe.track, pipe.stops, pipe.detail);
    els.moduleList.addEventListener('mouseleave', () => showDetail(null));

    if (pipe.observer) pipe.observer.disconnect();
    if ('ResizeObserver' in window) {
      pipe.observer = new ResizeObserver(() => layoutPipeline());
      pipe.observer.observe(els.moduleList);
    }
    layoutPipeline();
  }

  function pipelineStep(mod, index) {
    const step = el('button', 'pipeline-step');
    step.type = 'button';
    step.dataset.moduleId = mod.id;
    step.innerHTML = `
      <span class="pipeline-step__dot" aria-hidden="true"></span>
      <span class="pipeline-step__num">${String(index).padStart(2, '0')}</span>
      <span class="pipeline-step__label">${escapeHtml(mod.short).replace(/-/g, '\u2011')}</span>
      <span class="pipeline-step__count"></span>`;
    step.setAttribute('aria-label', `${mod.title}. ${mod.description || ''}`);
    step.addEventListener('click', () => {
      if (state.selectedModuleIds.has(mod.id)) state.selectedModuleIds.delete(mod.id);
      else state.selectedModuleIds.add(mod.id);
      const dot = step.querySelector('.pipeline-step__dot');
      dot.classList.remove('is-popping'); void dot.offsetWidth; dot.classList.add('is-popping');
      refreshModuleChips();
    });
    step.addEventListener('mouseenter', () => showDetail(mod.id));
    step.addEventListener('focus', () => showDetail(mod.id));
    step.addEventListener('blur', () => showDetail(null));
    return step;
  }

  /** The last stop: not a topic but the goal, lit green after a full run scores PASS_PERCENT. */
  function finishStep() {
    const step = el('div', 'pipeline-step pipeline-step--finish');   // a goal, not a toggle
    step.dataset.moduleId = FINISH;
    step.innerHTML = `
      <span class="pipeline-step__dot" aria-hidden="true">✓</span>
      <span class="pipeline-step__num">PASS</span>
      <span class="pipeline-step__label">Assessment</span>
      <span class="pipeline-step__count"></span>`;
    step.addEventListener('mouseenter', () => showDetail(FINISH));
    return step;
  }

  /** Snake placement: row 0 left→right, row 1 right→left, and so on. */
  function layoutPipeline() {
    if (!pipe.stops) return;
    const steps = [...pipe.stops.children];
    const width = pipe.stops.clientWidth;
    const n = steps.length;
    let cols = width ? Math.max(2, Math.floor(width / MIN_STOP_WIDTH)) : n;
    const rows = Math.ceil(n / Math.min(cols, n));
    cols = Math.ceil(n / rows);                       // balance the rows
    pipe.stops.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    steps.forEach((step, i) => {
      const row = Math.floor(i / cols), pos = i % cols;
      step.style.gridRow = String(row + 1);
      step.style.gridColumn = String(row % 2 ? cols - pos : pos + 1);
    });
    drawTrack();
  }

  /** Draws the track through the dots: straight within a row, a U-turn between rows. */
  function drawTrack() {
    if (!pipe.track) return;
    const box = els.moduleList.getBoundingClientRect();
    const centers = [...pipe.stops.children].map((step) => {
      const r = step.querySelector('.pipeline-step__dot').getBoundingClientRect();
      return { x: r.left + r.width / 2 - box.left, y: r.top + r.height / 2 - box.top };
    });
    pipe.track.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    pipe.track.replaceChildren();
    if (!box.width) return;

    const ids = [...pipe.stops.children].map((step) => step.dataset.moduleId);
    const segments = [];
    for (let i = 0; i < centers.length - 1; i++) {
      const a = centers[i], b = centers[i + 1];
      let d;
      if (Math.abs(a.y - b.y) < 2) {
        d = `M ${a.x} ${a.y} L ${b.x} ${b.y}`;
      } else {
        const bulge = Math.min(48, (box.width - Math.max(a.x, b.x)) - 6, Math.min(a.x, b.x) - 6);
        const dir = a.x > box.width / 2 ? 1 : -1;     // turn outwards, on the side we reached
        const k = dir * Math.max(bulge, 16);
        d = `M ${a.x} ${a.y} C ${a.x + k * 1.6} ${a.y}, ${b.x + k * 1.6} ${b.y}, ${b.x} ${b.y}`;
      }
      const base = document.createElementNS(SVG_NS, 'path');
      base.setAttribute('d', d);
      base.setAttribute('class', 'pipeline__rail');
      base.dataset.from = ids[i];
      base.dataset.to = ids[i + 1];
      const flow = document.createElementNS(SVG_NS, 'path');
      flow.setAttribute('d', d);
      flow.setAttribute('class', 'pipeline__flow');
      flow.dataset.from = ids[i];
      flow.dataset.to = ids[i + 1];
      if (ids[i + 1] === FINISH) flow.classList.add('pipeline__flow--finish');
      segments.push(base, flow);
    }
    pipe.track.append(...segments);
    paintTrack();
    if (pipe.hoverId) markHover(pipe.hoverId);
  }

  function isLit(id) {
    return id === FINISH ? Boolean(Quiz.getPassRecord()) : state.selectedModuleIds.has(id);
  }

  /** Lights the stretches of track whose two ends are both included. */
  function paintTrack() {
    if (!pipe.track) return;
    pipe.track.querySelectorAll('.pipeline__flow').forEach((path) => {
      const on = isLit(path.dataset.from) && isLit(path.dataset.to);
      path.classList.toggle('is-on', on);
    });
  }

  /** Spotlights the hovered stop: dims the others and lights its stretch of track. */
  function markHover(moduleId) {
    const hovering = Boolean(moduleId);
    els.moduleList.classList.toggle('has-hover', hovering);
    pipe.stops.querySelectorAll('.pipeline-step').forEach((step) => {
      step.classList.toggle('is-hover', step.dataset.moduleId === moduleId);
    });
    pipe.track.querySelectorAll('.pipeline__rail, .pipeline__flow').forEach((path) => {
      const near = hovering && (path.dataset.from === moduleId || path.dataset.to === moduleId);
      path.classList.toggle('is-near', near);
    });
  }

  /** Fills the detail strip with one module, or with a summary when none is hovered. */
  function showDetail(moduleId) {
    if (!pipe.detail) return;
    pipe.hoverId = moduleId;
    markHover(moduleId);
    const mod = state.modules.find((m) => m.id === moduleId);
    if (moduleId === FINISH) {
      const pass = Quiz.getPassRecord();
      const all = Quiz.totalQuestionCount();
      pipe.detail.classList.add('is-module', 'is-finish');
      pipe.detail.classList.toggle('is-off', !pass);
      pipe.detail.innerHTML = `
        <span class="pipeline__detail-num">✓</span>
        <span class="pipeline__detail-body">
          <span class="pipeline__detail-title">${pass ? 'Passed' : 'Finish line: pass the full assessment'}</span>
          <span class="pipeline__detail-desc">${pass
            ? `You scored ${pass.pct}% on a run of all ${all} questions (${pass.date}).`
            : `Score ${Quiz.PASS_PERCENT}% or more on a run with every stop and every difficulty included (${all} questions) to light this stop.`}</span>
        </span>
        <span class="pipeline__detail-meta">
          <span class="pipeline__detail-count">${pass ? `best ${pass.pct}%` : `goal ${Quiz.PASS_PERCENT}%`}</span>
          <span class="pipeline__detail-state">${pass ? '● passed' : '○ locked'}</span>
        </span>`;
      return;
    }
    pipe.detail.classList.remove('is-finish');
    if (!mod) {
      const included = state.modules.filter((m) => state.selectedModuleIds.has(m.id)).length;
      pipe.detail.classList.remove('is-module');
      pipe.detail.innerHTML = `
        <span class="pipeline__detail-title">${included ? `${included} of ${state.modules.length} stops included` : 'No stops picked yet'}</span>
        <span class="pipeline__detail-desc">Hover a stop to see what it covers. Click it to include or skip it.</span>`;
      return;
    }
    const on = state.selectedModuleIds.has(mod.id);
    const n = availableQuestionCount(mod);
    const index = state.modules.indexOf(mod);
    pipe.detail.classList.add('is-module');
    pipe.detail.classList.toggle('is-off', !on);
    pipe.detail.innerHTML = `
      <span class="pipeline__detail-num">${String(index).padStart(2, '0')}</span>
      <span class="pipeline__detail-body">
        <span class="pipeline__detail-title">${escapeHtml(mod.title)}</span>
        ${mod.description ? `<span class="pipeline__detail-desc">${escapeHtml(mod.description)}</span>` : ''}
      </span>
      <span class="pipeline__detail-meta">
        <span class="pipeline__detail-count">${n} question${n === 1 ? '' : 's'}</span>
        <span class="pipeline__detail-state">${on ? '● included' : '○ skipped'}</span>
      </span>`;
  }

  /** Re-applies selected styling and updates the count + Start button. */
  function refreshModuleChips() {
    els.moduleList.querySelectorAll('.pipeline-step:not(.pipeline-step--finish)').forEach((step) => {
      const on = state.selectedModuleIds.has(step.dataset.moduleId);
      step.classList.toggle('is-on', on);
      step.setAttribute('aria-pressed', String(on));
      const module = state.modules.find((item) => item.id === step.dataset.moduleId);
      step.querySelector('.pipeline-step__count').textContent = `${availableQuestionCount(module)} q`;
    });
    const finish = els.moduleList.querySelector('.pipeline-step--finish');
    if (finish) {
      const pass = Quiz.getPassRecord();
      finish.classList.toggle('is-on', Boolean(pass));
      finish.querySelector('.pipeline-step__count').textContent = pass ? `${pass.pct}%` : `≥ ${Quiz.PASS_PERCENT}%`;
    }
    paintTrack();
    showDetail(pipe.hoverId);

    els.difficultyList.querySelectorAll('.difficulty-choice').forEach((choice) => {
      const checkbox = choice.querySelector('input');
      checkbox.checked = state.selectedDifficulties.has(checkbox.value);
      const count = state.modules
        .filter((module) => state.selectedModuleIds.has(module.id))
        .reduce((sum, module) => sum + module.questions.filter((q) => q.difficulty === checkbox.value).length, 0);
      choice.querySelector('.difficulty-choice__count').textContent = count;
    });

    const count = getPool().length;
    els.syllabusTitle.textContent = `Syllabus Coverage (${count} question${count === 1 ? '' : 's'} selected)`;
    els.startQuizBtn.disabled = count === 0;
    const emptyLabel = state.selectedModuleIds.size === 0
      ? 'Select at least one topic'
      : state.selectedDifficulties.size === 0
        ? 'Select at least one difficulty'
        : 'No questions match your selection';
    els.startQuizBtnLabel.textContent = count === 0 ? emptyLabel : `Start Lab Assessment (${count})`;
  }

  function availableQuestionCount(module) {
    return module.questions.filter((question) => state.selectedDifficulties.has(question.difficulty)).length;
  }

  function setAllModules(on) {
    state.selectedModuleIds = new Set(on ? state.modules.map((m) => m.id) : []);
    refreshModuleChips();
  }

  function setAllDifficulties(on) {
    state.selectedDifficulties = new Set(on ? DIFFICULTIES : []);
    refreshModuleChips();
  }

  /** Shown instead of the picker when question data could not be loaded at all. */
  function showLoadError(error) {
    els.repoBadge.textContent = 'no data';
    els.loadError.classList.remove('hidden');
    els.loadError.innerHTML = `
      <strong>Couldn't load the questions.</strong>
      Check that the question scripts are included in <code>index.html</code> and contain valid data.
      <br>Details: ${escapeHtml(error.message)}`;
    els.startQuizBtn.disabled = true;
    els.startQuizBtnLabel.textContent = 'Questions unavailable';
    els.syllabusTitle.textContent = 'Syllabus Coverage';
  }

  /** Shows the quiz home screen from study, results, or a confirmed exit. */
  function showStartScreen() {
    els.resultsScreen.classList.add('hidden');
    els.studyScreen.classList.add('hidden');
    els.quizScreen.classList.add('hidden');
    els.startScreen.classList.remove('hidden');
    showScoreBadge(false);
    refreshModuleChips();
    layoutPipeline();
  }

  Object.assign(Quiz, { renderStartScreen, refreshModuleChips, setAllModules, setAllDifficulties, showLoadError, showStartScreen });
})(window.Quiz = window.Quiz || {});

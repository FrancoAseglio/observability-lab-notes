(function (Quiz) {
  // The single mutable object shared by all modules.
  const state = {
    modules: [],                 // loaded question modules (see data/loader.js)
    selectedModuleIds: new Set(),
    selectedDifficulties: new Set(Quiz.DIFFICULTIES),
    activeQuestions: [],         // the run currently in progress
    currentIndex: 0,
    instantFeedback: true,
    userAnswers: {},             // { [questionId]: { answer, isCorrect, submitted } }
    pendingMatches: {},          // matching question: { leftIndex: rightIndex } before submit
    selectedLeftIdx: null,
    selectedRightIdx: null,
    shuffledRightMaps: {},       // matching question: shuffled right-hand order per question id
    showAllInReview: false
  };

  function setModules(modules) {
    state.modules = modules;
    state.selectedModuleIds = new Set();   // the start screen begins with no topic picked
  }

  // ---- Pass record -----------------------------------------------------------
  // A run that covers the whole question bank and scores PASS_PERCENT or more
  // is remembered in localStorage; it lights the PASS stop on the start screen.
  const PASS_KEY = `${Quiz.CONFIG.repoName}:quiz-pass`;

  function totalQuestionCount() {
    return state.modules.reduce((sum, m) => sum + m.questions.length, 0);
  }

  function getPassRecord() {
    try { return JSON.parse(localStorage.getItem(PASS_KEY)) || null; } catch { return null; }
  }

  /** Records a finished run; returns true when it counts as a (new or repeated) pass. */
  function recordRun(correct, total) {
    const pct = Math.round((correct / total) * 100);
    if (total < totalQuestionCount() || pct < Quiz.PASS_PERCENT) return false;
    const previous = getPassRecord();
    const record = { pct: Math.max(pct, previous ? previous.pct : 0), date: new Date().toISOString().slice(0, 10) };
    try { localStorage.setItem(PASS_KEY, JSON.stringify(record)); } catch { /* private mode: nothing to keep */ }
    return true;
  }

  /** Questions matching the selected modules and difficulty levels. */
  function getPool() {
    return state.modules
      .filter((m) => state.selectedModuleIds.has(m.id))
      .flatMap((m) => m.questions.filter((q) => state.selectedDifficulties.has(q.difficulty)));
  }

  function getMissedQuestions() {
    return state.activeQuestions.filter((q) => !state.userAnswers[q.id]?.isCorrect);
  }

  /**
   * A copy of a multiple-choice question with its options in a new random
   * order. `correct` is remapped, so the right answer stays the right answer.
   */
  function withShuffledOptions(q) {
    if (q.type !== 'mcq') return q;
    const order = Quiz.shuffledIndices(q.options.length);  // order[newPos] = oldPos
    return { ...q, options: order.map((i) => q.options[i]), correct: order.indexOf(q.correct) };
  }

  /** Begin a fresh run: questions in a random order, options shuffled. */
  function resetRun(questions) {
    const order = Quiz.shuffledIndices(questions.length);
    state.activeQuestions = order.map((i) => withShuffledOptions(questions[i]));
    state.currentIndex = 0;
    state.userAnswers = {};
    state.pendingMatches = {};
    state.selectedLeftIdx = null;
    state.selectedRightIdx = null;
    state.shuffledRightMaps = {};
    state.showAllInReview = false;
  }

  Object.assign(Quiz, { state, setModules, getPool, getMissedQuestions, resetRun, totalQuestionCount, getPassRecord, recordRun });
})(window.Quiz = window.Quiz || {});

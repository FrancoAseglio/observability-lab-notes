(function (Quiz) {
  const { state, getPool, resetRun } = Quiz;
  const { els } = Quiz;
  const { TYPE_LABELS, ASSESSMENT_AREAS } = Quiz;
  const { tabTitleFor } = Quiz;
  const { renderAnswer } = Quiz;
  const { updateFooterAndFeedback } = Quiz;
  const { updateHeaderScore, showScoreBadge } = Quiz;
  const { showResults } = Quiz;
  /** Callbacks handed to the answer renderers so they never import this file. */
  const ctx = {
    select: handleSelectAnswer,
    submit: submitCurrentQuestion,
    refresh: (q) => updateFooterAndFeedback(q, state.userAnswers[q.id])
  };

  function startQuiz(questions = getPool()) {
    if (questions.length === 0) return;
    resetRun(questions);

    els.startScreen.classList.add('hidden');
    els.resultsScreen.classList.add('hidden');
    els.quizScreen.classList.remove('hidden');
    showScoreBadge(true);
    updateHeaderScore();
    renderCurrentQuestion();
  }

  function renderCurrentQuestion() {
    const q = state.activeQuestions[state.currentIndex];
    const total = state.activeQuestions.length;
    const saved = state.userAnswers[q.id];

    // restart the card's entrance animation
    els.questionCard.classList.remove('animate-in');
    void els.questionCard.offsetWidth;
    els.questionCard.classList.add('animate-in');

    els.questionCounter.textContent = `Question ${state.currentIndex + 1} of ${total}`;
    els.questionCategory.textContent = q.category;
    els.questionAssessmentBadge.textContent = ASSESSMENT_AREAS.find((area) => area.id === q.assessmentArea).label;
    els.questionTypeBadge.textContent = TYPE_LABELS[q.type];
    els.terminalTabTitle.textContent = tabTitleFor(q);
    els.progressBar.style.width = `${((state.currentIndex + 1) / total) * 100}%`;

    els.questionDifficulty.textContent = q.difficulty;
    els.questionDifficulty.className = `tag tag--${q.difficulty.toLowerCase()}`;

    els.questionPrompt.textContent = q.prompt;
    els.codeContextBlock.classList.toggle('hidden', !q.code);
    if (q.code) els.codeContextContent.textContent = q.code;

    els.hintBanner.classList.add('hidden');
    els.hintToggleBtn.classList.toggle('hidden', !q.hint);
    if (q.hint) els.hintText.textContent = q.hint;

    // matching questions keep their half-finished pairs in state; reset them for a new question
    if (!saved) {
      state.pendingMatches = {};
      state.selectedLeftIdx = null;
      state.selectedRightIdx = null;
    } else if (q.type === 'match') {
      state.pendingMatches = { ...saved.answer };
      state.selectedLeftIdx = null;
      state.selectedRightIdx = null;
    }

    els.answerContainer.replaceChildren(renderAnswer(q, saved, ctx));
    updateFooterAndFeedback(q, saved);
  }

  function handleSelectAnswer(q, value) {
    if (state.userAnswers[q.id]?.submitted) return;
    state.userAnswers[q.id] = { answer: value, isCorrect: value === q.correct, submitted: false };
    if (state.instantFeedback) submitCurrentQuestion();
    else renderCurrentQuestion();
  }

  function submitCurrentQuestion() {
    const q = state.activeQuestions[state.currentIndex];
    const saved = state.userAnswers[q.id];
    if (!saved) return;
    saved.submitted = true;
    updateHeaderScore();
    if (!state.instantFeedback) {
      goNext();
      return;
    }
    renderCurrentQuestion();
  }

  function goPrevious() {
    if (state.currentIndex > 0) {
      state.currentIndex -= 1;
      renderCurrentQuestion();
    }
  }

  function goNext() {
    if (state.currentIndex < state.activeQuestions.length - 1) {
      state.currentIndex += 1;
      renderCurrentQuestion();
    } else {
      showResults();
    }
  }

  Object.assign(Quiz, { startQuiz, renderCurrentQuestion, handleSelectAnswer, submitCurrentQuestion, goPrevious, goNext });
})(window.Quiz = window.Quiz || {});

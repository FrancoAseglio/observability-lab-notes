(function (Quiz) {
  const { state, getPool, getMissedQuestions } = Quiz;
  const { els } = Quiz;
  const { startQuiz, renderCurrentQuestion, submitCurrentQuestion, goPrevious, goNext } = Quiz;
  const { setAllModules, setAllDifficulties, showStartScreen } = Quiz;
  const { openStudyScreen } = Quiz;
  const { toggleReviewFilter } = Quiz;
  const { toggleInstantFeedback } = Quiz;
  const { initKeyboard } = Quiz;
  /** Connects every button to its handler. Called once at startup. */
  function bindEvents() {
    els.homeBtn.addEventListener('click', () => {
      if (!els.quizScreen.classList.contains('hidden') &&
          !window.confirm('Quit the current test? Your progress will be lost.')) return;
      showStartScreen();
    });
    els.startQuizBtn.addEventListener('click', () => startQuiz(getPool()));
    els.openStudyBtn.addEventListener('click', openStudyScreen);
    els.studyBackBtn.addEventListener('click', showStartScreen);
    els.studySearch.addEventListener('input', Quiz.renderStudyQuestions);
    els.studyModuleFilter.addEventListener('change', Quiz.renderStudyQuestions);
    els.studyAreaFilter.addEventListener('change', Quiz.renderStudyQuestions);
    els.selectAllBtn.addEventListener('click', () => setAllModules(true));
    els.selectNoneBtn.addEventListener('click', () => setAllModules(false));
    els.selectAllDifficultiesBtn.addEventListener('click', () => setAllDifficulties(true));
    els.selectNoneDifficultiesBtn.addEventListener('click', () => setAllDifficulties(false));

    els.instantFeedbackBtn.addEventListener('click', () => {
      toggleInstantFeedback();
      // refresh the open question so colours/buttons match the new mode
      if (!els.quizScreen.classList.contains('hidden')) renderCurrentQuestion();
    });

    els.hintToggleBtn.addEventListener('click', () => els.hintBanner.classList.toggle('hidden'));
    els.prevBtn.addEventListener('click', goPrevious);
    els.checkAnswerBtn.addEventListener('click', submitCurrentQuestion);
    els.nextBtn.addEventListener('click', goNext);

    els.retakeAllBtn.addEventListener('click', () => startQuiz(getPool()));
    els.retryMissedBtn.addEventListener('click', () => startQuiz(getMissedQuestions()));
    els.menuBtn.addEventListener('click', showStartScreen);
    els.toggleReviewFilterBtn.addEventListener('click', toggleReviewFilter);

    initKeyboard();
  }

  Object.assign(Quiz, { bindEvents });
})(window.Quiz = window.Quiz || {});

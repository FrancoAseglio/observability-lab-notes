(function (Quiz) {
  const { state } = Quiz;
  const { els } = Quiz;
  const { handleSelectAnswer, submitCurrentQuestion } = Quiz;
  /** 1-4 pick an option (true/false and multiple choice); Enter checks, then advances. */
  function initKeyboard() {
    document.addEventListener('keydown', (e) => {
      if (els.quizScreen.classList.contains('hidden')) return;
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

      const q = state.activeQuestions[state.currentIndex];
      const saved = state.userAnswers[q.id];

      if (!saved?.submitted) {
        if (q.type === 'tf') {
          if (e.key === '1') handleSelectAnswer(q, true);
          if (e.key === '2') handleSelectAnswer(q, false);
        } else if (q.type === 'mcq') {
          const n = parseInt(e.key, 10);
          if (n >= 1 && n <= q.options.length) handleSelectAnswer(q, n - 1);
        }
      }

      if (e.key === 'Enter' && saved) {
        e.preventDefault();
        if (saved.submitted) els.nextBtn.click();
        else submitCurrentQuestion();
      }
    });
  }

  Object.assign(Quiz, { initKeyboard });
})(window.Quiz = window.Quiz || {});

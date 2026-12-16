(function (Quiz) {
  const { state } = Quiz;
  const { els } = Quiz;
  function updateHeaderScore() {
    const answered = Object.values(state.userAnswers).filter((a) => a.submitted);
    const correct = answered.filter((a) => a.isCorrect).length;
    els.liveScoreText.textContent = `${correct}/${answered.length}`;
  }

  function showScoreBadge(visible) {
    els.headerScoreBadge.classList.toggle('hidden', !visible);
  }

  /** Flips Instant Check; returns the new value so callers can re-render if needed. */
  function toggleInstantFeedback() {
    state.instantFeedback = !state.instantFeedback;
    els.feedbackDot.classList.toggle('is-off', !state.instantFeedback);
    els.feedbackLabel.textContent = state.instantFeedback ? 'ON' : 'OFF';
    return state.instantFeedback;
  }

  Object.assign(Quiz, { updateHeaderScore, showScoreBadge, toggleInstantFeedback });
})(window.Quiz = window.Quiz || {});

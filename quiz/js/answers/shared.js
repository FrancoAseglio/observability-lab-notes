(function (Quiz) {
  const { state } = Quiz;
  /**
   * CSS modifier for a choice card. Right/wrong colours only appear once the answer is
   * submitted AND Instant Check is on; before that, only the selection is highlighted.
   */
  function choiceState({ isCorrect, isSelected, submitted }) {
    if (submitted && state.instantFeedback) {
      if (isCorrect) return ' choice--correct';
      if (isSelected) return ' choice--wrong';
      return ' choice--dim';
    }
    return isSelected ? ' choice--selected' : '';
  }

  Object.assign(Quiz, { choiceState });
})(window.Quiz = window.Quiz || {});

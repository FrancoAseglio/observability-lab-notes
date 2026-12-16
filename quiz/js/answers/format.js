(function (Quiz) {
  // Text versions of answers, used by the feedback box and the results review.
  function formatCorrectAnswer(q) {
    if (q.type === 'tf') return q.correct ? 'TRUE' : 'FALSE';
    if (q.type === 'mcq') return q.options[q.correct];
    if (q.type === 'command') return q.canonicalAnswer;
    if (q.type === 'artifact') return q.canonicalAnswer;
    if (q.type === 'match') return q.pairs.map((p) => `${p.left} → ${p.right}`).join(' | ');
    return '';
  }

  function formatUserAnswer(q, saved) {
    if (!saved) return 'No answer';
    if (q.type === 'tf') return saved.answer ? 'TRUE' : 'FALSE';
    if (q.type === 'mcq') return q.options[saved.answer];
    if (q.type === 'command') return saved.answer;
    if (q.type === 'artifact') return saved.answer;
    if (q.type === 'match') {
      return q.pairs
        .map((p, i) => `${p.left} → ${saved.answer[i] !== undefined ? q.pairs[saved.answer[i]].right : '?'}`)
        .join(' | ');
    }
    return '';
  }

  Object.assign(Quiz, { formatCorrectAnswer, formatUserAnswer });
})(window.Quiz = window.Quiz || {});

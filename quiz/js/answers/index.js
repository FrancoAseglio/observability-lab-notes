(function (Quiz) {
  // Maps a question type to its renderer. To add a new type: add a file here, a case below,
  // a rule in data/validate.js, and handle it in format.js.
  const { renderTrueFalse } = Quiz;
  const { renderMultipleChoice } = Quiz;
  const { renderMatch } = Quiz;
  const { renderCommand } = Quiz;
  const { renderArtifact } = Quiz;
  const RENDERERS = {
    tf: renderTrueFalse,
    mcq: renderMultipleChoice,
    match: renderMatch,
    command: renderCommand,
    artifact: renderArtifact
  };

  /** Returns a DOM node for the question's answer area. `ctx` = { select, submit, refresh }. */
  function renderAnswer(q, saved, ctx) {
    return RENDERERS[q.type](q, saved, ctx);
  }

  Object.assign(Quiz, { renderAnswer });
})(window.Quiz = window.Quiz || {});

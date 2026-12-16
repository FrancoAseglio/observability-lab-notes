(function (Quiz) {
  const { validateQuestion } = Quiz;
  /**
   * Turns one question module into a ready-to-use module.
   * Assigns stable question ids, fills defaults, and drops invalid questions.
   * Returns { module, problems }; module is null if the file itself is unusable.
   */
  function buildModule(raw, fileName) {
    const problems = [];
    const ok = raw && typeof raw.id === 'string' && typeof raw.title === 'string' && Array.isArray(raw.questions);
    if (!ok) return { module: null, problems: [`[${fileName}] needs "id", "title" and a "questions" array`] };

    const questions = [];
    raw.questions.forEach((item, i) => {
      const q = { ...item, id: `${raw.id}:${i + 1}`, moduleId: raw.id };
      q.category = q.category || raw.short || raw.title;
      const issues = validateQuestion(q);
      if (issues.length) problems.push(`[${raw.id} #${i + 1}] ${issues.join('; ')}`);
      else questions.push(q);
    });

    return {
      module: {
        id: raw.id,
        title: raw.title,
        short: raw.short || raw.title,
        description: raw.description || '',
        questions
      },
      problems
    };
  }

  Object.assign(Quiz, { buildModule });
})(window.Quiz = window.Quiz || {});

(function (Quiz) {
  const { buildModule } = Quiz;

  /** Builds all bundled question modules. Returns { modules, problems }. */
  function loadQuizData() {
    if (!Array.isArray(Quiz.questionData)) {
      throw new Error('Question data is missing.');
    }

    const modules = [];
    const problems = [];
    Quiz.questionData.forEach((raw, i) => {
      const fileName = raw?.id || `module ${i + 1}`;
      const built = buildModule(raw, fileName);
      problems.push(...built.problems);
      if (built.module && built.module.questions.length) modules.push(built.module);
    });

    const seen = new Set();
    const unique = modules.filter((module) => {
      if (seen.has(module.id)) {
        problems.push(`[${module.id}] duplicate module id, second one ignored`);
        return false;
      }
      seen.add(module.id);
      return true;
    });
    return { modules: unique, problems };
  }

  Object.assign(Quiz, { loadQuizData });
})(window.Quiz = window.Quiz || {});

(function (Quiz) {
  // Entry point: load bundled questions, draw the start screen, wire up the buttons.
  const { setModules } = Quiz;
  const { loadQuizData } = Quiz;
  const { renderStartScreen, showLoadError } = Quiz;
  const { bindEvents } = Quiz;
  async function main() {
    bindEvents();
    try {
      const { modules, problems } = await loadQuizData();
      setModules(modules);
      renderStartScreen(problems);
    } catch (error) {
      showLoadError(error);
    }
  }

  main();
})(window.Quiz = window.Quiz || {});

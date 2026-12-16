(function (Quiz) {
  // Quiz-wide constants. Edit the repo fields if the repo moves or is forked.
  Quiz.questionData = [];
  const CONFIG = {
    repoOwner: 'FrancoAseglio',
    repoName: 'observability-lab-notes',
    branch: 'main',
    get repoUrl() { return `https://github.com/${this.repoOwner}/${this.repoName}`; },
    /** Turns a repo-relative path (a question's "source") into a GitHub link. */
    sourceUrl(path) { return `${this.repoUrl}/blob/${this.branch}/${path}`; }
  };

  const QUESTION_TYPES = ['tf', 'mcq', 'match', 'command', 'artifact'];
  const DIFFICULTIES = ['Easy', 'Intermediate', 'Advanced'];
  const MAX_PAIRS = 6;
  /** Score needed on a full run (every question in the bank) to light the PASS stop. */
  const PASS_PERCENT = 90;

  const TYPE_LABELS = {
    tf: 'True / False',
    mcq: 'Multiple Choice',
    match: 'Match Concepts',
    command: 'CLI Command',
    artifact: 'Full Artifact'
  };

  const ASSESSMENT_AREAS = [
    {
      id: 'fundamentals',
      label: 'Fundamentals',
      description: 'Transferable monitoring and observability concepts.'
    },
    {
      id: 'artifact-application',
      label: 'Artifact application',
      description: 'Interpreting or writing PromQL, rules, and configuration files.'
    },
    {
      id: 'repo-recall',
      label: 'Repo recall',
      description: 'Remembering this repository’s names, settings, and procedures.'
    }
  ];

  Object.assign(Quiz, { CONFIG, QUESTION_TYPES, DIFFICULTIES, MAX_PAIRS, PASS_PERCENT, TYPE_LABELS, ASSESSMENT_AREAS });
})(window.Quiz = window.Quiz || {});

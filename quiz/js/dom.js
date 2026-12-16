(function (Quiz) {
  // One place for every element the scripts touch. Scripts run after the HTML is parsed.
  const $ = (id) => document.getElementById(id);

  const els = {
    // header
    homeBtn: $('homeBtn'),
    repoBadge: $('repoBadge'),
    instantFeedbackBtn: $('instantFeedbackBtn'),
    feedbackDot: $('feedbackDot'),
    feedbackLabel: $('feedbackLabel'),
    headerScoreBadge: $('headerScoreBadge'),
    liveScoreText: $('liveScoreText'),

    // screens
    startScreen: $('startScreen'),
    studyScreen: $('studyScreen'),
    quizScreen: $('quizScreen'),
    resultsScreen: $('resultsScreen'),

    // start screen
    syllabusTitle: $('syllabusTitle'),
    moduleList: $('moduleList'),
    selectAllBtn: $('selectAllBtn'),
    selectNoneBtn: $('selectNoneBtn'),
    difficultyList: $('difficultyList'),
    selectAllDifficultiesBtn: $('selectAllDifficultiesBtn'),
    selectNoneDifficultiesBtn: $('selectNoneDifficultiesBtn'),
    problemsBanner: $('problemsBanner'),
    problemsList: $('problemsList'),
    loadError: $('loadError'),
    startQuizBtn: $('startQuizBtn'),
    startQuizBtnLabel: $('startQuizBtnLabel'),
    openStudyBtn: $('openStudyBtn'),

    // study screen
    studyBackBtn: $('studyBackBtn'),
    studySearch: $('studySearch'),
    studyModuleFilter: $('studyModuleFilter'),
    studyAreaFilter: $('studyAreaFilter'),
    studyResultCount: $('studyResultCount'),
    studyEmptyState: $('studyEmptyState'),
    studyList: $('studyList'),

    // question screen
    questionCounter: $('questionCounter'),
    questionDifficulty: $('questionDifficulty'),
    questionCategory: $('questionCategory'),
    questionAssessmentBadge: $('questionAssessmentBadge'),
    questionTypeBadge: $('questionTypeBadge'),
    progressBar: $('progressBar'),
    questionCard: $('questionCard'),
    terminalTabTitle: $('terminalTabTitle'),
    hintToggleBtn: $('hintToggleBtn'),
    questionPrompt: $('questionPrompt'),
    codeContextBlock: $('codeContextBlock'),
    codeContextContent: $('codeContextContent'),
    hintBanner: $('hintBanner'),
    hintText: $('hintText'),
    answerContainer: $('answerContainer'),
    feedbackBox: $('feedbackBox'),
    feedbackIcon: $('feedbackIcon'),
    feedbackTitle: $('feedbackTitle'),
    feedbackExplanation: $('feedbackExplanation'),
    correctAnswerReveal: $('correctAnswerReveal'),
    prevBtn: $('prevBtn'),
    checkAnswerBtn: $('checkAnswerBtn'),
    nextBtn: $('nextBtn'),
    nextBtnText: $('nextBtnText'),

    // results screen
    rankBadge: $('rankBadge'),
    resultSummaryText: $('resultSummaryText'),
    finalPercent: $('finalPercent'),
    finalFraction: $('finalFraction'),
    assessmentBreakdownGrid: $('assessmentBreakdownGrid'),
    artifactAuthoringSection: $('artifactAuthoringSection'),
    artifactAuthoringGrid: $('artifactAuthoringGrid'),
    categoryBreakdownGrid: $('categoryBreakdownGrid'),
    retakeAllBtn: $('retakeAllBtn'),
    menuBtn: $('menuBtn'),
    retryMissedBtn: $('retryMissedBtn'),
    missedCountBadge: $('missedCountBadge'),
    reviewSectionTitle: $('reviewSectionTitle'),
    toggleReviewFilterBtn: $('toggleReviewFilterBtn'),
    reviewList: $('reviewList')
  };

  Object.assign(Quiz, { els });
})(window.Quiz = window.Quiz || {});

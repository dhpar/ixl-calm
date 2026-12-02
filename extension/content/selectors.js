/*
 * IXL Calm — selector map
 * ------------------------------------------------------------------
 * This is the ONE file to edit when IXL renames things.
 *
 * Each rule:
 *   id       unique name (used in the debug overlay / console table)
 *   label    human description shown in the debug overlay
 *   action   hide | quiet | score | question
 *   css      priority-ordered CSS selectors (first wins, all matches are used)
 *   text     optional fallback: regex tested against short element text
 *   maxText  optional: ignore elements whose text is longer than this
 *   minText  optional: ignore elements whose text is shorter than this
 *
 * Debug: open IXL with ?calmDebug=1, or tick "Debug overlay" in the popup.
 *        Green outline = rule matched. The panel lists every rule with a hit count;
 *        red lines are rules that matched nothing and need updating.
 *
 * Alt+Click any element while debugging to print a suggested selector to the console.
 */
window.IXLCalmSelectors = {
  goalScore: 60,

  rules: [
    {
      id: 'timer',
      label: 'Time elapsed / timer',
      action: 'hide',
      css: [
        '[class*="time-elapsed"]',
        '[class*="timeElapsed"]',
        '[class*="timer"]',
        '[data-testid*="timer"]'
      ],
      text: /time\s*elapsed/i,
      maxText: 40
    },
    {
      id: 'score',
      label: 'SmartScore readout',
      action: 'score',
      css: [
        '[class*="smart-score"]',
        '[class*="smartScore"]',
        '[data-testid*="smartscore"]',
        '[data-testid*="smart-score"]',
        '[class*="score"]'
      ],
      text: /smart\s*score/i,
      maxText: 60
    },
    {
      id: 'questionsAnswered',
      label: 'Questions answered counter',
      action: 'hide',
      css: [
        '[class*="questions-answered"]',
        '[class*="questionsAnswered"]'
      ],
      text: /questions?\s*answered/i,
      maxText: 40
    },
    {
      id: 'question',
      label: 'Current question text',
      action: 'question',
      css: [
        '.audioContentWrapper',
        '[class*="question-text"]',
        '[class*="questionText"]',
        '[class*="problem-text"]',
        '[class*="problemText"]',
        '[data-testid*="question"]',
        '[class*="question-body"]',
        '[class*="prompt"]'
      ],
      maxText: 4000
    },
    {
      id: 'wrongFeedback',
      label: 'Wrong-answer feedback',
      action: 'quiet',
      // Scoped inside IXL's practice container. The id + descendant filters raise
      // specificity above IXL's own rules without dimming the question itself
      // (`.practice` contains the whole practice widget, not just feedback).
      css: [
        '#practice-page-container .practice-page .focused-practice-area .practice [class*="incorrect"]',
        '#practice-page-container .practice-page .focused-practice-area .practice [class*="wrong"]',
        '#practice-page-container .practice-page .focused-practice-area .practice [class*="feedback"]',
        '#practice-page-container .practice-page .focused-practice-area .practice [class*="explanation"]',
        '[class*="incorrect-response"]',
        '[class*="incorrectResponse"]',
        '[class*="answer-explanation"]'
      ],
      text: /sorry,?\s*incorrect|not quite|let'?s review|that'?s not (?:quite )?right/i,
      maxText: 1200
    }
  ]
};

(function (Quiz) {
  const { state } = Quiz;
  const { el, escapeHtml, shuffledIndices } = Quiz;
  const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

  function rightOrder(q) {
    if (!state.shuffledRightMaps[q.id]) state.shuffledRightMaps[q.id] = shuffledIndices(q.pairs.length);
    return state.shuffledRightMaps[q.id];
  }

  /** Keep the saved draft answer in sync with the pairs the user has linked so far. */
  function syncDraft(q, ctx) {
    const pending = state.pendingMatches;
    if (Object.keys(pending).length === q.pairs.length) {
      state.userAnswers[q.id] = {
        answer: { ...pending },
        isCorrect: q.pairs.every((_, i) => pending[i] === i),
        submitted: false
      };
    } else {
      delete state.userAnswers[q.id];
    }
    ctx.refresh(q);
  }

  function commitPair(q, leftIdx, rightIdx, ctx) {
    for (const [k, v] of Object.entries(state.pendingMatches)) {
      if (v === rightIdx) delete state.pendingMatches[k];
    }
    state.pendingMatches[leftIdx] = rightIdx;
    state.selectedLeftIdx = null;
    state.selectedRightIdx = null;
    syncDraft(q, ctx);
  }

  /** Visual state of one item: wrong/right after submit, active (clicked), paired, or plain. */
  function itemState({ submitted, isRight, isActive, pairIdx, plainBadge }) {
    if (submitted && state.instantFeedback) {
      return {
        cls: isRight ? ' choice--correct' : ' choice--wrong',
        badge: `<span class="match-item__badge ${isRight ? 'match-item__badge--ok' : 'match-item__badge--bad'}">${isRight ? '✓' : '✕'}</span>`
      };
    }
    if (isActive) {
      return { cls: ' match-item--active', badge: `<span class="match-item__badge match-item__badge--active">${plainBadge.active}</span>` };
    }
    if (pairIdx !== null) {
      return {
        cls: ` match-item--paired pair-${pairIdx % LETTERS.length}`,
        badge: `<span class="match-item__badge match-item__badge--paired">${LETTERS[pairIdx % LETTERS.length]}</span>`
      };
    }
    return { cls: '', badge: `<span class="match-item__badge">${plainBadge.idle}</span>` };
  }

  function renderMatch(q, saved, ctx) {
    const root = el('div');

    const paint = () => {
      const submitted = Boolean(state.userAnswers[q.id]?.submitted);
      const hasPairs = Object.keys(state.pendingMatches).length > 0;

      const help = el('div', 'match__help', `
        <span>Click a term on the left, then its matching definition on the right.</span>
        ${!submitted && hasPairs ? '<button type="button" class="link-btn" data-reset>Reset Pairs</button>' : ''}`);
      help.querySelector('[data-reset]')?.addEventListener('click', () => {
        state.pendingMatches = {};
        state.selectedLeftIdx = null;
        state.selectedRightIdx = null;
        delete state.userAnswers[q.id];
        paint();
        ctx.refresh(q);
      });

      const leftCol = el('div', 'match__col');
      q.pairs.forEach((pair, leftIdx) => {
        const rightIdx = state.pendingMatches[leftIdx];
        const isPaired = rightIdx !== undefined;
        const s = itemState({
          submitted, isRight: rightIdx === leftIdx, isActive: state.selectedLeftIdx === leftIdx,
          pairIdx: isPaired ? leftIdx : null, plainBadge: { active: '→', idle: leftIdx + 1 }
        });
        const btn = el('button', `choice match-item match-item--left${s.cls}`,
          `<code class="match-item__term">${escapeHtml(pair.left)}</code>${s.badge}`);
        btn.type = 'button';
        btn.disabled = submitted;
        btn.addEventListener('click', () => {
          if (state.selectedLeftIdx === leftIdx) {
            state.selectedLeftIdx = null;
          } else if (isPaired && state.selectedRightIdx === null) {
            delete state.pendingMatches[leftIdx];
            state.selectedLeftIdx = leftIdx;
            syncDraft(q, ctx);
          } else {
            state.selectedLeftIdx = leftIdx;
            if (state.selectedRightIdx !== null) {
              commitPair(q, leftIdx, state.selectedRightIdx, ctx);
            }
          }
          paint();
        });
        leftCol.appendChild(btn);
      });

      const rightCol = el('div', 'match__col');
      rightOrder(q).forEach((rightIdx) => {
        const entry = Object.entries(state.pendingMatches).find(([, r]) => r === rightIdx);
        const pairedLeft = entry ? Number(entry[0]) : null;
        const s = itemState({
          submitted, isRight: pairedLeft === rightIdx, isActive: state.selectedRightIdx === rightIdx,
          pairIdx: pairedLeft, plainBadge: { active: '←', idle: '•' }
        });
        const btn = el('button', `choice match-item${s.cls}`,
          `${s.badge}<span class="match-item__text">${escapeHtml(q.pairs[rightIdx].right)}</span>`);
        btn.type = 'button';
        btn.disabled = submitted;
        btn.addEventListener('click', () => {
          if (state.selectedRightIdx === rightIdx) {
            state.selectedRightIdx = null;
          } else if (pairedLeft !== null && state.selectedLeftIdx === null) {
            delete state.pendingMatches[pairedLeft];
            state.selectedRightIdx = rightIdx;
            syncDraft(q, ctx);
          } else {
            state.selectedRightIdx = rightIdx;
            if (state.selectedLeftIdx !== null) {
              commitPair(q, state.selectedLeftIdx, rightIdx, ctx);
            }
          }
          paint();
        });
        rightCol.appendChild(btn);
      });

      const grid = el('div', 'match__grid');
      grid.append(leftCol, rightCol);
      root.replaceChildren(help, grid);
    };

    paint();
    return root;
  }

  Object.assign(Quiz, { renderMatch });
})(window.Quiz = window.Quiz || {});

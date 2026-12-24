(function () {
  // Remove any older shortcut bar if present
  const oldHints = Array.from(document.querySelectorAll('.app > div')).filter(el => el.textContent.startsWith('Shortcuts:'));
  oldHints.forEach(el => el.remove());

  const hint = document.createElement('div');
  hint.style.cssText = 'text-align:center;font-size:11px;color:#98a3b8;padding:4px 0;line-height:1.5;';
  hint.innerHTML = '<b>Shortcuts:</b> [Space] Play/Stop • [1–4] Switch Tabs • [F1–F8] Queue Pattern A–H • [S] Store Pattern • [Q/W/E/R] Fire Vocal Pads • [M] Mutate 303 • [D] Dub Echo • [←/→] Shift 303';
  const app = document.querySelector('.app');
  if (app) app.appendChild(hint);

  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    // F1 - F8: Pattern Slots A - H
    if (e.key.startsWith('F') && e.key.length === 2) {
      const fNum = Number(e.key.slice(1));
      if (fNum >= 1 && fNum <= 8) {
        e.preventDefault();
        if (typeof window.selectPatternSlot === 'function') {
          window.selectPatternSlot(fNum - 1);
        }
        return;
      }
    }

    const k = e.key.toLowerCase();

    if (e.code === 'Space') {
      e.preventDefault();
      const playBtn = document.getElementById('playBtn');
      if (playBtn) playBtn.click();
    } else if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
      const tabMap = { '1': 'drums', '2': 'acid', '3': 'poly', '4': 'samples' };
      const btn = document.querySelector(`.tabs button[data-tab="${tabMap[e.key]}"]`);
      if (btn) btn.click();
    } else if (k === 's') {
      e.preventDefault();
      const storeBtn = document.getElementById('patStoreBtn');
      if (storeBtn) storeBtn.click();
    } else if (k === 'm') {
      const mutBtn = document.getElementById('mutate303Btn');
      if (mutBtn) mutBtn.click();
    } else if (k === 'd') {
      const echoChk = document.getElementById('dubDelayOn');
      if (echoChk) {
        echoChk.checked = !echoChk.checked;
        echoChk.dispatchEvent(new Event('change'));
      }
    } else if (e.key === 'ArrowLeft') {
      const leftBtn = document.getElementById('shiftLeft303');
      if (leftBtn) leftBtn.click();
    } else if (e.key === 'ArrowRight') {
      const rightBtn = document.getElementById('shiftRight303');
      if (rightBtn) rightBtn.click();
    }
  });
})();

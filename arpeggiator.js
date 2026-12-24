(function () {
  const acidTab = document.getElementById('tab-acid');
  if (!acidTab) return;

  const bar = document.createElement('div');
  bar.className = 'row';
  bar.style.cssText = 'background:#1f2532;border:1px solid #2c3446;border-radius:8px;padding:6px 10px;justify-content:space-between;';
  bar.innerHTML = `
    <div class="row" style="gap:6px;">
      <span style="font-size:12px;color:#98a3b8;font-weight:600;">303 Pattern Tools:</span>
      <button id="shiftLeft303" title="Rotate 303 notes, accents & slides 1 step left">◀ Shift</button>
      <button id="shiftRight303" title="Rotate 303 notes, accents & slides 1 step right">Shift ▶</button>
      <button id="octDown303" title="Transpose active 303 notes down 1 octave">-1 Oct</button>
      <button id="octUp303" title="Transpose active 303 notes up 1 octave">+1 Oct</button>
    </div>
    <div class="row" style="gap:6px;">
      <label class="control">Scale Lock
        <select id="acidScaleSelect" style="padding:4px 8px;font-size:12px;">
          <option value="minpent">C Minor Pentatonic</option>
          <option value="phrygian">C Phrygian Dominant</option>
          <option value="dorian">C Dorian</option>
          <option value="chromatic">Chromatic (All)</option>
        </select>
      </label>
      <button id="quantizeScale303" title="Snap all active 303 notes to the chosen scale">Snap Scale</button>
    </div>
  `;

  const bassGrid = document.getElementById('bassGrid');
  acidTab.insertBefore(bar, bassGrid);

  const SCALES = {
    minpent: [0, 3, 5, 7, 10],
    phrygian: [0, 1, 4, 5, 7, 8, 10],
    dorian: [0, 2, 3, 5, 7, 9, 10],
    chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
  };

  function rotateArr(arr, dir) {
    if (dir < 0) {
      const first = arr.shift();
      arr.push(first);
    } else {
      const last = arr.pop();
      arr.unshift(last);
    }
  }

  document.getElementById('shiftLeft303').onclick = () => {
    rotateArr(bassSteps, -1);
    rotateArr(bassAcc, -1);
    rotateArr(bassSld, -1);
    renderBass();
    renderMeters();
  };

  document.getElementById('shiftRight303').onclick = () => {
    rotateArr(bassSteps, 1);
    rotateArr(bassAcc, 1);
    rotateArr(bassSld, 1);
    renderBass();
    renderMeters();
  };

  document.getElementById('octDown303').onclick = () => {
    for (let i = 0; i < bassSteps.length; i++) {
      if (bassSteps[i] && bassSteps[i] - 12 >= 24) bassSteps[i] -= 12;
    }
    renderBass();
  };

  document.getElementById('octUp303').onclick = () => {
    for (let i = 0; i < bassSteps.length; i++) {
      if (bassSteps[i] && bassSteps[i] + 12 <= 72) bassSteps[i] += 12;
    }
    renderBass();
  };

  document.getElementById('quantizeScale303').onclick = () => {
    const key = document.getElementById('acidScaleSelect').value;
    const allowed = SCALES[key] || SCALES.minpent;
    for (let i = 0; i < bassSteps.length; i++) {
      const n = bassSteps[i];
      if (!n) continue;
      const oct = Math.floor(n / 12);
      const pc = n % 12;
      let best = allowed[0], minDist = 99;
      for (const a of allowed) {
        const d = Math.abs(a - pc);
        if (d < minDist) { minDist = d; best = a; }
      }
      bassSteps[i] = oct * 12 + best;
    }
    renderBass();
  };
})();

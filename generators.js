(function () {
  const acidRow = document.querySelector('#tab-acid .row');
  if (acidRow) {
    const mutBtn = document.createElement('button');
    mutBtn.id = 'mutate303Btn';
    mutBtn.textContent = 'Mutate 303';
    mutBtn.title = 'Generate rhythmic acid octave jumps, accents, and slides';
    mutBtn.style.borderColor = '#22d3ee';
    acidRow.appendChild(mutBtn);

    const SCALE = [36, 39, 41, 43, 46, 48, 51, 53, 55, 60];
    mutBtn.onclick = () => {
      for (let s = 0; s < 16; s++) {
        if (s === 0) {
          bassSteps[s] = 36;
          bassAcc[s] = 1;
          bassSld[s] = 0;
          continue;
        }
        const keep = Math.random() < (s % 4 === 0 ? 0.85 : 0.62);
        if (!keep) {
          bassSteps[s] = 0;
          bassAcc[s] = 0;
          bassSld[s] = 0;
        } else {
          const base = bassSteps[s] && Math.random() < 0.45 ? bassSteps[s] : SCALE[Math.floor(Math.random() * SCALE.length)];
          bassSteps[s] = Math.random() < 0.35 && base <= 48 ? base + 12 : base;
          bassAcc[s] = Math.random() < 0.35 ? 1 : 0;
          bassSld[s] = Math.random() < 0.30 ? 1 : 0;
        }
      }
      renderBass();
      renderMeters();
    };
  }

  function euclid(steps, pulses) {
    const pattern = Array(steps).fill(0);
    if (pulses <= 0) return pattern;
    if (pulses >= steps) return Array(steps).fill(1);
    let bucket = 0;
    for (let i = 0; i < steps; i++) {
      bucket += pulses;
      if (bucket >= steps) {
        bucket -= steps;
        pattern[i] = 1;
      }
    }
    return pattern;
  }

  window.applyEuclidPoly = (idx) => {
    const pl = POLY_LANES[idx];
    if (!pl) return;
    const minPulses = Math.max(2, Math.floor(pl.len * 0.35));
    const maxPulses = Math.max(minPulses, Math.ceil(pl.len * 0.72));
    const k = Math.floor(Math.random() * (maxPulses - minPulses + 1)) + minPulses;
    const rot = Math.floor(Math.random() * pl.len);
    const raw = euclid(pl.len, k);
    pl.steps = raw.map((_, i) => raw[(i + rot) % pl.len]);
    renderPolyLanes();
    renderMeters();
  };

  const origRenderPoly = window.renderPolyLanes;
  if (typeof origRenderPoly === 'function') {
    window.renderPolyLanes = function () {
      origRenderPoly();
      POLY_LANES.forEach((_, idx) => {
        const grid = document.getElementById('polyGrid-' + idx);
        if (!grid) return;
        const msBox = grid.parentElement.querySelector('.ms');
        if (msBox && !msBox.querySelector('.euc-btn')) {
          const btn = document.createElement('button');
          btn.className = 'euc-btn';
          btn.textContent = 'Euclid';
          btn.title = 'Distribute evenly spaced Euclidean hits across odd steps';
          btn.style.marginRight = '4px';
          btn.onclick = () => window.applyEuclidPoly(idx);
          msBox.prepend(btn);
        }
      });
    };
    window.renderPolyLanes();
  }
})();

(function () {
  const transport = document.querySelector('.transport');
  if (!transport) return;

  const canvas = document.createElement('canvas');
  canvas.id = 'scopeCanvas';
  canvas.width = 132;
  canvas.height = 30;
  canvas.title = 'Live Master Waveform Oscilloscope';
  canvas.style.cssText = 'background:#10141c;border:1px solid #2c3446;border-radius:8px;display:block;';
  transport.appendChild(canvas);

  const c2d = canvas.getContext('2d');
  let dataArray = null;

  function drawScope() {
    requestAnimationFrame(drawScope);
    const w = canvas.width;
    const h = canvas.height;
    c2d.fillStyle = '#10141c';
    c2d.fillRect(0, 0, w, h);

    if (typeof analyser === 'undefined' || !analyser) {
      c2d.strokeStyle = '#2c3446';
      c2d.lineWidth = 1.5;
      c2d.beginPath();
      c2d.moveTo(0, h / 2);
      c2d.lineTo(w, h / 2);
      c2d.stroke();
      return;
    }

    if (!dataArray || dataArray.length !== analyser.frequencyBinCount) {
      dataArray = new Uint8Array(analyser.frequencyBinCount);
    }
    analyser.getByteTimeDomainData(dataArray);

    c2d.strokeStyle = '#22d3ee';
    c2d.lineWidth = 1.75;
    c2d.beginPath();

    const slice = w / dataArray.length;
    let x = 0;
    for (let i = 0; i < dataArray.length; i++) {
      const v = dataArray[i] / 128.0;
      const y = (v * h) / 2;
      if (i === 0) c2d.moveTo(x, y);
      else c2d.lineTo(x, y);
      x += slice;
    }
    c2d.lineTo(w, h / 2);
    c2d.stroke();
  }

  drawScope();
})();

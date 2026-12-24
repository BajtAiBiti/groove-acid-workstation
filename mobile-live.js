/* Mobile Live: presentation-only proxies for the existing workstation.
 * Load as a classic script before existing keyboard handlers; mount after DOM ready.
 * No audio context, timer/sequencer, pattern storage or MIDI implementation here.
 */
(function () {
  'use strict';
  let dialog = null, launch = null;
  let refreshTimer = null, pendingUntil = 0, pendingLabel = '';
  const get = id => document.getElementById(id);
  const own = (tag, text, attrs = {}) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    Object.entries(attrs).forEach(([name, value]) => node.setAttribute(name, value));
    return node;
  };
  const button = (text, fn, attrs = {}) => {
    const btn = own('button', text, { type: 'button', ...attrs });
    btn.addEventListener('click', event => {
      if (event.isTrusted && !btn.disabled) fn();
    });
    return btn;
  };
  const write = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const fill = (node, fragment) => node.replaceChildren(...fragment);
  const sourceScene = i => get('patGrid')?.querySelectorAll('button')[i];
  const sceneState = source => {
    if (!source) return { state: 'missing', label: 'UNAVAILABLE', enabled: false };
    const status = source.lastElementChild?.textContent?.trim() || '';
    const bg = (source.style.backgroundColor || source.style.background || '').replace(/\s/g, '').toLowerCase();
    const active = bg === '#ff6a2b' || bg === 'rgb(255,106,43)';
    const queued = status === 'NEXT...';
    const filled = status === 'READY';
    if (queued) return { state: 'queued', label: 'QUEUED', enabled: false };
    if (active) return { state: 'active', label: filled ? 'ACTIVE' : 'ACTIVE · EMPTY', enabled: filled };
    if (filled) return { state: 'ready', label: 'READY', enabled: true };
    return { state: 'empty', label: 'EMPTY', enabled: false };
  };

  // Register before keymap/stage/shortcut handlers. Preserve native keyboard default
  // actions (Tab, slider arrows, Enter/Space activation, Escape closes modal).
  window.addEventListener('keydown', event => {
    if (dialog?.open || event.target === launch) event.stopImmediatePropagation();
  }, true);

  function mount() {
    if (get('mobile-live-open')) return;
    const transport = document.getElementById('v2-live-slot') || document.querySelector('.topbar .transport');
    if (!transport || !get('playBtn')) return;
    dialog = own('dialog', '', { id: 'mobile-live-console', 'aria-labelledby': 'mobile-live-title' });
    launch = button('Mobile Live', () => {
      if (!dialog.open) {
        dialog.showModal();
        sync();
        refreshTimer = window.setInterval(sync, 200);
        back.focus();
      }
    }, { id: 'mobile-live-open', 'aria-haspopup': 'dialog' });
    if (typeof dialog.showModal !== 'function') {
      launch.disabled = true;
      launch.title = 'Mobile Live requires a modern browser with dialog support';
    }
    transport.appendChild(launch);

    const close = () => { if (dialog.open) dialog.close(); };
    const header = own('header', '', { class: 'ml-header' });
    const title = own('h2', 'Mobile Live', { id: 'mobile-live-title' });
    const back = button('Back to Studio', close, { class: 'ml-back' });
    header.append(title, back);
    const note = own('p', 'Playback continues when you return to Studio. Stop here first if you want silence.', { class: 'ml-note' });
    const play = button('Play', () => {
      const target = get('playBtn');
      if (!target || target.disabled || pendingUntil > Date.now() || (window.GrooveSongImport?.ownsTransport()&&target.textContent.trim()!=='Stop')) return;
      pendingLabel = target.textContent.trim();
      pendingUntil = Date.now() + 1800;
      // Preserve source click listeners (including MIDI stop) and user activation.
      target.click();
      sync();
    }, { class: 'ml-play', 'aria-label': 'Play or stop transport' });
    const playStatus = own('p', 'Transport ready', { class: 'ml-note', role: 'status' });

    function rangeProxy(sourceId, label, outputText) {
      const labelNode = own('label', '', { class: 'ml-range' });
      const caption = own('span', label);
      const value = own('output', '');
      const input = own('input', '', { type: 'range', 'aria-label': label });
      caption.append(value);
      labelNode.append(caption, input);
      input.addEventListener('input', event => {
        if (!event.isTrusted) return;
        const source = get(sourceId);
        if (!source || source.disabled) return;
        source.value = input.value;
        source.dispatchEvent(new Event('input', { bubbles: true }));
        sync();
      });
      return { node: labelNode, update() {
        const source = get(sourceId);
        input.disabled = !source || source.disabled;
        if (!source) { write(value, 'Unavailable'); return; }
        input.min = source.min; input.max = source.max; input.step = source.step || '1';
        if (input.value !== source.value) input.value = source.value;
        write(value, outputText ? outputText(source) : source.value);
      }};
    }

    const bpm = rangeProxy('bpm', 'Tempo', src => src.value + ' BPM');
    const volume = rangeProxy('vol', 'Master volume', src => src.value + '%');
    const filter = rangeProxy('djFilterKnob', 'DJ filter', src => get('djFilterVal')?.textContent || src.value);
    const transportPanel = own('section', '', { class: 'ml-block', 'aria-label': 'Transport' });
    transportPanel.append(play, playStatus, bpm.node, volume.node);

    const scenePanel = own('section', '', { class: 'ml-block', 'aria-labelledby': 'ml-scenes-title' });
    scenePanel.append(own('h3', 'Scenes A–H', { id: 'ml-scenes-title' }),
      own('p', 'Store patterns in Studio first. While playing, a ready scene queues for the next bar.', { class: 'ml-note' }));
    const sceneGrid = own('div', '', { class: 'ml-scenes' });
    const scenes = Array.from({ length: 8 }, (_, i) => {
      const name = String.fromCharCode(65 + i);
      const btn = button('', () => {
        const source = sourceScene(i);
        if (sceneState(source).enabled) source.click();
        sync();
      }, { class: 'ml-scene' });
      const status = own('span', 'UNAVAILABLE');
      btn.append(own('strong', name), status);
      sceneGrid.appendChild(btn);
      return { btn, status, name };
    });
    scenePanel.appendChild(sceneGrid);

    const fxPanel = own('section', '', { class: 'ml-block', 'aria-labelledby': 'ml-fx-title' });
    const reset = button('Center / bypass', () => { get('djFilterReset')?.click(); sync(); });
    fxPanel.append(own('h3', 'Performance FX', { id: 'ml-fx-title' }), filter.node, reset);
    // Deliberately omit stutter: the underlying implementation latches a loop,
    // so a live console should not add it until a reliable release path is tested.

    const midiPanel = own('section', '', { class: 'ml-block', 'aria-labelledby': 'ml-midi-title' });
    const connect = button('Connect MIDI', () => { get('midiConnectBtn')?.click(); sync(); });
    const midiStatus = own('p', '', { class: 'ml-note ml-status', role: 'status' });

    function midiPort(sourceId, label) {
      const wrapper = own('label', label, { class: 'ml-port' });
      const select = own('select', '', { 'aria-label': label });
      wrapper.appendChild(select);
      let signature = '';
      select.addEventListener('change', event => {
        if (!event.isTrusted) return;
        const source = get(sourceId);
        if (!source || source.disabled) return;
        // Never invent a port ID or send MIDI directly.
        if (!Array.from(source.options).some(opt => opt.value === select.value)) return;
        source.value = select.value;
        source.dispatchEvent(new Event('change', { bubbles: true }));
        sync();
      });
      return { node: wrapper, update() {
        const source = get(sourceId);
        const options = source ? Array.from(source.options).map(opt => [opt.value, opt.textContent]) : [];
        const next = JSON.stringify(options);
        if (next !== signature) {
          fill(select, options.map(([value, name]) => own('option', name, { value })));
          signature = next;
        }
        select.disabled = !source || source.disabled || options.length === 0;
        if (source && select.value !== source.value) select.value = source.value;
      }};
    }
    const midiIn = midiPort('midiInSel', 'MIDI input');
    const midiOut = midiPort('midiOutSel', 'MIDI output');
    midiPanel.append(own('h3', 'Controller', { id: 'ml-midi-title' }), connect, midiStatus, midiIn.node, midiOut.node,
      own('p', 'Browser and controller support vary. MIDI clock, notes and advanced mapping remain in Studio.', { class: 'ml-note' }));
    dialog.append(header, note, transportPanel, scenePanel, fxPanel, midiPanel);
    document.body.appendChild(dialog);

    function sync() {
      if (!dialog.open) return;
      const target = get('playBtn');
      const current = target?.textContent?.trim() || 'Unavailable';
      if (pendingUntil && (current !== pendingLabel || Date.now() >= pendingUntil)) pendingUntil = 0;
      const playing = current === 'Stop';
      const imported=!!window.GrooveSongImport?.ownsTransport();
      play.disabled = !target || target.disabled || !!pendingUntil || (imported&&!playing);
      write(play, current);
      play.setAttribute('data-playing', playing ? 'true' : 'false');
      play.setAttribute('aria-label', playing ? 'Stop playback' : 'Start playback');
      write(playStatus, imported&&!playing?'Imported audio: return to Studio and press the main Play button.' : pendingUntil ? 'Waiting for transport…' : (playing ? 'PLAYING' : current === 'Play' ? 'STOPPED' : current));
      bpm.update(); volume.update(); filter.update();
      reset.disabled = !get('djFilterReset') || get('djFilterReset').disabled;
      scenes.forEach(({ btn, status, name }, i) => {
        const state = sceneState(sourceScene(i));
        btn.disabled = !state.enabled;
        btn.dataset.state = state.state;
        btn.setAttribute('aria-label', 'Scene ' + name + ', ' + state.label);
        write(status, state.label);
      });
      const supported = typeof navigator.requestMIDIAccess === 'function';
      connect.disabled = !supported || !get('midiConnectBtn') || get('midiConnectBtn').disabled;
      write(midiStatus, supported ? (get('midiStatusText')?.textContent || 'Waiting for MIDI controls…') :
        'Web MIDI is unavailable in this browser.');
      midiIn.update(); midiOut.update();
    }

    dialog.addEventListener('close', () => {
      if (refreshTimer !== null) window.clearInterval(refreshTimer);
      refreshTimer = null;
      pendingUntil = 0;
      launch.focus();
      // No implicit transport/FX/MIDI change on exit.
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();

(function () {
  function initSongArranger() {
    if (document.getElementById('songArrangerDock')) return;
    const app = document.querySelector('.app');
    if (!app) return;

    const dock = document.createElement('div');
    dock.id = 'songArrangerDock';
    dock.style.cssText = 'background:#171b24;border:1px solid #2c3446;border-radius:12px;padding:10px 14px;display:flex;flex-direction:column;gap:8px;';
    dock.innerHTML = `
      <div class="row" style="justify-content:space-between;">
        <div class="row" style="gap:8px;">
          <strong style="font-size:12px;color:#a855f7;">Auto-Song Arranger (Playlist)</strong>
          <label class="control" title="Automatically step through your arranged pattern timeline below">
            <input id="songModeOn" type="checkbox" /> Song Mode
          </label>
          <label class="control" title="Loop back to block 1 when the song reaches the end">
            <input id="songLoopOn" type="checkbox" checked /> Loop Song
          </label>
          <button id="songAddBlockBtn" style="padding:3px 9px;font-size:11px;font-weight:700;border-color:#a855f7;color:#a855f7;">+ Add Block</button>
          <button id="songPresetClubBtn" style="padding:3px 8px;font-size:11px;">Club 8-Block Preset</button>
        </div>
        <div class="row" style="gap:8px;font-size:11px;color:#98a3b8;">
          <span id="songProgressText">Stopped (0 / 0 bars)</span>
          <button id="songRestartBtn" style="padding:3px 8px;font-size:11px;">⏮ Bar 1</button>
        </div>
      </div>
      <div id="songTimeline" style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;"></div>
      <div id="songReferenceChapters" hidden aria-label="Reference time chapters"></div>
      <div id="songImportedChapters" hidden aria-label="Imported audio chapters"></div>
    `;

    const patternDock = document.getElementById('patternDock');
    if (patternDock) {
      app.insertBefore(dock, patternDock);
    } else {
      app.appendChild(dock);
    }

    const STORAGE_KEY = 'groove_studio_song_arranger_v1';
    const SLOT_NAMES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    const SLOT_COLORS = ['#ff6a2b', '#22d3ee', '#a855f7', '#22c55e', '#f59e0b', '#ec4899', '#38bdf8', '#84cc16'];

    // Default club arrangement: Intro (A x2) -> Lift (B x2) -> Breakdown (C x2) -> Peak Drop (D x2)
    let blocks = [
      { slot: 0, bars: 2, label: 'Intro' },
      { slot: 1, bars: 2, label: 'Lift' },
      { slot: 2, bars: 2, label: 'Break' },
      { slot: 3, bars: 2, label: 'Drop' }
    ];

    let curBlockIdx = 0;
    let barInBlock = 0;
    let boundaryStarted = false;

    function loadSong() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0 && parsed.length <= 256 && parsed.every(b => b && Number.isInteger(b.slot) && b.slot >= 0 && b.slot < 8 && [1,2,4,8].includes(b.bars) && typeof b.label === 'string')) blocks = parsed.map(b => ({slot:b.slot,bars:b.bars,label:b.label.slice(0,40)}));
        }
      } catch (e) {}
    }

    function saveSong() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(blocks));
      } catch (e) {}
    }


    const projectStopped=()=>window.GrooveImportBridge?.canLoad?.()===true&&!window.GrooveSongImport?.ownsTransport?.()&&!window.GrooveOneFile?.ownsTransport?.();
    function portableSnapshot(){return {blocks:blocks.map(b=>({...b})),loop:!!document.getElementById('songLoopOn').checked,songMode:!!document.getElementById('songModeOn').checked,currentBlock:curBlockIdx};}
    function validatePortable(p){
      return !!p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).length===4&&['blocks','loop','songMode','currentBlock'].every(k=>Object.hasOwn(p,k))&&
        Array.isArray(p.blocks)&&p.blocks.length>=1&&p.blocks.length<=256&&Array.from(p.blocks).every(b=>b&&typeof b==='object'&&!Array.isArray(b)&&Object.keys(b).length===3&&['slot','bars','label'].every(k=>Object.hasOwn(b,k))&&Number.isInteger(b.slot)&&b.slot>=0&&b.slot<8&&[1,2,4,8].includes(b.bars)&&typeof b.label==='string'&&b.label.length<=40)&&
        typeof p.loop==='boolean'&&typeof p.songMode==='boolean'&&Number.isInteger(p.currentBlock)&&p.currentBlock>=0&&p.currentBlock<p.blocks.length;
    }
    function replacePortable(p){
      if(!projectStopped()||!validatePortable(p))return false;
      blocks=p.blocks.map(b=>({slot:b.slot,bars:b.bars,label:b.label}));curBlockIdx=p.currentBlock;barInBlock=0;boundaryStarted=false;window.GrooveScenes?.cancelArrangerQueue();
      document.getElementById('songLoopOn').checked=p.loop;
      const available=blocks.every(b=>window.GrooveScenes?.isStored(b.slot)===true);
      document.getElementById('songModeOn').checked=p.songMode&&available;
      renderTimeline();setStatus(p.songMode&&!available?'Song Mode disabled: one or more referenced scenes are empty.':'Portable arrangement restored; stopped, no scene triggered.');saveSong();return true;
    }
    window.GrooveArrangement=Object.freeze({portableSnapshot,validatePortable,replacePortable});

    function totalSongBars() {
      return blocks.reduce((sum, b) => sum + (Number(b.bars) || 1), 0);
    }

    function elapsedSongBars() {
      let count = 0;
      for (let i = 0; i < curBlockIdx && i < blocks.length; i++) {
        count += Number(blocks[i].bars) || 1;
      }
      return count + barInBlock;
    }

    function updateStatusText() {
      const el = document.getElementById('songProgressText');
      if (!el) return;
      const tot = totalSongBars();
      const cur = Math.min(tot, elapsedSongBars() + 1);
      const b = blocks[curBlockIdx];
      const slotChar = b ? SLOT_NAMES[b.slot] : '-';
      el.textContent = `Block ${curBlockIdx + 1}/${blocks.length} [Pat ${slotChar}] • Bar ${cur} of ${tot}`;
    }

    function triggerBlockSlot(blockIdx) {
      const b = blocks[blockIdx];
      return !!b && window.GrooveScenes?.selectForArranger(b.slot) === true;
    }

    function setStatus(message) { const el=document.getElementById('songProgressText'); if(el)el.textContent=message; }
    function unavailable(blockIdx) {
      const b=blocks[blockIdx];
      const songOn=document.getElementById('songModeOn'), wasSongMode=songOn.checked;
      songOn.checked=false;
      window.GrooveScenes?.cancelArrangerQueue();
      boundaryStarted=false;
      const playBtn=document.getElementById('playBtn');
      if(wasSongMode&&playBtn&&typeof playing!=='undefined'&&playing)playBtn.click();
      renderTimeline();
      setStatus(`Block ${blockIdx+1} requires stored scene ${SLOT_NAMES[b?.slot]||'?'}. Store that scene first; no empty scene recalled.`);
    }
    function escapeHTML(value) { return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]); }

    function renderTimeline() {
      const container = document.getElementById('songTimeline');
      if (!container) return;

      container.innerHTML = blocks.map((b, idx) => {
        const isNow = idx === curBlockIdx;
        const col = SLOT_COLORS[b.slot % SLOT_COLORS.length];
        return `
          <div style="background:${isNow ? '#1f2532' : '#10141c'};border:1px solid ${isNow ? col : '#2c3446'};box-shadow:${isNow ? '0 0 0 1px ' + col + ' inset' : 'none'};border-radius:8px;padding:6px 8px;display:flex;flex-direction:column;gap:4px;min-width:118px;">
            <div class="row" style="justify-content:space-between;gap:4px;">
              <span onclick="jumpSongBlock(${idx})" style="cursor:pointer;font-size:11px;font-weight:800;color:${col};" title="Click to jump to this block">#${idx + 1} ${escapeHTML(b.label || 'Part')}</span>
              <button onclick="removeSongBlock(${idx})" style="padding:1px 5px;font-size:10px;color:#98a3b8;border:none;background:transparent;" title="Delete block">✕</button>
            </div>
            <div class="row" style="gap:4px;">
              <select onchange="updateSongBlock(${idx}, 'slot', this.value)" style="padding:2px 4px;font-size:11px;font-weight:700;color:${col};">
                ${SLOT_NAMES.map((name, sIdx) => `<option value="${sIdx}" ${b.slot === sIdx ? 'selected' : ''}>Pat ${name}</option>`).join('')}
              </select>
              <select onchange="updateSongBlock(${idx}, 'bars', this.value)" style="padding:2px 4px;font-size:11px;">
                ${[1, 2, 4, 8].map(n => `<option value="${n}" ${Number(b.bars) === n ? 'selected' : ''}>${n} Bar${n > 1 ? 's' : ''}</option>`).join('')}
              </select>
            </div>
          </div>
        `;
      }).join('');

      updateStatusText();
    }

    window.updateSongBlock = (idx, field, val) => {
      if (!blocks[idx] || !['slot','bars'].includes(field)) return;
      const value=Number(val);if(field==='slot'?!Number.isInteger(value)||value<0||value>=8:![1,2,4,8].includes(value))return;
      blocks[idx][field] = value;
      saveSong();
      renderTimeline();
    };

    window.removeSongBlock = (idx) => {
      if (blocks.length <= 1 || !Number.isInteger(idx) || idx<0 || idx>=blocks.length) return;
      blocks.splice(idx, 1);
      if (curBlockIdx >= blocks.length) curBlockIdx = 0;
      barInBlock = 0;
      boundaryStarted = false;
      saveSong();
      renderTimeline();
    };

    window.jumpSongBlock = (idx) => {
      if (!blocks[idx]) return;
      if(!triggerBlockSlot(idx)){unavailable(idx);return;}
      curBlockIdx = idx;
      barInBlock = 0;
      boundaryStarted = false;
      renderTimeline();
    };

    document.getElementById('songAddBlockBtn').onclick = () => {
      if(blocks.length>=256){setStatus('Arrangement limit: 256 blocks.');return;}
      const nextSlot = blocks.length % 8;
      const labels = ['Intro', 'Groove', 'Lift', 'Break', 'Build', 'Drop', 'Peak', 'Outro'];
      blocks.push({ slot: nextSlot, bars: 2, label: labels[blocks.length % labels.length] });
      saveSong();
      renderTimeline();
    };

    document.getElementById('songPresetClubBtn').onclick = () => {
      blocks = [
        { slot: 0, bars: 2, label: 'Intro' },
        { slot: 1, bars: 2, label: 'Lift' },
        { slot: 2, bars: 2, label: 'Break' },
        { slot: 3, bars: 2, label: 'Drop' },
        { slot: 1, bars: 2, label: 'Drive' },
        { slot: 2, bars: 1, label: 'Tension' },
        { slot: 3, bars: 4, label: 'Climax' },
        { slot: 0, bars: 1, label: 'Outro' }
      ];
      curBlockIdx = 0;
      barInBlock = 0;
      boundaryStarted = false;
      saveSong();
      renderTimeline();
    };

    document.getElementById('songRestartBtn').onclick = () => {
      curBlockIdx = 0;
      barInBlock = 0;
      boundaryStarted=false;
      if (document.getElementById('songModeOn').checked&&!triggerBlockSlot(0)) { unavailable(0);return; }
      renderTimeline();
    };

    document.getElementById('songModeOn').onchange = (e) => {
      if (e.target.checked) {
        curBlockIdx = 0;
        barInBlock = 0;
        boundaryStarted=false;
        if(!triggerBlockSlot(0)){unavailable(0);return;}
        renderTimeline();
      } else {boundaryStarted=false;window.GrooveScenes?.cancelArrangerQueue();}
    };
    // The existing transport resets its own step to zero when stopped.
    // Reset only the arrangement cursor, not the current stored scene.
    document.getElementById('playBtn')?.addEventListener('click',()=>{
      if(typeof playing!=='undefined'&&playing){window.GrooveScenes?.cancelArrangerQueue();boundaryStarted=false;curBlockIdx=0;barInBlock=0;renderTimeline();}
    },true);

    // Hook into tick() to advance song timeline cleanly at every bar boundary (s16 === 0)
    const origTick = window.tick;
    if (typeof origTick === 'function') {
      window.tick = function () {
        const songOn = document.getElementById('songModeOn');
        if (songOn && songOn.checked && typeof step !== 'undefined' && (step % 16 === 0) && blocks.length > 0) {
          if(!boundaryStarted){
            boundaryStarted=true;
            if(!triggerBlockSlot(curBlockIdx)){unavailable(curBlockIdx);return;}
          } else {
            barInBlock++;
            const curBlock=blocks[curBlockIdx];
            if(barInBlock>=curBlock.bars){
              barInBlock=0;
              let next=curBlockIdx+1;
              if(next>=blocks.length){
                if(document.getElementById('songLoopOn')?.checked)next=0;
                else {
                  songOn.checked=false;boundaryStarted=false;
                  const playBtn=document.getElementById('playBtn');
                  if(playBtn&&typeof playing!=='undefined'&&playing)playBtn.click();
                  renderTimeline();setStatus('Song complete. Transport stopped.');return;
                }
              }
              if(!triggerBlockSlot(next)){unavailable(next);return;}
              curBlockIdx=next;
            }
          }
          renderTimeline();
        }
        origTick();
      };
    }

    loadSong();
    renderTimeline();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSongArranger);
  } else {
    initSongArranger();
  }
})();

(function () {
  function encodeStateToHash() {
    if(window.GrooveVoiceState){
      const current={v:2,voiceState:window.GrooveVoiceState.capture()};
      return '#patch='+btoa(unescape(encodeURIComponent(JSON.stringify(current)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    }
    const state = {
      v: 1,
      bpm: Number(document.getElementById('bpm')?.value || 122),
      sw: Number(document.getElementById('swing')?.value || 54),
      hc: document.getElementById('hatChoke')?.checked ? 1 : 0,
      hg: Number(document.getElementById('hatGhostVel')?.value || 40),
      ka: Number(document.getElementById('kickAccVel')?.value || 95),
      d: (typeof laneState !== 'undefined') ? laneState.map(l => ({
        s: l.steps.join(''),
        m: l.mute ? 1 : 0
      })) : [],
      b: {
        w: document.getElementById('waveType')?.value || 'sawtooth',
        c: Number(document.getElementById('cutoff')?.value || 1100),
        r: Number(document.getElementById('res')?.value || 8),
        dr: Number(document.getElementById('drive')?.value || 2.2),
        m: (typeof bassMute !== 'undefined' && bassMute) ? 1 : 0,
        n: (typeof bassSteps !== 'undefined') ? [...bassSteps] : [],
        a: (typeof bassAcc !== 'undefined') ? bassAcc.join('') : '',
        sl: (typeof bassSld !== 'undefined') ? bassSld.join('') : ''
      },
      p: (typeof POLY_LANES !== 'undefined') ? POLY_LANES.map(pl => ({
        l: pl.len,
        sn: pl.sound,
        s: pl.steps.join(''),
        m: pl.mute ? 1 : 0
      })) : []
    };

    const json = JSON.stringify(state);
    const b64 = btoa(unescape(encodeURIComponent(json)))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return '#patch=' + b64;
  }

  // Validate the complete legacy payload before changing any workstation state.
  // Older missing/invalid slide flags are the one documented compatibility
  // exception: leave the current slide flags intact.
  function validState(st) {
    const num=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
    const bit=v=>v===0||v===1;
    const bits=(s,n)=>typeof s==='string'&&s.length===n&&/^[01]+$/.test(s);
    const control=(id,v,lo,hi)=>{const el=document.getElementById(id);return num(v,el?.min!==''&&Number.isFinite(Number(el?.min))?Number(el.min):lo,el?.max!==''&&Number.isFinite(Number(el?.max))?Number(el.max):hi);};
    const b=st?.b, sounds=['pluck','fm','chord','acidhigh','perc','local-sample'];
    return st?.v===1&&control('bpm',st.bpm,80,180)&&control('swing',st.sw,50,75)&&bit(st.hc)&&control('hatGhostVel',st.hg,0,100)&&control('kickAccVel',st.ka,0,100)&&
      Array.isArray(st.d)&&(typeof laneState==='undefined'||st.d.length===laneState.length)&&st.d.length<=16&&st.d.every(l=>l&&bits(l.s,16)&&bit(l.m))&&
      b&&['square','sawtooth'].includes(b.w)&&control('cutoff',b.c,20,20000)&&control('res',b.r,0,40)&&control('drive',b.dr,0,20)&&bit(b.m)&&
      Array.isArray(b.n)&&b.n.length===16&&b.n.every(n=>Number.isInteger(n)&&num(n,0,127))&&bits(b.a,16)&&
      Array.isArray(st.p)&&(typeof POLY_LANES==='undefined'||st.p.length===POLY_LANES.length)&&st.p.length<=16&&st.p.every(l=>l&&[3,5,7,9,11,13,15].includes(l.l)&&sounds.includes(l.sn)&&bits(l.s,l.l)&&bit(l.m));
  }

  function applyStateFromHash() {
    const hash = window.location.hash || '';
    if (!hash.startsWith('#patch=') || hash.length>65536) return false;

    try {
      let b64 = hash.slice(7).replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const json = decodeURIComponent(escape(atob(b64)));
      const st = JSON.parse(json);
      if(st?.v===2){if(!Object.hasOwn(st,'voiceState')||Object.keys(st).length!==2)return false;return window.GrooveVoiceState?.apply(st.voiceState)===true;}
      if (!validState(st)) return false;

      const setVal = (id, val, lblId, suffix = '') => {
        const el = document.getElementById(id);
        if (!el || val === undefined) return;
        el.value = val;
        if (lblId) {
          const lbl = document.getElementById(lblId);
          if (lbl) lbl.textContent = val + suffix;
        }
      };

      setVal('bpm', st.bpm, 'bpmVal');
      setVal('swing', st.sw, 'swingVal', '%');
      const hc = document.getElementById('hatChoke');
      if (hc && st.hc !== undefined) hc.checked = !!st.hc;
      setVal('hatGhostVel', st.hg, 'hatGhostVal', '%');
      setVal('kickAccVel', st.ka, 'kickAccVal', '%');

      if (Array.isArray(st.d) && typeof laneState !== 'undefined') {
        st.d.forEach((dl, i) => {
          if (!laneState[i]) return;
          if (typeof dl.s === 'string') {
            laneState[i].steps = dl.s.split('').map(c => Number(c) ? 1 : 0);
          }
          laneState[i].mute = !!dl.m;
          laneState[i].solo = false;
        });
      }

      if (st.b) {
        setVal('waveType', st.b.w);
        setVal('cutoff', st.b.c);
        setVal('res', st.b.r);
        setVal('drive', st.b.dr);
        if (typeof bassSolo !== 'undefined') {bassSolo=false;document.getElementById('bassSolo')?.classList.toggle('on',false);}
        if (typeof last303Freq !== 'undefined') last303Freq=null;
        if (typeof bassMute !== 'undefined') {
          bassMute = !!st.b.m;
          const bm = document.getElementById('bassMute');
          if (bm) bm.classList.toggle('on', bassMute);
        }
        if (Array.isArray(st.b.n) && typeof bassSteps !== 'undefined') {
          bassSteps = [...st.b.n];
        }
        if (typeof st.b.a === 'string' && typeof bassAcc !== 'undefined') {
          bassAcc = st.b.a.split('').map(c => Number(c) ? 1 : 0);
        }
        if (typeof st.b.sl === 'string' && typeof bassSld !== 'undefined' && /^[01]{16}$/.test(st.b.sl)) {
          bassSld = st.b.sl.split('').map(c => Number(c) ? 1 : 0);
        }
      }

      if (Array.isArray(st.p) && typeof POLY_LANES !== 'undefined') {
        st.p.forEach((pl, i) => {
          if (!POLY_LANES[i]) return;
          if (pl.l) POLY_LANES[i].len = Number(pl.l);
          if (pl.sn) POLY_LANES[i].sound = pl.sn;
          if (typeof pl.s === 'string') {
            POLY_LANES[i].steps = pl.s.split('').map(c => Number(c) ? 1 : 0);
          }
          POLY_LANES[i].mute = !!pl.m;
          POLY_LANES[i].solo = false;
        });
      }

      window.GroovePolySamples?.clearAll?.();
      if (typeof restartLoop === 'function') restartLoop();
      if (typeof renderDrums === 'function') renderDrums();
      if (typeof renderBass === 'function') renderBass();
      if (typeof renderPolyLanes === 'function') renderPolyLanes();
      if (typeof renderMeters === 'function') renderMeters();
      return true;
    } catch (e) {
      return false;
    }
  }

  function initShareUrl() {
    if (document.getElementById('copyShareLinkBtn')) return;
    const transport = document.querySelector('.topbar .transport');
    if (!transport) return;

    const btn = document.createElement('button');
    btn.id = 'copyShareLinkBtn';
    btn.style.cssText = 'background:#1f2532;border:1px solid #22c55e;color:#22c55e;font-weight:700;padding:6px 10px;font-size:12px;';
    btn.title = 'Encode supported voice and pattern state into a shareable URL; no audio files included';
    btn.textContent = 'Copy Patch Link';

    btn.onclick = async () => {
      let hash;try{hash=encodeStateToHash();if(hash.length>65536)throw Error('Patch too large');}catch{btn.textContent='Cannot encode current patch';return;}
      window.history.replaceState(null, '', hash);
      const fullUrl = window.location.href;
      try {
        await navigator.clipboard.writeText(fullUrl);
        btn.textContent = 'Link Copied!';
        btn.style.background = '#22c55e';
        btn.style.color = '#091018';
      } catch (e) {
        window.prompt('Copy this shareable patch URL:', fullUrl);
      }
      setTimeout(() => {
        btn.textContent = 'Copy Patch Link';
        btn.style.background = '#1f2532';
        btn.style.color = '#22c55e';
      }, 2200);
    };

    transport.appendChild(btn);

    // Load patch automatically if opened via shared link
    setTimeout(applyStateFromHash, 120);
    window.addEventListener('hashchange', applyStateFromHash);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initShareUrl);
  } else {
    initShareUrl();
  }
})();

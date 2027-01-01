/* DoubleUp Studio — 첫 화면 「말하면, 게임이 됩니다」 (/, /en/ 에서만 씀)
   입력창 → 채,  보내기 단추 → 공,  제목 글자 → 벽돌.

   단계(ph)
     enter → type → ready → press → hop → run → gather → recede → rest → type …   (자동 시연 한 바퀴)
     놀이: press → hop → run ⇄ lost → … → won → gather → build → press → …  /  end(결과)
   바깥에 보이는 상태(mode): intro · attract · play · pause · over

   제목은 처음부터 캔버스가 그린다(HTML 제목은 같은 자리에 투명하게 남아 있다). 그래서 글자가 벽돌로 바뀔 때 튀는 곳이 없다.
   보내기 단추는 입력창을 벗어난 공중에서 DOM → 캔버스로 같은 모양 그대로 넘어간다.
   말(한국어/영어)은 <html lang> 을 따른다. JS 가 없거나 글꼴이 안 와도 제목과 소개 글은 HTML 그대로 보인다.
   점수와 소리 설정은 이 기기의 localStorage 에만 남는다. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  if (!$('top') || !$('cv').getContext || !document.fonts) return;
  const root = document.documentElement, stage = $('top'), cv = $('cv'), g = cv.getContext('2d');
  const elTitle = $('title'), elSub = $('sub'), form = $('form'), bar = $('bar'), ask = $('ask'), send = $('send');
  const sayT = $('say-t'), sayC = $('say-c'), slot = $('slot'), under = $('under'), chips = $('chips'), ends = $('ends'), fine = $('fine'), reply = $('reply'), live = $('live');
  const head = stage.querySelector('.head'), logo = $('logo'), headRight = $('head-right'), hud = $('hud');
  const elScore = $('score'), elLife = $('life'), bSound = $('b-sound'), bPause = $('b-pause'), bExit = $('b-exit');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  /* ================= 도구 ================= */
  const LANG = root.lang === 'en' ? 'en' : 'ko', t = (ko, en) => LANG === 'en' ? en : ko;
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches, TAU = Math.PI * 2;
  const store = {
    get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let v = Math.imul(s ^ s >>> 15, 1 | s); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; };
  let rnd = rng(20270101);
  /* 소리는 시작을 누른 뒤에만 난다 */
  let ac = null, muted = store.get('dus-mute') === '1';
  function unlock() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} }
  function beep(o) { /* {f:440, to:880, d:.12, type:'triangle', v:.12, at:0} */
    if (muted || !ac || ac.state !== 'running') return;
    const s = ac.currentTime + (o.at || 0), d = o.d || .12, os = ac.createOscillator(), vol = ac.createGain();
    os.type = o.type || 'triangle'; os.frequency.setValueAtTime(o.f, s);
    if (o.to) os.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), s + d);
    vol.gain.setValueAtTime(.0001, s); vol.gain.exponentialRampToValueAtTime(o.v || .1, s + .008); vol.gain.exponentialRampToValueAtTime(.0001, s + d);
    os.connect(vol); vol.connect(ac.destination); os.start(s); os.stop(s + d + .03);
  }
  /* 매 프레임. step(ms) 을 부르면 손으로 넘기는 방식이 된다(화면 확인용) */
  function makeLoop(update, render) {
    let manual = false, last = 0;
    const frame = now_ => { requestAnimationFrame(frame); const dt = Math.min(.05, (now_ - last) / 1000 || 0); last = now_; if (!manual) { update(dt); render(); } };
    requestAnimationFrame(frame);
    return { step: ms => { manual = true; for (let n = Math.max(1, Math.round(ms * 60 / 1000)); n > 0; n--) update(1 / 60); render(); }, auto: () => { manual = false; } };
  }
  /* 캔버스에 글자를 그리기 전에 글꼴을 기다린다(최대 2.5초) */
  const fontReady = (font, text) => Promise.race([document.fonts.load(font, text).catch(() => {}), new Promise(r => setTimeout(r, 2500))]);

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, k) => a + (b - a) * k;
  const outCubic = k => 1 - Math.pow(1 - k, 3);
  const inCubic = k => k * k * k;
  const inOut = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  const outBack = k => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };

  /* ================= 색: 말마다 다른 물감 ================= */
  const INK = '#0b0b0f', PAPER = '#ffffff';
  const S = {
    paper:  { bg: PAPER,     fg: INK,       ball: INK,       arrow: PAPER,     acc: INK,       soft: '#f1f1f4', chip: '#f0f0f3', fine: '#62626d' },
    brick:  { bg: '#ff5b36', fg: '#14121a', ball: '#ffffff', arrow: '#14121a', acc: '#ffffff', soft: '#ff6f4e', chip: '#ff8264', fine: '#14121a' },  /* 로고 색 */
    double: { bg: '#ffd91f', fg: INK,       ball: '#f23a17', arrow: '#ffffff', acc: '#f23a17', soft: '#ffe663', chip: '#ffe978', fine: INK },
    jelly:  { bg: '#ffb3d9', fg: '#d6005f', ball: '#ffffff', arrow: '#d6005f', acc: '#d6005f', soft: '#ffc6e2', chip: '#ffd3e8', fine: '#7a0038' },
    night:  { bg: '#141b57', fg: '#fff3cf', ball: '#fff3cf', arrow: '#141b57', acc: '#ffd95a', soft: '#1f2970', chip: '#2a3580', fine: '#fff3cf', stars: 1 },
    cat:    { bg: '#54291a', fg: '#ffe9cf', ball: '#ffe9cf', arrow: '#54291a', acc: '#ffb45e', soft: '#64382a', chip: '#74452f', fine: '#ffe9cf' },
    green:  { bg: '#00865a', fg: '#ffffff', ball: '#ffe14a', arrow: INK,       acc: '#ffe14a', soft: '#0f9a6b', chip: '#1b9c70', fine: '#ffffff' },
    rainbow:{ bg: '#101014', fg: '#ffffff', ball: '#ffffff', arrow: '#101014', acc: '#ffe14a', soft: '#1e1e26', chip: '#2c2c36', fine: '#ffffff', many: ['#ff5a4f', '#ff9a2e', '#ffe14a', '#3ddc84', '#3fb8ff', '#b98cff'] }
  };
  const lum = h => { const v = [1, 3, 5].map(i => { const c = parseInt(h.substr(i, 2), 16) / 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };

  /* ================= 말 ================= */
  const TEXT = {
    ko: {
      title: [['말하면,', '게임이 됩니다.'], ['말하면,', '게임이', '됩니다.']],
      s2: [['가볍게 시작해서,', '재미는 두 배로.'], ['가볍게', '시작해서,', '재미는', '두 배로.']],
      s3: [['소르티니', '메이즈홀드', '에너지팡']],
      win: [['다음 게임,', '같이 만들까요?'], ['다음 게임,', '같이', '만들까요?']],
      over: [['아깝다!', '한 판 더?']]
    },
    en: {
      title: [['Say it.', 'Play it.']],
      s2: [['Start light.', 'Double the fun.'], ['Start light.', 'Double', 'the fun.'], ['Start', 'light.', 'Double', 'the fun.']],
      s3: [['Sortini', 'MAZEHOLD', 'Energy Pang'], ['Sortini', 'MAZEHOLD', 'Energy', 'Pang']],
      win: [['Shall we make the', 'next one together?'], ['Shall we make', 'the next one', 'together?'], ['Shall we', 'make the', 'next one', 'together?']],
      over: [['So close.', 'One more?']]
    }
  };
  const STAGES = ['title', 's2', 's3'], STAGE_SKIN = ['brick', 'double', 'green'];
  /* 자동 시연이 돌려 가며 치는 말 */
  const PROMPTS = [
    { m: ['brick'],  ko: '벽돌깨기 하나 만들어 줘', en: 'make me a brick breaker' },
    { m: ['double'], ko: '공을 두 배로',            en: 'double the balls' },
    { m: ['night'],  ko: '밤으로 바꿔 줘',          en: 'make it night' },
    { m: ['cat'],    ko: '고양이도 넣어 줘',        en: 'add a cat' }
  ];
  const CHIPS = [
    { m: 'double', ko: '공을 두 배로', en: 'Double the balls', sko: '공 두 배로', sen: 'Double' },
    { m: 'jelly',  ko: '젤리처럼',     en: 'Make it jelly',    sko: '젤리처럼',   sen: 'Jelly' },
    { m: 'night',  ko: '밤으로',       en: 'Night mode',       sko: '밤으로',     sen: 'Night' },
    { m: 'cat',    ko: '고양이로',     en: 'Cat ball',         sko: '고양이로',   sen: 'Cat' }
  ];
  /* 직접 친 말에서 알아듣는 낱말 */
  const WORDS = [
    ['double', /두\s*배|2\s*배|더블|double|twice|[x×]\s*2/], ['big', /크게|커다|커지|커졌|큰\s|big|huge|giant|large/],
    ['slow', /천천|느리|느긋|slow/], ['fast', /빠르|빨리|빠른|fast|quick|speed/],
    ['night', /밤|night|dark/], ['cat', /고양이|냥|야옹|cat|kitty|kitten/], ['jelly', /젤리|말랑|물렁|jelly|jello|squish/],
    ['gravity', /중력|gravity/], ['flip', /거꾸로|뒤집|flip|upside/], ['rainbow', /무지개|알록달록|rainbow/],
    ['brick', /벽돌|brick|breakout/]
  ];
  /* '게임 하나 만들어 줘'처럼 두루뭉술하면 벽돌깨기로. 다른 게임을 콕 집었으면(농장 게임) 아직 없다고 말하고 벽돌깨기를 보여 준다 */
  const ANY = /게임|game|play/, FILLER = /게임|하나|한\s?번|한\s?판|만들어|만들자|만들|주세요|줄래|줘|아무거나|아무|이나|이라도|라도|을|를|재밌는|재미있는|신나는|새로운|시작|할래|하자|하고|싶어|해|좀|요|\b(?:make|me|a|an|the|new|some|something|any|one|games?|play|please|fun|let|us|s|want|wanna|to|i|start|build|create|another|cool|good)\b|[^\p{L}\p{N}]+/gu;
  function parse(s) {
    s = ' ' + s.toLowerCase() + ' '; const out = WORDS.filter(w => w[1].test(s)).map(w => w[0]);
    if (!out.length && ANY.test(s)) { const l = ['brick']; l.other = s.replace(FILLER, '').length > 0; return l; }
    return out.length > 1 ? out.filter(m => m !== 'brick') : out;
  }

  /* 한글은 손으로 치듯 자모부터: ㅂ → 벼 → 벽.  end[] = 글자마다 다 쳐진 시각(그 순간 큰 글자가 튀어나온다) */
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
  function typing(text, dur) {
    const st = [], at = [], end = []; let sum = 0, done = '';
    const key = (s, gap) => { sum += .55 + rnd() * .9 + (gap ? .6 : 0); st.push(s); at.push(sum); };
    for (const ch of text) {
      const c = ch.charCodeAt(0) - 0xAC00;
      if (c >= 0 && c < 11172) { key(done + CHO[c / 588 | 0]); if (c % 28) key(done + String.fromCharCode(0xAC00 + c - c % 28)); }
      done += ch; key(done, ch === ' '); if (ch !== ' ') end.push(sum);
    }
    const k = dur / sum; return { text, st, at: at.map(v => v * k), end: end.map(v => v * k), t: 0, i: 0, on: true };
  }

  /* ================= 치수 ================= */
  const L = {};
  const FONT = px => '900 ' + px.toFixed(3) + 'px "Wanted Sans Variable","Wanted Sans","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
  const meas = mk(4, 4).getContext('2d');

  const LOW = window.matchMedia('(max-height: 539px) and (min-width: 560px)');
  function geometry() {
    L.W = stage.clientWidth; L.H = stage.clientHeight; L.dpr = Math.min(2, window.devicePixelRatio || 1);
    L.small = L.W < 640; L.m = parseFloat(getComputedStyle(head).paddingLeft) || 24;
    L.low = LOW.matches; L.tight = L.small || L.low;                          /* low: 눕힌 폰. 입력창은 왼쪽 선에, 칩은 그 옆에 */
    L.head = head.offsetHeight; L.barH = bar.offsetHeight; L.R0 = send.offsetWidth / 2;
    L.inset = (L.barH - L.R0 * 2) / 2;
    L.foot = parseFloat(getComputedStyle(under).bottom) || 16;               /* 좁은 화면은 칩 아래에 작은 안내 한 줄 */
    L.barY = L.low ? L.H - (parseFloat(getComputedStyle(stage).paddingBottom) || 16) - L.barH : L.H - L.foot - 44 - (L.small ? 12 : 14) - L.barH;
    L.barW = L.low ? clamp(L.W - L.m * 2 - 372, 290, 420) : Math.min(560, L.W - L.m * 2);
    L.home = L.low ? L.m + L.barW / 2 : L.W / 2;                              /* 입력창 제자리의 가운데 */
    L.padW = L.low ? clamp(L.W * .24, 170, 230) : L.small ? clamp(L.W * .38, 126, 200) : clamp(L.W * .2, 200, 300);
    L.R = L.tight ? 12.5 : clamp(L.W * .0122, 14, 19);
    L.top = L.head - (L.tight ? 6 : 12);
    const w = Math.round(L.W * L.dpr), h = Math.round(L.H * L.dpr);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  }

  /* ================= 글자를 조각으로 ================= */
  const cutCache = new Map();
  function lineBox(str, f, ls) {
    meas.font = FONT(f);
    const xs = [];
    for (let i = 0; i < str.length; i++) xs.push(meas.measureText(str.slice(0, i)).width + ls * f * i);
    const a = meas.measureText(str[0]), z = meas.measureText(str[str.length - 1]);
    return { xs, l: -a.actualBoundingBoxLeft, r: xs[str.length - 1] + z.actualBoundingBoxRight };
  }
  function fitTitle(options) {
    const ko = /[가-힣]/.test(options[0].join('')), ls = ko ? -.008 : -.035, pitch = ko ? 1.03 : .9;
    const top = L.head + (L.tight ? 6 : 10), gap = L.low ? clamp(L.H * .3, 88, 150) : L.small ? clamp(L.H * .235, 140, 200) : clamp(L.H * .235, 160, 250), room = L.barY - gap - top;
    if (L.low) options = [[options[0].join(' ')]].concat(options); /* 낮은 화면: 한 줄로 길게 눕히면 글자는 그대로 크고 공이 오갈 높이가 남는다 */
    let best = null;
    options.forEach(lines => {
      meas.font = FONT(100);
      const m = meas.measureText(ko ? '말하면게임됩홀' : 'SPldkM'), d = meas.measureText(lines[lines.length - 1]);
      const asc = m.actualBoundingBoxAscent / 100, desc = Math.max(ko ? .1 : .02, d.actualBoundingBoxDescent / 100);
      const wide = Math.max.apply(null, lines.map(s => { const b = lineBox(s, 100, ls); return (b.r - b.l) / 100; }));
      const f = Math.min((L.W - L.m * 2) / wide, room / (pitch * (lines.length - 1) + asc + desc));
      const score = f * (1 - .13 * (lines.length - options[0].length));
      if (!best || score > best.score) best = { lines, f, ls, pitch, asc, desc, top, score, ko };
    });
    return best;
  }

  /* 글자 하나를 그려서 이어진 덩어리(자모)를 찾아 조각 그림으로 나눈다 */
  function cut(ch, f, ko) {
    const key = ch + '|' + f.toFixed(2) + '|' + L.dpr;
    if (cutCache.has(key)) return cutCache.get(key);
    const d = L.dpr, pad = 3, asc = Math.ceil(f * 1.05), desc = Math.ceil(f * .4);
    meas.font = FONT(f);
    const m = meas.measureText(ch), left = Math.ceil(Math.max(0, m.actualBoundingBoxLeft)) + pad;
    const cw = Math.ceil((left + Math.max(m.width, m.actualBoundingBoxRight) + pad) * d), chh = Math.ceil((asc + desc) * d);
    const c = mk(cw, chh), x = c.getContext('2d', { willReadFrequently: true });
    x.setTransform(d, 0, 0, d, 0, 0); x.font = FONT(f); x.fillStyle = '#000'; x.fillText(ch, left, asc);
    const src = x.getImageData(0, 0, cw, chh).data, al = new Uint8Array(cw * chh);
    let bx0 = cw, bx1 = -1, by0 = chh, by1 = -1;
    for (let p = 0; p < al.length; p++) { const a = al[p] = src[p * 4 + 3]; if (a) { const px = p % cw, py = p / cw | 0; if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py; } }
    if (bx1 < 0) { bx0 = by0 = 0; bx1 = by1 = 1; }

    /* 1) 이어진 덩어리 */
    const TH = 50, lab = new Uint8Array(cw * chh), stack = new Int32Array(cw * chh); let comps = [];
    for (let p = 0; p < al.length; p++) {
      if (lab[p] || al[p] <= TH || comps.length > 60) continue;
      const k = comps.length + 1, o = { k, area: 0, x0: cw, x1: 0, y0: chh, y1: 0, edge: [] }; let sp = 0, n = 0;
      stack[sp++] = p; lab[p] = k;
      while (sp) {
        const q = stack[--sp], qx = q % cw, qy = q / cw | 0; o.area++;
        if (qx < o.x0) o.x0 = qx; if (qx > o.x1) o.x1 = qx; if (qy < o.y0) o.y0 = qy; if (qy > o.y1) o.y1 = qy;
        let rim = false;
        const nb = [q - 1, q + 1, q - cw, q + cw];
        for (let i = 0; i < 4; i++) { const r = nb[i]; if (al[r] > TH) { if (!lab[r]) { lab[r] = k; stack[sp++] = r; } } else rim = true; }
        if (rim && n++ % 5 === 0) o.edge.push(qx, qy);
      }
      comps.push(o);
    }
    /* 2) 자모 수에 맞게 합치기 */
    const alias = comps.map((o, i) => i + 1); alias.unshift(0);
    const join = (from, to) => { for (let i = 1; i < alias.length; i++) if (alias[i] === from.k) alias[i] = to.k; to.area += from.area; to.x0 = Math.min(to.x0, from.x0); to.x1 = Math.max(to.x1, from.x1); to.y0 = Math.min(to.y0, from.y0); to.y1 = Math.max(to.y1, from.y1); to.edge = to.edge.concat(from.edge); comps = comps.filter(o => o !== from); };
    const dist = (a, b) => { let best = 1e9; for (let i = 0; i < a.edge.length; i += 2) for (let j = 0; j < b.edge.length; j += 2) { const dx = a.edge[i] - b.edge[j], dy = a.edge[i + 1] - b.edge[j + 1], v = dx * dx + dy * dy; if (v < best) best = v; } return best; };
    const code = ch.charCodeAt(0) - 0xAC00, hangul = code >= 0 && code < 11172;
    let want = 1, fused = false, flat = false;
    if (hangul) {
      const jung = (code / 28 | 0) % 21; want = code % 28 ? 3 : 2; flat = [8, 12, 13, 17, 18].indexOf(jung) >= 0;
      if ([1, 3, 5, 7].indexOf(jung) >= 0) { /* ㅐ ㅔ: 긴 기둥 둘은 한 모음 */
        const gh = by1 - by0; const tall = comps.filter(o => o.y1 - o.y0 > gh * (want === 3 ? .45 : .8) && o.x0 > (bx0 + bx1) / 2 - (bx1 - bx0) * .12);
        while (tall.length > 1) join(tall.pop(), tall[0]);
        fused = comps.length < want + 1 && comps.length > 1; /* 게: ㄱ 과 ㅓ 가 붙어 있고 ㅣ 만 떨어진 글자 */
      }
    } else if ('ij!?;:%'.indexOf(ch) >= 0) want = 2;
    while (comps.length > want) {
      comps.sort((a, b) => a.area - b.area);
      const s = comps[0]; let to = comps[1], bd = 1e18;
      for (let i = 1; i < comps.length; i++) { const v = dist(s, comps[i]); if (v < bd) { bd = v; to = comps[i]; } }
      join(s, to);
    }
    for (let p = 0; p < lab.length; p++) if (lab[p]) lab[p] = alias[lab[p]];
    /* 초성과 모음이 붙어 있는 글자(면 · 로 · 게)는 가장 얇은 줄에서 뗀다 */
    if (hangul && (comps.length < want || fused)) {
      const left_ = comps.slice().sort((a, b) => a.x0 - b.x0), o = fused ? left_[0] : comps.slice().sort((a, b) => b.area - a.area)[0];
      const a0 = flat ? o.y0 : o.x0, len = flat ? o.y1 - o.y0 : o.x1 - o.x0, b0 = flat ? o.x0 : o.y0, b1 = flat ? o.x1 : o.y1, at = (u, v) => flat ? u * cw + v : v * cw + u;
      let cutAt = 0, low = 1e9;
      for (let u = a0 + len * .4 | 0; u < a0 + len * .84; u++) { let n = 0; for (let v = b0; v <= b1; v++) if (lab[at(u, v)] === o.k) n++; if (n && n < low - 1) { low = n; cutAt = u; } }
      if (cutAt && low < (b1 - b0) * .45) {
        const other = fused ? left_[left_.length - 1] : null, nk = other ? other.k : 90;
        for (let u = cutAt; u <= a0 + len; u++) for (let v = b0; v <= b1; v++) if (lab[at(u, v)] === o.k) lab[at(u, v)] = nk;
        if (!other) comps.push({ k: nk });
      }
    }
    /* 3) 영문처럼 한 덩어리인 큰 글자는 비스듬히 두셋으로 */
    if (comps.length === 1 && !/[.,'’\-]/.test(ch)) {
      const o = comps[0], w = o.x1 - o.x0, h = o.y1 - o.y0, parts = o.area > f * d * f * d * .3 || (!hangul && /[MDSBPHWAEZO]/.test(ch)) ? 3 : 2;
      const tilt = (ch.charCodeAt(0) % 2 ? 1 : -1) * .42, tallish = h > w * .92, nx = tallish ? Math.sin(tilt) : Math.cos(tilt), ny = tallish ? Math.cos(tilt) : Math.sin(tilt);
      const vals = []; for (let y = o.y0; y <= o.y1; y += 2) for (let xx = o.x0; xx <= o.x1; xx += 2) if (lab[y * cw + xx]) vals.push(xx * nx + y * ny);
      vals.sort((a, b) => a - b);
      const cuts = []; for (let i = 1; i < parts; i++) cuts.push(vals[vals.length * i / parts | 0]);
      for (let y = o.y0; y <= o.y1; y++) for (let xx = o.x0; xx <= o.x1; xx++) { const q = y * cw + xx; if (lab[q]) { const v = xx * nx + y * ny; let k = 0; while (k < cuts.length && v > cuts[k]) k++; lab[q] = 100 + k; } }
      comps = []; for (let i = 0; i < parts; i++) comps.push({ k: 100 + i });
    }
    /* 4) 흐린 가장자리 픽셀은 이웃 조각에 붙인다 */
    for (let pass = 0; pass < 2; pass++) for (let y = Math.max(1, by0); y <= Math.min(chh - 2, by1); y++) for (let xx = Math.max(1, bx0); xx <= Math.min(cw - 2, bx1); xx++) {
      const q = y * cw + xx; if (lab[q] || !al[q]) continue;
      lab[q] = lab[q - 1] || lab[q + 1] || lab[q - cw] || lab[q + cw] || lab[q - cw - 1] || lab[q - cw + 1] || lab[q + cw - 1] || lab[q + cw + 1];
    }
    /* 5) 조각 그림 */
    const parts = comps.map(o => {
      let x0 = cw, x1 = 0, y0 = chh, y1 = 0;
      for (let y = by0; y <= by1; y++) for (let xx = bx0; xx <= bx1; xx++) if (lab[y * cw + xx] === o.k) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      const w = Math.max(1, x1 - x0 + 1), h = Math.max(1, y1 - y0 + 1), pc = mk(w, h), px = pc.getContext('2d'), im = px.createImageData(w, h), mask = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) { const q = (y + y0) * cw + xx + x0; if (lab[q] === o.k) { im.data[(y * w + xx) * 4 + 3] = al[q]; mask[y * w + xx] = al[q]; } }
      px.putImageData(im, 0, 0);
      return { img: pc, mask, w, h, dx: x0 / d - left, dy: y0 / d - asc };
    }).filter(o => o.w > 1 || o.h > 1);
    const whole = mk(bx1 - bx0 + 1, by1 - by0 + 1); whole.getContext('2d').drawImage(c, -bx0, -by0);
    const out = { img: whole, dx: bx0 / d - left, dy: by0 / d - asc, parts };
    cutCache.set(key, out);
    return out;
  }
  /* 색 입힌 그림(한 번 만들고 다시 씀) */
  function tint(img, col) {
    const m = img._t || (img._t = new Map()); let c = m.get(col);
    if (!c) {
      c = mk(img.width, img.height); const x = c.getContext('2d');
      x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
      if (m.size > 5) m.delete(m.keys().next().value);
      m.set(col, c);
    }
    return c;
  }

  /* 다음 문장의 글자는 노는 동안 한 자씩 미리 잘라 둔다(판이 바뀔 때 버벅이지 않게) */
  let jobs = [], warming = false;
  const idle = window.requestIdleCallback ? f => window.requestIdleCallback(f, { timeout: 900 }) : f => setTimeout(f, 140);
  function warm(key) {
    const fit = fitTitle(TEXT[LANG][key]); jobs = [];
    new Set(fit.lines.join('').replace(/ /g, '')).forEach(ch => jobs.push([ch, fit.f, fit.ko]));
    if (!warming) { warming = true; idle(warmOne); }
  }
  function warmOne() { const j = jobs.shift(); if (!j) { warming = false; return; } cut(j[0], j[1], j[2]); idle(warmOne); }

  let T = null; /* 지금 서 있는 제목(= 벽돌판) */
  function buildTitle(key, flip) {
    const fit = fitTitle(TEXT[LANG][key]), f = fit.f, d = L.dpr, snap = v => Math.round(v * d) / d;
    if (cutCache.size > 110) cutCache.clear();
    const o = { key, flip: !!flip, fit, f, glyphs: [], pieces: [], lines: [], c: L.tight ? 3 : 4 };
    fit.lines.forEach((str, li) => {
      const box = lineBox(str, f, fit.ls), base = snap(fit.top + fit.asc * f + li * fit.pitch * f), x0 = L.m - box.l;
      o.lines.push({ base, x0, l: L.m, r: x0 + box.r });
      for (let i = 0; i < str.length; i++) {
        if (str[i] === ' ') continue;
        const k = cut(str[i], f, fit.ko), gx = snap(x0 + box.xs[i]);
        const G = { ch: str[i], line: li, n: o.glyphs.length, img: k.img, x: gx + k.dx, y: base + k.dy, w: k.img.width / d, h: k.img.height / d, base, ox: 0, oy: 0, vx: 0, vy: 0, rot: 0, vr: 0, sq: 0, vq: 0, parts: [], ph: rnd() * TAU, born: 0 };
        k.parts.forEach(p => {
          const P = { G, img: p.img, mask: p.mask, mw: p.w, mh: p.h, x: gx + p.dx, y: base + p.dy, w: p.w / d, h: p.h / d, st: 'on', t: 0, px: 0, py: 0, vx: 0, vy: 0, rot: 0, vr: 0, id: o.pieces.length + 1, flash: 0 };
          P.hx = P.x + P.w / 2; P.hy = P.y + P.h / 2;
          G.parts.push(P); o.pieces.push(P);
        });
        o.glyphs.push(G);
      }
    });
    o.topY = Math.min.apply(null, o.glyphs.map(G => G.y)); o.botY = Math.max.apply(null, o.glyphs.map(G => G.y + G.h));
    if (flip) { /* 거꾸로: 줄마다 제자리에서 반 바퀴 */
      o.glyphs.forEach(G => { const cy = G.y + G.h / 2; G.up = 1; G.parts.forEach(P => { P.hx = 2 * (G.x + G.w / 2) - P.hx; P.hy = 2 * cy - P.hy; P.up = 1; }); });
    }
    o.mw = Math.ceil(L.W / o.c); o.mh = Math.ceil((o.botY + 8) / o.c); o.map = new Uint8Array(o.mw * o.mh);
    o.pieces.forEach(P => mapFill(o, P));
    o.total = o.pieces.length; o.tie = tieOf(o);
    return o;
  }
  /* '게임'에서 ㅁ 만 먼저 빠지면 엉뚱한 말로 읽힌다. ㅁ 이 떨어질 때는 옆의 ㅔ 도 함께 떨어지고, 돌아올 때는 ㅁ 이 먼저 앉는다.
     제목 문장을 바꿀 때는 조각 하나가 빠진 모습도 꼭 읽어 볼 것 */
  function tieOf(o) {
    for (let i = 1; i < o.glyphs.length; i++) {
      const a = o.glyphs[i - 1], b = o.glyphs[i]; if (a.ch !== '게' || b.ch !== '임' || a.line !== b.line) continue;
      const m = b.parts.slice().sort((p, q) => q.y - p.y)[0], e = a.parts.slice().sort((p, q) => q.x + q.w - p.x - p.w)[0];
      return { m, e, g: a.parts.filter(p => p !== e) };
    }
    return null;
  }
  const geStands = o => o.tie && o.tie.e.st === 'on' && o.tie.g.every(p => p.st === 'on'); /* '게'가 온전히 서 있는가 */
  function mapFill(o, P) {
    const c = o.c, d = L.dpr, x0 = P.hx - P.w / 2, y0 = P.hy - P.h / 2;
    for (let my = Math.max(0, y0 / c | 0); my <= Math.min(o.mh - 1, (y0 + P.h) / c | 0); my++) for (let mx = Math.max(0, x0 / c | 0); mx <= Math.min(o.mw - 1, (x0 + P.w) / c | 0); mx++) {
      let ix = ((mx + .5) * c - x0) * d | 0, iy = ((my + .5) * c - y0) * d | 0;
      if (ix < 0 || iy < 0 || ix >= P.mw || iy >= P.mh) continue;
      if (P.up) { ix = P.mw - 1 - ix; iy = P.mh - 1 - iy; }
      if (P.mask[iy * P.mw + ix] > 90) o.map[my * o.mw + mx] = P.id;
    }
  }
  function mapClear(o, P) { for (let i = 0; i < o.map.length; i++) if (o.map[i] === P.id) o.map[i] = 0; }
  const mapAt = (x, y) => { const mx = x / T.c | 0, my = y / T.c | 0; return x < 0 || y < 0 || mx >= T.mw || my >= T.mh ? 0 : T.map[my * T.mw + mx]; };

  /* ================= 상태 ================= */
  let ready = false, visible = true, mode = 'intro', ph = 'enter', pt = 0, now = 0, slow = 1, slowT = 0, slowD = 0;
  let subA = 1, base = S.paper, demoI = -1, prompt = PROMPTS[0], after = null;
  let who = 'ai', bot = false, stageI = 0, score = 0, best = +store.get('dus-best-word') || 0, lives = 3, ver = 0, hits = 0, combo = 0, nextTok = 3, runT = 0, playT = 0;
  let mods = {}, balls = [], tokens = [], sparks = [], rings = [], wisps = [], big = null, typer = null, queue = null, asking = false, demoDoubles = 0;
  const flood = { on: false, x: 0, y: 0, r: 0, max: 0, t: 0, d: .6, inner: null, out: false };
  const spr = (x, k, c) => ({ x, v: 0, t: x, k, c });
  const B = { x: spr(0, 160, 24), w: spr(0, 250, 19), dip: spr(0, 420, 20), sq: spr(0, 420, 18), paddle: false };  /* 입력창/채 */
  const K = { show: true, x: 0, y: 0, a: 0, sx: 1, sy: 1, home: true, air: false, r: 0, dir: 0, st: 0, pop: spr(1, 420, 17), sq: spr(0, 520, 15) };  /* 보내기 단추 */
  const ctl = { x: 0, dir: 0, touch: null };
  const shake = { a: 0, t: 0 };
  function step(s, h) { s.v += (-s.k * (s.x - s.t) - s.c * s.v) * h; s.x += s.v * h; }

  const live_ = s => { live.textContent = s; };
  function setMode(m) { if (mode === m) return; mode = m; stage.dataset.state = m; ui(); }
  function go(p) { ph = p; pt = 0; }
  const barX = () => { const h = B.w.x / 2 + 4; return h * 2 >= L.W ? L.W / 2 : clamp(B.x.x, h, L.W - h); }, barTop = () => L.barY + B.dip.x; /* 채가 화면 밖으로 안 나가게 */
  const homeX = () => barX() + B.w.x / 2 - L.inset - L.R0, homeY = () => L.barY + B.dip.x + L.barH / 2;
  const speed = () => (L.low ? clamp(L.H * .86, 280, 380) : L.small ? clamp(L.H * .5, 330, 430) : clamp(L.H * .7, 460, 740)) * (mods.slow ? .68 : mods.fast ? 1.3 : 1) * (mode === 'play' ? [.84, .94, 1][stageI] + Math.min(.16, runT * .004) : 1); /* 첫 판은 느긋하게, 뒤로 갈수록 조금씩 빠르게 */
  const radius = () => L.R * (mods.big ? 1.75 : 1);

  /* ================= 화면 글(입력창 · 칩 · 안내) ================= */
  let saidText = null, saidC = false;
  function say(s) { roll = null; sayY = 0; put(s, false); }
  function put(s, mid) { if (s !== saidText) { saidText = s; sayT.textContent = s; } if (mid !== saidC) { saidC = mid; bar.classList.toggle('is-mid', mid); } }
  /* 채 위 글자는 숫자판처럼 굴러 바뀐다 */
  let roll = null, sayY = 0;
  function swap(s, mid) { if (RM) { say(s); put(s, mid); return; } roll = { s, mid, t: saidText ? 0 : .07, set: false }; }
  function rolling(dt) {
    if (!roll) return; roll.t += dt;
    if (roll.t < .07) { sayY = Math.pow(roll.t / .07, 2); return; }
    if (!roll.set) { roll.set = true; put(roll.s, roll.mid); }
    const k = Math.min(1, (roll.t - .07) / .22); sayY = outBack(k) - 1; if (k >= 1) { roll = null; sayY = 0; }
  }
  function label() { return mode === 'play' ? t('벽돌깨기 v1.', L.tight ? 'Bricks v1.' : 'Brick breaker v1.') + ver : t('눌러서 직접 하기', 'Play it yourself'); }
  /* 처음 몇 초는 채가 넉넉하다가 제 폭으로 줄어든다(입력창이 덜 접힌 상태) */
  const padW = () => mode === 'play' ? Math.min(L.W * .62, L.padW * (1 + .55 * clamp(1 - (playT - 2) / 10, 0, 1) * (stageI ? 0 : 1))) : L.padW;
  function setPaddle(on) {
    B.paddle = on; bar.classList.toggle('is-paddle', on); ask.disabled = on; ask.tabIndex = on ? -1 : 0;
    B.w.t = on ? padW() : L.barW; if (!on) { B.x.t = L.home; B.x.v = clamp(B.x.v, -500, 500); }
    if (L.low) placeUnder();
  }
  function drawChips() {
    const L_ = LANG;
    chips.innerHTML = CHIPS.map((c, i) => '<button type="button" data-i="' + i + '">' + (L.tight ? c['s' + L_] : c[L_]) + '</button>').join('');
    placeUnder();
  }
  /* 눕힌 폰: 공이 도는 동안 칩은 머리줄 가운데로 올라가고 바닥은 통째로 채의 것. 자리가 모자라면 뒤쪽 칩부터 숨긴다 */
  function placeUnder() {
    const up = L.low && B.paddle, x0 = stage.getBoundingClientRect().left;
    under.classList.toggle('is-up', up);
    under.style.left = up ? logo.getBoundingClientRect().right - x0 + 20 + 'px' : '';
    under.style.right = up ? L.W - ((hud.hidden ? headRight : hud).getBoundingClientRect().left - x0) + 12 + 'px' : '';
    [].forEach.call(chips.children, b => { b.style.visibility = L.low && b.offsetTop > 20 ? 'hidden' : ''; });
    flips = null;
  }
  function endButtons(list) { ends.innerHTML = list; ends.hidden = !list; chips.hidden = !!list; flips = null; }
  let replyHTML = '';
  function setReply(html) { if (html === replyHTML) return; replyHTML = html; reply.innerHTML = html; reply.hidden = !html; flips = null; }
  function ui() {
    const p = mode === 'play' || mode === 'pause';
    hud.hidden = !p; headRight.hidden = p; logoFace();
    stage.dataset.hot = mode === 'attract' && ph === 'run' ? '1' : '0';
    bar.classList.toggle('is-open', mode === 'pause' || (mode === 'over' && endShown && endInfo.win));
    if (mode !== 'play') stage.classList.remove('mouse');
    if (L.low) placeUnder();
    ask.placeholder = mode === 'pause' ? t('뭘 바꿔 볼까요?', 'What should change?') : t('어떤 게임을 만들까요?', 'What should we make?');
    flips = null;
  }
  /* 좁은 화면에서 노는 동안은 로고가 심볼만 남는다(점수와 단추에 자리를 내준다) */
  function logoFace() {
    const only = L.tight && (mode === 'play' || mode === 'pause');
    if (logo.classList.contains('is-mark') === only) return;
    logo.classList.toggle('is-mark', only); flips = null;
  }
  function hudDraw() {
    const n = elScore.textContent.length; elScore.textContent = score.toLocaleString('en-US');
    if (L.low && elScore.textContent.length !== n) placeUnder();
    [].forEach.call(elLife.children, (i, n) => i.classList.toggle('off', n >= lives));
    elLife.setAttribute('aria-label', t('남은 공 ' + lives, lives + ' left'));
  }

  /* 색이 번질 때 지나간 자리의 HTML 글자도 같이 뒤집는다 */
  let flips = null;
  const schemeAt = (x, y) => flood.on && (x - flood.x) * (x - flood.x) + (y - flood.y) * (y - flood.y) < flood.r * flood.r ? flood.inner : base;
  function collectFlips() {
    const r = stage.getBoundingClientRect(); flips = [];
    const add = (el, f) => { if (el.hidden || !el.offsetParent) return; const b = el.getBoundingClientRect(); flips.push({ el, x: b.left - r.left + b.width / 2, y: b.top - r.top + b.height / 2, s: null, f }); };
    add(logo, (e, s) => { /* 흰 화면: 검정 한 색 · 로고 색 세계: 흰 심볼에 검은 눈 · 다른 세계: 그 세계의 강조색 */
      const own = s === S.brick; e.style.color = s.fg;
      e.style.setProperty('--logo-a', s === S.paper ? 'currentColor' : own ? '#ffffff' : s.acc); e.style.setProperty('--logo-e', own ? s.fg : 'transparent');
    });
    const col = (e, s) => { e.style.color = s.fg; };
    headRight.querySelectorAll('a,button,.lang-switch span').forEach(e => add(e, col));
    add(hud, (e, s) => { e.style.color = s.fg; e.style.setProperty('--acc', s.acc); });
    elSub.querySelectorAll('i').forEach(e => add(e, col)); add(reply, col); add(fine, (e, s) => { e.style.color = s.fine; });
    under.querySelectorAll('button,a').forEach(e => add(e, (el, s) => { if (el.classList.contains('main')) return; el.style.color = s.fg; el.style.setProperty('--chip', s.chip); }));
  }

  /* ================= 자리 잡기 ================= */
  function wrapSub() { /* 낱말마다 따로 뒤집히도록 */
    const walk = n => { [].slice.call(n.childNodes).forEach(c => { if (c.nodeType === 3) { const f = document.createDocumentFragment(); c.textContent.split(/(\s+)/).forEach(w => { if (!w) return; if (/^\s+$/.test(w)) f.append(w); else { const i = document.createElement('i'); i.textContent = w; f.append(i); } }); c.replaceWith(f); } else if (c.tagName !== 'I') walk(c); }); };
    walk(elSub);
  }
  function placeSub() {
    if (!elSub.querySelector('i')) wrapSub();
    /* 넓은 화면: 짧은 첫 줄 오른쪽 빈자리에, 마지막 줄을 제목 첫 줄의 밑선에 맞춘다 */
    const l0 = T.lines[0], roomR = L.W - L.m - l0.r;
    elSub.style.width = ''; elSub.style.maxWidth = '';
    if (!L.tight && roomR > 340) {
      const w = Math.min(430, roomR - 44);
      const second = T.glyphs.filter(G => G.line === 1 && G.x > l0.r + 26)[0];
      const x = second && L.W - L.m - second.x > 300 ? second.x : l0.r + 44;
      elSub.style.width = Math.min(w, L.W - L.m - x) + 'px';
      const h = elSub.offsetHeight;
      L.sub = [x, l0.base - h + 9];
    } else {
      elSub.style.width = Math.min(L.W - L.m * 2, L.low ? 640 : 460) + 'px';
      L.sub = [L.m, T.botY + (L.tight ? 14 : 20)];
    }
    fine.style.transform = L.low ? 'translate(' + L.sub[0].toFixed(1) + 'px,' + (L.sub[1] + elSub.offsetHeight + 4).toFixed(1) + 'px)' : ''; /* 낮은 화면: 안내 한 줄은 부제 밑에 */
    elSub.style.transform = 'translate(' + L.sub[0].toFixed(1) + 'px,' + L.sub[1].toFixed(1) + 'px)';
    L.subR = [L.sub[0], L.sub[1], L.sub[0] + elSub.offsetWidth, L.sub[1] + elSub.offsetHeight];
  }
  /* 떨어지는 조각이 소개 문장을 가리지 않게: 문장 자리를 지나는 동안만 비쳐 사라진다 */
  function veil(P, k) {
    const q = L.subR; if (!q || subA < .02) return 1;
    const far_ = (x, y) => Math.hypot(Math.max(q[0] - x, 0, x - q[2]), Math.max(q[1] - y, 0, y - q[3]));
    const r = Math.max(P.w, P.h) * .5 * k, full = Math.max(1, Math.min(r + 8, far_(P.hx, P.hy))), gone = Math.min(r * .45, full * .5); /* 제자리에서는 늘 또렷하다 */
    return 1 - subA * (1 - clamp((far_(P.px, P.py) - gone) / (full - gone), 0, 1));
  }
  function placeTitleEl() { /* 투명한 HTML 제목을 그려진 글자와 같은 자리에: 줄마다 시작점, 밑선은 글꼴 치수로 */
    const f = T.fit; elTitle.style.fontSize = f.f + 'px'; elTitle.style.lineHeight = f.pitch * f.f + 'px'; elTitle.style.letterSpacing = f.ls + 'em';
    meas.font = FONT(f.f); const m = meas.measureText('말'), A = m.fontBoundingBoxAscent, D = m.fontBoundingBoxDescent;
    elTitle.style.transform = 'translate(0,' + (T.lines[0].base - (f.pitch * f.f - A - D) / 2 - A).toFixed(2) + 'px)';
    [].forEach.call(elTitle.children, (e, i) => { if (T.lines[i]) e.style.transform = 'translateX(' + T.lines[i].x0.toFixed(2) + 'px)'; });
  }
  function setH1() { const o = T && T.key === 'title' ? T.fit.lines : TEXT[LANG].title[0]; elTitle.innerHTML = o.map(s => '<span>' + s + '</span>').join(' '); }
  function relayout(keepBalls) {
    const ow = L.W, oh = L.H; geometry(); cutCache.clear();
    const key = T ? T.key : 'title', dead = T && keepBalls ? T.pieces.map(P => P.st === 'gone') : null;
    T = buildTitle(key, mods.flip); if (ow) T.glyphs.forEach(G => { G.born = 1; }); /* 다시 앉힐 때는 등장 효과 없이(멈춤 중에도 바로 보이게) */
    if (dead && dead.some(Boolean)) { /* 언어가 바뀌어 조각 수가 달라도 깬 만큼은 깨진 채로 */
      const same = dead.length === T.pieces.length, share = dead.filter(Boolean).length / dead.length;
      T.pieces.forEach((P, i) => { if (same ? dead[i] : (i * .618034) % 1 < share && i) { P.st = 'gone'; P.t = 9; P.py = L.H + 400; mapClear(T, P); } });
      if (T.tie && T.tie.m.st === 'gone' && geStands(T)) { const P = T.tie.e; P.st = 'gone'; P.t = 9; P.py = L.H + 400; mapClear(T, P); }
    }
    B.w.t = B.paddle ? L.padW : L.barW; B.w.x = B.w.t; B.w.v = 0;
    if (!B.paddle || !ow) { B.x.t = B.x.x = L.home; } else { B.x.x = B.x.t = clamp(B.x.x * L.W / ow, L.padW / 2, L.W - L.padW / 2); }
    ctl.x = B.x.x; if (ow && B.keep) B.keep *= L.W / ow;
    if (ow) balls.forEach(b => { b.x *= L.W / ow; b.y *= L.H / oh; });
    if (flood.on) flood.max = far(flood.x, flood.y);
    drawChips(); setH1(); placeTitleEl(); placeSub(); logoFace(); flips = null; stars = null;
  }
  const far = (x, y) => Math.hypot(Math.max(x, L.W - x), Math.max(y, L.H - y)) + 4;

  /* ================= 효과 ================= */
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
  const note = n => 330 * Math.pow(2, SCALE[clamp(Math.round(n), 0, 15)] / 12);
  function burst(x, y, n, col, pow) { for (let i = 0; i < n && sparks.length < 130; i++) { const a = rnd() * TAU, v = (.35 + rnd()) * pow; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - pow * .35, s: (L.tight ? 3 : 4.5) * (.6 + rnd()), rot: a, vr: (rnd() - .5) * 14, t: 0, d: .45 + rnd() * .35, col }); } }
  function ring(x, y, r, col) { if (rings.length < 8) rings.push({ x, y, r, t: 0, col }); }
  function kick(a) { if (!RM) shake.a = Math.max(shake.a, a); }
  function showBig(s) { big = { s, t: 0 }; }

  function startFlood(x, y, to) {
    if (base === to) return;
    if (flood.on) base = flood.out ? base : flood.inner;
    flood.on = true; flood.out = false; flood.x = x; flood.y = y; flood.inner = to; flood.t = 0; flood.d = RM ? .001 : .62; flood.r = 0; flood.max = far(x, y);
    root.classList.remove('is-paper');
  }
  function startRecede() {
    if (flood.on && !flood.out) base = flood.inner;
    flood.inner = base; base = S.paper; flood.on = true; flood.out = true; flood.t = 0; flood.d = RM ? .001 : .55; flood.max = far(homeX(), homeY()); flood.r = flood.max;
  }

  /* ================= 흐름 ================= */
  function useMods(list, fresh) {
    if (fresh) mods = {};
    let theme = null;
    list.forEach(m => {
      if (m === 'brick') { theme = theme || 'brick'; }
      else if (m === 'double') { theme = 'double'; mods.double = 1; }
      else if (m === 'slow') { mods.slow = 1; mods.fast = 0; } else if (m === 'fast') { mods.fast = 1; mods.slow = 0; }
      else if (m === 'gravity') mods.gravity = 1; else if (m === 'big') mods.big = 1; else if (m === 'flip') mods.flip = !mods.flip;
      else { theme = m; if (m === 'jelly') mods.jelly = 1; if (m === 'cat') mods.ball = 'cat'; if (m === 'night') mods.ball = 'moon'; }
    });
    return theme;
  }
  function nextDemo() {
    demoI = (demoI + 1) % PROMPTS.length; prompt = PROMPTS[demoI]; go('type');
    typer = typing(prompt[LANG], mode === 'intro' ? 1.05 : prompt.ko.length > 9 ? 1.2 : .75); /* 첫 한 번은 조금 빠르게: 2.3초쯤 색이 터진다 */ if (saidText) { swap('', false); typer.t = -.4; }
  }
  function still() { mods = {}; prompt = PROMPTS[0]; go('still'); roll = null; put(prompt[LANG], false); }
  function toPaperIdle() { who = 'ai'; setPaddle(false); endButtons(''); setReply(''); if (RM) still(); else nextDemo(); }

  /* 보내기: 단추가 눌리고 튀어 나간다 */
  let nextTheme = 'brick';
  function pressNow(theme, by) { nextTheme = theme; who = by; go('press'); K.show = true; K.home = true; }

  /* 놀이 시작(흰 화면에서). fast: 대신 쳐 주는 말이면 빠르게 타이핑한다 */
  let noted = false;
  function begin(list, text, fast, note) {
    if (mode === 'pause') return;
    unlock(); closeAsk();
    endButtons(''); setReply('');
    const theme = useMods(list, true) || 'brick';
    balls = []; after = null; K.show = true; K.air = false; K.home = true; big = null;
    if (T.key !== 'title' || T.flip !== !!mods.flip) toTitle(0);
    stageI = 0; ver = 0; setPaddle(false); setMode('play'); newRun(); who = 'user'; hudDraw(); nextTheme = theme;
    if (text && fast) { typer = typing(text, .4); if (saidText) { swap('', false); typer.t = -.12; } go('ready'); }
    else if (text) { typer = null; say(text); go('ready'); pt = .3; }
    else if (typer && typer.on) { typer.rush = 1; go('ready'); pt = .1; }
    else { go('ready'); pt = .4; }
    ctl.x = L.home; stage.focus({ preventScroll: true });
    noted = !!note; if (note) { setReply(note); pt = -.8; }                     /* 먼저 읽게 하고 시작한다 */
    if (RM) { typer = null; land(L.home); }
  }
  function newRun() { score = 0; lives = 3; hits = 0; combo = 0; nextTok = L.small ? 5 : 4; runT = 0; playT = 0; tokens = []; }

  /* 시연 도중 누르면 그대로 이어받는다 */
  function takeOver(x) {
    unlock(); who = 'user'; setMode('play'); newRun(); ver = 0; stageI = 0; hudDraw(); stage.dataset.hot = '0';
    T.pieces.forEach(P => { if (P.st === 'out') { P.st = 'gone'; P.t = 0; } else if (P.st === 'back') { P.st = 'on'; mapFill(T, P); } });
    warm(STAGES[1]); ctl.x = x === undefined ? B.x.x : x; slowDown(.22, .8); swap(label(), true); B.sq.v += 5; K.pop.v += 4;
    beep({ f: 520, to: 780, d: .14, v: .08 });
    stage.focus({ preventScroll: true });
  }
  function slowDown(k, d) { slow = k; slowT = 0; slowD = d; slowDown.k = k; }

  function land(x) {
    const y = L.barY - radius(), a = who === 'ai' ? -.42 : clamp((L.W * .4 - x) / 900, -.5, .5) - .12, sp = speed();
    balls = [{ x, y, vx: Math.sin(a) * sp, vy: -Math.cos(a) * sp, r: radius(), a: K.a, tr: [], st: 0, hop: 0 }];
    K.show = false; K.home = false; K.air = false;
    setPaddle(true); B.dip.v += 620; B.sq.v += 9; B.w.v -= 900;
    const to = nextTheme ? S[nextTheme] || S.brick : flood.on && !flood.out ? flood.inner : base; /* 다시 하나 받을 때는 색 그대로 */
    startFlood(x, L.barY, to); ring(x, L.barY, 30, to.ball); burst(x, L.barY - 4, 10, to.ball, 260); kick(5);
    beep({ f: 180, to: 90, d: .16, v: .14, type: 'sine' }); beep({ f: 660, to: 990, d: .12, v: .07, at: .03 });
    runT = 0; demoDoubles = 0; typer = null;
    if (mode === 'intro') setMode('attract');
    go('run'); ui(); swap(label(), true); if (mode === 'play') warm(STAGES[stageI + 1] || 'win');
  }

  /* 공이 한자리에 모여 하나가 되고, 그 하나가 입력창으로 쏙 떨어져 다시 단추가 된다 */
  const DROP = .3, gat = { T: 0, t0: 0, end: 0, n: 0, x: 0, y: 0, vx: 0, a: 0 };
  const herm = (k, p0, m0, p1, m1) => { const a = k * k, b = a * k; return (2 * b - 3 * a + 1) * p0 + (b - 2 * a + k) * m0 + (3 * a - 2 * b) * p1 + (b - a) * m1; };
  function gather(then) {
    const was = ph; after = then; go('gather'); typer = null; queue = null; tokens = [];
    if (was === 'hop' && !balls.length) balls = [{ x: K.x, y: K.y, vx: hop.vx, vy: hop.vy, r: K.r, a: K.a, tr: [], st: 0 }];
    const have = !balls.length && K.show; /* 공이 이미 단추로 들어와 있음 */
    setPaddle(false); if (saidText) swap('', false);
    if (!balls.length && !have) balls = [{ x: L.W / 2, y: L.H + 40, vx: 0, vy: -L.H * 1.2, r: radius(), a: 0, tr: [], st: 0 }];
    if (!have) { K.show = false; K.air = false; }
    const hx = L.home + L.barW / 2 - L.inset - L.R0;
    gat.n = balls.length; gat.T = gat.n > 1 ? .5 : .4; gat.t0 = 0; gat.end = have ? .05 : 0;
    gat.x = hx - (L.tight ? 38 : 80); gat.y = L.barY - clamp((L.barY - T.botY) * .66, 80, 165); gat.vx = (hx - gat.x) / DROP;
    balls.forEach(b => { if (b.vy > 0 && b.y + b.r > L.barY - 50 && b.y < L.barY + 20) { b.vy = -b.vy; B.dip.v += 210; B.sq.v += 2.6; } b.g = { x: b.x, y: b.y, vx: b.vx, vy: b.vy }; });
  }
  function rewind() { /* 떨어진 조각이 전부 제자리로 */
    const y = T.tie, late = y && y.m.st !== 'on';
    T.pieces.forEach(P => { if (P.st === 'gone' || P.st === 'out') { if (P.py > L.H + 60 || P.t > 3) { P.px = clamp(P.hx + (rnd() - .5) * 300, 20, L.W - 20); P.py = L.H + 40 + rnd() * 80; P.rot = (rnd() - .5) * 5; } toBack(P, !late || P.G.ch !== '게' && P !== y.m ? rnd() * .22 : P === y.m ? 0 : .24); } });
  }
  function toBack(P, wait) { if (RM) { P.st = 'on'; mapFill(T, P); return; } P.st = 'back'; P.t = -(wait || 0); P.fx = P.px; P.fy = P.py; P.fr = P.rot; }
  /* 입력창에 친 문장이 큰 글자로 튀어나와 다음 벽돌판을 짓는다. dur 0 이면 타이핑 없이 쏟아 낸다 */
  function assemble(key, dur) {
    const old = T; old.pieces.forEach(P => spill(P));
    loose = old.pieces.filter(P => P.st === 'gone' && P.py < L.H + 80);
    T = buildTitle(key, mods.flip); T.map.fill(0);
    if (RM) { loose = []; T.pieces.forEach(P => mapFill(T, P)); T.glyphs.forEach(G => { G.born = 1; }); typer = null; say(''); return; }
    const text = TEXT[LANG][key][0].join(' '), px = L.tight ? 17 : 20, x0 = L.home - L.barW / 2 + (L.tight ? 23.5 : 27.5), at = [];
    if (dur) { typer = typing(text, dur); if (saidText) say(''); }
    meas.font = FONT(px).replace('900', '600');
    for (let i = 0; i < text.length; i++) if (text[i] !== ' ') at.push(x0 + Math.min(L.barW - L.barH - 30, meas.measureText(text.slice(0, i)).width + px * .4));
    T.glyphs.forEach(G => G.parts.forEach(P => {
      P.px = at[G.n]; P.py = L.barY + L.barH / 2; P.rot = (rnd() - .5) * 4.6; P.s0 = P.sc = px / T.f; P.grow = 1;
      toBack(P, (dur ? typer.end[G.n] : .06 + G.n * .024) + (T.tie && P === T.tie.m ? 0 : rnd() * .05));
    }));
  }
  function toTitle(dur) { assemble('title', dur); setH1(); placeTitleEl(); placeSub(); }
  let loose = [];
  function spill(P) {
    if (P.st === 'on') { P.px = P.hx; P.py = P.hy; } else if (P.st !== 'back' || P.t < 0) return;
    P.st = 'gone'; P.t = 0; P.vx = (rnd() - .5) * 260; P.vy = -120 - rnd() * 260; P.vr = (rnd() - .5) * 7;
  }
  const built = () => T.pieces.every(P => P.st === 'on');

  function exitPlay() {
    if (mode !== 'play' && mode !== 'pause' && mode !== 'over') return;
    const was = mode; closeAsk(); setReply(''); endButtons(''); typer = null; queue = null; slow = 1; slowD = 0; who = 'ai';
    setMode('attract'); saveBest(); stageI = 0;
    if (was === 'over') { toTitle(.8); go('rest'); return; }
    gather(() => { mods = {}; if (T.key !== 'title' || T.flip) toTitle(.8); else rewind(); startRecede(); go('recede'); });
  }
  function saveBest() { if (score > best) { best = score; store.set('dus-best-word', String(best)); return true; } return false; }
  function finish(win) {
    const rec = saveBest();
    gather(() => {
      mods = {}; endShown = false; endInfo = { win, rec }; who = 'ai'; startRecede(); go('recede'); assemble(win ? 'win' : 'over', win ? 1 : .75); setMode('over');
      after = () => go('end');
    });
  }
  let endShown = false, endInfo = null;
  function showEnd() {
    endShown = true;
    setReply('<span class="nums"><span>' + t('점수', 'Score') + ' <b>' + score.toLocaleString('en-US') + '</b></span><span>' + (endInfo.rec && score ? t('최고 기록!', 'New best!') : t('최고', 'Best') + ' <b>' + best.toLocaleString('en-US') + '</b>') + '</span></span>');
    const again = '<button type="button" data-do="again"' + (endInfo.win ? '' : ' class="main"') + '>' + t('다시 하기', 'Play again') + '</button>', see = '<a href="#games">' + t('게임 보러 가기', 'See the games') + '</a>';
    endButtons(endInfo.win ? '<a class="main" href="' + t('/contact/', '/contact/en/') + '">' + t('문의하기', 'Get in touch') + '</a>' + (L.small || (L.low && L.W < 800) ? '' : see) + again : again + see);
    ui(); swap(endInfo.win ? '' : t('한 판 더 할래', 'one more round, please'), false);
    live_(endInfo.win ? t('모두 깼어요. 점수 ' + score, 'You cleared everything. Score ' + score) : t('끝났어요. 점수 ' + score, 'Game over. Score ' + score));
  }

  function pause(silent) {
    if (mode !== 'play') return;
    ctl.touch = null; ctl.dir = 0; setMode('pause'); B.keep = B.x.x; setPaddle(false); K.show = true; K.home = true; K.pop.x = 0; K.pop.v = 0; K.a = 0;
    say(''); typer = null;
    setReply(t('잠깐 멈췄어요. 한마디 더 해도 돼요.', 'Paused. You can say one more thing.'));
    endButtons('<button type="button" class="main" data-do="resume">' + t('계속하기', 'Resume') + '</button><button type="button" data-do="exit">' + t('나가기', 'Leave') + '</button>');
  }
  function resume(list, text) {
    if (mode !== 'pause') return;
    closeAsk(); setReply(''); endButtons(''); setMode('play');
    const flying = ph === 'press' || ph === 'hop' || ph === 'ready' || ph === 'build' || ph === 'gather' || ph === 'lost' || ph === 'won';
    if (!flying) { setPaddle(true); K.show = false; K.home = false; B.x.t = B.keep; ctl.x = B.keep; }
    if (flying) say(''); else swap(label(), true);
    slowDown(.15, .9); stage.focus({ preventScroll: true });
    if (list) queue = { list, text, t: 0 };
  }

  /* 놀이 중 한마디: 채 안에 타이핑되고 곧바로 바뀐다 */
  function speak(list, text) {
    if (mode === 'pause') { resume(list, text); return; }
    if (mode === 'attract' && ph === 'run') { takeOver(); speak(list, text); return; }
    if (mode !== 'play') { begin(list, text, true); return; }
    queue = { list, text, t: 0 }; /* 공이 도는 중에 타이핑된다(run) */
  }
  function apply(list) {
    const theme = useMods(list); ver++;
    const x = B.x.x, y = L.barY;
    if (theme && S[theme] !== base) { startFlood(x, y, S[theme]); }
    ring(x, y, 24, (S[theme] || base).ball); B.dip.v += 300; B.sq.v += 5; kick(4);
    if (list.indexOf('double') >= 0) doubleBalls(); else showBig('v1.' + ver);
    if (list.indexOf('brick') >= 0) rewind();
    if (list.indexOf('flip') >= 0) { const gone = T.pieces.map(P => P.st === 'gone'); T = buildTitle(T.key, mods.flip); T.pieces.forEach((P, i) => { if (gone[i]) { P.st = 'gone'; P.t = 9; P.py = L.H + 400; mapClear(T, P); } P.G.vr += (rnd() - .5) * 8; P.G.vq += 5; }); }
    if (list.indexOf('jelly') >= 0) T.glyphs.forEach(G => { G.vq += 7 * (rnd() - .3); });
    balls.forEach(b => { b.r = radius(); });
    swap(label(), true); live_(t('적용했어요, 버전 1.', 'Applied, version 1.') + ver);
    [0, 4, 7, 12].forEach((n, i) => beep({ f: 392 * Math.pow(2, n / 12), d: .13, v: .07, at: i * .055 }));
  }
  function doubleBalls() {
    const n = balls.length; if (!n) return;
    for (let i = 0; i < n && balls.length < 16; i++) {
      const b = balls[i], sp = Math.hypot(b.vx, b.vy) || speed(), a = Math.atan2(b.vx, -b.vy), s = .3 + rnd() * .15;
      b.vx = Math.sin(a - s) * sp; b.vy = -Math.cos(a - s) * sp;
      balls.push({ x: b.x, y: b.y, vx: Math.sin(a + s) * sp, vy: -Math.cos(a + s) * sp, r: b.r, a: b.a, tr: [], st: .5 });
      b.st = .5; ring(b.x, b.y, 14, null);
    }
    balls.forEach(fixAngle);
    showBig('×' + balls.length); kick(3 + balls.length * .5);
    const k = Math.log2(balls.length);
    [0, 2, 4, 5].forEach((q, i) => beep({ f: note(q + k * 2), d: .12, v: .075, at: i * .05 }));
  }

  /* ================= 물리 ================= */
  const NS = 22, CS = [], SN = []; for (let i = 0; i < NS; i++) { CS.push(Math.cos(i / NS * TAU)); SN.push(Math.sin(i / NS * TAU)); }
  function fixAngle(b) { const sp = Math.hypot(b.vx, b.vy) || 1; if (Math.abs(b.vy) < sp * .3) { const s = b.vy < 0 ? -1 : 1; b.vy = s * sp * .3; b.vx = Math.sign(b.vx || 1) * Math.sqrt(sp * sp - b.vy * b.vy); } }
  function setSpeed(b) { const sp = Math.hypot(b.vx, b.vy) || 1, w = speed(); b.vx *= w / sp; b.vy *= w / sp; }
  function stepBall(b, h) {
    if (mods.gravity) b.vy += L.H * 1.5 * h;
    const n = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * h / 4)), q = h / n;
    for (let i = 0; i < n; i++) {
      b.x += b.vx * q; b.y += b.vy * q;
      if (b.x < b.r) { b.x = b.r; b.vx = Math.abs(b.vx); wall(b); } else if (b.x > L.W - b.r) { b.x = L.W - b.r; b.vx = -Math.abs(b.vx); wall(b); }
      if (b.y < L.top + b.r) { b.y = L.top + b.r; b.vy = Math.abs(b.vy); wall(b); }
      if (b.y - b.r < T.botY + 6) hitLetters(b);
      if (b.vy > 0) hitBar(b, q);
    }
  }
  function wall(b) { fixAngle(b); b.st = -.16; }
  function hitLetters(b) {
    let nx = 0, ny = 0, cnt = 0, id = 0; const seen = hitLetters.s; seen.length = 0;
    for (let k = 0; k < NS; k++) { const p = mapAt(b.x + CS[k] * b.r, b.y + SN[k] * b.r); if (p) { nx -= CS[k]; ny -= SN[k]; cnt++; seen.push(p); } }
    if (!cnt) return;
    let m = 0; seen.forEach(p => { let c = 0; seen.forEach(q => { if (q === p) c++; }); if (c > m) { m = c; id = p; } });
    const len = Math.hypot(nx, ny); if (len < .01) { nx = 0; ny = 1; } else { nx /= len; ny /= len; }
    const dot = b.vx * nx + b.vy * ny; if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; }
    b.x += nx * 1.6; b.y += ny * 1.6; b.st = -.3;
    if (!mods.gravity) setSpeed(b); fixAngle(b);
    if (dot < 0) strike(T.pieces[id - 1], b, nx, ny);
  }
  hitLetters.s = [];
  function strike(P, b, nx, ny) {
    const G = P.G, sp = Math.hypot(b.vx, b.vy);
    G.vx -= nx * 260; G.vy -= ny * 260; G.vr += ((b.x - P.hx) / (G.w || 1)) * 3.2 * (ny > 0 ? -1 : 1); G.vq += mods.jelly ? 9 : 3.4;
    if (mods.jelly) T.glyphs.forEach(o => { const d = Math.abs(o.x - G.x) + Math.abs(o.y - G.y); if (o !== G && d < T.f * 1.8) o.vq += 4 * (rnd() - .2); });
    combo++; P.flash = RM ? 0 : 1; dry = 0;
    const tied = T.tie && P === T.tie.m && geStands(T) ? T.tie.e : null;
    if (who === 'ai' && mode !== 'play') {
      let out = 0; T.pieces.forEach(p => { if (p.st !== 'on') out++; });
      if (!tied && out < Math.max(2, T.total * .13) && G.parts.filter(p => p.st !== 'on').length < Math.max(1, G.parts.length - 1)) { popOff(P, b, nx, ny); P.st = 'out'; }
    } else {
      (tied ? [P, tied] : [P]).forEach(p => { popOff(p, b, nx, ny); p.st = 'gone'; p.flash = P.flash; hits++; score += 10 * balls.length; }); hudDraw();
      if (--nextTok <= 0 && balls.length < 16 && tokens.length < 2) { nextTok = tokGap(); tokens.push({ x: clamp(P.hx, 40, L.W - 40), y: P.hy, t: 0 }); }
      const left = T.pieces.reduce((n, p) => n + (p.st === 'on' ? 1 : 0), 0);
      if (!left) won();
    }
    burst(b.x - nx * b.r, b.y - ny * b.r, 5, null, 190);
    beep({ f: note(combo), d: .09, v: .07 });
  }
  /* ×2 는 공이 적을수록 자주: 혼자일 때 금방 둘이 된다 */
  const tokGap = () => { const n = balls.length; return L.small ? (n < 2 ? 5 : n < 4 ? 8 : 11) : (n < 2 ? 4 : n < 4 ? 6 : n < 8 ? 8 : 10); };
  function popOff(P, b, nx, ny) {
    mapClear(T, P); const pow = T.f * 1.5;
    P.px = P.hx; P.py = P.hy; P.vx = -nx * pow * .7 + (rnd() - .5) * pow * .7; P.vy = -ny * pow * .35 - pow * (.9 + rnd() * .5); P.rot = 0; P.vr = (rnd() < .5 ? -1 : 1) * (2 + rnd() * 5); P.t = 0; P.bn = 0;
  }
  function hitBar(b, q) {
    const top = barTop(), w = B.w.x;
    if (b.y + b.r < top || b.y + b.r - b.vy * q > top + L.barH * .45 + 6 || Math.abs(b.x - barX()) > w / 2 + b.r * .75) return;
    if (ph === 'run' && mode !== 'play' && runT > demoLen && balls.length) { gather(() => { mods = {}; rewind(); startRecede(); go('recede'); }); return; }
    const off = clamp((b.x - barX()) / (w / 2), -1, 1), sp = speed();
    let a = off * .98 + clamp(b.vx / sp, -1, 1) * .22 + (rnd() - .5) * .06;
    if (mode === 'play') { /* 헛치는 공이 없게: 남은 조각 쪽으로 조금씩 돕는다(적게 남을수록 더). 곧장 안 되면 벽에 튕기는 길도 본다 */
      let n = 0, bt = null, bd = 9;
      T.pieces.forEach(p => { if (p.st === 'on') n++; });
      const far_ = n <= 7 ? 1 : 0;
      T.pieces.forEach(p => {
        if (p.st !== 'on') return;
        for (let i = 0; i <= far_ * 2; i++) for (let j = 0; j <= far_; j++) {
          const dx = (i ? i === 1 ? -p.hx : 2 * L.W - p.hx : p.hx) - b.x, dy = b.y - (j ? 2 * L.top - p.hy : p.hy), k = Math.atan2(dx, Math.max(30, dy)), d = Math.abs(k - a) + (i ? .5 : 0) + (j ? .25 : 0);
          if (Math.abs(k) < 1.08 && d < bd) { bd = d; bt = k; }
        }
      });
      if (bt !== null) a = lerp(a, bt, Math.max(n <= 3 ? .95 : n <= 7 ? .8 : n <= 13 ? .5 : .22, clamp((dry - 1) * .45, 0, .85))); /* 한동안 못 맞혔으면 더 */
    }
    a = clamp(a, -1.13, 1.13);
    const v = mods.gravity ? Math.sqrt(2 * L.H * 1.5 * (L.barY - L.top)) * 1.02 : sp;
    b.vx = Math.sin(a) * v * (mods.gravity ? .6 : 1); b.vy = -Math.cos(a) * v; b.y = top - b.r; b.st = -.34;
    B.dip.v += 210; B.sq.v += 2.6; combo = 0; aim = (rnd() - .5) * 1.3;
    beep({ f: 210, to: 150, d: .07, v: .09, type: 'sine' });
  }
  let aim = 0, dry = 0; const demoLen = 7.4;

  function steer(h) {
    const lim = B.w.x / 2;
    if (who === 'ai' || bot) {
      let pick = null, bt = 9;
      balls.forEach(b => { if (b.vy <= 0) return; const tt = (L.barY - b.r - b.y) / b.vy; if (tt >= -.05 && tt < bt) { bt = tt; pick = b; } });
      let tx = L.W / 2 + Math.sin(now * .9) * L.W * .08;
      if (pick) { let x = pick.x + pick.vx * Math.max(0, bt); const a = pick.r, w = L.W - pick.r; for (let i = 0; i < 4; i++) { if (x < a) x = 2 * a - x; else if (x > w) x = 2 * w - x; } tx = x - aim * lim * .8; }
      else if (balls[0]) tx = lerp(tx, balls[0].x, .5);
      if (bot && tokens.length && (!pick || bt > .5)) tx = tokens[0].x;
      if (bot === 'human') { hum.t -= h; if (hum.t <= 0) { hum.t = .15 + rnd() * .15; hum.x = tx + (rnd() + rnd() + rnd() - 1.5) * lim * (.5 + Math.min(1.2, bt === 9 ? 1.2 : bt * 1.6)); } tx = hum.x; }
      const max = bot ? botSpeed : L.W * 1.5;
      B.x.t = clamp(tx, lim + 6, L.W - lim - 6);
      B.x.x += clamp((B.x.t - B.x.x) * Math.min(1, h * (bot ? 9 : 13)), -max * h, max * h); B.x.v = 0;
    } else {
      if (ctl.dir) ctl.x += ctl.dir * (L.tight ? 620 : 1150) * h / Math.max(.5, slow);
      ctl.x = clamp(ctl.x, lim + 4, L.W - lim - 4);
      const hr = h / slow, px = B.x.x; B.x.x += (ctl.x - B.x.x) * (1 - Math.exp(-hr * (slowD > 0 ? lerp(11, 34, slowT / slowD) : 34))); B.x.v = (B.x.x - px) / hr; B.x.t = ctl.x; /* 느린 동안에도 채는 손을 바로 따라온다 */
    }
  }
  let botSpeed = 900; const hum = { t: 0, x: 0 };

  function won() {
    const last = stageI >= STAGES.length - 1; score += 100 * (stageI + 1); hudDraw(); go('won'); tokens = []; slowDown(.3, .75); queue = null;
    [0, 4, 7, 12, 16].forEach((n, i) => beep({ f: 523 * Math.pow(2, n / 12), d: .22, v: .07, at: i * .07 }));
    burst(L.W / 2, (T.topY + T.botY) / 2, 26, null, 520); kick(7);
    after = () => {
      if (last) { finish(true); return; }
      stageI++; ver++;
      gather(() => { go('build'); assemble(STAGES[stageI], .95); showBig('v1.' + ver); live_(t('다음 문장, 버전 1.', 'Next line, version 1.') + ver); });
    };
  }
  function lost() {
    lives--; hudDraw(); combo = 0; tokens = []; kick(4);
    beep({ f: 300, to: 110, d: .3, v: .1, type: 'sine' });
    if (lives <= 0) { go('dying'); return; }
    if (lives === 1) warm('over');
    go('lost'); typer = null; swap(t('한 번 더!', 'Again!'), true); B.w.t = L.padW + L.R0 * 2 + 10; K.show = true; K.home = true; K.a = 0; K.pop.x = 0; K.pop.v = 0;
  }

  /* ================= 매 순간 ================= */
  function update(dt) {
    if (!ready || !visible) return;
    now += dt;
    /* 입력창·단추의 탄력은 멈춤 중에도 산다 */
    for (let n = Math.ceil(dt * 240), h = dt / n, i = 0; i < n; i++) {
      step(B.w, h); step(B.dip, h); step(B.sq, h); step(K.pop, h); step(K.sq, h);
      if (!B.paddle) step(B.x, h);
    }
    if (flood.on) {
      flood.t += dt; const k = Math.min(1, flood.t / flood.d);
      if (flood.out) { flood.x = homeX(); flood.y = homeY(); flood.r = flood.max * (1 - inCubic(k) * .86 - k * .14); } else flood.r = flood.max * outCubic(k);
      if (k >= 1) { flood.on = false; if (flood.out) { root.classList.toggle('is-paper', !scrolled); K.pop.v += 7; B.sq.v += 3; } else base = flood.inner; theme(); }
    }
    rolling(dt);
    const hide = mode === 'play' || mode === 'pause' || mode === 'over' || T.key !== 'title';
    subA = clamp(subA + (hide ? -dt * 5 : dt * 3), 0, 1);
    if (mode === 'pause') { effects(dt); return; } /* 공과 글자는 얼고, 튀던 불꽃과 고리만 마저 사그라든다 */

    if (slowD > 0) { slowT += dt; const k = Math.min(1, slowT / slowD); slow = lerp(slowDown.k, 1, k * k); if (k >= 1) { slow = 1; slowD = 0; } }
    dt *= slow; pt += dt;
    if (mode === 'play') { playT += dt; if (B.paddle && ph === 'run') B.w.t = padW(); }
    if (typer) { typer.t += dt * (typer.rush ? 3.2 : 1); while (typer.i < typer.at.length && typer.at[typer.i] <= typer.t) { roll = null; sayY = 0; put(typer.st[typer.i], !!typer.mid); typer.i++; } if (typer.i >= typer.at.length) typer.on = false; }
    letters(dt); effects(dt);

    if (ph === 'enter') { if (pt > .3) nextDemo(); }
    else if (ph === 'type') {
      if (asking) { pt = 0; return; }
      if (!typer.on) { nextTheme = useMods(prompt.m, true) || 'brick'; go('ready'); pt = mode === 'intro' ? .26 : 0; }
    }
    else if (ph === 'ready') { if (typer && typer.on) pt = Math.min(pt, .3); if (asking && mode !== 'play') pt = 0; if (pt > .5) { if (built()) pressNow(nextTheme, who); } }
    else if (ph === 'press') { if (B.paddle) steer(dt); press(); } /* 공을 놓친 뒤 다시 튀어 오르는 동안에도 채는 손을 따라온다 */
    else if (ph === 'hop') { if (B.paddle) steer(dt); hop(dt); }
    else if (ph === 'run') { if (noted && pt > 1.5) { noted = false; if (mode === 'play') setReply(''); } run(dt); }
    else if (ph === 'won') { run(dt, true); if (pt > .5) { const f = after; after = null; f(); } }
    else if (ph === 'lost') { steer(dt); if (pt > .75) pressNow(null, 'user'); }
    else if (ph === 'dying') { steer(dt); if (pt > .6) finish(false); }
    else if (ph === 'gather') gathering(dt);
    else if (ph === 'recede') { if (!flood.on) { if (after && mode === 'over') { const f = after; after = null; f(); } else go('rest'); } }
    else if (ph === 'rest') { if (asking) pt = 0; if (pt > 1.1 && built()) toPaperIdle(); }
    else if (ph === 'build') { if (!built()) pt = 0; else if (pt > .2) { T.pieces.forEach(P => mapFill(T, P)); pressNow(STAGE_SKIN[stageI] && !themed() ? STAGE_SKIN[stageI] : null, 'user'); } }
    else if (ph === 'end') { if (!endShown && pt > .2 && !(typer && typer.on)) showEnd(); /* 문장을 다 치자마자 다시 하기를 내준다(글자는 아직 날아오는 중) */ if (pt > 25 && !asking) { exitPlay(); } if (asking) pt = 1; }
  }
  const themed = () => mods.ball || mods.jelly || base === S.rainbow;

  function press() {
    const k = Math.min(1, pt / .15);
    K.sx = 1 + .16 * Math.sin(k * Math.PI * .5); K.sy = 1 - .3 * Math.sin(k * Math.PI * .5);
    B.dip.t = 5;
    if (k >= 1) {
      B.dip.t = 0; B.dip.v -= 260; go('hop');
      const ha = clamp((L.barY - T.botY) * .92, 110, 210), dy = L.barH / 2 + radius(), hf = Math.max(20, ha - dy);
      hop.T = .62; hop.g = Math.pow((Math.sqrt(2 * ha) + Math.sqrt(2 * hf)) / hop.T, 2); hop.v = -Math.sqrt(2 * hop.g * ha);
      hop.x0 = homeX(); hop.y0 = homeY(); K.home = false; K.air = true; hop.cv = false; hop();
      beep({ f: 300, to: 760, d: .16, v: .1 });
    }
  }
  function hop() {
    const q = Math.min(pt, hop.T), k = q / hop.T;
    const tx = clamp(barX() + (who === 'ai' ? -B.w.x * .16 : -B.w.x * .12), 30, L.W - 30);
    const x = lerp(hop.x0, tx, k), y = hop.y0 + hop.v * q + .5 * hop.g * q * q, vx = hop.vx = (tx - hop.x0) / hop.T, vy = hop.vy = hop.v + hop.g * q;
    const st = clamp(Math.abs(vy) / 3400, 0, .26);
    K.x = x; K.y = y; K.r = lerp(L.R0, radius(), clamp((k - .12) / .6, 0, 1));
    K.dir = Math.atan2(vy, vx); K.st = lerp(-.24, st, clamp(pt / .075, 0, 1)); K.sx = K.sy = 1;
    const want = Math.atan2(vx, -vy); K.a = k < .2 ? want * k / .2 : want;
    if (!hop.cv && y + L.R0 < barTop() - 3) { hop.cv = true; K.show = K.air = false; }   /* 입력창을 완전히 벗어난 순간부터 캔버스가 그린다 */
    if (pt >= hop.T) land(x);
  }

  function run(dt, calm) {
    runT += dt; dry += dt;
    if (mode === 'attract' && prompt.m[0] === 'double' && demoDoubles < 3 && runT > .75 + demoDoubles * 1.15) { demoDoubles++; doubleBalls(); }
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) {
      steer(h);
      for (let j = balls.length - 1; j >= 0; j--) { const b = balls[j]; if (!b) continue; stepBall(b, h); if (ph !== 'run' && !calm) return; if (b.y - b.r > L.H + 10) balls.splice(j, 1); }
    }
    tokens.forEach(o => { o.t += dt; o.y += (o.t < .3 ? -60 : L.H * .27) * dt; });
    for (let i = tokens.length - 1; i >= 0; i--) {
      const o = tokens[i], r = L.tight ? 17 : 21;
      if (o.y + r > barTop() && o.y - r < L.barY + L.barH && Math.abs(o.x - barX()) < B.w.x / 2 + r) { tokens.splice(i, 1); doubleBalls(); B.dip.v += 260; }
      else if (o.y > L.H + 40) tokens.splice(i, 1);
    }
    if (queue && !calm) { if (!queue.t) { typer = typing(queue.text, .32); typer.mid = true; } queue.t += dt; if (queue.t > .42) { const q = queue; queue = null; typer = null; apply(q.list); } }
    if (!balls.length && !calm && ph === 'run') { if (mode === 'play') lost(); else gather(() => { mods = {}; rewind(); startRecede(); go('recede'); }); }
  }

  function gathering(dt) {
    if (gat.end) { if (pt > gat.end + .14) { const f = after; after = null; if (f) f(); } return; }
    if (!gat.t0) {
      const k = Math.min(1, pt / gat.T);
      balls.forEach(b => {
        const o = b.g, x = herm(k, o.x, o.vx * gat.T, gat.x, gat.vx * gat.T), y = herm(k, o.y, o.vy * gat.T, gat.y, 0);
        b.vx = (x - b.x) / Math.max(dt, .001); b.vy = (y - b.y) / Math.max(dt, .001); b.x = x; b.y = y;
      });
      if (k < 1) return;
      balls.slice(1).forEach(b => wisps.push(b)); balls.length = 1;
      const b = balls[0]; b.x = gat.x; b.y = gat.y; b.vx = gat.vx; b.vy = 0; b.plain = 1; gat.t0 = pt; gat.a = Math.atan2(Math.sin(b.a), Math.cos(b.a));
      if (gat.n > 1 || mods.ball) { ring(b.x, b.y, 24, null); burst(b.x, b.y, Math.min(16, 5 + gat.n), null, 240); }
      if (gat.n > 1) [0, 4, 7].forEach((n, i) => beep({ f: 523 * Math.pow(2, n / 12), d: .12, v: .06, at: i * .02 }));
      return;
    }
    /* 떨어지기: 옆으로는 등속, 아래로는 가속. 입력창에 닿기 직전부터 진짜 단추가 이어받는다 */
    const k = Math.min(1, (pt - gat.t0) / DROP), hx = homeX(), hy = homeY(), x = lerp(gat.x, hx, k), y = lerp(gat.y, hy, k * k);
    const vx = (hx - gat.x) / DROP, vy = 2 * k * (hy - gat.y) / DROP, r = lerp(radius(), L.R0, k), a = gat.a * (1 - inOut(k)), st = .07 * (1 - k) + clamp(vy / 3400, 0, .2), b = balls[0];
    if (b) {
      b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.r = r; b.a = a; b.st = st - .07;
      if (y + r * 1.2 + vy * Math.max(dt, 1 / 60) > barTop() - 3) { wisps.push(b); balls = []; K.show = K.air = true; K.home = false; K.pop.x = 1; K.pop.v = 0; }
    }
    if (K.air) { K.x = x; K.y = y; K.r = r; K.a = a; K.dir = Math.atan2(vy, vx); K.st = st; }
    if (k >= 1) { K.air = false; K.home = true; K.show = true; K.a = 0; K.sq.v += 11; B.dip.v += 330; B.sq.v += 2.4; gat.end = pt; beep({ f: 392, to: 262, d: .1, v: .09, type: 'sine' }); }
  }

  function letters(dt) {
    const h = Math.min(dt, 1 / 60), jl = mods.jelly;
    T.glyphs.forEach(G => {
      G.vx += (-340 * G.ox - 20 * G.vx) * h; G.ox += G.vx * h; G.vy += (-340 * G.oy - 20 * G.vy) * h; G.oy += G.vy * h;
      G.vr += (-260 * G.rot - 15 * G.vr) * h; G.rot += G.vr * h;
      G.vq += (-(jl ? 190 : 420) * G.sq - (jl ? 5 : 17) * G.vq) * h; G.sq += G.vq * h;
      /* 거의 멎으면 딱 0 으로: 아주 조금 돌아간 채로 남으면 세로획 가장자리에 계단이 보인다 */
      if (Math.abs(G.ox) < .12 && Math.abs(G.vx) < 3) G.ox = G.vx = 0; if (Math.abs(G.oy) < .12 && Math.abs(G.vy) < 3) G.oy = G.vy = 0;
      if (Math.abs(G.rot) < .004 && Math.abs(G.vr) < .08) G.rot = G.vr = 0; if (!jl && Math.abs(G.sq) < .012 && Math.abs(G.vq) < .25) G.sq = G.vq = 0;
      if (G.born < 1) G.born = Math.min(1, G.born + (ph === 'enter' && pt < G.n * .028 ? 0 : dt / .42));
    });
    T.pieces.forEach(P => fly(P, dt));
    loose = loose.filter(P => { fly(P, dt); return P.py < L.H + 200; });
  }
  function fly(P, dt) {
    if (P.flash > 0) P.flash = Math.max(0, P.flash - dt * 9);
    if (P.st === 'on') return;
    P.t += dt;
    if (P.st === 'back') {
      if (P.t < 0) return;
      let k;
      if (P.grow) { /* 입력창에서 튀어 오른다: 빠르게 솟고 살짝 넘쳤다가 앉는다 */
        k = Math.min(1, P.t / .56); const e = outCubic(k), u = k - 1;
        if (P.grow === 1) { P.grow = 2; if (P === P.G.parts[0]) { B.dip.v += 60; } }
        P.px = lerp(P.fx, P.hx, e); P.py = lerp(P.fy, P.hy, 1 + 2.2 * u * u * u + 1.2 * u * u); P.rot = P.fr * (1 - e); P.sc = lerp(P.s0, 1, Math.min(1, e * 1.12));
      } else {
        k = Math.min(1, P.t / .5); const e = inOut(k);
        P.px = lerp(P.fx, P.hx, e); P.py = lerp(P.fy, P.hy, e) - Math.sin(k * Math.PI) * 30; P.rot = P.fr * (1 - e);
      }
      if (k >= 1) {
        if (ph !== 'build') { if (balls.some(b => Math.abs(b.x - P.hx) < P.w / 2 + b.r + 4 && Math.abs(b.y - P.hy) < P.h / 2 + b.r + 4)) { P.t = P.grow ? .56 : .5; return; } mapFill(T, P); }
        P.st = 'on'; P.G.vq += 2.6; P.G.vy += 40;
        if (P.grow && P.G.parts.every(p => p.st === 'on')) beep({ f: note(P.G.n), d: .08, v: .045 });
        P.grow = 0;
      }
      return;
    }
    if (P.t > 6) return;
    P.vy += (P.st === 'out' ? 1500 : 1900) * dt; P.px += P.vx * dt; P.py += P.vy * dt; P.rot += P.vr * dt;
    if (P.st === 'gone' && P.vy > 0 && P.bn < 2 && B.paddle && P.py + P.h * .4 > barTop() && P.py < L.barY + 20 && Math.abs(P.px - barX()) < B.w.x / 2 + P.w * .3) { P.bn++; P.vy *= -.5; P.py = barTop() - P.h * .4; P.vx += (P.px - barX()) * 2.2; P.vr = -P.vr * 1.3; B.dip.v += 70; }
    if (P.st === 'out' && P.t > .62) toBack(P, 0);
  }
  function effects(dt) {
    balls.forEach(b => {
      b.st += (0 - b.st) * Math.min(1, dt * 13);
      const w = Math.atan2(b.vx, -b.vy); let d = w - b.a; d = Math.atan2(Math.sin(d), Math.cos(d)); b.a += d * Math.min(1, dt * 26);
      b.tk = (b.tk || 0) + dt; if (b.tk > 1 / 75) { b.tk = 0; b.tr.push(b.x, b.y); if (b.tr.length > 20) b.tr.splice(0, 2); }
    });
    for (let i = wisps.length - 1; i >= 0; i--) { const b = wisps[i]; b.tk = (b.tk || 0) + dt; while (b.tk > 1 / 75) { b.tk -= 1 / 75; b.tr.splice(0, 2); } if (b.tr.length < 6) wisps.splice(i, 1); }
    for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.t += dt; if (p.t > p.d) { sparks.splice(i, 1); continue; } p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > .45) rings.splice(i, 1); }
    if (big) { big.t += dt; if (big.t > 1.05) big = null; }
    if (shake.a > 0) { shake.t += dt; shake.a = Math.max(0, shake.a - dt * 26); }
  }

  /* ================= 그리기 ================= */
  const ARROW = new Path2D('M24 34.5V14.2M14.8 23.2 24 14l9.2 9.2');
  let stars = null, dbg = false, force = null; const PLAIN = { plain: 1 };
  function paint(s) {
    g.fillStyle = s.bg; g.fillRect(-20, -20, L.W + 40, L.H + 40);
    if (s.stars) {
      if (!stars) { const r = rng(7); stars = []; for (let i = 0; i < (L.small ? 34 : 70); i++) stars.push([r() * L.W, r() * L.H, 1 + r() * 1.8, r() * TAU]); }
      g.fillStyle = '#fff3cf'; stars.forEach(o => { g.globalAlpha = .35 + .35 * Math.sin(now * 1.7 + o[3]); g.beginPath(); g.arc(o[0], o[1], o[2], 0, TAU); g.fill(); }); g.globalAlpha = 1;
    }
    if (big) {
      const k = Math.min(1, big.t / .28), sc = RM ? 1 : .72 + .28 * outBack(k), px = Math.min(L.H * .78, L.W * (big.s.length > 2 ? .42 : .56));
      g.save(); g.globalAlpha = clamp((1.05 - big.t) / .3, 0, 1); g.translate(L.W / 2, L.H * .54); g.scale(sc, sc);
      g.font = FONT(px); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = s.soft; g.fillText(big.s, 0, px * .36); g.restore();
    }
    /* 글자 */
    const col = (G, P) => dbg && P ? S.rainbow.many[P.id % 6] : P && P.flash > .35 ? s.ball : s.many ? s.many[G.n % s.many.length] : s.fg;
    T.glyphs.forEach(G => {
      const whole = G.parts.every(P => P.st === 'on'), any = G.parts.some(P => P.st === 'on');
      if (!any) return;
      const b = G.born < 1 ? outBack(G.born) : 1; if (b <= 0) return;
      const wob = mods.jelly && !RM ? Math.sin(now * 5 + G.ph) * .035 : 0, q = clamp(G.sq * .06, -.3, .3) + wob;
      g.save(); g.translate(G.x + G.w / 2 + G.ox, G.y + G.h + G.oy + (1 - b) * T.f * .28);
      if (G.rot || q) { g.rotate(G.rot * .16); g.transform(1 + q, 0, mods.jelly ? wob * 1.6 + G.sq * .05 : 0, 1 - q, 0, 0); }
      if (G.born < 1) g.globalAlpha = clamp(G.born * 3, 0, 1);
      if (G.up) { g.translate(0, -G.h); g.scale(-1, -1); }
      const ax = -(G.x + G.w / 2), ay = -(G.y + G.h);
      if (whole && !dbg && !G.parts.some(P => P.flash > .35)) g.drawImage(tint(G.img, col(G)), -G.w / 2, -G.h, G.w, G.h);
      else G.parts.forEach(P => { if (P.st === 'on') g.drawImage(tint(P.img, col(G, P)), P.x + ax, P.y + ay, P.w, P.h); });
      g.restore();
    });
    const loosePiece = P => {
      if (P.st === 'on' || (P.st === 'back' && P.t < 0 && P.grow) || P.py > L.H + 160 || P.t > 6) return;
      const k = P.grow ? P.sc : 1, a = veil(P, k); if (a <= .01) return;
      g.save(); g.globalAlpha = a; g.translate(P.px, P.py); g.rotate(P.rot + (P.up ? Math.PI : 0)); g.scale(k, k); g.drawImage(tint(P.img, col(P.G, P)), -P.w / 2, -P.h / 2, P.w, P.h); g.restore();
    };
    T.pieces.forEach(loosePiece); loose.forEach(loosePiece);
    sparks.forEach(p => { const k = 1 - p.t / p.d; g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.col || s.fg; g.fillRect(-p.s * k, -p.s * k, p.s * 2 * k, p.s * 2 * k); g.restore(); });
    rings.forEach(o => { const k = o.t / .45; g.strokeStyle = o.col || s.ball; g.lineWidth = (L.tight ? 5 : 7) * (1 - k); g.beginPath(); g.arc(o.x, o.y, o.r + outCubic(k) * (L.tight ? 46 : 74), 0, TAU); g.stroke(); });
    tokens.forEach(o => token(s, o));
    wisps.forEach(b => { trail(s, b, true); }); balls.forEach(b => { trail(s, b); }); balls.forEach(b => { ball(s, b.x, b.y, b.r, b.a, Math.atan2(b.vy, b.vx), b.st + (RM ? 0 : .07), b); });
    if (force ? force === 'cv' : ph === 'hop' && hop.cv) ball(s, K.x, K.y, K.r, K.a, K.dir, K.st, ph === 'hop' ? null : PLAIN);
  }
  /* 꼬리: 지나온 점을 하나의 매끈한 띠로 이어 한 번에 채운다(빨라도 끊긴 점으로 보이지 않게) */
  function trail(s, b, loose_) {
    const n = b.tr.length / 2; if (n < 3) return;
    const fat = loose_ ? Math.min(1, n / 9) : 1;
    g.fillStyle = s.ball; g.globalAlpha = .34; g.beginPath();
    let ox = 0, oy = 0, or = 0; const end = loose_ ? n : n + 1;
    for (let i = 0; i < end; i++) {
      const x = i < n ? b.tr[i * 2] : b.x, y = i < n ? b.tr[i * 2 + 1] : b.y, r = b.r * (.08 + .82 * i / end) * fat;
      if (i) {
        const dx = x - ox, dy = y - oy, d = Math.hypot(dx, dy);
        if (d > .5) { const nx = -dy / d, ny = dx / d; g.moveTo(ox - nx * or, oy - ny * or); g.lineTo(x - nx * r, y - ny * r); g.lineTo(x + nx * r, y + ny * r); g.lineTo(ox + nx * or, oy + ny * or); g.closePath(); }
      }
      g.moveTo(x + r, y); g.arc(x, y, r, 0, TAU); ox = x; oy = y; or = r;
    }
    g.fill(); g.globalAlpha = 1;
  }
  function ball(s, x, y, r, a, dir, st, b) {
    const kind = b && b.plain ? null : mods.ball;
    g.save(); g.translate(x, y);
    if (st) { g.rotate(dir); g.scale(1 + st, 1 / (1 + st)); g.rotate(-dir); }
    if (kind === 'cat' && s !== S.paper) {
      g.rotate(clamp(Math.sin(a) * .5, -.5, .5)); const q = r * 1.12;
      g.fillStyle = s.ball; g.beginPath(); g.moveTo(-q * .94, -q * .25); g.lineTo(-q * .8, -q * 1.32); g.lineTo(-q * .12, -q * .9); g.lineTo(q * .12, -q * .9); g.lineTo(q * .8, -q * 1.32); g.lineTo(q * .94, -q * .25); g.fill();
      g.beginPath(); g.arc(0, 0, q, 0, TAU); g.fill();
      g.strokeStyle = g.fillStyle = s.arrow; g.lineWidth = q * .13; g.lineCap = g.lineJoin = 'round';
      g.beginPath();
      if (st < -.08) { g.moveTo(-q * .6, -q * .02); g.lineTo(-q * .38, -q * .22); g.lineTo(-q * .16, -q * .02); g.moveTo(q * .16, -q * .02); g.lineTo(q * .38, -q * .22); g.lineTo(q * .6, -q * .02); g.stroke(); }
      else { g.arc(-q * .38, -q * .08, q * .13, 0, TAU); g.arc(q * .38, -q * .08, q * .13, 0, TAU); g.fill(); }
      g.beginPath(); g.moveTo(-q * .2, q * .3); g.quadraticCurveTo(-q * .1, q * .48, 0, q * .3); g.quadraticCurveTo(q * .1, q * .48, q * .2, q * .3); g.stroke();
      g.lineWidth = q * .07; g.beginPath(); [-1, 1].forEach(d => { g.moveTo(d * q * .66, q * .2); g.lineTo(d * q * 1.18, q * .1); g.moveTo(d * q * .66, q * .36); g.lineTo(d * q * 1.14, q * .44); }); g.stroke();
    } else {
      g.fillStyle = s.ball; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      if (kind === 'moon' && s !== S.paper) { g.fillStyle = '#e3cf94'; [[-.35, -.3, .24], [.36, .02, .17], [-.08, .46, .2]].forEach(c => { g.beginPath(); g.arc(c[0] * r, c[1] * r, c[2] * r, 0, TAU); g.fill(); }); }
      else { g.rotate(a); g.scale(r / 24, r / 24); g.translate(-24, -24); g.strokeStyle = s.arrow; g.lineWidth = 5; g.lineCap = g.lineJoin = 'round'; g.stroke(ARROW); }
    }
    g.restore();
  }
  function token(s, o) {
    const r = L.tight ? 17 : 21, w = r * 3.1, k = outBack(clamp(o.t / .25, 0, 1));
    g.save(); g.translate(o.x, o.y); g.rotate(Math.sin(o.t * 5) * .1); g.scale(k, k);
    g.fillStyle = s.ball; g.beginPath(); g.roundRect ? g.roundRect(-w / 2, -r, w, r * 2, r) : g.rect(-w / 2, -r, w, r * 2); g.fill();
    g.fillStyle = s.arrow; g.font = FONT(r * 1.36); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText('×2', 0, r * .47); g.restore();
  }

  const css = (el, k, v) => { const c = el._c || (el._c = {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } };
  function render() {
    if (!ready || !visible) return;
    const d = L.dpr, sx = shake.a > .05 ? Math.sin(shake.t * 71) * shake.a : 0, sy = shake.a > .05 ? Math.cos(shake.t * 57) * shake.a : 0;
    g.setTransform(d, 0, 0, d, sx * d, sy * d);
    paint(base);
    if (flood.on && flood.r > 0) { g.save(); g.beginPath(); g.arc(flood.x, flood.y, flood.r, 0, TAU); g.clip(); paint(flood.inner); g.restore(); }

    /* 입력창 = 채 */
    const w = Math.max(90, B.w.x), q = clamp(B.sq.x * .035, -.18, .18);
    css(bar, 'width', w.toFixed(1) + 'px');
    css(bar, 'transform', 'translate3d(' + (barX() - w / 2).toFixed(2) + 'px,' + (L.barY + B.dip.x).toFixed(2) + 'px,0) scale(' + (1 + q).toFixed(4) + ',' + (1 - q * 1.6).toFixed(4) + ')');
    const caret = !B.paddle && !saidC && !(roll && !roll.set) && !asking && (typer && typer.on || Math.sin(now * 6.2) > -.2) && mode !== 'pause' && ph !== 'end';
    css(sayC, 'opacity', caret ? '1' : '0');
    css(sayT, 'transform', sayY ? 'translateY(' + (sayY * L.barH * .8).toFixed(1) + 'px)' : 'none');
    css(slot, 'opacity', B.paddle ? clamp((w - B.w.t * 1.15) / (L.barW - B.w.t * 1.15), 0, 1).toFixed(2) : '1');

    /* 보내기 단추 */
    const dom = force ? force === 'dom' : K.show;
    css(send, 'visibility', dom ? 'visible' : 'hidden');
    if (dom) {
      let x, y, r = L.R0, tf;
      if (K.air || force) { x = K.x; y = K.y; r = K.r; const s = 1 + K.st; tf = ' rotate(' + K.dir.toFixed(4) + 'rad) scale(' + (s * r / L.R0).toFixed(4) + ',' + (r / L.R0 / s).toFixed(4) + ') rotate(' + (K.a - K.dir).toFixed(4) + 'rad)'; }
      else { x = homeX(); y = homeY(); const p = Math.max(0, K.pop.x), z = clamp(K.sq.x, -.35, .35), a = (ph === 'press' ? K.sx : 1) * (1 + z * .6), b = (ph === 'press' ? K.sy : 1) * (1 - z); tf = ' scale(' + (p * a).toFixed(4) + ',' + (p * b).toFixed(4) + ')'; y += L.R0 * (1 - b) * .5; }
      css(send, 'transform', 'translate3d(' + (x - L.R0).toFixed(2) + 'px,' + (y - L.R0).toFixed(2) + 'px,0)' + tf);
      const s = flood.on && flood.out && flood.r > L.R0 * 1.3 ? flood.inner : base;
      css(send, 'background', s.ball); css(send, 'color', s.arrow);
      /* 흰 공은 흰 입력창 안에서 안 보이므로, 입력창에 잠긴 만큼만 테두리가 생긴다(공중에서는 없음 → 캔버스 공과 같다) */
      const edge = lum(s.ball) > .8 ? clamp((y + r - barTop()) / (r * 2), 0, 1) * 2.5 : 0;
      css(send, 'boxShadow', edge ? 'inset 0 0 0 ' + edge.toFixed(2) + 'px ' + s.arrow : 'none');
    }
    /* 부제는 놀이 동안 비켜난다 */
    css(elSub, 'opacity', subA.toFixed(2)); css(elSub, 'visibility', subA < .01 ? 'hidden' : 'visible');
    css(fine, 'opacity', L.low ? (replyHTML ? 0 : subA).toFixed(2) : '1');
    if (replyHTML) { const rw = Math.min(560, L.W - L.m * 2); css(reply, 'width', rw + 'px'); css(reply, 'transform', 'translate(' + (L.low ? L.m : (L.W - rw) / 2).toFixed(1) + 'px,' + (L.barY - reply.offsetHeight - (L.low ? 8 : L.small ? 12 : 16)).toFixed(1) + 'px)'); }
    if (!flips) collectFlips();
    flips.forEach(o => { const s = schemeAt(o.x, o.y); if (s !== o.s) { o.s = s; o.f(o.el, s); } });
  }
  function theme() { root.style.backgroundColor = base.bg; if (themeMeta) themeMeta.content = base.bg; } /* 눕힌 아이폰의 노치 옆 띠도 같은 색 */

  /* ================= 입력 ================= */
  function openAsk() { if (asking || B.paddle) return; asking = true; ask.value = ''; bar.classList.add('is-typing'); stage.classList.add('asking'); if (mode !== 'pause' && mode !== 'over') { typer = null; say(''); if (ph === 'ready') go('type'); if (mode !== 'play' && ph === 'type') { go('rest'); } } flips = null; }
  function closeAsk() { if (document.activeElement === ask) ask.blur(); asking = false; bar.classList.remove('is-typing'); stage.classList.remove('asking'); flips = null; }
  ask.addEventListener('focus', openAsk);
  ask.addEventListener('blur', () => { if (!ask.value.trim()) closeAsk(); });
  ask.addEventListener('input', () => { if (replyHTML && mode !== 'pause') setReply(''); });
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (B.paddle) return;
    const v = asking ? ask.value.trim() : '';
    if (!v) { if (mode === 'pause') resume(); else if (mode === 'play') return; else if (mode === 'over') again(); else begin(prompt.m, ''); backUp(); return; }
    const list = parse(v);
    if (!list.length || (list.other && mode === 'pause')) {
      setReply(t('그건 아직 못 만들어요. ', 'Can’t build that one yet. ') + '<a href="mailto:contact@doubleupstudio.com?subject=' + encodeURIComponent(t('게임 아이디어: ', 'Game idea: ') + v) + '">' + t('같이 만들어 볼까요?', 'Want to make it together?') + '</a>');
      B.sq.v += 5; ask.select(); return;
    }
    if (mode === 'pause') resume(list, v); else begin(list, v, false, list.other ? t('그 게임은 아직이에요. 대신 벽돌깨기로 보여 드릴게요.', 'Can’t build that one yet. Here’s a brick breaker instead.') : '');
    backUp();
  });
  /* 화상 키보드가 밀어 올린 화면을 되돌린다 */
  function backUp() { if (window.scrollY > 0 && window.scrollY < L.H * .6) window.scrollTo({ top: 0, behavior: 'auto' }); }

  /* 다시 하기: 이미 적혀 있는 '한 판 더 할래' 를 그대로 보낸다(없으면 빠르게 친다) */
  function again() { const s = t('한 판 더 할래', 'one more round, please'); begin(['brick'], s, saidText !== s); }

  let dragMoved = false;
  stage.addEventListener('click', e => {
    if (dragMoved) { dragMoved = false; e.preventDefault(); return; }
    if (e.target.closest('.site-nav')) return;
    const b = e.target.closest('button,a,input,label');
    if (b) {
      if (b.dataset.i) { const c = CHIPS[+b.dataset.i]; speak([c.m], c[LANG]); }
      else if (b.dataset.do === 'again') again();
      else if (b.dataset.do === 'resume') resume();
      else if (b.dataset.do === 'exit') exitPlay();
      return;
    }
    if (e.target.closest('.bar')) { if (!B.paddle) ask.focus(); return; }
    startAny(e.clientX - stage.getBoundingClientRect().left, e);
  });
  function startAny(x) {
    if (mode === 'attract' && ph === 'run') takeOver(x);
    else if ((mode === 'attract' || mode === 'intro') && !asking && (ph === 'type' || ph === 'ready' || ph === 'enter' || ph === 'rest' || ph === 'still')) { if (ph === 'rest' || ph === 'enter') nextDemo(); begin(prompt.m, ''); }
  }
  let pre = null; /* 시연 중 옆으로 밀면 그 손가락 그대로 이어받는다(세로로 밀면 평소처럼 스크롤) */
  stage.addEventListener('pointerdown', e => {
    dragMoved = false;
    pre = mode === 'attract' && ph === 'run' && e.pointerType !== 'mouse' && !e.target.closest('a') ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
    if (mode !== 'play' || e.pointerType === 'mouse' || ctl.touch) return;
    ctl.touch = { id: e.pointerId, x: e.clientX, from: ctl.x };
  });
  window.addEventListener('pointermove', e => {
    if (pre && pre.id === e.pointerId && mode === 'attract' && ph === 'run') {
      const dx = Math.abs(e.clientX - pre.x); if (dx > 12 && dx > Math.abs(e.clientY - pre.y) * 1.8) { takeOver(); ctl.touch = { id: e.pointerId, x: e.clientX, from: ctl.x }; dragMoved = true; }
    }
    if (mode !== 'play') return;
    if (e.pointerType === 'mouse') { const r = stage.getBoundingClientRect(); if (e.clientY < r.bottom) { ctl.x = e.clientX - r.left; stage.classList.add('mouse'); } return; }
    const o = ctl.touch; if (!o || o.id !== e.pointerId) return;
    const dx = e.clientX - o.x; if (Math.abs(dx) > 7) dragMoved = true;
    ctl.x = clamp(o.from + dx * 1.3, B.w.x / 2, L.W - B.w.x / 2);
  });
  const lift = e => { if (mode === 'play') unlock(); pre = null; if (ctl.touch && ctl.touch.id === e.pointerId) { ctl.touch = null; if (dragMoved) setTimeout(() => { dragMoved = false; }, 60); } };
  window.addEventListener('pointerup', lift); window.addEventListener('pointercancel', lift);

  window.addEventListener('keydown', e => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key, el = document.activeElement, free = !el || el === document.body || el === stage;
    if (k === 'Escape') { if (asking && mode !== 'pause') { ask.value = ''; closeAsk(); } else if (mode === 'play') pause(); else if (mode === 'pause') resume(); return; }
    if (asking) return;
    if (mode === 'play') {
      if (k === 'ArrowLeft' || k === 'a' || k === 'A' || k === 'ㅁ') { ctl.dir = -1; e.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'd' || k === 'D' || k === 'ㅇ') { ctl.dir = 1; e.preventDefault(); }
      else if (k === ' ' && free) e.preventDefault();
      else if (k === 'p' || k === 'P' || k === 'ㅔ') pause();
      else if (k >= '1' && k <= '4' && !e.repeat) { const c = CHIPS[+k - 1]; speak([c.m], c[LANG]); }
      else if ((k === 'ArrowUp' || k === 'ArrowDown') && free) e.preventDefault();
      return;
    }
    if (k === 'Enter' && free && !e.repeat) { if (mode === 'over') { if (ph === 'end') again(); } else startAny(); }
  });
  window.addEventListener('keyup', e => { const k = e.key; if ((/^(ArrowLeft|a|A|ㅁ)$/.test(k) && ctl.dir < 0) || (/^(ArrowRight|d|D|ㅇ)$/.test(k) && ctl.dir > 0)) ctl.dir = 0; });

  bPause.addEventListener('click', () => mode === 'pause' ? resume() : pause());
  bExit.addEventListener('click', exitPlay);
  const soundUI = () => {
    const m = muted;
    bSound.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 9.5v5H8l4.500 4v-13L8 9.500Z"/>' + (m ? '<path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/>' : '<path d="M16 9.200a4 4 0 0 1 0 5.600M18.600 6.600a7.600 7.600 0 0 1 0 10.800"/>') + '</svg>';
    bSound.setAttribute('aria-label', m ? t('소리 켜기', 'Sound on') : t('소리 끄기', 'Sound off')); bSound.setAttribute('aria-pressed', String(!m));
  };
  bSound.addEventListener('click', () => { unlock(); muted = !muted; store.set('dus-mute', muted ? '1' : '0'); soundUI(); });
  soundUI();

  /* 화면을 벗어나면 조용히 멈춘다 */
  let scrolled = false;
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });
  if ('IntersectionObserver' in window) new IntersectionObserver(es => {
    const r = es[es.length - 1].intersectionRatio; visible = r > .04; scrolled = r < .72;
    if (r < .5) pause(true);
    root.classList.toggle('is-paper', !scrolled && base === S.paper && !flood.on);
  }, { threshold: [0, .05, .5, .72, 1] }).observe(stage);

  let rz = 0;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (ready && (stage.clientWidth !== L.W || Math.abs(stage.clientHeight - L.H) > 1 || Math.min(2, window.devicePixelRatio || 1) !== L.dpr)) { relayout(true); if (mode === 'over' && endShown) showEnd(); } }, 80); });

  /* ================= 시작 ================= */
  const words = TEXT[LANG], first = words.title[0].join(''), all = Object.keys(words).map(k => words[k][0].join('')).join('') + 'v×0123456789.';
  const has = s => document.fonts.check(FONT(100), s);
  let faced = false, stocked = false; /* 첫 제목 글꼴이 왔는가 · 나머지 문장의 글꼴까지 다 왔는가 */
  fontReady(FONT(100), first).then(() => {
    faced = has(first); geometry(); relayout(); root.classList.add('cv-on', 'is-paper');
    setPaddle(false); B.w.x = B.w.t; B.x.x = B.x.t = ctl.x = L.home;
    ready = true; ui(); say('');
    if (RM) { T.glyphs.forEach(G => { G.born = 1; }); still(); }
    render();
    document.fonts.load(FONT(100), all).catch(() => {}).then(restock);
  });
  /* 글꼴이 나중에 도착하면 글 자리를 다시 잡는다. 제목 글꼴이 늦었으면 제목도 다시 자른다(놀이 중이면 다음 문장부터) */
  function restock() {
    if (!ready) return;
    if (!stocked && has(all)) { stocked = true; cutCache.clear(); }
    if (!faced && has(first)) { faced = true; if (mode === 'attract' || mode === 'intro') relayout(true); else cutCache.clear(); }
    placeSub(); placeUnder();
  }
  document.fonts.addEventListener('loadingdone', restock);
  const loop = makeLoop(update, render);

  /* 화면 확인용 손잡이(콘솔에서 __hero.info() 등) */
  window.__hero = {
    get state() { return mode; }, start: () => { if (mode === 'attract' && ph === 'run') takeOver(); else if (RM || ph === 'still') begin(['brick'], ''); else startAny(); }, stop: exitPlay, pause: () => mode === 'pause' ? resume() : pause(),
    step: ms => loop.step(ms), auto: () => loop.auto(),
    say: s => { const l = parse(s); if (l.length) speak(l, s); return l; },
    raw: () => ({ balls: balls.map(b => [b.x | 0, b.y | 0, b.vx | 0, b.vy | 0]), on: T.pieces.filter(P => P.st === 'on').map(P => [P.G.ch, P.hx | 0, P.hy | 0]), bar: B.x.x | 0, w: B.w.x | 0, tok: tokens.length, nextTok, slow, T: [T.topY | 0, T.botY | 0], top: L.top }),
    seed: n => { rnd = rng(n); },
    bot: (on, v) => { bot = on; if (v) botSpeed = v; },
    info: () => ({ mode, ph, pt: +pt.toFixed(2), balls: balls.length, left: T.pieces.filter(P => P.st === 'on').length, total: T.total, lives, score, stage: stageI, ver, playT: +playT.toFixed(1), ready, visible, W: L.W, H: L.H, f: +T.f.toFixed(1), lines: T.fit.lines, bar: [+B.x.x.toFixed(1), L.barY, +B.w.x.toFixed(1)], gap: +(L.barY - T.botY).toFixed(0), scroll: [root.scrollWidth, innerWidth] }),
    /* 떠 있는 단추를 같은 순간에 DOM/캔버스 양쪽으로 그려 보기(넘겨받기 확인용) */
    probe: how => { force = how || null; render(); return [ph, K.air, hop.cv, +K.x.toFixed(2), +K.y.toFixed(2), +K.r.toFixed(2)]; },
    perf: () => STAGES.concat('win').map(k => { cutCache.clear(); const a = performance.now(); buildTitle(k, false); return k + ' ' + (performance.now() - a).toFixed(0) + 'ms'; }).join(' · '),
    debug: v => { dbg = v; }, look: (k, m) => { base = S[k]; flood.on = false; Object.assign(mods, m || {}); },
    jump: i => { stageI = i; T = buildTitle(STAGES[i], mods.flip); },
    parts: () => T.glyphs.map(G => G.ch + G.parts.length).join(' ')
  };
})();

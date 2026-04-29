/* ── State ───────────────────────────────────────────────── */
const CIRCUMFERENCE = 2 * Math.PI * 120; // 753.98

let totalSeconds   = 30;
let remaining      = 30;
let status         = 'idle'; // idle | running | paused | done
let ticker         = null;

/* ── DOM ─────────────────────────────────────────────────── */
const scene       = document.getElementById('scene');
const glowBg      = document.getElementById('glowBg');
const ringWrap    = document.getElementById('ringWrap');
const ringFill    = document.getElementById('ringFill');
const timeDisplay = document.getElementById('timeDisplay');
const timeLabel   = document.getElementById('timeLabel');
const inputs      = document.getElementById('inputs');
const minInput    = document.getElementById('minInput');
const secInput    = document.getElementById('secInput');
const startBtn    = document.getElementById('startBtn');
const pauseBtn    = document.getElementById('pauseBtn');
const resetBtn    = document.getElementById('resetBtn');
const burst       = document.getElementById('burst');

/* ── Color phases ────────────────────────────────────────── */
// calm → warning → urgent → done
// hue: 215 (Lobstr navy) → 35 (amber) → 353 (Lobstr red) → 145 (green)
function getPhaseColor(ratio) {
  // ratio: 1 = full, 0 = empty
  if (ratio > 0.5) {
    // calm: Lobstr navy 215
    return { hue: 215, sat: 70, lit: 60 };
  } else if (ratio > 0.2) {
    // interpolate calm → warning (amber 35)
    const t = (0.5 - ratio) / 0.3; // 0→1
    return {
      hue: lerp(215, 35, t),
      sat: lerp(70, 90, t),
      lit: lerp(60, 62, t),
    };
  } else if (ratio > 0) {
    // interpolate warning → urgent (Lobstr red 353)
    const t = (0.2 - ratio) / 0.2; // 0→1
    return {
      hue: lerp(35, 353, t),
      sat: lerp(90, 85, t),
      lit: lerp(62, 55, t),
    };
  } else {
    // done: green
    return { hue: 145, sat: 65, lit: 58 };
  }
}

function lerp(a, b, t) { return a + (b - a) * t; }

/* ── Apply theme ─────────────────────────────────────────── */
function applyTheme(ratio, force = false) {
  const { hue, sat, lit } = getPhaseColor(ratio);
  const root = document.documentElement;
  root.style.setProperty('--hue', hue);
  root.style.setProperty('--sat', sat + '%');
  root.style.setProperty('--lit', lit + '%');
  root.style.setProperty('--color', `hsl(${hue}, ${sat}%, ${lit}%)`);
  root.style.setProperty('--bg', `hsl(${hue}, 20%, 7%)`);
  root.style.setProperty('--surface', `hsl(${hue}, 20%, 12%)`);
  root.style.setProperty('--muted', `hsl(${hue}, 15%, 50%)`);
}

/* ── Ring progress ───────────────────────────────────────── */
function setRingProgress(ratio) {
  const offset = CIRCUMFERENCE * (1 - ratio);
  document.documentElement.style.setProperty('--ring-progress', offset + 'px');
}

/* ── Format time ─────────────────────────────────────────── */
function fmt(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/* ── Render ──────────────────────────────────────────────── */
function render() {
  const ratio = totalSeconds > 0 ? remaining / totalSeconds : 0;

  timeDisplay.textContent = fmt(remaining);
  setRingProgress(ratio);
  applyTheme(ratio);

  // urgency class
  ringWrap.classList.toggle('urgent', status === 'running' && ratio <= 0.2 && ratio > 0);
  ringWrap.classList.toggle('done', status === 'done');

  // label
  if (status === 'idle')    timeLabel.textContent = 'set a time';
  else if (status === 'running') timeLabel.textContent = 'remaining';
  else if (status === 'paused')  timeLabel.textContent = 'paused';
  else if (status === 'done')    timeLabel.textContent = '✓ done';

  // inputs visibility
  inputs.classList.toggle('hidden', status === 'running' || status === 'done');

  // buttons
  if (status === 'idle' || status === 'paused') {
    startBtn.classList.remove('hidden');
    pauseBtn.classList.add('hidden');
    startBtn.textContent = status === 'paused' ? 'Resume' : 'Start';
  } else if (status === 'running') {
    startBtn.classList.add('hidden');
    pauseBtn.classList.remove('hidden');
  } else if (status === 'done') {
    startBtn.classList.remove('hidden');
    pauseBtn.classList.add('hidden');
    startBtn.textContent = 'Again';
  }
}

/* ── Burst animation ─────────────────────────────────────── */
function spawnBurst() {
  burst.innerHTML = '';
  const count = 28;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'particle';
    const angle  = (i / count) * 2 * Math.PI;
    const dist   = 90 + Math.random() * 80;
    const tx     = Math.cos(angle) * dist;
    const ty     = Math.sin(angle) * dist;
    const dur    = 0.5 + Math.random() * 0.4;
    el.style.setProperty('--tx', tx + 'px');
    el.style.setProperty('--ty', ty + 'px');
    el.style.setProperty('--dur', dur + 's');
    el.style.width  = (4 + Math.random() * 6) + 'px';
    el.style.height = el.style.width;
    // vary colors slightly
    const hue = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--hue'));
    el.style.background = `hsl(${hue + (Math.random() * 40 - 20)}, 80%, 65%)`;
    burst.appendChild(el);
    // cleanup
    setTimeout(() => el.remove(), dur * 1000 + 100);
  }
}

/* ── Tick ────────────────────────────────────────────────── */
function tick() {
  remaining--;
  if (remaining <= 0) {
    remaining = 0;
    status = 'done';
    clearInterval(ticker);
    ticker = null;
    // Apply done theme first, then animate
    applyTheme(0);
    render();
    spawnBurst();
  } else {
    render();
  }
}

/* ── Controls ────────────────────────────────────────────── */
function start() {
  if (status === 'done') {
    // "Again" — reset to idle with same values
    reset();
    return;
  }

  if (status === 'idle') {
    const m = Math.max(0, parseInt(minInput.value) || 0);
    const s = Math.max(0, Math.min(59, parseInt(secInput.value) || 0));
    totalSeconds = m * 60 + s;
    if (totalSeconds <= 0) return;
    remaining = totalSeconds;
  }

  status = 'running';
  render();
  ticker = setInterval(tick, 1000);
}

function pause() {
  if (status !== 'running') return;
  clearInterval(ticker);
  ticker = null;
  status = 'paused';
  render();
}

function reset() {
  clearInterval(ticker);
  ticker = null;
  status = 'idle';
  const m = Math.max(0, parseInt(minInput.value) || 0);
  const s = Math.max(0, Math.min(59, parseInt(secInput.value) || 0));
  totalSeconds = m * 60 + s;
  remaining = totalSeconds;
  ringWrap.classList.remove('urgent', 'done');
  applyTheme(1);
  render();
}

/* ── Input clamping ──────────────────────────────────────── */
secInput.addEventListener('change', () => {
  let v = parseInt(secInput.value) || 0;
  v = Math.max(0, Math.min(59, v));
  secInput.value = v;
  if (status === 'idle') {
    remaining = (parseInt(minInput.value) || 0) * 60 + v;
    totalSeconds = remaining;
    render();
  }
});

minInput.addEventListener('change', () => {
  let v = parseInt(minInput.value) || 0;
  v = Math.max(0, v);
  minInput.value = v;
  if (status === 'idle') {
    remaining = v * 60 + (parseInt(secInput.value) || 0);
    totalSeconds = remaining;
    render();
  }
});

/* ── Event listeners ─────────────────────────────────────── */
startBtn.addEventListener('click', start);
pauseBtn.addEventListener('click', pause);
resetBtn.addEventListener('click', reset);

/* ── Keyboard shortcuts ──────────────────────────────────── */
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (status === 'running') pause();
    else start();
  }
  if (e.code === 'KeyR') reset();
});

/* ── Init ────────────────────────────────────────────────── */
applyTheme(1);
render();

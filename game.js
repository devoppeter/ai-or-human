'use strict';

const ROUND = 10;
const LAST_ROUND_KEY = 'ai-or-human:last-round';
const SURE = { 1: 'just a hunch', 2: 'fairly sure', 3: 'certain' };
const NAMES = { ai: 'AI', human: 'Human' };
const ICONS = { play: 'M41 33v34l28-17z', pause: 'M36 34h10v32H36zM54 34h10v32H54z' };

const $ = (id) => document.getElementById(id);
const audio = new Audio();
audio.preload = 'auto';

let clips = [];      // everything in clips.json
let round = [];      // the clips in this game
let answers = [];    // { clip, guess, sure, right }
let guess = null;
let phase = 'welcome';

/* ---------- Drawing a round ---------- */

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function lastRound() {
  try { return JSON.parse(localStorage.getItem(LAST_ROUND_KEY)) || []; } catch { return []; }
}

function drawRound() {
  const heard = new Set(lastRound());
  // Clips from the previous game go to the back of the queue.
  const pick = (source, n) => shuffle(clips.filter((c) => c.source === source))
    .sort((a, b) => heard.has(a.file) - heard.has(b.file))
    .slice(0, n);
  // 4, 5 or 6 AI clips, so the last answers can't be worked out by counting.
  const ai = ROUND / 2 - 1 + Math.floor(Math.random() * 3);
  const drawn = shuffle([...pick('ai', ai), ...pick('human', ROUND - ai)]);
  try { localStorage.setItem(LAST_ROUND_KEY, JSON.stringify(drawn.map((c) => c.file))); } catch { /* private mode */ }
  return drawn;
}

/* ---------- Scoring ---------- */

function streakAt(list) {
  let n = 0;
  for (let i = list.length - 1; i >= 0 && list[i].right; i--) n++;
  return n;
}

function bestStreak(list) {
  return list.reduce((best, _, i) => Math.max(best, streakAt(list.slice(0, i + 1))), 0);
}

// The clip that fooled you while you were surest, or else the right answer you doubted most.
function hardestOf(list) {
  const wrong = list.filter((a) => !a.right).sort((a, b) => b.sure - a.sure);
  return wrong[0] || [...list].sort((a, b) => a.sure - b.sure)[0];
}

function shareText() {
  const right = answers.filter((a) => a.right).length;
  const squares = answers.map((a) => (a.right ? '🟩' : '🟥')).join('');
  return `AI or Human? I got ${right}/${answers.length} on the piano quiz.\n${squares}\n` +
    `Best streak: ${bestStreak(answers)}\n${location.origin}${location.pathname}`;
}

/* ---------- Sound ---------- */

let context, analyser, spectrum;

function openSound() { // must run inside a tap
  if (!context) {
    const Context = window.AudioContext || window.webkitAudioContext;
    context = new Context();
    analyser = context.createAnalyser();
    analyser.fftSize = 8192;
    analyser.smoothingTimeConstant = 0.6;
    spectrum = new Float32Array(analyser.frequencyBinCount);
    context.createMediaElementSource(audio).connect(analyser);
    analyser.connect(context.destination);
  }
  if (context.state !== 'running') context.resume();
}

function load(clip) {
  audio.src = `audio/${clip.file}`;
}

function play() {
  openSound();
  audio.play().catch((error) => {
    if (error.name !== 'AbortError') $('hint').textContent = 'That clip would not play. Tap to try again.';
  });
}

function toggle() {
  if (audio.paused) play(); else audio.pause();
}

/* ---------- Screens ---------- */

function show(name) {
  for (const id of ['welcome', 'round', 'results']) $(id).hidden = id !== name;
  document.body.dataset.screen = name;
  window.scrollTo(0, 0);
}

function startGame() {
  round = drawRound();
  answers = [];
  show('round');
  startClip();
  play();
}

function startClip() {
  phase = 'listening';
  guess = null;
  delete document.body.dataset.light;
  $('count').textContent = `${answers.length + 1} of ${round.length}`;
  showStreak();
  $('listen').hidden = $('hint').hidden = false;
  $('hint').textContent = 'Tap to listen';
  $('reveal').hidden = $('next').hidden = $('sure').hidden = true;
  $('choices').hidden = false;
  for (const b of document.querySelectorAll('.choice')) { b.disabled = true; b.setAttribute('aria-pressed', 'false'); }
  load(round[answers.length]);
  const upcoming = round[answers.length + 1];
  if (upcoming) fetch(`audio/${upcoming.file}`).catch(() => {});
}

function showStreak() {
  const n = streakAt(answers);
  $('streak').textContent = `Streak ${n}`;
  $('streak').classList.toggle('hot', n > 1);
}

function choose(button) {
  guess = button.dataset.guess;
  for (const b of document.querySelectorAll('.choice')) b.setAttribute('aria-pressed', String(b === button));
  $('sure').hidden = false;
}

function commit(sure) {
  if (phase !== 'listening' || !guess) return;
  phase = 'revealing';
  const clip = round[answers.length];
  answers.push({ clip, guess, sure, right: guess === clip.source });
  $('sure').hidden = $('choices').hidden = $('listen').hidden = $('hint').hidden = true;
  document.body.classList.add('blackout');
  setTimeout(reveal, 650); // a held breath before the lights come up
}

function reveal() {
  const { clip, right } = answers[answers.length - 1];
  const streak = streakAt(answers);
  phase = 'revealed';
  document.body.classList.remove('blackout');
  document.body.dataset.light = clip.source;
  $('answer').textContent = NAMES[clip.source];
  $('verdict').textContent = !right ? 'It fooled you' : streak > 1 ? `Right, ${streak} in a row` : 'You got it right';
  $('piece').replaceChildren(line(clip.title), line(clip.credit, 'small'));
  $('reveal').hidden = false;
  $('reveal').classList.remove('arrive');
  void $('reveal').offsetWidth; // restart the animation
  $('reveal').classList.add('arrive');
  showStreak();
  sweep = performance.now();
  $('next').textContent = answers.length === round.length ? 'See my score' : 'Next clip';
  $('next').hidden = false;
  $('next').focus({ preventScroll: true });
}

function line(text, className = '') {
  const span = document.createElement('span');
  span.textContent = text;
  span.className = className;
  return span;
}

function next() {
  audio.pause();
  if (answers.length === round.length) return showResults();
  startClip();
  play();
}

function showResults() {
  phase = 'results';
  sweep = -1e9;
  delete document.body.dataset.light;
  const right = answers.filter((a) => a.right).length;
  const certain = answers.filter((a) => a.sure === 3);
  $('score').textContent = `${right}/${answers.length}`;
  $('summary').textContent = `Your best streak was ${bestStreak(answers)}. ` + (certain.length
    ? `When you were certain, you were right ${certain.filter((a) => a.right).length} out of ${certain.length} times.`
    : 'You were never certain about a clip.');

  const hard = hardestOf(answers);
  $('hardest').querySelector('p').textContent = `${hard.clip.title}. You said ${NAMES[hard.guess]}, ${SURE[hard.sure]}, ` +
    (hard.right ? 'and you were right.' : `but it was ${NAMES[hard.clip.source]}.`);

  $('programme').querySelector('ol').replaceChildren(...answers.map((a) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.dataset.file = a.clip.file;
    button.setAttribute('aria-label', `Play ${a.clip.title}`);
    button.innerHTML = '<svg viewBox="34 32 34 36" aria-hidden="true"><path/></svg>';
    button.onclick = () => {
      if (!audio.src.endsWith(a.clip.file)) load(a.clip);
      toggle();
    };
    const text = document.createElement('div');
    text.append(a.clip.title, document.createElement('br'), line(NAMES[a.clip.source], 'small'));
    li.append(button, text, line(a.right ? 'Right' : 'Missed', a.right ? 'mark' : 'mark miss'));
    return li;
  }));
  $('share').textContent = 'Copy my score';
  $('manual').hidden = true;
  show('results');
  $('score').focus({ preventScroll: true });
  drawIcons();
}

async function share() {
  try {
    await navigator.clipboard.writeText(shareText());
    $('share').textContent = 'Copied';
    setTimeout(() => { $('share').textContent = 'Copy my score'; }, 2000);
  } catch { // clipboard blocked: show the text, selected, to copy by hand
    $('manual').value = shareText();
    $('manual').hidden = false;
    $('manual').focus();
    $('manual').select();
  }
}

/* ---------- Player state on screen ---------- */

function drawIcons() {
  const icon = audio.paused ? ICONS.play : ICONS.pause;
  $('play').querySelector('.icon').setAttribute('d', icon);
  $('play').setAttribute('aria-label', audio.paused ? 'Play clip' : 'Pause clip');
  for (const b of document.querySelectorAll('#programme button')) {
    b.querySelector('path').setAttribute('d', audio.src.endsWith(b.dataset.file) ? icon : ICONS.play);
  }
}

audio.addEventListener('playing', () => {
  if (phase !== 'listening') return;
  $('hint').textContent = 'Who composed this?';
  for (const b of document.querySelectorAll('.choice')) b.disabled = false;
});
audio.addEventListener('ended', () => { if (phase === 'listening') $('hint').textContent = 'Tap to hear it again'; });
audio.addEventListener('error', () => { if (phase === 'listening') $('hint').textContent = 'This clip did not load. Check your connection and tap to retry.'; });
for (const type of ['play', 'pause', 'ended', 'emptied']) audio.addEventListener(type, drawIcons);

/* ---------- Visualiser: 88 strings, one for each piano key ---------- */

const canvas = $('strings');
const pen = canvas.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const energy = new Float32Array(88);
const isBlack = (k) => [1, 4, 6, 9, 11].includes(k % 12); // key 0 is the low A
const palette = { rest: [96, 62, 52], stage: [255, 214, 160], human: [255, 180, 84], ai: [127, 214, 232] };
let sweep = -1e9; // time of the last reveal, which strums every string

function resize() {
  const scale = Math.min(devicePixelRatio || 1, 2);
  canvas.width = innerWidth * scale;
  canvas.height = innerHeight * scale;
  pen.setTransform(scale, 0, 0, scale, 0, 0);
}
addEventListener('resize', resize);
resize();

function hear() {
  const level = new Float32Array(88);
  if (analyser && !audio.paused) {
    analyser.getFloatFrequencyData(spectrum);
    const perBin = context.sampleRate / analyser.fftSize;
    for (let k = 0; k < 88; k++) {
      const bin = (27.5 * 2 ** (k / 12)) / perBin;
      const db = Math.max(spectrum[Math.floor(bin)], spectrum[Math.ceil(bin)]);
      level[k] = Math.min(1, Math.max(0, (db + 72) / 42));
    }
  }
  for (let k = 0; k < 88; k++) {
    const peak = level[k] >= (level[k - 1] || 0) && level[k] >= (level[k + 1] || 0);
    const target = peak ? level[k] : level[k] * 0.25;
    energy[k] = target > energy[k] ? target : energy[k] * 0.9 + target * 0.1;
  }
}

function draw(now) {
  requestAnimationFrame(draw);
  if (document.hidden) return;
  hear();
  const w = innerWidth, h = innerHeight;
  const keys = Math.min(46, h * 0.06);          // keyboard along the bottom edge
  const floor = h - keys;
  const gap = w / 88;
  const lit = palette[document.body.dataset.light] || palette.stage;
  pen.clearRect(0, 0, w, h);

  for (let k = 0; k < 88; k++) {
    const x = (k + 0.5) * gap;
    const since = (now - sweep) / 1000 - Math.abs(k - 43.5) / 110; // strum outwards from the middle
    const strum = since > 0 && since < 1.6 ? Math.exp(-since * 3.2) : 0;
    const e = Math.min(1, Math.max(energy[k], strum));
    const swing = calm.matches ? 0 : e * e * Math.min(16, gap * 1.6 + 5) * Math.sin(now * (0.03 + k * 0.0004));
    const mix = (i) => Math.round(palette.rest[i] + (lit[i] - palette.rest[i]) * e);
    pen.strokeStyle = `rgb(${mix(0)} ${mix(1)} ${mix(2)} / ${0.22 + 0.7 * e})`;
    pen.lineWidth = 1.5 - k * 0.009 + e * 1.4;
    pen.beginPath();
    pen.moveTo(x, 0);
    pen.quadraticCurveTo(x + swing * 2, floor / 2, x, floor);
    pen.stroke();
    pen.fillStyle = isBlack(k)
      ? `rgb(${mix(0) * e} ${mix(1) * e} ${mix(2) * e} / .9)`
      : `rgb(${lit[0]} ${lit[1]} ${lit[2]} / ${0.1 + 0.75 * e})`;
    pen.fillRect(k * gap + 0.5, floor, gap - 1, isBlack(k) ? keys * 0.6 : keys);
  }

  const part = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
  $('play').querySelector('.ring').setAttribute('stroke-dasharray', `${part} 100`);
}
requestAnimationFrame(draw);

/* ---------- Start ---------- */

$('start').onclick = startGame;
$('again').onclick = () => { audio.pause(); startGame(); };
$('play').onclick = toggle;
$('next').onclick = next;
$('share').onclick = share;
for (const b of document.querySelectorAll('.choice')) b.onclick = () => choose(b);
for (const b of document.querySelectorAll('[data-sure]')) b.onclick = () => commit(Number(b.dataset.sure));

fetch('clips.json')
  .then((response) => { if (!response.ok) throw new Error(response.status); return response.json(); })
  .then((list) => {
    clips = list;
    $('start').textContent = 'Take your seat';
    $('start').disabled = false;
  })
  .catch(() => {
    $('start').textContent = location.protocol === 'file:' ? 'Open this through a web server' : 'Clips did not load. Refresh to retry.';
  });

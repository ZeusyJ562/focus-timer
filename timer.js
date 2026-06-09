#!/usr/bin/env node

const readline = require('readline');

// --- Config ---
const WORK_MINS = 25;
const SHORT_BREAK_MINS = 5;
const LONG_BREAK_MINS = 15;
const LONG_BREAK_AFTER = 4;

// --- State ---
let sessions = [];
let currentPhase = 'work'; // 'work' | 'short' | 'long'
let completedPomodoros = 0;
let intervalId = null;
let secondsLeft = 0;
let paused = false;
let running = false;

// --- Terminal helpers ---
const RESET = '\x1b[0m';
const BOLD = '\x1b[1m';
const DIM = '\x1b[2m';

const colors = {
  red:    '\x1b[31m',
  green:  '\x1b[32m',
  yellow: '\x1b[33m',
  cyan:   '\x1b[36m',
  white:  '\x1b[37m',
  gray:   '\x1b[90m',
};

function color(str, c) { return `${colors[c]}${str}${RESET}`; }
function bold(str)      { return `${BOLD}${str}${RESET}`; }
function dim(str)       { return `${DIM}${str}${RESET}`; }

function clearScreen() { process.stdout.write('\x1b[2J\x1b[H'); }
function hideCursor()  { process.stdout.write('\x1b[?25l'); }
function showCursor()  { process.stdout.write('\x1b[?25h'); }

// --- Progress bar ---
function progressBar(elapsed, total, width = 30) {
  const filled = Math.round((elapsed / total) * width);
  const empty = width - filled;
  const bar = '█'.repeat(filled) + '░'.repeat(empty);
  const phaseColor = currentPhase === 'work' ? 'red' : 'green';
  return color(`[${bar}]`, phaseColor);
}

// --- Format time ---
function fmt(secs) {
  const m = String(Math.floor(secs / 60)).padStart(2, '0');
  const s = String(secs % 60).padStart(2, '0');
  return `${m}:${s}`;
}

// --- Phase info ---
function phaseInfo() {
  switch (currentPhase) {
    case 'work':  return { label: 'FOCUS', mins: WORK_MINS, col: 'red' };
    case 'short': return { label: 'SHORT BREAK', mins: SHORT_BREAK_MINS, col: 'green' };
    case 'long':  return { label: 'LONG BREAK', mins: LONG_BREAK_MINS, col: 'cyan' };
  }
}

// --- Session dots ---
function sessionDots() {
  const dots = [];
  for (let i = 0; i < LONG_BREAK_AFTER; i++) {
    dots.push(i < completedPomodoros % LONG_BREAK_AFTER ? color('●', 'red') : color('○', 'gray'));
  }
  return dots.join(' ');
}

// --- Render ---
function render() {
  const info = phaseInfo();
  const total = info.mins * 60;
  const elapsed = total - secondsLeft;

  clearScreen();

  console.log('');
  console.log(bold(color(`  ▶ FOCUS TIMER`, 'white')));
  console.log(dim('  ─────────────────────────────────'));
  console.log('');
  console.log(`  Phase:    ${bold(color(info.label, info.col))}`);
  console.log(`  Session:  ${sessionDots()}  ${dim(`(${completedPomodoros} completed)`)}`);
  console.log('');
  console.log(`  ${progressBar(elapsed, total)}  ${bold(fmt(secondsLeft))}`);
  console.log('');

  if (!running) {
    console.log(dim('  Press [s] to start'));
  } else if (paused) {
    console.log(color('  ⏸  Paused — press [space] to resume', 'yellow'));
  } else {
    console.log(dim('  [space] pause  [r] restart  [q] quit'));
  }

  if (sessions.length > 0) {
    console.log('');
    console.log(dim('  ─────────────────────────────────'));
    const recent = sessions.slice(-5).reverse();
    recent.forEach(s => {
      const dot = s.phase === 'work' ? color('●', 'red') : color('●', 'green');
      console.log(dim(`  ${dot}  ${s.label.padEnd(12)} ${s.time}`));
    });
  }

  console.log('');
  console.log(dim('  [q] quit'));
}

// --- Notification bell ---
function ding() { process.stdout.write('\x07'); }

// --- Phase complete ---
function phaseComplete() {
  clearInterval(intervalId);
  running = false;

  const info = phaseInfo();
  sessions.push({ phase: currentPhase, label: info.label, time: new Date().toLocaleTimeString() });

  if (currentPhase === 'work') {
    completedPomodoros++;
    currentPhase = (completedPomodoros % LONG_BREAK_AFTER === 0) ? 'long' : 'short';
  } else {
    currentPhase = 'work';
  }

  secondsLeft = phaseInfo().mins * 60;
  ding();
  render();
}

// --- Tick ---
function tick() {
  if (paused) return;
  secondsLeft--;
  if (secondsLeft <= 0) {
    phaseComplete();
  } else {
    render();
  }
}

// --- Start ---
function startTimer() {
  if (running) return;
  running = true;
  paused = false;
  if (secondsLeft === 0) secondsLeft = phaseInfo().mins * 60;
  intervalId = setInterval(tick, 1000);
  render();
}

// --- Pause/resume ---
function togglePause() {
  if (!running) return;
  paused = !paused;
  render();
}

// --- Restart phase ---
function restart() {
  clearInterval(intervalId);
  running = false;
  paused = false;
  secondsLeft = phaseInfo().mins * 60;
  render();
}

// --- Quit ---
function quit() {
  clearInterval(intervalId);
  showCursor();
  clearScreen();
  console.log(`\nThanks for focusing! You completed ${bold(color(completedPomodoros + ' pomodoro(s)', 'red'))} today.\n`);
  process.exit(0);
}

// --- Input ---
readline.emitKeypressEvents(process.stdin);
if (process.stdin.isTTY) process.stdin.setRawMode(true);

process.stdin.on('keypress', (str, key) => {
  if (!key) return;
  const k = key.name;

  if (k === 'q' || (k === 'c' && key.ctrl)) return quit();
  if (k === 's' && !running) return startTimer();
  if (k === 'space') return togglePause();
  if (k === 'r') return restart();
});

// --- Init ---
hideCursor();
secondsLeft = phaseInfo().mins * 60;
render();

process.on('exit', showCursor);
process.on('SIGINT', quit);

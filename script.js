
import { randomScrambleForEvent } from "https://cdn.cubing.net/v0/js/cubing/scramble";
import "https://cdn.cubing.net/v0/js/cubing/twisty";

const $ = id => document.getElementById(id);
const STORAGE_KEY = "cubeTimerFresh_v1";

const defaultData = {
  sessions: [{ id: 1, name: "Session 1", solves: [] }],
  currentSession: 1,
  nextSessionId: 2,
  inspection: false,
  precision: 2
};

function loadData() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved ? { ...defaultData, ...saved } : structuredClone(defaultData);
  } catch {
    return structuredClone(defaultData);
  }
}

let data = loadData();
let scramble = "";
let timerRunning = false;
let stepRunning = false;
let holdActive = false;
let holdReady = false;
let holdTimer = null;
let inspectionActive = false;
let inspectionStarted = 0;
let inspectionInterval = null;
let inspectionPenalty = 0;
let solveStarted = 0;
let stepStarted = 0;
let lastStepTime = 0;
let stepIndex = 0;
let stepSplits = [];
let activePage = "timer";
let generatingScramble = false;

const STEP_NAMES = ["Cross", "F2L", "OLL", "PLL"];
const STEP_IDS = ["splitCross", "splitF2L", "splitOLL", "splitPLL"];

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function currentSession() {
  return data.sessions.find(s => s.id === data.currentSession) || data.sessions[0];
}

function currentSolves() {
  return currentSession()?.solves || [];
}

function precision() {
  return Number(data.precision) === 3 ? 3 : 2;
}

function format(ms) {
  if (ms === null || ms === undefined || !Number.isFinite(ms)) return "--";
  return (ms / 1000).toFixed(precision());
}

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function setReady(element, ready) {
  if (element) element.classList.toggle("ready", ready);
}

function saveSolve(solve) {
  currentSession().solves.push(solve);
  saveData();
  renderAll();
}

// ---------------- SCRAMBLES ----------------

async function makeScramble() {
  if (generatingScramble) return;
  generatingScramble = true;

  setText("scramble", "Generating scramble...");
  setText("stepScramble", "Generating scramble...");

  try {
    const alg = await randomScrambleForEvent("333");
    scramble = alg.toString();

    setText("scramble", scramble);
    setText("stepScramble", scramble);

    await customElements.whenDefined("twisty-player");

    for (const id of ["cubeMap", "stepCubeMap"]) {
      const player = $(id);
      if (!player) continue;

      player.setAttribute("puzzle", "3x3x3");
      player.setAttribute("visualization", "2D");
      player.setAttribute("background", "none");
      player.setAttribute("control-panel", "none");
      player.setAttribute("experimental-setup-anchor", "end");
      player.setAttribute("experimental-setup-alg", scramble);
      player.setAttribute("alg", "");
    }
  } catch (error) {
    console.error("Scramble generation error:", error);
    setText("scramble", "Could not load scramble. Check your connection.");
    setText("stepScramble", "Could not load scramble.");
  } finally {
    generatingScramble = false;
  }
}

$("newScrambleBtn").addEventListener("click", makeScramble);
$("stepNewScramble").addEventListener("click", makeScramble);

// ---------------- PAGE SWITCHING ----------------

function showPage(page) {
  activePage = page;

  $("timerPage").classList.toggle("hidden", page !== "timer");
  $("stepPage").classList.toggle("hidden", page !== "step");
  $("statsPage").classList.toggle("hidden", page !== "stats");
  $("settingsPage").classList.toggle("hidden", page !== "settings");

  if (page === "timer" && !timerRunning) {
    setText("timerHint", "Hold SPACE until green, then release");
  }

  if (page === "step" && !stepRunning) {
    setText("stepHint", "Hold SPACE until green, then release");
  }
}

$("pageSelect").addEventListener("change", event => {
  if (timerRunning || stepRunning || holdActive) {
    event.target.value = activePage;
    return;
  }
  showPage(event.target.value);
});

// ---------------- TIMER DISPLAY ----------------

function updateTimerDisplay() {
  if (timerRunning) {
    setText("timer", format(performance.now() - solveStarted));
    requestAnimationFrame(updateTimerDisplay);
  }
}

function startNormalTimer() {
  if (timerRunning) return;

  clearInterval(inspectionInterval);

  timerRunning = true;
  inspectionActive = false;
  solveStarted = performance.now();

  setText("timerMessage", "");
  setText("timerHint", "Press SPACE to stop");
  setReady($("timer"), false);

  requestAnimationFrame(updateTimerDisplay);
}

function stopNormalTimer() {
  if (!timerRunning) return;

  timerRunning = false;

  const rawTime = performance.now() - solveStarted;
  const penalty = inspectionPenalty;
  const result = penalty === "DNF" ? "DNF" : rawTime;

  saveSolve({
    time: result === "DNF" ? null : rawTime,
    penalty,
    scramble,
    date: Date.now(),
    splits: null
  });

  inspectionPenalty = 0;
  setText("timer", "0.00");
  setText("timerHint", "Hold SPACE until green, then release");
  setText("timerMessage", "");
  makeScramble();
}

// ---------------- INSPECTION ----------------

function beginInspection() {
  inspectionActive = true;
  inspectionStarted = performance.now();
  inspectionPenalty = 0;

  setText("timerHint", "Inspection: press and hold SPACE to start");
  setText("timerMessage", "");

  clearInterval(inspectionInterval);

  inspectionInterval = setInterval(() => {
    if (!inspectionActive) return;

    const elapsed = (performance.now() - inspectionStarted) / 1000;
    const remaining = Math.ceil(15 - elapsed);

    if (elapsed < 15) {
      setText("timer", String(Math.max(0, remaining)));
      setText("timerMessage", "");
    } else if (elapsed < 17) {
      inspectionPenalty = 2000;
      setText("timer", "+2");
      setText("timerMessage", "Inspection penalty");
    } else {
      inspectionPenalty = "DNF";
      setText("timer", "DNF");
      setText("timerMessage", "Too much inspection time");
    }
  }, 50);
}

// ---------------- STEP TIMER ----------------

function resetStepTimer() {
  stepRunning = false;
  stepIndex = 0;
  stepSplits = [];

  setText("stepTimer", "0.00");
  setText("stepHint", "Hold SPACE until green, then release");

  for (const id of STEP_IDS) setText(id, "--");
  setText("splitTotal", "--");
  setReady($("stepTimer"), false);
}

function startStepTimer() {
  stepRunning = true;
  stepStarted = performance.now();
  lastStepTime = stepStarted;
  stepIndex = 0;
  stepSplits = [];

  for (const id of STEP_IDS) setText(id, "--");
  setText("splitTotal", "--");

  setText("stepHint", "Press SPACE when Cross is finished");
  setReady($("stepTimer"), false);

  requestAnimationFrame(updateStepDisplay);
}

function updateStepDisplay() {
  if (!stepRunning) return;

  setText("stepTimer", format(performance.now() - stepStarted));
  requestAnimationFrame(updateStepDisplay);
}

function recordStep() {
  if (!stepRunning) return;

  const now = performance.now();
  const split = now - lastStepTime;

  stepSplits.push(split);
  setText(STEP_IDS[stepIndex], format(split));

  stepIndex++;
  lastStepTime = now;

  if (stepIndex < 4) {
    setText("stepHint", `Press SPACE when ${STEP_NAMES[stepIndex]} is finished`);
    return;
  }

  const total = now - stepStarted;
  stepRunning = false;

  setText("stepTimer", format(total));
  setText("splitTotal", format(total));
  setText("stepHint", "Solve complete!");

  saveSolve({
    time: total,
    penalty: 0,
    scramble,
    date: Date.now(),
    splits: [...stepSplits]
  });

  makeScramble();
}

// ---------------- HOLD-TO-START ----------------

function timerElement() {
  return activePage === "step" ? $("stepTimer") : $("timer");
}

function hintElement() {
  return activePage === "step" ? $("stepHint") : $("timerHint");
}

function beginHold() {
  if (holdActive || timerRunning || stepRunning) return;

  holdActive = true;
  holdReady = false;

  const display = timerElement();

  holdTimer = setTimeout(() => {
    holdReady = true;
    setReady(display, true);
  }, 450);
}

function releaseHold() {
  if (!holdActive) return;

  holdActive = false;
  clearTimeout(holdTimer);

  const display = timerElement();
  setReady(display, false);

  if (!holdReady) return;

  if (activePage === "step") {
    startStepTimer();
    return;
  }

  if (inspectionActive) {
    const elapsed = (performance.now() - inspectionStarted) / 1000;

    if (elapsed >= 17) inspectionPenalty = "DNF";
    else if (elapsed >= 15) inspectionPenalty = 2000;

    startNormalTimer();
    return;
  }

  if (data.inspection) {
    beginInspection();
  } else {
    startNormalTimer();
  }
}

function handleSpaceDown(event) {
  if (event.code !== "Space" || event.repeat) return;

  const tag = document.activeElement?.tagName;
  if (["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(tag)) return;

  event.preventDefault();

  if (activePage === "timer") {
    if (timerRunning) {
      stopNormalTimer();
    } else {
      beginHold();
    }
    return;
  }

  if (activePage === "step") {
    if (stepRunning) {
      recordStep();
    } else {
      beginHold();
    }
  }
}

function handleSpaceUp(event) {
  if (event.code !== "Space") return;
  event.preventDefault();
  releaseHold();
}

document.addEventListener("keydown", handleSpaceDown);
document.addEventListener("keyup", handleSpaceUp);
window.addEventListener("blur", releaseHold);

// Also allow holding and releasing the timer display with a mouse.
function attachMouseTimer(element) {
  if (!element) return;

  element.addEventListener("pointerdown", event => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();

    if (activePage === "timer" && timerRunning) {
      stopNormalTimer();
    } else if (activePage === "step" && stepRunning) {
      recordStep();
    } else {
      beginHold();
    }
  });

  element.addEventListener("pointerup", releaseHold);
  element.addEventListener("pointercancel", releaseHold);
  element.addEventListener("pointerleave", event => {
    if (event.buttons) releaseHold();
  });
}

attachMouseTimer($("timer"));
attachMouseTimer($("stepTimer"));

// ---------------- SESSIONS ----------------

function renderSessions() {
  const select = $("sessionSelect");
  select.innerHTML = "";

  for (const item of data.sessions) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.name;
    option.selected = item.id === data.currentSession;
    select.appendChild(option);
  }
}

$("sessionSelect").addEventListener("change", event => {
  if (timerRunning || stepRunning) return;
  data.currentSession = Number(event.target.value);
  saveData();
  renderAll();
});

$("newSessionBtn").addEventListener("click", () => {
  const id = data.nextSessionId++;
  data.sessions.push({
    id,
    name: `Session ${id}`,
    solves: []
  });
  data.currentSession = id;
  saveData();
  renderAll();
});

$("renameSessionBtn").addEventListener("click", () => {
  const name = prompt("Name this session:", currentSession().name);
  if (name && name.trim()) {
    currentSession().name = name.trim();
    saveData();
    renderAll();
  }
});

$("deleteSessionBtn").addEventListener("click", () => {
  if (data.sessions.length <= 1) {
    alert("You need at least one session.");
    return;
  }

  if (!confirm(`Delete "${currentSession().name}" and its solves?`)) return;

  data.sessions = data.sessions.filter(s => s.id !== data.currentSession);
  data.currentSession = data.sessions[0].id;
  saveData();
  renderAll();
});

// ---------------- STATISTICS ----------------

function adjustedTime(solve) {
  if (solve.penalty === "DNF") return Infinity;
  return solve.time + (solve.penalty === 2000 ? 2000 : 0);
}

function averageOf(count) {
  const list = currentSolves();
  if (list.length < count) return null;

  const times = list.slice(-count).map(adjustedTime).sort((a, b) => a - b);

  // WCA-style average: remove one fastest and one slowest.
  times.shift();
  times.pop();

  if (times.some(t => !Number.isFinite(t))) return Infinity;

  return times.reduce((sum, t) => sum + t, 0) / times.length;
}

function meanTime() {
  const times = currentSolves()
    .map(adjustedTime)
    .filter(Number.isFinite);

  if (!times.length) return null;
  return times.reduce((sum, t) => sum + t, 0) / times.length;
}

function bestTime() {
  const times = currentSolves()
    .map(adjustedTime)
    .filter(Number.isFinite);

  return times.length ? Math.min(...times) : null;
}

function displayAverage(value) {
  return value === Infinity ? "DNF" : format(value);
}

function renderStatistics() {
  const list = currentSolves();

  setText("bestStat", format(bestTime()));
  setText("meanStat", format(meanTime()));
  setText("ao3Stat", displayAverage(averageOf(3)));
  setText("ao5Stat", displayAverage(averageOf(5)));
  setText("ao12Stat", displayAverage(averageOf(12)));
  setText("countStat", list.length);

  setText("sideCount", list.length);
  setText("sideBest", format(bestTime()));
  setText("sideMean", format(meanTime()));
  setText("sideAo5", displayAverage(averageOf(5)));
  setText("sideAo12", displayAverage(averageOf(12)));
}

function solveLabel(solve) {
  if (solve.penalty === "DNF") return "DNF";
  return format(adjustedTime(solve));
}

function makeSolveRow(solve, number) {
  const row = document.createElement("div");
  row.className = "solve-row";

  const left = document.createElement("span");
  left.className = "solve-number";
  left.textContent = `#${number}`;

  const right = document.createElement("b");
  right.textContent = solveLabel(solve);

  row.append(left, right);
  return row;
}

function renderSolveLists() {
  const recent = $("solveRows");
  const history = $("statsHistory");

  recent.innerHTML = "";
  history.innerHTML = "";

  const list = currentSolves();

  list.slice(-30).reverse().forEach((solve, index) => {
    recent.appendChild(makeSolveRow(solve, list.length - index));
  });

  list.slice().reverse().forEach((solve, index) => {
    const row = makeSolveRow(solve, list.length - index);
    const details = document.createElement("span");
    details.className = "solve-number";
    details.textContent = new Date(solve.date).toLocaleDateString();
    row.appendChild(details);
    history.appendChild(row);
  });
}

function renderAll() {
  renderSessions();
  renderStatistics();
  renderSolveLists();
}

// ---------------- EXPORT ----------------

$("exportBtn").addEventListener("click", () => {
  const rows = [
    ["Solve", "Time", "Penalty", "Date", "Scramble", "Cross", "F2L", "OLL", "PLL"]
  ];

  currentSolves().forEach((solve, index) => {
    rows.push([
      index + 1,
      solve.time ?? "DNF",
      solve.penalty,
      new Date(solve.date).toISOString(),
      solve.scramble,
      ...(solve.splits || ["", "", "", ""])
    ]);
  });

  const csv = rows.map(row =>
    row.map(value => `"${String(value ?? "").replaceAll('"', '""')}"`).join(",")
  ).join("\r\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `${currentSession().name.replace(/[^\w-]/g, "_")}.csv`;
  link.click();

  URL.revokeObjectURL(url);
});

// ---------------- CLEAR SOLVES ----------------

$("clearBtn").addEventListener("click", () => {
  if (!confirm("Delete all solves in this session?")) return;
  currentSession().solves = [];
  saveData();
  renderAll();
});

// ---------------- SETTINGS ----------------

$("inspectionToggle").checked = data.inspection;

$("inspectionToggle").addEventListener("change", event => {
  data.inspection = event.target.checked;
  saveData();
});

$("timerPrecision").value = String(data.precision);

$("timerPrecision").addEventListener("change", event => {
  data.precision = Number(event.target.value);
  saveData();
  renderAll();
});

// ---------------- STARTUP ----------------

renderAll();
resetStepTimer();
showPage("timer");
makeScramble();

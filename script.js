
import { randomScrambleForEvent } from "https://cdn.cubing.net/v0/js/cubing/scramble";

const $ = id => document.getElementById(id);

const STORAGE_KEY = "my-cube-timer-v2";

let data = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {
    sessions: [{ id: 1, name: "Session 1", solves: [] }],
    currentSession: 1,
    nextSessionId: 2,
    inspectionEnabled: false,
    precision: 2
};

let scramble = "";
let running = false;
let holding = false;
let holdTimeout = null;
let startTime = 0;
let inspectionStart = 0;
let inspectionTimer = null;
let inspectionPenalty = 0;
let stepStage = 0;
let stepStart = 0;
let stepSplits = [];
let currentPage = "timer";

const STEP_NAMES = ["Cross", "F2L", "OLL", "PLL"];

function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function session() {
    return data.sessions.find(s => s.id === data.currentSession)
        || data.sessions[0];
}

function solves() {
    return session()?.solves || [];
}

function formatTime(ms, decimals = data.precision) {
    if (ms == null || !Number.isFinite(ms)) return "--";

    const seconds = ms / 1000;
    return seconds.toFixed(decimals);
}

function elapsed() {
    return performance.now() - startTime;
}

function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
}

function setDisplay(id, visible) {
    const el = $(id);
    if (el) el.style.display = visible ? "" : "none";
}

// ---------------- SCRAMBLE ----------------

async function newScramble() {
    const scrambleElement = $("scramble") || $("cfopScramble");

    if (scrambleElement) scrambleElement.textContent = "Generating...";

    try {
        const result = await randomScrambleForEvent("333");
        scramble = result.toString();

        if ($("scramble")) $("scramble").textContent = scramble;
        if ($("cfopScramble")) $("cfopScramble").textContent = scramble;

        const cube = $("cubeMap");

        if (cube) {
            await customElements.whenDefined("scramble-display");
            cube.setAttribute("event", "333");
            cube.setAttribute("visualization", "2D");
            cube.setAttribute("scramble", scramble);
        }
    } catch (error) {
        console.error("Scramble generation failed:", error);
        if (scrambleElement) {
            scrambleElement.textContent = "Scramble failed to load.";
        }
    }
}

if ($("newScrambleBtn")) {
    $("newScrambleBtn").addEventListener("click", newScramble);
}

if ($("cfopNewScramble")) {
    $("cfopNewScramble").addEventListener("click", newScramble);
}

// ---------------- PAGE NAVIGATION ----------------

function showPage(page) {
    currentPage = page;

    const pages = {
        timer: ["timerPage"],
        step: ["stepPage", "cfopPage"],
        stats: ["statsPage"],
        settings: ["settingsPage"]
    };

    for (const [name, ids] of Object.entries(pages)) {
        ids.forEach(id => setDisplay(id, name === page));
    }
}

if ($("pageSelect")) {
    $("pageSelect").addEventListener("change", e => {
        showPage(e.target.value);
    });
}

// ---------------- NORMAL TIMER ----------------

function resetTimerDisplay() {
    setText("timer", "0.00");
    setText("timerHint", "Hold SPACE to start");
    setText("message", "");
}

function startInspection() {
    inspectionStart = performance.now();
    inspectionPenalty = 0;

    clearInterval(inspectionTimer);

    inspectionTimer = setInterval(() => {
        const seconds = Math.floor((performance.now() - inspectionStart) / 1000);
        const remaining = 15 - seconds;

        if (remaining >= 0) {
            setText("timer", remaining.toString());
        } else if (remaining <= -2) {
            inspectionPenalty = 1;
            setText("timer", "DNF");
        } else {
            inspectionPenalty = 2;
            setText("timer", "+2");
        }
    }, 50);
}

function startNormalTimer() {
    clearInterval(inspectionTimer);
    running = true;
    startTime = performance.now();

    setText("timerHint", "Press SPACE to stop");
    setText("message", "");

    requestAnimationFrame(updateNormalTimer);
}

function updateNormalTimer() {
    if (!running) return;

    setText("timer", formatTime(elapsed()));
    requestAnimationFrame(updateNormalTimer);
}

function stopNormalTimer() {
    if (!running) return;

    running = false;

    const time = elapsed() + inspectionPenalty * 1000;

    addSolve({
        time,
        penalty: inspectionPenalty,
        scramble,
        date: Date.now(),
        splits: null
    });

    resetTimerDisplay();
    newScramble();
}

function addSolve(solve) {
    session().solves.push(solve);
    save();
    renderEverything();
}

// ---------------- STEP TIMER ----------------

function resetStepTimer() {
    stepStage = 0;
    stepSplits = [];

    setText("stepTimer", "0.00");
    setText("stepHint", "Hold SPACE to start");

    ["splitCross", "splitF2L", "splitOLL", "splitPLL", "splitTotal"]
        .forEach(id => setText(id, "--"));
}

function startStepTimer() {
    running = true;
    stepStart = performance.now();
    startTime = stepStart;
    stepStage = 0;
    stepSplits = [];

    setText("stepHint", "Press SPACE for Cross");
    requestAnimationFrame(updateStepTimer);
}

function updateStepTimer() {
    if (!running || currentPage !== "step") return;

    setText("stepTimer", formatTime(performance.now() - stepStart));
    requestAnimationFrame(updateStepTimer);
}

function recordStep() {
    if (!running) return;

    const now = performance.now();
    const split = now - stepStart;

    stepSplits.push(split);

    const ids = ["splitCross", "splitF2L", "splitOLL", "splitPLL"];
    setText(ids[stepStage], formatTime(split));

    stepStage++;

    if (stepStage < 4) {
        setText("stepHint", `Press SPACE for ${STEP_NAMES[stepStage]}`);
    } else {
        running = false;

        const total = now - startTime;
        setText("splitTotal", formatTime(total));
        setText("stepTimer", formatTime(total));
        setText("stepHint", "Solve complete!");

        addSolve({
            time: total,
            penalty: 0,
            scramble,
            date: Date.now(),
            splits: [...stepSplits]
        });

        newScramble();
    }
}

// ---------------- SPACEBAR CONTROLS ----------------

function beginHold() {
    if (holding || running) return;

    holding = true;

    const timer = currentPage === "step" ? $("stepTimer") : $("timer");
    if (timer) timer.style.color = "#48a868";

    holdTimeout = setTimeout(() => {
        if (!holding) return;

        if (currentPage === "step") {
            startStepTimer();
        } else if (currentPage === "timer") {
            startNormalTimer();
        }
    }, 350);
}

function endHold() {
    if (!holding) return;

    holding = false;
    clearTimeout(holdTimeout);

    const timer = currentPage === "step" ? $("stepTimer") : $("timer");
    if (timer) timer.style.color = "";

    if (!running) {
        if (currentPage === "timer" && data.inspectionEnabled) {
            startInspection();
        }
    }
}

function spacePressed() {
    if (currentPage === "step") {
        if (running) {
            recordStep();
        } else {
            beginHold();
        }
        return;
    }

    if (currentPage === "timer") {
        if (running) {
            stopNormalTimer();
        } else {
            beginHold();
        }
    }
}

document.addEventListener("keydown", e => {
    if (e.code !== "Space" || e.repeat) return;

    if (["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)) {
        return;
    }

    e.preventDefault();

    if (!running) {
        spacePressed();
    } else {
        spacePressed();
    }
});

document.addEventListener("keyup", e => {
    if (e.code !== "Space") return;
    e.preventDefault();
    endHold();
});

document.addEventListener("pointerdown", e => {
    if (e.target.closest("button, select, input, textarea")) return;

    if (currentPage === "timer" || currentPage === "step") {
        if (running) {
            spacePressed();
        } else {
            beginHold();
        }
    }
});

document.addEventListener("pointerup", endHold);
document.addEventListener("pointercancel", endHold);

// ---------------- SESSIONS ----------------

function renderSessions() {
    const select = $("sessionSelect");
    if (!select) return;

    select.innerHTML = "";

    data.sessions.forEach(s => {
        const option = document.createElement("option");
        option.value = s.id;
        option.textContent = s.name;
        option.selected = s.id === data.currentSession;
        select.appendChild(option);
    });
}

if ($("sessionSelect")) {
    $("sessionSelect").addEventListener("change", e => {
        data.currentSession = Number(e.target.value);
        save();
        renderEverything();
    });
}

if ($("newSessionBtn")) {
    $("newSessionBtn").addEventListener("click", () => {
        const id = data.nextSessionId++;
        data.sessions.push({
            id,
            name: `Session ${id}`,
            solves: []
        });
        data.currentSession = id;
        save();
        renderEverything();
    });
}

if ($("renameSessionBtn")) {
    $("renameSessionBtn").addEventListener("click", () => {
        const name = prompt("Enter a session name:", session().name);
        if (name?.trim()) {
            session().name = name.trim();
            save();
            renderEverything();
        }
    });
}

if ($("deleteSessionBtn")) {
    $("deleteSessionBtn").addEventListener("click", () => {
        if (data.sessions.length <= 1) {
            alert("You need at least one session.");
            return;
        }

        if (!confirm("Delete this session and all its solves?")) return;

        data.sessions = data.sessions.filter(s => s.id !== data.currentSession);
        data.currentSession = data.sessions[0].id;
        save();
        renderEverything();
    });
}

// ---------------- STATISTICS ----------------

function validTimes() {
    return solves()
        .filter(s => s.penalty !== "DNF")
        .map(s => s.time + (s.penalty === 2 ? 2000 : 0))
        .filter(Number.isFinite);
}

function average(arr) {
    if (!arr.length) return null;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function ao(count) {
    const all = solves();
    if (all.length < count) return null;

    const recent = all.slice(-count);
    const times = recent
        .filter(s => s.penalty !== "DNF")
        .map(s => s.time + (s.penalty === 2 ? 2000 : 0))
        .sort((a, b) => a - b);

    if (recent.some(s => s.penalty === "DNF") && count <= 3) return null;
    if (times.length < count - 2) return null;

    if (count >= 5) times.shift();
    times.pop();

    return average(times);
}

function renderStats() {
    const all = solves();
    const times = validTimes();

    const best = times.length ? Math.min(...times) : null;
    const mean = average(times);

    setText("bestStat", formatTime(best));
    setText("meanStat", formatTime(mean));
    setText("ao3Stat", formatTime(ao(3)));
    setText("ao5Stat", formatTime(ao(5)));
    setText("ao12Stat", formatTime(ao(12)));
    setText("countStat", all.length);

    setText("sideCount", all.length);
    setText("sideBest", formatTime(best));
    setText("sideMean", formatTime(mean));
    setText("sideAo5", formatTime(ao(5)));
    setText("sideAo12", formatTime(ao(12)));

    setText("sideSessionName", session().name);
}

function renderHistory() {
    const history = $("statsHistory");
    const rows = $("solveRows");

    [history, rows].filter(Boolean).forEach(container => {
        container.innerHTML = "";

        [...solves()].reverse().forEach((s, index) => {
            const row = document.createElement("div");
            row.className = "solve-row";

            const originalIndex = solves().length - index;

            const time = s.penalty === "DNF"
                ? "DNF"
                : formatTime(s.time + (s.penalty === 2 ? 2000 : 0));

            row.textContent = `#${originalIndex}     ${time}`;
            container.appendChild(row);
        });
    });
}

// ---------------- CSV EXPORT ----------------

if ($("exportBtn")) {
    $("exportBtn").addEventListener("click", () => {
        const rows = [
            ["Number", "Time", "Penalty", "Scramble", "Date", "Cross", "F2L", "OLL", "PLL"]
        ];

        solves().forEach((s, i) => {
            rows.push([
                i + 1,
                s.time,
                s.penalty || "",
                s.scramble || "",
                new Date(s.date).toISOString(),
                ...(s.splits || ["", "", "", ""])
            ]);
        });

        const csv = rows.map(row =>
            row.map(value =>
                `"${String(value ?? "").replaceAll('"', '""')}"`
            ).join(",")
        ).join("\n");

        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = `${session().name}.csv`;
        link.click();

        URL.revokeObjectURL(url);
    });
}

// ---------------- CLEAR SOLVES ----------------

if ($("clearBtn")) {
    $("clearBtn").addEventListener("click", () => {
        if (!confirm("Delete every solve in this session?")) return;

        session().solves = [];
        save();
        renderEverything();
    });
}

// ---------------- SETTINGS ----------------

if ($("inspectionToggle")) {
    $("inspectionToggle").checked = data.inspectionEnabled;

    $("inspectionToggle").addEventListener("change", e => {
        data.inspectionEnabled = e.target.checked;
        save();
    });
}

if ($("timerPrecision")) {
    $("timerPrecision").value = data.precision;

    $("timerPrecision").addEventListener("change", e => {
        data.precision = Number(e.target.value);
        save();
        renderEverything();
    });
}

// ---------------- MAIN RENDER ----------------

function renderEverything() {
    renderSessions();
    renderStats();
    renderHistory();
}

renderEverything();
resetTimerDisplay();
resetStepTimer();
showPage($("pageSelect")?.value || "timer");
newScramble();

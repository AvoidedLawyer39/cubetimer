
// ==========================================
// CUBE TIMER - COMPLETE SCRIPT
// ==========================================

// ---------- ELEMENT SHORTCUTS ----------

const $ = id => document.getElementById(id);

// ---------- DATA STORAGE ----------

let sessions = [];

try {
    sessions = JSON.parse(localStorage.getItem("cubeSessions")) || [];
} catch {
    sessions = [];
}

if (!sessions.length) {
    sessions = [{ name: "Session 1", solves: [] }];
}

let currentSession = 0;

function saveData() {
    localStorage.setItem("cubeSessions", JSON.stringify(sessions));
}

function solves() {
    return sessions[currentSession].solves;
}

// ---------- TIMER SETTINGS ----------

let inspectionEnabled =
    localStorage.getItem("inspectionEnabled") === "true";

let precision = Number(localStorage.getItem("timerPrecision") || 2);

$("inspectionToggle").checked = inspectionEnabled;
$("timerPrecision").value = String(precision);

$("inspectionToggle").addEventListener("change", e => {
    inspectionEnabled = e.target.checked;
    localStorage.setItem("inspectionEnabled", inspectionEnabled);
});

$("timerPrecision").addEventListener("change", e => {
    precision = Number(e.target.value);
    localStorage.setItem("timerPrecision", precision);
});

// ---------- TIME FORMATTING ----------

function formatTime(ms) {
    if (ms === Infinity) return "DNF";
    if (ms === null || ms === undefined) return "--";

    return (ms / 1000).toFixed(precision);
}

// ---------- SCRAMBLE GENERATION ----------

// Uses cubing.js to generate actual random-state 3x3 scrambles.

let scramble = "";
let scrambleModule = null;

async function getScrambleModule() {
    if (!scrambleModule) {
        scrambleModule = await import(
            "https://cdn.cubing.net/v0/js/cubing/scramble"
        );
    }

    return scrambleModule;
}

async function generateScramble() {
    try {
        const module = await getScrambleModule();
        const result = await module.randomScrambleForEvent("333");
        return result.toString();
    } catch (error) {
        console.error("Scramble generation failed:", error);
        alert("Could not generate a scramble. Check your internet connection.");
        return null;
    }
}

async function newScramble() {
    const next = await generateScramble();

    if (!next) return;

    scramble = next;

    $("scramble").textContent = scramble;
    $("cfopScramble").textContent = scramble;

    const cube = $("cubeMap");

    // Wait for the cube display component to load.
    if (window.customElements &&
        customElements.get("scramble-display")) {
        cube.setAttribute("scramble", scramble);
    } else if (window.customElements) {
        customElements.whenDefined("scramble-display").then(() => {
            cube.setAttribute("scramble", scramble);
        });
    }
}

$("newScrambleBtn").addEventListener("click", newScramble);
$("cfopNewScramble").addEventListener("click", newScramble);

// ---------- PAGE SWITCHING ----------

const pages = {
    timer: $("timerPage"),
    cfop: $("cfopPage"),
    stats: $("statsPage"),
    settings: $("settingsPage")
};

function switchPage(name) {
    Object.entries(pages).forEach(([key, page]) => {
        page.classList.toggle("active", key === name);
    });

    $("pageSelect").value = name;
}

$("pageSelect").addEventListener("change", e => {
    switchPage(e.target.value);
});

switchPage("timer");

// ==========================================
// NORMAL TIMER
// ==========================================

let timerPhase = "idle";
let timerStart = 0;
let inspectionStart = 0;
let timerInterval = null;
let inspectionPenalty = 0;

function updateTimerDisplay() {
    if (timerPhase === "running") {
        const elapsed = Date.now() - timerStart;
        $("timer").textContent = formatTime(elapsed);
    }

    if (timerPhase === "inspection") {
        const elapsed = (Date.now() - inspectionStart) / 1000;

        if (elapsed >= 17) {
            clearInterval(timerInterval);
            timerPhase = "idle";

            $("timer").textContent = "DNF";
            $("timerHint").textContent = "Inspection exceeded";

            saveSolve(Infinity, scramble, "normal");
            return;
        }

        $("timer").textContent =
            elapsed >= 15
                ? "+2"
                : Math.ceil(15 - elapsed);
    }
}

function startInspection() {
    timerPhase = "inspection";
    inspectionStart = Date.now();

    $("timer").textContent = "15";
    $("timerHint").textContent = "Inspection";
    $("message").textContent = "";

    clearInterval(timerInterval);
    timerInterval = setInterval(updateTimerDisplay, 30);
}

function startNormalTimer() {
    clearInterval(timerInterval);

    if (timerPhase === "inspection") {
        const elapsed = (Date.now() - inspectionStart) / 1000;

        if (elapsed >= 17) {
            timerPhase = "idle";
            $("timer").textContent = "DNF";
            return;
        }

        inspectionPenalty = elapsed >= 15 ? 2000 : 0;
    } else {
        inspectionPenalty = 0;
    }

    timerPhase = "running";
    timerStart = Date.now();

    $("timerHint").textContent = "Solving...";
    $("message").textContent = "";

    timerInterval = setInterval(() => {
        $("timer").textContent = formatTime(
            Date.now() - timerStart + inspectionPenalty
        );
    }, 10);
}

function stopNormalTimer() {
    if (timerPhase !== "running") return;

    clearInterval(timerInterval);

    const elapsed =
        Date.now() - timerStart + inspectionPenalty;

    timerPhase = "idle";

    $("timer").textContent = formatTime(elapsed);
    $("timerHint").textContent = "Press SPACE for next solve";

    saveSolve(elapsed, scramble, "normal");
    newScramble();
}

function normalTimerPress() {
    if (timerPhase === "running") {
        stopNormalTimer();
        return;
    }

    if (timerPhase === "inspection") {
        startNormalTimer();
        return;
    }

    if (inspectionEnabled) {
        startInspection();
    } else {
        startNormalTimer();
    }
}

$("touchTimerBtn").addEventListener("click", normalTimerPress);

// ==========================================
// STEP TIMER
// ==========================================

let stepPhase = "idle";
let stepStart = 0;
let stepLast = 0;
let stepSplits = [];
let stepInterval = null;

const stepNames = ["Cross", "F2L", "OLL", "PLL"];

function resetStepTimer() {
    clearInterval(stepInterval);

    stepPhase = "idle";
    stepSplits = [];

    $("cfopTimer").textContent = "0.00";
    $("cfopHint").textContent = "Press SPACE to start";

    stepNames.forEach(name => {
        $("split" + name).textContent = "--";
    });

    $("splitTotal").textContent = "--";
}

function startStepTimer() {
    stepPhase = "running";

    stepStart = Date.now();
    stepLast = stepStart;

    $("cfopHint").textContent = "Press for Cross split";

    stepInterval = setInterval(() => {
        $("cfopTimer").textContent =
            formatTime(Date.now() - stepStart);
    }, 10);
}

function stepTimerPress() {
    if (stepPhase === "idle") {
        startStepTimer();
        return;
    }

    if (stepPhase !== "running") return;

    const now = Date.now();
    const split = now - stepLast;

    stepSplits.push(split);
    stepLast = now;

    const splitIndex = stepSplits.length - 1;
    const splitName = stepNames[splitIndex];

    if (splitName) {
        $("split" + splitName).textContent = formatTime(split);
    }

    if (stepSplits.length === 4) {
        const total = now - stepStart;

        clearInterval(stepInterval);
        stepPhase = "idle";

        $("splitTotal").textContent = formatTime(total);
        $("cfopTimer").textContent = formatTime(total);
        $("cfopHint").textContent = "Solve saved!";

        saveSolve(total, scramble, "step", [...stepSplits]);

        newScramble();
    } else {
        $("cfopHint").textContent =
            "Press for " + stepNames[stepSplits.length] + " split";
    }
}

$("cfopTouchBtn").addEventListener("click", stepTimerPress);

// ==========================================
// KEYBOARD CONTROLS
// ==========================================

let spaceHeld = false;

document.addEventListener("keydown", e => {
    if (e.code !== "Space") return;

    // Stop the browser from scrolling.
    e.preventDefault();

    // Ignore repeated keydown events.
    if (e.repeat || spaceHeld) return;

    // Don't control the timer while typing in a field.
    if (
        e.target.matches("input, select, textarea") ||
        e.target.isContentEditable
    ) return;

    spaceHeld = true;

    if (pages.timer.classList.contains("active")) {
        normalTimerPress();
    } else if (pages.cfop.classList.contains("active")) {
        stepTimerPress();
    }
});

document.addEventListener("keyup", e => {
    if (e.code === "Space") {
        e.preventDefault();
        spaceHeld = false;
    }
});

window.addEventListener("blur", () => {
    spaceHeld = false;
});

// ==========================================
// SAVE SOLVES
// ==========================================

function saveSolve(time, scrambleText, type, splits = null) {
    const solve = {
        time,
        scramble: scrambleText,
        type,
        splits,
        date: Date.now()
    };

    solves().push(solve);

    saveData();
    updateStats();
}

// ==========================================
// STATISTICS
// ==========================================

function average(values) {
    if (!values.length) return null;

    if (values.some(value => value === Infinity)) {
        return Infinity;
    }

    return values.reduce((a, b) => a + b, 0) / values.length;
}

function averageOfLast(n) {
    const recent = solves().slice(-n);

    if (recent.length < n) return null;

    const sorted = recent
        .map(s => s.time)
        .sort((a, b) => a - b);

    if (n >= 5) {
        const trimmed = sorted.slice(1, -1);

        if (trimmed.filter(t => t === Infinity).length > 0) {
            return Infinity;
        }

        return average(trimmed);
    }

    return average(sorted);
}

function updateStats() {
    const all = solves();
    const times = all.map(s => s.time);
    const valid = times.filter(t => t !== Infinity);

    const best = valid.length ? Math.min(...valid) : null;

    $("bestStat").textContent =
        best === null ? "--" : formatTime(best);

    $("meanStat").textContent =
        times.length ? formatTime(average(times)) : "--";

    $("ao3Stat").textContent =
        formatTime(averageOfLast(3));

    $("ao5Stat").textContent =
        formatTime(averageOfLast(5));

    $("ao12Stat").textContent =
        formatTime(averageOfLast(12));

    $("countStat").textContent = all.length;

    // Left-side timer panel.
    $("sideCount").textContent = all.length;
    $("sideBest").textContent =
        best === null ? "--" : formatTime(best);
    $("sideMean").textContent =
        times.length ? formatTime(average(times)) : "--";
    $("sideAo5").textContent = formatTime(averageOfLast(5));
    $("sideAo12").textContent = formatTime(averageOfLast(12));

    renderHistory();
}

// ==========================================
// SOLVE HISTORY
// ==========================================

function renderHistory() {
    const container = $("solveRows");
    container.innerHTML = "";

    const all = solves();

    if (!all.length) {
        container.textContent = "No solves yet.";
        return;
    }

    all.slice().reverse().forEach((solve, index) => {
        const row = document.createElement("div");
        row.className = "solve-row";

        const number = all.length - index;

        const left = document.createElement("span");
        left.textContent = "#" + number;

        const right = document.createElement("strong");
        right.textContent = formatTime(solve.time);

        row.append(left, right);
        container.appendChild(row);
    });
}

// ==========================================
// SESSIONS
// ==========================================

function updateSessions() {
    const select = $("sessionSelect");
    select.innerHTML = "";

    sessions.forEach((session, index) => {
        const option = document.createElement("option");

        option.value = index;
        option.textContent = session.name;

        select.appendChild(option);
    });

    select.value = currentSession;
    $("sideSessionName").textContent =
        sessions[currentSession].name;
}

$("sessionSelect").addEventListener("change", e => {
    currentSession = Number(e.target.value);

    updateSessions();
    updateStats();
});

$("newSessionBtn").addEventListener("click", () => {
    const name = prompt("Enter a session name:");

    if (!name || !name.trim()) return;

    sessions.push({
        name: name.trim(),
        solves: []
    });

    currentSession = sessions.length - 1;

    saveData();
    updateSessions();
    updateStats();
});

$("renameSessionBtn").addEventListener("click", () => {
    const name = prompt(
        "New session name:",
        sessions[currentSession].name
    );

    if (!name || !name.trim()) return;

    sessions[currentSession].name = name.trim();

    saveData();
    updateSessions();
});

$("deleteSessionBtn").addEventListener("click", () => {
    if (sessions.length <= 1) {
        alert("You must keep at least one session.");
        return;
    }

    if (!confirm("Delete this session and all its solves?")) return;

    sessions.splice(currentSession, 1);
    currentSession = 0;

    saveData();
    updateSessions();
    updateStats();
});

$("clearBtn").addEventListener("click", () => {
    if (!confirm("Delete all solves in this session?")) return;

    sessions[currentSession].solves = [];

    saveData();
    updateStats();
});

// ==========================================
// CSV EXPORT
// ==========================================

$("exportBtn").addEventListener("click", () => {
    const all = solves();

    const rows = [
        ["Solve", "Time (ms)", "Date", "Type", "Cross", "F2L", "OLL", "PLL"]
    ];

    all.forEach((solve, index) => {
        rows.push([
            index + 1,
            solve.time === Infinity ? "DNF" : solve.time,
            new Date(solve.date).toISOString(),
            solve.type || "normal",
            ...(solve.splits || ["", "", "", ""])
        ]);
    });

    const csv = rows.map(row =>
        row.map(value => `"${value ?? ""}"`).join(",")
    ).join("\n");

    const blob = new Blob([csv], {
        type: "text/csv;charset=utf-8;"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "cube-solves.csv";
    link.click();

    URL.revokeObjectURL(url);
});

// ==========================================
// STARTUP
// ==========================================

updateSessions();
updateStats();
resetStepTimer();
newScramble();

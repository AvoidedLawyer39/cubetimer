
const $ = id => document.getElementById(id);

// ==========================================
// STORAGE
// ==========================================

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

function getSolves() {
    return sessions[currentSession].solves;
}

// ==========================================
// SETTINGS
// ==========================================

let precision = Number(localStorage.getItem("timerPrecision") || 2);
let inspectionEnabled =
    localStorage.getItem("inspectionEnabled") === "true";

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

function fmt(ms) {
    if (ms === Infinity) return "DNF";
    if (ms === null || ms === undefined) return "--";
    return (ms / 1000).toFixed(precision);
}

// ==========================================
// SCRAMBLE GENERATION
// ==========================================

let scramble = "";
let scrambleModule = null;
let scrambleLoading = false;

async function generateScramble() {
    if (scrambleLoading) return null;

    scrambleLoading = true;

    try {
        if (!scrambleModule) {
            scrambleModule = await import(
                "https://cdn.cubing.net/v0/js/cubing/scramble"
            );
        }

        const result =
            await scrambleModule.randomScrambleForEvent("333");

        return result.toString();
    } catch (error) {
        console.error("Scramble generation failed:", error);
        $("scramble").textContent = "Scramble could not load.";
        return null;
    } finally {
        scrambleLoading = false;
    }
}

async function newScramble() {
    const next = await generateScramble();
    if (!next) return;

    scramble = next;
    $("scramble").textContent = scramble;

    const cube = $("cubeMap");

    // Update the actual scramble visualization.
    await customElements.whenDefined("scramble-display");

    cube.setAttribute("event", "333");
    cube.setAttribute("visualization", "2D");
    cube.setAttribute("scramble", scramble);
}

$("newScrambleBtn").addEventListener("click", newScramble);

// ==========================================
// PAGE SWITCHING
// ==========================================

const pages = {
    timer: $("timerPage"),
    step: $("stepPage"),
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
let inspectionPenalty = 0;
let timerInterval = null;

let normalArming = false;
let normalArmed = false;
let normalArmTimeout = null;

function updateNormalDisplay() {
    if (timerPhase === "running") {
        $("timer").textContent = fmt(
            Date.now() - timerStart + inspectionPenalty
        );
    }

    if (timerPhase === "inspection") {
        const seconds = (Date.now() - inspectionStart) / 1000;

        if (seconds >= 17) {
            clearInterval(timerInterval);
            timerPhase = "idle";

            $("timer").textContent = "DNF";
            $("timerHint").textContent = "Inspection exceeded";

            saveSolve(Infinity, "normal");
            newScramble();
            return;
        }

        $("timer").textContent =
            seconds >= 15 ? "+2" : Math.ceil(15 - seconds);
    }
}

function beginInspection() {
    timerPhase = "inspection";
    inspectionStart = Date.now();

    $("timer").textContent = "15";
    $("timerHint").textContent = "Inspection";
    $("message").textContent = "";

    clearInterval(timerInterval);
    timerInterval = setInterval(updateNormalDisplay, 30);
}

function armNormalTimer() {
    if (timerPhase === "running" || normalArming) return;

    normalArming = true;
    normalArmed = false;

    $("timer").style.color = "#d22";
    $("timerHint").textContent = "Hold...";

    normalArmTimeout = setTimeout(() => {
        normalArmed = true;
        $("timer").style.color = "#16a000";
        $("timerHint").textContent = "Release to start";
    }, 450);
}

function releaseNormalTimer() {
    if (!normalArming) return;

    clearTimeout(normalArmTimeout);

    const ready = normalArmed;

    normalArming = false;
    normalArmed = false;

    $("timer").style.color = "";

    if (!ready) {
        $("timerHint").textContent =
            "Hold SPACE until green, then release";
        return;
    }

    if (timerPhase === "inspection") {
        const seconds = (Date.now() - inspectionStart) / 1000;

        if (seconds >= 17) {
            timerPhase = "idle";
            $("timer").textContent = "DNF";
            $("timerHint").textContent = "Inspection exceeded";
            return;
        }

        inspectionPenalty = seconds >= 15 ? 2000 : 0;
    } else {
        inspectionPenalty = 0;
    }

    timerPhase = "running";
    timerStart = Date.now();

    $("timerHint").textContent = "Solving...";
    $("message").textContent = "";

    clearInterval(timerInterval);
    timerInterval = setInterval(updateNormalDisplay, 10);
}

function cancelNormalArming() {
    clearTimeout(normalArmTimeout);
    normalArming = false;
    normalArmed = false;

    $("timer").style.color = "";
    $("timerHint").textContent =
        "Hold SPACE until green, then release";
}

function stopNormalTimer() {
    if (timerPhase !== "running") return;

    clearInterval(timerInterval);

    const total =
        Date.now() - timerStart + inspectionPenalty;

    timerPhase = "idle";

    $("timer").textContent = fmt(total);
    $("timerHint").textContent = "Solve saved";

    saveSolve(total, "normal");
    newScramble();
}

function normalKeyDown() {
    if (timerPhase === "running") {
        stopNormalTimer();
        return;
    }

    if (timerPhase === "idle" && inspectionEnabled) {
        beginInspection();
        return;
    }

    armNormalTimer();
}

// ==========================================
// STEP TIMER
// ==========================================

let stepPhase = "idle";
let stepStart = 0;
let stepLast = 0;
let stepSplits = [];
let stepInterval = null;

let stepArming = false;
let stepArmed = false;
let stepArmTimeout = null;

const stepNames = ["Cross", "F2L", "OLL", "PLL"];

function resetStepTimer() {
    clearInterval(stepInterval);

    stepPhase = "idle";
    stepSplits = [];

    $("stepTimer").textContent = "0.00";
    $("stepHint").textContent =
        "Hold SPACE until green, then release";

    stepNames.forEach(name => {
        $("split" + name).textContent = "--";
    });

    $("splitTotal").textContent = "--";
}

function armStepTimer() {
    if (stepPhase !== "idle" || stepArming) return;

    stepArming = true;
    stepArmed = false;

    $("stepTimer").style.color = "#d22";
    $("stepHint").textContent = "Hold...";

    stepArmTimeout = setTimeout(() => {
        stepArmed = true;
        $("stepTimer").style.color = "#16a000";
        $("stepHint").textContent = "Release to start";
    }, 450);
}

function releaseStepTimer() {
    if (!stepArming) return;

    clearTimeout(stepArmTimeout);

    const ready = stepArmed;

    stepArming = false;
    stepArmed = false;

    $("stepTimer").style.color = "";

    if (!ready) {
        $("stepHint").textContent =
            "Hold SPACE until green, then release";
        return;
    }

    stepPhase = "running";
    stepStart = Date.now();
    stepLast = stepStart;

    $("stepHint").textContent = "Press SPACE for Cross";

    clearInterval(stepInterval);

    stepInterval = setInterval(() => {
        $("stepTimer").textContent =
            fmt(Date.now() - stepStart);
    }, 10);
}

function recordStep() {
    if (stepPhase !== "running") return;

    const now = Date.now();
    const split = now - stepLast;

    stepSplits.push(split);
    stepLast = now;

    const index = stepSplits.length - 1;

    $("split" + stepNames[index]).textContent = fmt(split);

    if (stepSplits.length === 4) {
        const total = now - stepStart;

        clearInterval(stepInterval);
        stepPhase = "idle";

        $("stepTimer").textContent = fmt(total);
        $("splitTotal").textContent = fmt(total);
        $("stepHint").textContent = "Solve saved!";

        saveSolve(total, "step", [...stepSplits]);
        newScramble();
        return;
    }

    $("stepHint").textContent =
        "Press SPACE for " + stepNames[stepSplits.length];
}

function stepKeyDown() {
    if (stepPhase === "idle") {
        armStepTimer();
    } else {
        recordStep();
    }
}

// ==========================================
// MOUSE / TOUCH BUTTONS
// ==========================================

function setupPointerButton(button, onDown, onUp) {
    let pointerActive = false;

    button.addEventListener("pointerdown", e => {
        e.preventDefault();

        if (pointerActive) return;
        pointerActive = true;

        button.setPointerCapture(e.pointerId);
        onDown();
    });

    button.addEventListener("pointerup", e => {
        e.preventDefault();

        if (!pointerActive) return;
        pointerActive = false;

        onUp();
    });

    button.addEventListener("pointercancel", () => {
        if (!pointerActive) return;
        pointerActive = false;
        onUp();
    });

    button.addEventListener("click", e => {
        e.preventDefault();
    });
}

setupPointerButton(
    $("touchTimerBtn"),
    () => {
        if (timerPhase === "running") {
            stopNormalTimer();
        } else if (timerPhase === "idle" && inspectionEnabled) {
            beginInspection();
        } else {
            armNormalTimer();
        }
    },
    releaseNormalTimer
);

setupPointerButton(
    $("stepTouchBtn"),
    () => {
        if (stepPhase === "running") {
            recordStep();
        } else {
            armStepTimer();
        }
    },
    releaseStepTimer
);

// ==========================================
// KEYBOARD
// ==========================================

let spaceHeld = false;

document.addEventListener("keydown", e => {
    if (e.code !== "Space") return;

    e.preventDefault();

    if (
        e.target.matches("input, select, textarea") ||
        e.target.isContentEditable
    ) return;

    if (spaceHeld || e.repeat) return;

    spaceHeld = true;

    if (pages.timer.classList.contains("active")) {
        normalKeyDown();
    } else if (pages.step.classList.contains("active")) {
        stepKeyDown();
    }
});

document.addEventListener("keyup", e => {
    if (e.code !== "Space") return;

    e.preventDefault();
    spaceHeld = false;

    if (pages.timer.classList.contains("active")) {
        releaseNormalTimer();
    } else if (pages.step.classList.contains("active")) {
        releaseStepTimer();
    }
});

window.addEventListener("blur", () => {
    spaceHeld = false;

    if (normalArming) cancelNormalArming();

    if (stepArming) {
        clearTimeout(stepArmTimeout);
        stepArming = false;
        stepArmed = false;
        $("stepTimer").style.color = "";
        $("stepHint").textContent =
            "Hold SPACE until green, then release";
    }
});

// ==========================================
// SAVE SOLVES
// ==========================================

function saveSolve(time, type, splits = null) {
    getSolves().push({
        time,
        scramble,
        type,
        splits,
        date: Date.now()
    });

    saveData();
    updateStats();
}

// ==========================================
// STATISTICS
// ==========================================

function average(values) {
    if (!values.length) return null;

    return values.reduce((a, b) => a + b, 0) / values.length;
}

function rollingAverage(n) {
    const recent = getSolves().slice(-n);

    if (recent.length < n) return null;

    const sorted = recent.map(s => s.time).sort((a, b) => a - b);

    if (n >= 5) {
        return average(sorted.slice(1, -1));
    }

    return average(sorted);
}

function meanTime() {
    const times = getSolves().map(s => s.time);
    return average(times);
}

function bestTime() {
    const valid = getSolves()
        .map(s => s.time)
        .filter(t => t !== Infinity);

    return valid.length ? Math.min(...valid) : null;
}

function updateStats() {
    const all = getSolves();

    const best = bestTime();
    const mean = meanTime();
    const ao3 = rollingAverage(3);
    const ao5 = rollingAverage(5);
    const ao12 = rollingAverage(12);

    $("bestStat").textContent = fmt(best);
    $("meanStat").textContent = fmt(mean);
    $("ao3Stat").textContent = fmt(ao3);
    $("ao5Stat").textContent = fmt(ao5);
    $("ao12Stat").textContent = fmt(ao12);
    $("countStat").textContent = all.length;

    $("sideCount").textContent = all.length;
    $("sideBest").textContent = fmt(best);
    $("sideMean").textContent = fmt(mean);
    $("sideAo5").textContent = fmt(ao5);
    $("sideAo12").textContent = fmt(ao12);

    renderHistory();
}

// ==========================================
// HISTORY
// ==========================================

function renderHistory() {
    const side = $("solveRows");
    const full = $("statsHistory");

    side.innerHTML = "";
    full.innerHTML = "";

    const all = getSolves();

    if (!all.length) {
        side.textContent = "No solves yet.";
        full.textContent = "No solves yet.";
        return;
    }

    all.slice().reverse().forEach((solve, index) => {
        const number = all.length - index;

        const makeRow = () => {
            const row = document.createElement("div");
            row.className = "solve-row";

            const label = document.createElement("span");
            label.textContent = "#" + number;

            const time = document.createElement("strong");
            time.textContent = fmt(solve.time);

            row.append(label, time);
            return row;
        };

        side.appendChild(makeRow());
        full.appendChild(makeRow());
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
    const name = prompt("Session name:");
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
    if (sessions.length === 1) {
        alert("You need at least one session.");
        return;
    }

    if (!confirm("Delete this session and its solves?")) return;

    sessions.splice(currentSession, 1);
    currentSession = 0;

    saveData();
    updateSessions();
    updateStats();
});

$("clearBtn").addEventListener("click", () => {
    if (!confirm("Clear all solves in this session?")) return;

    sessions[currentSession].solves = [];

    saveData();
    updateStats();
});

// ==========================================
// CSV EXPORT
// ==========================================

$("exportBtn").addEventListener("click", () => {
    const rows = [
        ["Solve", "Time", "Date", "Type", "Cross", "F2L", "OLL", "PLL"]
    ];

    getSolves().forEach((solve, index) => {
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

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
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

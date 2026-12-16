
const $ = id => document.getElementById(id);

let sessions = JSON.parse(localStorage.getItem("cubeSessions") || "null") || [
    { name: "Session 1", solves: [] }
];
let currentSession = 0;

let phase = "idle";
let startTime = 0;
let inspectionStart = 0;
let inspectionPenalty = 0;
let timerInterval = null;
let inspectionEnabled = false;

let cfopPhase = "idle";
let cfopStart = 0;
let cfopLast = 0;
let cfopSplits = [];
let cfopInterval = null;

let scramble = "";

// ---------------- DATA ----------------

function saveData() {
    localStorage.setItem("cubeSessions", JSON.stringify(sessions));
}

function currentSolves() {
    return sessions[currentSession].solves;
}

function formatTime(ms, precision = 2) {
    if (ms === Infinity) return "DNF";
    if (ms === null || ms === undefined) return "--";

    return (ms / 1000).toFixed(precision);
}

function displayTime(ms) {
    const precision = Number($("timerPrecision").value);
    return formatTime(ms, precision);
}

function randomScramble() {
    const faces = ["R", "L", "U", "D", "F", "B"];
    const suffixes = ["", "'", "2"];
    const moves = [];

    while (moves.length < 20) {
        const face = faces[Math.floor(Math.random() * faces.length)];

        if (moves.length && face === moves[moves.length - 1][0]) continue;

        moves.push(face + suffixes[Math.floor(Math.random() * 3)]);
    }

    return moves.join(" ");
}

function newScramble() {
    scramble = randomScramble();
    $("scramble").textContent = scramble;
    $("cfopScramble").textContent = scramble;

    const cubeMap = $("cubeMap");
    cubeMap.setAttribute("scramble", scramble);
}

$("newScrambleBtn").onclick = newScramble;
$("cfopNewScramble").onclick = newScramble;

// ---------------- PAGE SWITCHING ----------------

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
}

$("pageSelect").addEventListener("change", e => {
    switchPage(e.target.value);
});

switchPage("timer");

// ---------------- NORMAL TIMER ----------------

function startInspection() {
    phase = "inspection";
    inspectionStart = Date.now();
    inspectionPenalty = 0;

    $("timerHint").textContent = "Inspection";
    $("message").textContent = "";
    $("timer").textContent = "15";

    clearInterval(timerInterval);

    timerInterval = setInterval(() => {
        const elapsed = (Date.now() - inspectionStart) / 1000;

        if (elapsed >= 17) {
            phase = "idle";
            clearInterval(timerInterval);
            $("timer").textContent = "DNF";
            $("timerHint").textContent = "Inspection time exceeded";
            inspectionPenalty = Infinity;
            return;
        }

        $("timer").textContent = elapsed >= 15 ? "+2" : Math.ceil(15 - elapsed);
    }, 50);
}

function startTimer() {
    clearInterval(timerInterval);

    if (phase === "inspection") {
        const elapsed = (Date.now() - inspectionStart) / 1000;

        if (elapsed >= 17) {
            phase = "idle";
            $("timer").textContent = "DNF";
            return;
        }

        inspectionPenalty = elapsed >= 15 ? 2000 : 0;
    } else {
        inspectionPenalty = 0;
    }

    phase = "running";
    startTime = Date.now();

    $("timerHint").textContent = "Solving...";
    $("message").textContent = "";

    timerInterval = setInterval(() => {
        $("timer").textContent = displayTime(
            Date.now() - startTime + inspectionPenalty
        );
    }, 10);
}

function stopTimer() {
    if (phase !== "running") return;

    clearInterval(timerInterval);

    const elapsed = Date.now() - startTime + inspectionPenalty;
    phase = "idle";

    currentSolves().push({
        time: elapsed,
        scramble,
        date: Date.now()
    });

    saveData();
    updateStats();

    $("timer").textContent = displayTime(elapsed);
    $("timerHint").textContent = "Press SPACE for next solve";

    newScramble();
}

function normalPress() {
    if (phase === "running") {
        stopTimer();
    } else if (phase === "idle") {
        if (inspectionEnabled) {
            startInspection();
        } else {
            startTimer();
        }
    }
}

// ---------------- CFOP TIMER ----------------

function resetCFOP() {
    clearInterval(cfopInterval);
    cfopPhase = "idle";
    cfopSplits = [];

    ["Cross", "F2L", "OLL", "PLL"].forEach(name => {
        $("split" + name).textContent = "--";
    });

    $("splitTotal").textContent = "--";
    $("cfopTimer").textContent = "0.00";
    $("cfopHint").textContent = "Press SPACE to start";
}

function cfopPress() {
    if (cfopPhase === "idle") {
        cfopPhase = "running";
        cfopStart = Date.now();
        cfopLast = cfopStart;

        $("cfopHint").textContent = "Press for Cross split";

        cfopInterval = setInterval(() => {
            $("cfopTimer").textContent = displayTime(Date.now() - cfopStart);
        }, 10);

        return;
    }

    if (cfopPhase !== "running") return;

    const now = Date.now();
    const split = now - cfopLast;
    cfopSplits.push(split);
    cfopLast = now;

    const names = ["Cross", "F2L", "OLL", "PLL"];
    const name = names[cfopSplits.length - 1];

    if (name) {
        $("split" + name).textContent = displayTime(split);
    }

    if (cfopSplits.length === 4) {
        const total = now - cfopStart;

        clearInterval(cfopInterval);
        cfopPhase = "idle";

        $("splitTotal").textContent = displayTime(total);
        $("cfopTimer").textContent = displayTime(total);
        $("cfopHint").textContent = "Solve saved";

        currentSolves().push({
            time: total,
            scramble,
            date: Date.now(),
            splits: [...cfopSplits]
        });

        saveData();
        updateStats();
        newScramble();
    } else {
        $("cfopHint").textContent =
            "Press for " + names[cfopSplits.length] + " split";
    }
}

$("cfopTouchBtn").onclick = cfopPress;
$("touchTimerBtn").onclick = normalPress;

// ---------------- KEYBOARD ----------------

let spaceHeld = false;

document.addEventListener("keydown", e => {
    if (e.code !== "Space") return;

    e.preventDefault();

    if (e.repeat || spaceHeld) return;
    spaceHeld = true;

    if ($("timerPage").classList.contains("active")) {
        normalPress();
    } else if ($("cfopPage").classList.contains("active")) {
        cfopPress();
    }
});

document.addEventListener("keyup", e => {
    if (e.code !== "Space") return;

    e.preventDefault();
    spaceHeld = false;
});

window.addEventListener("blur", () => {
    spaceHeld = false;
});

// ---------------- INSPECTION SETTINGS ----------------

$("inspectionToggle").addEventListener("change", e => {
    inspectionEnabled = e.target.checked;
    localStorage.setItem("inspectionEnabled", inspectionEnabled);
});

inspectionEnabled = localStorage.getItem("inspectionEnabled") === "true";
$("inspectionToggle").checked = inspectionEnabled;

// ---------------- STATISTICS ----------------

function average(times) {
    if (!times.length) return null;
    if (times.some(t => t === Infinity)) return Infinity;

    return times.reduce((a, b) => a + b, 0) / times.length;
}

function averageOf(times, n) {
    if (times.length < n) return null;

    const group = times.slice(-n).map(s => s.time);
    const sorted = [...group].sort((a, b) => a - b);

    if (n >= 5) {
        const trimmed = sorted.slice(1, -1);
        if (trimmed.length === 0 || trimmed.some(t => t === Infinity)) {
            return Infinity;
        }
        return average(trimmed);
    }

    return average(group);
}

function updateStats() {
    const solves = currentSolves();
    const times = solves.map(s => s.time);
    const valid = times.filter(t => t !== Infinity);

    $("bestStat").textContent = valid.length
        ? displayTime(Math.min(...valid))
        : "--";

    $("meanStat").textContent = times.length
        ? displayTime(average(times))
        : "--";

    $("ao3Stat").textContent = displayTime(averageOf(solves, 3));
    $("ao5Stat").textContent = displayTime(averageOf(solves, 5));
    $("ao12Stat").textContent = displayTime(averageOf(solves, 12));
    $("countStat").textContent = solves.length;

    const rows = $("solveRows");
    rows.innerHTML = "";

    if (!solves.length) {
        rows.textContent = "No solves yet.";
    } else {
        solves.slice(-30).reverse().forEach((solve, index) => {
            const row = document.createElement("div");
            row.className = "solve-row";

            const number = solves.length - index;

            const left = document.createElement("span");
            left.textContent = "#" + number;

            const right = document.createElement("strong");
            right.textContent = displayTime(solve.time);

            row.append(left, right);
            rows.appendChild(row);
        });
    }
}

// ---------------- SESSIONS ----------------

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
}

$("sessionSelect").addEventListener("change", e => {
    currentSession = Number(e.target.value);
    updateStats();
});

$("newSessionBtn").onclick = () => {
    const name = prompt("Session name:");

    if (!name) return;

    sessions.push({ name, solves: [] });
    currentSession = sessions.length - 1;

    saveData();
    updateSessions();
    updateStats();
};

$("renameSessionBtn").onclick = () => {
    const name = prompt("New session name:", sessions[currentSession].name);

    if (!name) return;

    sessions[currentSession].name = name;
    saveData();
    updateSessions();
};

$("deleteSessionBtn").onclick = () => {
    if (sessions.length === 1) {
        alert("You need at least one session.");
        return;
    }

    if (!confirm("Delete this session and all its solves?")) return;

    sessions.splice(currentSession, 1);
    currentSession = 0;

    saveData();
    updateSessions();
    updateStats();
};

$("clearBtn").onclick = () => {
    if (!confirm("Clear all solves in this session?")) return;

    sessions[currentSession].solves = [];
    saveData();
    updateStats();
};

// ---------------- CSV EXPORT ----------------

$("exportBtn").onclick = () => {
    const solves = currentSolves();

    const csv = [
        "Solve,Time,Date",
        ...solves.map((s, i) =>
            `${i + 1},${s.time},${new Date(s.date).toISOString()}`
        )
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "cube-solves.csv";
    a.click();

    URL.revokeObjectURL(url);
};

// ---------------- STARTUP ----------------

updateSessions();
updateStats();
newScramble();
resetCFOP();

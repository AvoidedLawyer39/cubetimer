
import { randomScrambleForEvent } from "https://cdn.cubing.net/v0/js/cubing/scramble";
import "https://cdn.cubing.net/v0/js/scramble-display";

const $ = id => document.getElementById(id);

const timerDisplay = $("timer");
const scrambleText = $("scrambleText");
const newScrambleButton = $("newScramble");
const cubeMap = $("cubeMap");

const solveCount = $("solveCount");
const bestTime = $("bestTime");
const meanTime = $("meanTime");
const ao5Display = $("ao5");
const ao12Display = $("ao12");
const currentSessionName = $("currentSessionName");

const createSessionModal = $("createSessionModal");
const sessionsModal = $("sessionsModal");
const solvesModal = $("solvesModal");
const renameSessionModal = $("renameSessionModal");

const newSessionNameInput = $("newSessionName");
const renameSessionNameInput = $("renameSessionName");
const sessionsList = $("sessionsList");
const solvesModalList = $("solvesModalList");

const STORAGE_KEY = "cubeTimerSessions";
const OLD_STORAGE_KEY = "cubeTimerSolves";

function createId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function loadSessions() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));

        if (Array.isArray(saved)) {
            const valid = saved
                .filter(session => session && typeof session === "object")
                .map(session => ({
                    id: session.id || createId(),
                    name: String(session.name || "Untitled Session"),
                    solves: Array.isArray(session.solves) ? session.solves : []
                }));

            if (valid.length > 0) return valid;
        }
    } catch (error) {
        console.error("Could not load sessions:", error);
    }

    let oldSolves = [];

    try {
        const oldData = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY));
        if (Array.isArray(oldData)) oldSolves = oldData;
    } catch {
        oldSolves = [];
    }

    const firstSession = {
        id: createId(),
        name: "Default",
        solves: oldSolves
    };

    return [firstSession];
}

let sessions = loadSessions();
let activeSessionId = sessions[0].id;
let renameTargetId = null;

let state = "idle";
let startTime = 0;
let elapsed = 0;
let frame = null;
let holdTimeout = null;
let spaceDown = false;
let ready = false;

function getActiveSession() {
    return sessions.find(session => session.id === activeSessionId) || sessions[0];
}

function getSolves() {
    return getActiveSession().solves;
}

function saveSessions() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch (error) {
        console.error("Could not save sessions:", error);
        alert("Your sessions could not be saved. Check your browser storage settings.");
    }
}

function formatTime(ms) {
    return (ms / 1000).toFixed(2);
}

function getSolveTime(solve) {
    return solve.time + (solve.plusTwo ? 2000 : 0);
}

function displaySolveTime(solve) {
    return formatTime(getSolveTime(solve)) + (solve.plusTwo ? "+" : "");
}

function average(values) {
    const sorted = [...values].sort((a, b) => a - b);

    if (sorted.length >= 5) {
        sorted.shift();
        sorted.pop();
    }

    return sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
}

function renderStats() {
    const solves = getSolves();

    currentSessionName.textContent = getActiveSession().name;
    solveCount.textContent = solves.length;

    if (solves.length === 0) {
        bestTime.textContent = "--";
        meanTime.textContent = "--";
        ao5Display.textContent = "--";
        ao12Display.textContent = "--";
        return;
    }

    const times = solves.map(getSolveTime);

    bestTime.textContent = formatTime(Math.min(...times));

    const mean = times.reduce((sum, value) => sum + value, 0) / times.length;
    meanTime.textContent = formatTime(mean);

    ao5Display.textContent = times.length >= 5
        ? formatTime(average(times.slice(-5)))
        : "--";

    ao12Display.textContent = times.length >= 12
        ? formatTime(average(times.slice(-12)))
        : "--";
}

function openModal(modal) {
    document.querySelectorAll(".modal-overlay").forEach(item => {
        item.classList.remove("open");
    });

    modal.classList.add("open");
}

function closeModal(modal) {
    modal.classList.remove("open");
}

function renderSolves() {
    const solves = getSolves();
    solvesModalList.innerHTML = "";

    if (solves.length === 0) {
        const empty = document.createElement("p");
        empty.className = "no-solves";
        empty.textContent = "No solves in this session yet.";
        solvesModalList.appendChild(empty);
        return;
    }

    [...solves].reverse().forEach((solve, reversedIndex) => {
        const originalIndex = solves.length - 1 - reversedIndex;

        const row = document.createElement("div");
        row.className = "solve-row";

        const number = document.createElement("span");
        number.className = "solve-number";
        number.textContent = originalIndex + 1;

        const time = document.createElement("span");
        time.className = "solve-time";
        time.textContent = displaySolveTime(solve);

        if (solve.plusTwo) time.classList.add("solve-penalty");

        const actions = document.createElement("div");
        actions.className = "solve-actions";

        const penaltyButton = document.createElement("button");
        penaltyButton.type = "button";
        penaltyButton.className = "solve-action";
        penaltyButton.textContent = solve.plusTwo ? "−2" : "+2";
        penaltyButton.title = solve.plusTwo ? "Remove penalty" : "Add 2-second penalty";

        penaltyButton.addEventListener("click", () => {
            solve.plusTwo = !solve.plusTwo;
            saveSessions();
            renderStats();
            renderSolves();
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.className = "solve-action delete-button";
        deleteButton.textContent = "×";
        deleteButton.title = "Delete solve";

        deleteButton.addEventListener("click", () => {
            if (!confirm("Delete solve #" + (originalIndex + 1) + "?")) return;

            solves.splice(originalIndex, 1);
            saveSessions();
            renderStats();
            renderSolves();
        });

        actions.append(penaltyButton, deleteButton);
        row.append(number, time, actions);
        solvesModalList.appendChild(row);
    });
}

function renderSessionsList() {
    sessionsList.innerHTML = "";

    sessions.forEach(session => {
        const item = document.createElement("div");
        item.className = "session-item";

        if (session.id === activeSessionId) {
            item.classList.add("active-session");
        }

        const info = document.createElement("div");
        info.className = "session-item-info";

        const name = document.createElement("div");
        name.className = "session-item-name";
        name.textContent = session.name;

        const count = document.createElement("div");
        count.className = "session-item-count";
        count.textContent = session.solves.length +
            (session.solves.length === 1 ? " solve" : " solves");

        info.append(name, count);

        const actions = document.createElement("div");
        actions.className = "session-item-actions";

        const openButton = document.createElement("button");
        openButton.type = "button";
        openButton.textContent = session.id === activeSessionId ? "Current" : "Open";
        openButton.disabled = session.id === activeSessionId;

        openButton.addEventListener("click", () => {
            activeSessionId = session.id;
            saveSessions();
            renderStats();
            closeModal(sessionsModal);
        });

        const renameButton = document.createElement("button");
        renameButton.type = "button";
        renameButton.textContent = "Rename";

        renameButton.addEventListener("click", () => {
            renameTargetId = session.id;
            renameSessionNameInput.value = session.name;
            openModal(renameSessionModal);
            renameSessionNameInput.focus();
            renameSessionNameInput.select();
        });

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            if (sessions.length <= 1) {
                alert("You need to keep at least one session.");
                return;
            }

            if (!confirm('Delete "' + session.name + '" and all its solves?')) return;

            sessions = sessions.filter(item => item.id !== session.id);

            if (activeSessionId === session.id) {
                activeSessionId = sessions[0].id;
            }

            saveSessions();
            renderStats();
            renderSessionsList();
        });

        actions.append(openButton, renameButton, deleteButton);
        item.append(info, actions);
        sessionsList.appendChild(item);
    });
}

function createNewSession() {
    const name = newSessionNameInput.value.trim();

    if (!name) {
        alert("Please enter a session name.");
        newSessionNameInput.focus();
        return;
    }

    const newSession = {
        id: createId(),
        name,
        solves: []
    };

    sessions.push(newSession);
    activeSessionId = newSession.id;

    saveSessions();
    renderStats();

    newSessionNameInput.value = "";
    closeModal(createSessionModal);
}

function renameSession() {
    const name = renameSessionNameInput.value.trim();

    if (!name) {
        alert("Please enter a session name.");
        renameSessionNameInput.focus();
        return;
    }

    const session = sessions.find(item => item.id === renameTargetId);
    if (!session) return;

    session.name = name;

    saveSessions();
    renderStats();
    closeModal(renameSessionModal);
    renderSessionsList();
}

function addSolve(time) {
    getSolves().push({
        time: Math.round(time),
        plusTwo: false,
        date: Date.now()
    });

    saveSessions();
    renderStats();
}

function tick() {
    if (state !== "running") return;

    elapsed = performance.now() - startTime;
    timerDisplay.textContent = formatTime(elapsed);
    frame = requestAnimationFrame(tick);
}

function startTimer() {
    state = "running";
    startTime = performance.now();

    timerDisplay.classList.remove("ready");
    timerDisplay.classList.add("running");
    document.body.classList.add("preparing");

    tick();
}

function stopTimer() {
    if (state !== "running") return;

    state = "stopped";
    cancelAnimationFrame(frame);

    elapsed = performance.now() - startTime;
    timerDisplay.textContent = formatTime(elapsed);

    timerDisplay.classList.remove("running", "ready");
    document.body.classList.remove("preparing");

    addSolve(elapsed);
    generateScramble();
}

function resetForNextSolve() {
    state = "idle";
    elapsed = 0;

    timerDisplay.textContent = "0.00";
    timerDisplay.classList.remove("running", "ready");
}

function beginHold() {
    ready = false;

    holdTimeout = setTimeout(() => {
        if (spaceDown && state === "idle") {
            ready = true;
            timerDisplay.classList.add("ready");
            document.body.classList.add("preparing");
        }
    }, 350);
}

document.addEventListener("keydown", event => {
    if (event.code !== "Space") return;

    event.preventDefault();

    if (event.repeat || spaceDown) return;

    // Don't start the timer while typing in a popup.
    if (event.target instanceof HTMLInputElement) return;

    spaceDown = true;

    if (state === "running") {
        stopTimer();
        return;
    }

    if (state === "stopped") resetForNextSolve();

    if (state === "idle") beginHold();
});

document.addEventListener("keyup", event => {
    if (event.code !== "Space") return;

    event.preventDefault();

    if (!spaceDown) return;

    spaceDown = false;
    clearTimeout(holdTimeout);

    if (state === "idle" && ready) {
        ready = false;
        startTimer();
    } else {
        ready = false;
        timerDisplay.classList.remove("ready");
        document.body.classList.remove("preparing");
    }
});

window.addEventListener("blur", () => {
    spaceDown = false;
    clearTimeout(holdTimeout);

    if (state !== "running") {
        ready = false;
        timerDisplay.classList.remove("ready");
        document.body.classList.remove("preparing");
    }
});

async function generateScramble() {
    newScrambleButton.disabled = true;
    scrambleText.textContent = "Generating...";

    try {
        const scramble = await randomScrambleForEvent("333");
        const scrambleString = scramble.toString();

        scrambleText.textContent = scrambleString;
        cubeMap.setAttribute("scramble", scrambleString);
    } catch (error) {
        scrambleText.textContent = "Couldn't generate scramble.";
        console.error("Scramble error:", error);
    }

    newScrambleButton.disabled = false;
}

/* Session manager buttons */

$("saveNewSession").addEventListener("click", () => {
    newSessionNameInput.value = "";
    openModal(createSessionModal);
    newSessionNameInput.focus();
});

$("confirmNewSession").addEventListener("click", createNewSession);

$("viewSessions").addEventListener("click", () => {
    renderSessionsList();
    openModal(sessionsModal);
});

$("viewSolves").addEventListener("click", () => {
    $("solvesModalTitle").textContent = "Solves — " + getActiveSession().name;
    renderSolves();
    openModal(solvesModal);
});

$("confirmRename").addEventListener("click", renameSession);

/* Scramble button */

newScrambleButton.addEventListener("click", generateScramble);

/* Modal close buttons */

document.querySelectorAll("[data-close]").forEach(button => {
    button.addEventListener("click", () => {
        closeModal($(button.dataset.close));
    });
});

document.querySelectorAll(".modal-overlay").forEach(overlay => {
    overlay.addEventListener("click", event => {
        if (event.target === overlay) closeModal(overlay);
    });
});

/* Enter key support */

newSessionNameInput.addEventListener("keydown", event => {
    if (event.key === "Enter") createNewSession();
});

renameSessionNameInput.addEventListener("keydown", event => {
    if (event.key === "Enter") renameSession();
});

saveSessions();
renderStats();
generateScramble();

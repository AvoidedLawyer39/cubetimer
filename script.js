
import { randomScrambleForEvent } from "https://cdn.cubing.net/v0/js/cubing/scramble";
import "https://cdn.cubing.net/v0/js/scramble-display";

const timerDisplay = document.getElementById("timer");
const scrambleText = document.getElementById("scrambleText");
const newScrambleButton = document.getElementById("newScramble");
const cubeMap = document.getElementById("cubeMap");

const recentList = document.getElementById("recentList");
const solveCount = document.getElementById("solveCount");
const bestTime = document.getElementById("bestTime");
const meanTime = document.getElementById("meanTime");
const ao5Display = document.getElementById("ao5");
const ao12Display = document.getElementById("ao12");

const STORAGE_KEY = "cubeTimerSolves";

let solves = loadSolves();

let state = "idle";
let startTime = 0;
let elapsed = 0;
let frame = null;
let holdTimeout = null;
let spaceDown = false;
let ready = false;

function loadSolves() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
}

function saveSolves() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(solves));
    } catch (error) {
        console.error("Could not save solves:", error);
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

function renderSolves() {
    solveCount.textContent = solves.length;
    recentList.innerHTML = "";

    if (solves.length === 0) {
        const empty = document.createElement("p");
        empty.className = "no-solves";
        empty.textContent = "No solves yet";
        recentList.appendChild(empty);

        bestTime.textContent = "--";
        meanTime.textContent = "--";
        ao5Display.textContent = "--";
        ao12Display.textContent = "--";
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

        if (solve.plusTwo) {
            time.classList.add("solve-penalty");
        }

        // +2 / -2 button
        const actions = document.createElement("div");
        actions.className = "solve-actions";

        const penaltyButton = document.createElement("button");
        penaltyButton.className = "solve-action penalty-button";
        penaltyButton.type = "button";
        penaltyButton.textContent = solve.plusTwo ? "−2" : "+2";
        penaltyButton.title = solve.plusTwo
            ? "Remove 2-second penalty"
            : "Add 2-second penalty";

        penaltyButton.addEventListener("click", () => {
            solve.plusTwo = !solve.plusTwo;
            saveSolves();
            renderSolves();
        });

        // Delete button
        const deleteButton = document.createElement("button");
        deleteButton.className = "solve-action delete-button";
        deleteButton.type = "button";
        deleteButton.textContent = "×";
        deleteButton.title = "Delete solve";

        deleteButton.addEventListener("click", () => {
            if (!confirm("Delete solve #" + (originalIndex + 1) + "?")) {
                return;
            }

            solves.splice(originalIndex, 1);
            saveSolves();
            renderSolves();
        });

        actions.append(penaltyButton, deleteButton);
        row.append(number, time, actions);
        recentList.appendChild(row);
    });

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

function addSolve(time) {
    solves.push({
        time: Math.round(time),
        plusTwo: false,
        date: Date.now()
    });

    saveSolves();
    renderSolves();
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

    // Automatically get the next scramble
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

document.addEventListener("keydown", (event) => {
    if (event.code !== "Space") return;

    event.preventDefault();

    if (event.repeat || spaceDown) return;

    spaceDown = true;

    if (state === "running") {
        stopTimer();
        return;
    }

    if (state === "stopped") {
        resetForNextSolve();
    }

    if (state === "idle") {
        beginHold();
    }
});

document.addEventListener("keyup", (event) => {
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

newScrambleButton.addEventListener("click", generateScramble);

renderSolves();
generateScramble();

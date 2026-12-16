
import { randomScrambleForEvent } from "https://cdn.cubing.net/v0/js/cubing/scramble";
import "https://cdn.cubing.net/v0/js/scramble-display";

const timerDisplay = document.getElementById("timer");
const scrambleText = document.getElementById("scrambleText");
const newScrambleButton = document.getElementById("newScramble");
const cubeMap = document.getElementById("cubeMap");

let state = "idle";
let startTime = 0;
let elapsed = 0;
let frame = null;
let holdTimeout = null;
let spaceDown = false;
let ready = false;

function formatTime(ms) {
    return (ms / 1000).toFixed(2);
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

    tick();
}

function stopTimer() {
    state = "stopped";
    cancelAnimationFrame(frame);

    elapsed = performance.now() - startTime;
    timerDisplay.textContent = formatTime(elapsed);

    timerDisplay.classList.remove("running", "ready");
    document.body.classList.remove("preparing");
}

function resetTimer() {
    state = "idle";
    elapsed = 0;

    cancelAnimationFrame(frame);

    timerDisplay.textContent = "0.00";
    timerDisplay.classList.remove("running", "ready");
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
        resetTimer();
        return;
    }

    ready = false;

    holdTimeout = setTimeout(() => {
        if (spaceDown && state === "idle") {
            ready = true;
            timerDisplay.classList.add("ready");
            document.body.classList.add("preparing");
        }
    }, 350);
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
    ready = false;
    clearTimeout(holdTimeout);

    timerDisplay.classList.remove("ready");
    document.body.classList.remove("preparing");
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
        console.error(error);
    }

    newScrambleButton.disabled = false;
}

newScrambleButton.addEventListener("click", generateScramble);

generateScramble();

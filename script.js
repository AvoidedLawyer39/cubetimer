
import { randomScrambleForEvent } from "https://cdn.cubing.net/v0/js/cubing/scramble";
import "https://cdn.cubing.net/v0/js/scramble-display";

const timerDisplay = document.getElementById("timer");
const scrambleText = document.getElementById("scrambleText");
const newScrambleButton = document.getElementById("newScramble");
const cubeMap = document.getElementById("cubeMap");

let state = "idle";
let startTime = 0;
let elapsed = 0;
let animationFrame = null;
let holdTimeout = null;
let spaceDown = false;
let ready = false;

function formatTime(milliseconds) {
    return (milliseconds / 1000).toFixed(2);
}

function updateTimer() {
    if (state !== "running") return;

    elapsed = performance.now() - startTime;
    timerDisplay.textContent = formatTime(elapsed);

    animationFrame = requestAnimationFrame(updateTimer);
}

function startTimer() {
    state = "running";
    startTime = performance.now() - elapsed;

    timerDisplay.classList.remove("ready");
    timerDisplay.classList.add("running");

    updateTimer();
}

function stopTimer() {
    state = "stopped";

    cancelAnimationFrame(animationFrame);

    elapsed = performance.now() - startTime;
    timerDisplay.textContent = formatTime(elapsed);

    timerDisplay.classList.remove("ready", "running");
}

function resetTimer() {
    state = "idle";
    elapsed = 0;

    cancelAnimationFrame(animationFrame);

    timerDisplay.textContent = "0.00";
    timerDisplay.classList.remove("ready", "running");
}

function handleSpaceDown(event) {
    if (event.code !== "Space" || event.repeat) return;

    event.preventDefault();

    if (spaceDown) return;
    spaceDown = true;

    if (state === "running") {
        stopTimer();
        return;
    }

    if (state === "stopped") {
        resetTimer();
        return;
    }

    if (state === "idle") {
        ready = false;

        holdTimeout = setTimeout(() => {
            if (spaceDown && state === "idle") {
                ready = true;
                timerDisplay.classList.add("ready");
            }
        }, 350);
    }
}

function handleSpaceUp(event) {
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
    }
}

document.addEventListener("keydown", handleSpaceDown);
document.addEventListener("keyup", handleSpaceUp);

window.addEventListener("blur", () => {
    spaceDown = false;
    ready = false;
    clearTimeout(holdTimeout);
    timerDisplay.classList.remove("ready");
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

generateScramble();

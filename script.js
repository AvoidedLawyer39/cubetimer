import { randomScrambleForEvent } from "https://cdn.cubing.net/v0/js/cubing/scramble";

import "https://cdn.cubing.net/v0/js/scramble-display";

const scrambleText = document.getElementById("scrambleText");
const newScrambleButton = document.getElementById("newScramble");
const cubeMap = document.getElementById("cubeMap");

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

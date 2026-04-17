import {
    elappShell,
    elbox,
    eldifficultySelect,
    elintroOverlay,
    elloader,
    elloaderText,
    elmMathProblem,
    elsettingsPanel,
    elsettingsToggle,
    elsoundToggle,
    elstartGameButton,
    elstatusText,
    eltimerBar,
    eltimerText,
    elwinAudio,
    elwrongAudio
} from "./html-elements.js";

const BOARD_SIZE = 16;
const GRID_COLUMNS = 4;
const QUESTION_SECONDS = 10;
const QUESTION_MS = QUESTION_SECONDS * 1000;
const MAX_WRONG_ATTEMPTS = 3;
const LOADER_DELAY = 320;
const CORRECT_FEEDBACK_DELAY = 850;
const REVEAL_FEEDBACK_DELAY = 1000;
const QUICK_RESET_DELAY = 240;
const FLASH_DELAY = 260;

const state = {
    difficulty: "medium",
    activeIndex: 0,
    locked: true,
    started: false,
    soundEnabled: true,
    keyboardMode: false,
    roundTimer: 0,
    questionTimer: 0,
    countdownTimer: 0,
    questionDeadline: 0,
    wrongAttempts: 0,
    flashTimer: 0,
    currentProblem: null,
    currentChoices: []
};

function sleep(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(list) {
    return list[randomInt(0, list.length - 1)];
}

function shuffle(list) {
    const items = [...list];

    for (let index = items.length - 1; index > 0; index -= 1) {
        const swapIndex = randomInt(0, index);
        [items[index], items[swapIndex]] = [items[swapIndex], items[index]];
    }

    return items;
}

function setStatus(message) {
    elstatusText.textContent = message;
}

function openSettings() {
    elsettingsPanel.hidden = false;
    elsettingsToggle.setAttribute("aria-expanded", "true");
}

function closeSettings() {
    elsettingsPanel.hidden = true;
    elsettingsToggle.setAttribute("aria-expanded", "false");
}

function toggleSettings() {
    if (elsettingsPanel.hidden) {
        openSettings();
        return;
    }

    closeSettings();
}

function clearRoundTimer() {
    if (state.roundTimer) {
        window.clearTimeout(state.roundTimer);
        state.roundTimer = 0;
    }
}

function clearQuestionTimer() {
    if (state.questionTimer) {
        window.clearTimeout(state.questionTimer);
        state.questionTimer = 0;
    }

    if (state.countdownTimer) {
        window.clearInterval(state.countdownTimer);
        state.countdownTimer = 0;
    }
}

function updateTimerUI(secondsLeft = QUESTION_SECONDS, ratio = 1) {
    const safeSeconds = Math.max(0, Math.min(QUESTION_SECONDS, secondsLeft));
    const safeRatio = Math.max(0, Math.min(1, ratio));

    eltimerText.textContent = `${safeSeconds}s`;
    eltimerBar.style.transform = `scaleX(${safeRatio})`;
    eltimerBar.classList.toggle("is-low", safeSeconds <= 3);
}

function startQuestionTimer() {
    clearQuestionTimer();

    state.questionDeadline = Date.now() + QUESTION_MS;

    const tick = () => {
        const remainingMs = Math.max(0, state.questionDeadline - Date.now());
        const secondsLeft = Math.ceil(remainingMs / 1000);

        updateTimerUI(secondsLeft, remainingMs / QUESTION_MS);

        if (remainingMs <= 0 && state.countdownTimer) {
            window.clearInterval(state.countdownTimer);
            state.countdownTimer = 0;
        }
    };

    tick();
    state.countdownTimer = window.setInterval(tick, 100);
    state.questionTimer = window.setTimeout(handleTimeExpired, QUESTION_MS);
}

function clearFlashState() {
    if (state.flashTimer) {
        window.clearTimeout(state.flashTimer);
        state.flashTimer = 0;
    }

    elappShell.classList.remove("is-success", "is-error");
}

function flashShell(kind) {
    clearFlashState();
    elappShell.classList.add(kind);

    state.flashTimer = window.setTimeout(() => {
        elappShell.classList.remove(kind);
        state.flashTimer = 0;
    }, FLASH_DELAY);
}

function updateSoundButton() {
    elsoundToggle.setAttribute("aria-pressed", String(state.soundEnabled));
    elsoundToggle.classList.toggle("is-muted", !state.soundEnabled);

    const label = state.soundEnabled ? "Ovozni o'chirish" : "Ovozni yoqish";
    elsoundToggle.setAttribute("aria-label", label);
    elsoundToggle.setAttribute("title", label);
}

function syncDifficultySelect() {
    eldifficultySelect.value = state.difficulty;
}

function showLoader(message) {
    clearRoundTimer();
    clearQuestionTimer();
    elloaderText.textContent = message;
    elloader.classList.add("is-visible");
    elloader.setAttribute("aria-hidden", "false");
}

function hideLoader() {
    elloader.classList.remove("is-visible");
    elloader.setAttribute("aria-hidden", "true");
}

function hideIntro() {
    if (document.activeElement === elstartGameButton) {
        elstartGameButton.blur();
    }

    elintroOverlay.classList.remove("is-visible");
    elintroOverlay.setAttribute("aria-hidden", "true");
}

function prepareAudio() {
    [elwinAudio, elwrongAudio].forEach((audioElement) => {
        audioElement.preload = "auto";

        try {
            audioElement.load();
        } catch (error) {
            void error;
        }
    });
}

function stopSound(audioElement) {
    try {
        audioElement.pause();
        audioElement.currentTime = 0;
    } catch (error) {
        void error;
    }
}

function playSound(audioElement) {
    if (!state.soundEnabled) {
        return;
    }

    stopSound(audioElement);

    const playAttempt = audioElement.play();
    if (playAttempt && typeof playAttempt.catch === "function") {
        playAttempt.catch(() => {});
    }
}

function createEasyProblem() {
    const symbol = pickRandom(["+", "-"]);
    let first = randomInt(1, 10);
    let second = randomInt(1, 10);

    if (symbol === "-" && second > first) {
        [first, second] = [second, first];
    }

    return {
        display: `${first} ${symbol} ${second} = ?`,
        result: symbol === "+" ? first + second : first - second
    };
}

function createMediumProblem() {
    const symbol = pickRandom(["+", "-", "*"]);

    if (symbol === "*") {
        const first = randomInt(3, 12);
        const second = randomInt(2, 12);

        return {
            display: `${first} * ${second} = ?`,
            result: first * second
        };
    }

    let first = randomInt(12, 35);
    let second = randomInt(4, 24);

    if (symbol === "-" && second > first) {
        [first, second] = [second, first];
    }

    return {
        display: `${first} ${symbol} ${second} = ?`,
        result: symbol === "+" ? first + second : first - second
    };
}

function createHardProblem() {
    const kind = pickRandom(["mulAdd", "mulSub", "parenMul", "divAdd"]);

    if (kind === "mulAdd") {
        const first = randomInt(4, 12);
        const second = randomInt(3, 11);
        const third = randomInt(8, 35);

        return {
            display: `${first} * ${second} + ${third} = ?`,
            result: (first * second) + third
        };
    }

    if (kind === "mulSub") {
        const first = randomInt(6, 14);
        const second = randomInt(4, 12);
        const product = first * second;
        const third = randomInt(8, product - 4);

        return {
            display: `${first} * ${second} - ${third} = ?`,
            result: product - third
        };
    }

    if (kind === "parenMul") {
        const first = randomInt(3, 12);
        const second = randomInt(3, 12);
        const third = randomInt(2, 5);

        return {
            display: `(${first} + ${second}) * ${third} = ?`,
            result: (first + second) * third
        };
    }

    const divisor = randomInt(2, 10);
    const quotient = randomInt(3, 12);
    const bonus = randomInt(5, 25);

    return {
        display: `${divisor * quotient} / ${divisor} + ${bonus} = ?`,
        result: quotient + bonus
    };
}

const DIFFICULTY = {
    easy: {
        label: "Oson",
        spread: 12,
        makeProblem: createEasyProblem
    },
    medium: {
        label: "O'rta",
        spread: 24,
        makeProblem: createMediumProblem
    },
    hard: {
        label: "Qiyin",
        spread: 44,
        makeProblem: createHardProblem
    }
};

function createProblem(level) {
    return DIFFICULTY[level].makeProblem();
}

function createChoices(correctAnswer, level) {
    const values = new Set([correctAnswer]);
    const { spread } = DIFFICULTY[level];

    while (values.size < BOARD_SIZE) {
        let offset = randomInt(1, spread);
        offset *= Math.random() < 0.5 ? -1 : 1;

        const candidate = correctAnswer + offset;
        if (candidate < 0) {
            continue;
        }

        values.add(candidate);
    }

    return shuffle([...values]);
}

function getAnswerButtons() {
    return Array.from(elbox.querySelectorAll(".answer-cell"));
}

function syncActiveCell({ moveFocus = false } = {}) {
    const buttons = getAnswerButtons();

    buttons.forEach((button, index) => {
        button.tabIndex = index === state.activeIndex ? 0 : -1;
    });

    if (moveFocus && buttons[state.activeIndex]) {
        buttons[state.activeIndex].focus({ preventScroll: true });
    }
}

function renderAnswers() {
    elbox.innerHTML = "";

    state.currentChoices.forEach((choice, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "answer-cell";
        button.textContent = choice;
        button.dataset.index = String(index);
        button.dataset.value = String(choice);
        button.setAttribute("role", "gridcell");
        button.setAttribute("aria-label", `Variant ${index + 1}: ${choice}`);
        elbox.appendChild(button);
    });

    syncActiveCell();
}

function renderBoard() {
    elmMathProblem.textContent = state.currentProblem.display;
    renderAnswers();
}

async function loadRound(options = {}) {
    const {
        withLoader = false,
        loaderMessage = "Yuklanmoqda...",
        waitBeforeRender = 0
    } = options;

    state.locked = true;
    clearRoundTimer();
    clearQuestionTimer();
    clearFlashState();

    if (withLoader) {
        showLoader(loaderMessage);
        await sleep(LOADER_DELAY);
    } else if (waitBeforeRender > 0) {
        await sleep(waitBeforeRender);
    }

    state.currentProblem = createProblem(state.difficulty);
    state.currentChoices = createChoices(state.currentProblem.result, state.difficulty);
    state.activeIndex = 0;
    state.keyboardMode = false;
    state.wrongAttempts = 0;
    updateTimerUI();
    [elwinAudio, elwrongAudio].forEach(stopSound);
    renderBoard();

    if (withLoader) {
        hideLoader();
    }

    state.locked = false;
    startQuestionTimer();
}

function scheduleNextRound(delay) {
    clearRoundTimer();

    state.roundTimer = window.setTimeout(() => {
        loadRound().catch(() => {
            state.locked = false;
        });
    }, delay);
}

async function startGame() {
    if (state.started) {
        return;
    }

    state.started = true;
    hideIntro();
    setStatus("O'yin boshlandi.");

    await loadRound({
        withLoader: true,
        loaderMessage: "Birinchi savol yuklanmoqda..."
    });
}

async function handleCorrectAnswer(button) {
    state.locked = true;
    clearQuestionTimer();
    button.classList.add("is-correct");
    flashShell("is-success");

    getAnswerButtons().forEach((item) => {
        item.disabled = true;
    });

    setStatus("To'g'ri javob.");
    playSound(elwinAudio);
    scheduleNextRound(state.soundEnabled ? CORRECT_FEEDBACK_DELAY : QUICK_RESET_DELAY);
}

function revealCorrectAnswer({
    statusMessage = `To'g'ri javob: ${state.currentProblem.result}`,
    playFeedback = true
} = {}) {
    state.locked = true;
    clearRoundTimer();
    clearQuestionTimer();

    getAnswerButtons().forEach((item) => {
        item.disabled = true;

        if (Number(item.dataset.value) === state.currentProblem.result) {
            item.classList.add("is-correct");
        }
    });

    flashShell("is-error");
    setStatus(statusMessage);

    if (playFeedback) {
        playSound(elwrongAudio);
    }

    scheduleNextRound(REVEAL_FEEDBACK_DELAY);
}

function handleTimeExpired() {
    if (state.locked) {
        return;
    }

    revealCorrectAnswer({
        statusMessage: `Vaqt tugadi. To'g'ri javob: ${state.currentProblem.result}`
    });
}

function handleWrongAnswer(button) {
    state.wrongAttempts += 1;
    button.disabled = true;
    button.classList.add("is-wrong");
    elbox.classList.add("is-shaking");
    flashShell("is-error");

    window.setTimeout(() => {
        elbox.classList.remove("is-shaking");
    }, 260);

    setStatus("Noto'g'ri javob.");
    playSound(elwrongAudio);

    if (state.wrongAttempts >= MAX_WRONG_ATTEMPTS) {
        revealCorrectAnswer({
            statusMessage: `To'g'ri javob: ${state.currentProblem.result}`,
            playFeedback: false
        });
        return;
    }

    const remainingButtons = getAnswerButtons().filter((item) => !item.disabled);
    if (!remainingButtons.length) {
        state.locked = true;
        scheduleNextRound(QUICK_RESET_DELAY);
        return;
    }

    state.activeIndex = Number(remainingButtons[0].dataset.index);
    syncActiveCell({ moveFocus: state.keyboardMode });
}

function submitAnswer(button) {
    if (state.locked || !button || button.disabled) {
        return;
    }

    const selectedValue = Number(button.dataset.value);
    const isCorrect = selectedValue === state.currentProblem.result;

    if (isCorrect) {
        handleCorrectAnswer(button);
        return;
    }

    handleWrongAnswer(button);
}

function moveSelection(step) {
    if (state.locked) {
        return;
    }

    const buttons = getAnswerButtons();
    if (!buttons.length) {
        return;
    }

    let nextIndex = state.activeIndex + step;
    nextIndex = Math.max(0, Math.min(buttons.length - 1, nextIndex));

    const scanStep = Math.abs(step) === GRID_COLUMNS ? step : Math.sign(step || 1);

    while (nextIndex >= 0 && nextIndex < buttons.length && buttons[nextIndex].disabled) {
        nextIndex += scanStep;
    }

    if (nextIndex < 0 || nextIndex >= buttons.length || buttons[nextIndex].disabled) {
        return;
    }

    state.activeIndex = nextIndex;
    syncActiveCell({ moveFocus: true });
}

function handleKeyboard(event) {
    if (event.key === "Escape") {
        closeSettings();
    }

    if (state.locked) {
        return;
    }

    if (event.key === "ArrowRight") {
        event.preventDefault();
        state.keyboardMode = true;
        moveSelection(1);
        return;
    }

    if (event.key === "ArrowLeft") {
        event.preventDefault();
        state.keyboardMode = true;
        moveSelection(-1);
        return;
    }

    if (event.key === "ArrowDown") {
        event.preventDefault();
        state.keyboardMode = true;
        moveSelection(GRID_COLUMNS);
        return;
    }

    if (event.key === "ArrowUp") {
        event.preventDefault();
        state.keyboardMode = true;
        moveSelection(-GRID_COLUMNS);
        return;
    }

    if (event.key === "Enter" || event.key === " ") {
        const activeButton = document.activeElement instanceof HTMLElement
            ? document.activeElement.closest(".answer-cell")
            : null;

        if (!state.keyboardMode && !activeButton) {
            return;
        }

        event.preventDefault();

        if (activeButton) {
            submitAnswer(activeButton);
            return;
        }

        submitAnswer(getAnswerButtons()[state.activeIndex]);
    }
}

async function changeDifficulty(level) {
    if (level === state.difficulty) {
        syncDifficultySelect();
        closeSettings();
        return;
    }

    closeSettings();
    state.difficulty = level;
    syncDifficultySelect();
    setStatus(`${DIFFICULTY[level].label} daraja tanlandi.`);

    await loadRound({
        withLoader: true,
        loaderMessage: "Yangi daraja yuklanmoqda..."
    });
}

function attachEvents() {
    elbox.addEventListener("click", (event) => {
        const button = event.target.closest(".answer-cell");
        if (!button) {
            return;
        }

        state.keyboardMode = false;
        submitAnswer(button);
    });

    elbox.addEventListener("focusin", (event) => {
        const button = event.target.closest(".answer-cell");
        if (!button) {
            return;
        }

        state.activeIndex = Number(button.dataset.index);
        syncActiveCell();
    });

    document.addEventListener("keydown", handleKeyboard);

    elsettingsToggle.addEventListener("click", (event) => {
        event.stopPropagation();
        toggleSettings();
    });

    elsettingsPanel.addEventListener("click", (event) => {
        event.stopPropagation();
    });

    document.addEventListener("click", () => {
        closeSettings();
    });

    eldifficultySelect.addEventListener("change", (event) => {
        if (!state.started) {
            state.difficulty = event.target.value;
            setStatus(`${DIFFICULTY[state.difficulty].label} daraja tanlandi.`);
            return;
        }

        if (state.locked) {
            syncDifficultySelect();
            return;
        }

        changeDifficulty(event.target.value);
    });

    elsoundToggle.addEventListener("click", () => {
        state.soundEnabled = !state.soundEnabled;
        updateSoundButton();
        setStatus(state.soundEnabled ? "Ovoz yoqildi." : "Ovoz o'chirildi.");
    });

    elstartGameButton.addEventListener("click", () => {
        startGame().catch(() => {
            state.started = false;
            state.locked = true;
            setStatus("O'yinni boshlashda xatolik yuz berdi.");
        });
    });
}

async function init() {
    prepareAudio();
    syncDifficultySelect();
    updateSoundButton();
    updateTimerUI();
    attachEvents();
    hideLoader();

    setStatus("O'yinni boshlashga tayyor.");
    elstartGameButton.focus({ preventScroll: true });
}

init();

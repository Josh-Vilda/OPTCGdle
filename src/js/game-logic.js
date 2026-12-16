const MAX_GUESSES = 10;
const DAILY_STORAGE_KEY = "optcgdle.daily.v1";

const LETTER_ROWS = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
    ["Z", "X", "C", "V", "B", "N", "M"]
];

const NUMBER_KEYS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
const COLOR_KEYS = ["Red", "Blue", "Green", "Purple", "Black", "Yellow"];
const ATTRIBUTE_KEYS = [
    { value: "?", label: "?", badge: "?" },
    { value: "Ranged", label: "Ranged", badge: "R" },
    { value: "Slash", label: "Slash", badge: "Sl" },
    { value: "Strike", label: "Strike", badge: "St" },
    { value: "Special", label: "Special", badge: "Sp" },
    { value: "Wisdom", label: "Wisdom", badge: "W" }
];

function getUtcDateKey(date = new Date()) {
    if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return date;
    }
    const parsed = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(parsed.getTime())) {
        throw new Error("Invalid date for daily seed.");
    }
    return parsed.toISOString().slice(0, 10);
}

function hashSeed(seed) {
    let h = 2166136261;
    const str = String(seed);
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function selectTargetCard(cards, options = {}) {
    if (!Array.isArray(cards) || cards.length === 0) {
        throw new Error("Card pool must be a non-empty array.");
    }

    const { mode = "daily", date = new Date(), seed = null, rng = Math.random } = options;
    if (mode === "endless") {
        const index = seed != null
            ? hashSeed(seed) % cards.length
            : Math.floor(rng() * cards.length);
        return cards[index];
    }

    const sortedPool = [...cards].sort((a, b) =>
        String(a?.setId || "").localeCompare(String(b?.setId || ""))
    );
    const effectiveSeed = seed != null ? seed : getUtcDateKey(date);
    return sortedPool[hashSeed(effectiveSeed) % sortedPool.length];
}

function toNormalizedCard(card) {
    if (card && typeof card === "object" && typeof normalizeCard === "function" &&
        ("card_name" in card || "card_set_id" in card || "card_color" in card || !("powerText" in card))) {
        return normalizeCard({
            card_name: card.card_name ?? card.name,
            card_set_id: card.card_set_id ?? card.setId,
            card_type: card.card_type ?? card.cardType,
            card_color: card.card_color ?? card.colors,
            card_cost: card.card_cost ?? card.cost,
            card_power: card.card_power ?? card.powerText ?? card.power,
            counter_amount: card.counter_amount ?? card.counterText ?? card.counter,
            rarity: card.rarity,
            sub_types: card.sub_types ?? card.subtypes,
            attribute: card.attribute,
            card_text: card.card_text ?? card.text,
            card_image: card.card_image ?? card.image
        });
    }
    return card;
}

function getCardClueFields(rawTarget) {
    const target = toNormalizedCard(rawTarget) || {};
    const powerStr = target.powerText || (target.power === 0 ? "0" : String(target.power || "0000"));
    const counterStr = target.counterText || (target.counter === 0 ? "0" : String(target.counter || "0000"));
    const subtypesStr = Array.isArray(target.subtypes) ? target.subtypes.join(" / ") : "";

    return {
        name: target.name || "",
        cost: String(target.cost ?? 0),
        power: powerStr,
        counter: counterStr,
        cardType: target.cardType || "",
        subtypes: subtypesStr,
        text: target.text || "",
        colors: Array.isArray(target.colors) ? target.colors : [],
        attributes: String(target.attribute || "")
            .split(/[\s/,]+/)
            .map((s) => s.trim())
            .filter(Boolean)
    };
}

function maskText(text, revealedChars, options = {}) {
    const { preserveBrackets = false, preservePunctuation = false, revealAll = false } = options;
    const str = String(text || "");
    if (!str) {
        return "";
    }
    if (revealAll) {
        return str;
    }

    const revealedSet = new Set(
        Array.from(revealedChars || [], (c) => String(c).toLowerCase())
    );

    let out = "";
    for (const ch of str) {
        if (/\s/.test(ch)) {
            out += ch;
        } else if (preserveBrackets && (ch === "[" || ch === "]")) {
            out += ch;
        } else if (preservePunctuation && /[.,!?;:'"()-]/.test(ch)) {
            out += ch;
        } else if (revealedSet.has(ch.toLowerCase())) {
            out += ch;
        } else {
            out += "_";
        }
    }
    return out;
}

function isNameFullyRevealed(name, revealedChars) {
    const str = String(name || "");
    const revealedSet = new Set(Array.from(revealedChars || [], (c) => String(c).toLowerCase()));
    let hasVisibleChar = false;
    for (const ch of str) {
        if (/\s/.test(ch)) continue;
        hasVisibleChar = true;
        if (!revealedSet.has(ch.toLowerCase())) {
            return false;
        }
    }
    return hasVisibleChar;
}

function createGameState(options = {}) {
    const {
        target,
        mode = "daily",
        date = new Date(),
        maxGuesses = MAX_GUESSES
    } = options;

    if (!target || typeof target !== "object") {
        throw new Error("A target card is required to create game state.");
    }

    return {
        mode,
        dateKey: mode === "daily" ? getUtcDateKey(date) : null,
        target: toNormalizedCard(target),
        guesses: [], // { kind, value, label, correct }
        revealedChars: [],
        revealedColors: [],
        revealedAttributes: [],
        costRevealed: false,
        lastNumberGuess: null,
        maxGuesses,
        status: "playing" // "playing" | "won" | "lost"
    };
}

function getGuessKey(kind, value) {
    return `${kind}:${String(value || "").trim().toLowerCase()}`;
}

function hasClueMatch(target, kind, rawValue) {
    const fields = getCardClueFields(target);
    const val = String(rawValue || "").trim();
    const lower = val.toLowerCase();

    if (kind === "color") {
        return fields.colors.some((c) => c.toLowerCase() === lower);
    }
    if (kind === "attribute") {
        return fields.attributes.some((a) => a.toLowerCase() === lower);
    }
    if (kind === "number" && val === "10") {
        return fields.cost === "10";
    }

    // Character guess (letter, 0-9 digit, or punctuation) reveals matching chars across all text fields.
    // Note: "[" and "]" are already left unmasked in card text, so check non-bracket text + other fields.
    const searchableStrings = [
        fields.name,
        fields.power,
        fields.counter,
        fields.cardType,
        fields.subtypes,
        fields.text.replace(/[[\]]/g, "")
    ];

    const charMatchedInText = searchableStrings.some((s) => s.toLowerCase().includes(lower));
    const singleDigitCostMatch = kind === "number" && fields.cost === val;
    return charMatchedInText || singleDigitCostMatch;
}

function submitClueGuess(state, kind, rawValue) {
    if (!state || typeof state !== "object" || !state.target) {
        return { ok: false, reason: "invalid_state", state };
    }
    if (state.status !== "playing") {
        return { ok: false, reason: "game_over", state };
    }

    const value = String(rawValue || "").trim();
    if (!value) {
        return { ok: false, reason: "invalid_guess", state };
    }

    const guessKey = getGuessKey(kind, value);
    if (state.guesses.some((g) => getGuessKey(g.kind, g.value) === guessKey)) {
        return { ok: false, reason: "duplicate_guess", state };
    }

    const fields = getCardClueFields(state.target);
    const correct = hasClueMatch(state.target, kind, value);
    const revealedChars = [...state.revealedChars];
    const revealedColors = [...state.revealedColors];
    const revealedAttributes = [...state.revealedAttributes];
    let costRevealed = Boolean(state.costRevealed);
    let lastNumberGuess = state.lastNumberGuess;

    if (correct) {
        if (kind === "color") {
            if (!revealedColors.some((c) => c.toLowerCase() === value.toLowerCase())) {
                revealedColors.push(value);
            }
            lastNumberGuess = null;
        } else if (kind === "attribute") {
            if (!revealedAttributes.some((a) => a.toLowerCase() === value.toLowerCase())) {
                revealedAttributes.push(value);
            }
            lastNumberGuess = null;
        } else if (kind === "number") {
            // Check for "1" followed by "0" to make "10"
            if (lastNumberGuess === "1" && value === "0" && fields.cost === "10") {
                costRevealed = true;
            } else if (!revealedChars.some((c) => c.toLowerCase() === value.toLowerCase())) {
                revealedChars.push(value);
            }
            if (fields.cost === value) {
                costRevealed = true;
            }
            lastNumberGuess = value;
        } else {
            if (!revealedChars.some((c) => c.toLowerCase() === value.toLowerCase())) {
                revealedChars.push(value);
            }
            if (kind === "number" && fields.cost === value) {
                costRevealed = true;
            }
            lastNumberGuess = null;
        }
    } else if (kind === "number") {
        // Track last number guess even if incorrect (for "1"+"0" combo)
        lastNumberGuess = value;
    } else {
        lastNumberGuess = null;
    }

    const label = kind === "attribute" ? `Attr:${value}` : value;
    const entry = { kind, value, label, correct };
    const guesses = [...state.guesses, entry];

    let status = "playing";
    if (isNameFullyRevealed(fields.name, revealedChars)) {
        status = "won";
    } else if (guesses.length >= state.maxGuesses) {
        status = "lost";
    }

    return {
        ok: true,
        entry,
        state: {
            ...state,
            guesses,
            revealedChars,
            revealedColors,
            revealedAttributes,
            costRevealed,
            lastNumberGuess,
            status
        }
    };
}

function submitCardGuess(state, rawGuess) {
    if (!state || typeof state !== "object" || !state.target) {
        return { ok: false, reason: "invalid_state", state };
    }
    if (state.status !== "playing") {
        return { ok: false, reason: "game_over", state };
    }

    const guess = typeof rawGuess === "string"
        ? { name: rawGuess.trim(), setId: "" }
        : toNormalizedCard(rawGuess);

    const guessName = String(guess?.name || "").trim();
    const guessSetId = String(guess?.setId || "").trim();
    if (!guessName && !guessSetId) {
        return { ok: false, reason: "invalid_guess", state };
    }

    const identity = guessSetId ? guessSetId.toLowerCase() : guessName.toLowerCase();
    const isDuplicate = state.guesses.some(
        (g) => g.kind === "card" && String(g.identity || "").toLowerCase() === identity
    );
    if (isDuplicate) {
        return { ok: false, reason: "duplicate_guess", state };
    }

    const targetName = String(state.target.name || "").trim().toLowerCase();
    const targetSetId = String(state.target.setId || "").trim().toLowerCase();
    const correct = Boolean(
        (guessSetId && targetSetId && guessSetId.toLowerCase() === targetSetId) ||
        (guessName && targetName && guessName.toLowerCase() === targetName)
    );

    const entry = {
        kind: "card",
        value: guessName || guessSetId,
        label: guessName || guessSetId,
        identity,
        correct
    };
    const guesses = [...state.guesses, entry];

    let status = "playing";
    if (correct) {
        status = "won";
    } else if (guesses.length >= state.maxGuesses) {
        status = "lost";
    }

    return {
        ok: true,
        entry,
        state: {
            ...state,
            guesses,
            status
        }
    };
}

function formatShareText(state) {
    if (!state || !Array.isArray(state.guesses)) {
        return "";
    }
    const label = state.mode === "daily" ? state.dateKey : "Endless";
    const score = state.status === "won" ? `${state.guesses.length}/${state.maxGuesses}` : `X/${state.maxGuesses}`;
    const bar = Array.from({ length: state.maxGuesses }, (_, idx) => {
        const g = state.guesses[idx];
        if (!g) return "\u2B1C";
        return g.correct ? "\u{1F7E9}" : "\u{1F7E5}";
    }).join("");

    return `OPTCGdle ${label} (${score})\n${bar}`;
}

function getDefaultStorage() {
    try {
        return typeof localStorage !== "undefined" ? localStorage : null;
    } catch {
        return null;
    }
}

function defaultStats() {
    return {
        currentStreak: 0,
        maxStreak: 0,
        lastWonDate: null,
        lastCompletedDate: null,
        gamesPlayed: 0,
        gamesWon: 0
    };
}

function isNextUtcDay(prevKey, nextKey) {
    if (!prevKey || !nextKey) {
        return false;
    }
    const prevMs = Date.parse(`${prevKey}T00:00:00Z`);
    const nextMs = Date.parse(`${nextKey}T00:00:00Z`);
    return (nextMs - prevMs) === 86400000;
}

function readDailyRecord(storage = getDefaultStorage()) {
    if (!storage) {
        return { progress: null, stats: defaultStats() };
    }
    try {
        const raw = storage.getItem(DAILY_STORAGE_KEY);
        if (!raw) {
            return { progress: null, stats: defaultStats() };
        }
        const parsed = JSON.parse(raw);
        return {
            progress: parsed && typeof parsed.progress === "object" ? parsed.progress : null,
            stats: { ...defaultStats(), ...(parsed && parsed.stats ? parsed.stats : {}) }
        };
    } catch {
        return { progress: null, stats: defaultStats() };
    }
}

function loadDailyProgress(date = new Date(), storage = getDefaultStorage()) {
    const dateKey = getUtcDateKey(date);
    const record = readDailyRecord(storage);
    const progress = record.progress && record.progress.dateKey === dateKey && Array.isArray(record.progress.revealedChars)
        ? record.progress
        : null;
    const { stats } = record;
    const streakActive = stats.lastWonDate === dateKey || isNextUtcDay(stats.lastWonDate, dateKey);

    return {
        progress,
        stats: {
            ...stats,
            effectiveStreak: streakActive ? stats.currentStreak : 0
        }
    };
}

function saveDailyProgress(state, storage = getDefaultStorage()) {
    if (!state || state.mode !== "daily" || !state.dateKey || !storage) {
        return null;
    }

    const record = readDailyRecord(storage);
    const stats = { ...record.stats };

    if ((state.status === "won" || state.status === "lost") && stats.lastCompletedDate !== state.dateKey) {
        stats.gamesPlayed += 1;
        stats.lastCompletedDate = state.dateKey;

        if (state.status === "won") {
            stats.gamesWon += 1;
            stats.currentStreak = isNextUtcDay(stats.lastWonDate, state.dateKey)
                ? stats.currentStreak + 1
                : 1;
            stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);
            stats.lastWonDate = state.dateKey;
        } else {
            stats.currentStreak = 0;
        }
    }

    const payload = {
        progress: {
            mode: state.mode,
            dateKey: state.dateKey,
            target: state.target,
            guesses: state.guesses,
            revealedChars: state.revealedChars,
            revealedColors: state.revealedColors,
            revealedAttributes: state.revealedAttributes,
            costRevealed: state.costRevealed,
            maxGuesses: state.maxGuesses,
            status: state.status
        },
        stats
    };

    try {
        storage.setItem(DAILY_STORAGE_KEY, JSON.stringify(payload));
    } catch {
        return null;
    }

    return payload;
}

function renderCirclePair(container, items, revealedSet, renderItem) {
    const frag = document.createDocumentFragment();
    // Always display 2 circles; single-item cards fill both circles when guessed.
    const slots = items.length >= 2 ? [items[0], items[1]] : [items[0] || "", items[0] || ""];

    for (const item of slots) {
        const circle = document.createElement("span");
        circle.className = "clue-circle";
        const isRevealed = Boolean(item) && revealedSet.has(item.toLowerCase());
        renderItem(circle, item, isRevealed);
        frag.appendChild(circle);
    }

    container.replaceChildren(frag);
}

function initGameUI() {
    if (typeof document === "undefined" || !document.getElementById("keyboard-letters")) {
        return;
    }

    const els = {
        modeDaily: document.getElementById("mode-daily"),
        modeEndless: document.getElementById("mode-endless"),
        newEndlessBtn: document.getElementById("new-endless-btn"),
        openModalBtn: document.getElementById("open-modal-btn"),
        guessBar: document.getElementById("guess-bar"),
        guessForm: document.getElementById("guess-form"),
        searchInput: document.getElementById("card-search"),
        submitBtn: document.getElementById("submit-guess-btn"),
        dropdown: document.getElementById("card-dropdown"),
        statusMsg: document.getElementById("status-msg"),
        clueNameInput: document.getElementById("clue-name-input"),
        clueColors: document.getElementById("clue-colors"),
        clueAttributes: document.getElementById("clue-attributes"),
        clueCost: document.getElementById("clue-cost"),
        clueCounter: document.getElementById("clue-counter"),
        clueType: document.getElementById("clue-type"),
        clueSubtypes: document.getElementById("clue-subtypes"),
        clueText: document.getElementById("clue-text"),
        cardImageFrame: document.getElementById("card-image-frame"),
        clueImage: document.getElementById("clue-image"),
        keyboardLetters: document.getElementById("keyboard-letters"),
        keyboardSpecial: document.getElementById("keyboard-special"),
        toggleKeyboardBtn: document.getElementById("toggle-keyboard-btn"),
        modal: document.getElementById("result-modal"),
        modalTitle: document.getElementById("modal-title"),
        modalSummary: document.getElementById("modal-summary"),
        modalTarget: document.getElementById("modal-target-card"),
        sharePreview: document.getElementById("share-preview"),
        copyShareBtn: document.getElementById("copy-share-btn"),
        modalEndlessBtn: document.getElementById("modal-endless-btn"),
        closeModalBtn: document.getElementById("close-modal-btn"),
        copyFeedback: document.getElementById("copy-feedback")
    };

    let catalog = [];
    let state = null;
    let selectedCard = null;
    let filteredOptions = [];
    let activeIndex = -1;
    let showSpecial = false;

    function setStatus(message, isError = false) {
        els.statusMsg.textContent = message;
        els.statusMsg.className = isError ? "status-msg error" : "status-msg";
    }

    function closeDropdown() {
        els.dropdown.hidden = true;
        els.dropdown.replaceChildren();
        els.searchInput.setAttribute("aria-expanded", "false");
        filteredOptions = [];
        activeIndex = -1;
    }

    function updateActiveOption() {
        const items = els.dropdown.querySelectorAll(".dropdown-option");
        items.forEach((item, idx) => {
            item.setAttribute("aria-selected", idx === activeIndex ? "true" : "false");
        });
    }

    function renderDropdown(query) {
        const q = query.trim().toLowerCase();
        if (!q || !state || state.status !== "playing") {
            closeDropdown();
            return;
        }

        const seenNames = new Set();
        filteredOptions = [];
        for (const card of catalog) {
            const match = card.name.toLowerCase().includes(q) || card.setId.toLowerCase().includes(q);
            if (!match) continue;
            const dedupeKey = `${card.name.toLowerCase()}|${card.setId.toLowerCase()}`;
            if (seenNames.has(dedupeKey)) continue;
            seenNames.add(dedupeKey);
            filteredOptions.push(card);
            if (filteredOptions.length >= 25) break;
        }

        if (filteredOptions.length === 0) {
            closeDropdown();
            return;
        }

        const frag = document.createDocumentFragment();
        filteredOptions.forEach((card, idx) => {
            const li = document.createElement("li");
            li.className = "dropdown-option";
            li.setAttribute("role", "option");
            li.setAttribute("aria-selected", idx === 0 ? "true" : "false");

            const title = document.createElement("span");
            title.textContent = card.name;

            const meta = document.createElement("span");
            meta.className = "dropdown-meta";
            meta.textContent = `${card.setId} | ${card.colors.join("/") || "-"}`;

            li.append(title, meta);
            li.addEventListener("mousedown", (e) => {
                e.preventDefault();
                selectedCard = card;
                els.searchInput.value = card.name;
                closeDropdown();
            });
            frag.appendChild(li);
        });

        activeIndex = 0;
        els.dropdown.replaceChildren(frag);
        els.dropdown.hidden = false;
        els.searchInput.setAttribute("aria-expanded", "true");
    }

    function renderGuessBar() {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < state.maxGuesses; i++) {
            const slot = document.createElement("div");
            slot.className = "guess-slot";
            const guess = state.guesses[i];
            if (guess) {
                slot.classList.add(guess.correct ? "slot-correct" : "slot-wrong");
                slot.textContent = guess.label;
                slot.title = guess.label;
            }
            frag.appendChild(slot);
        }
        els.guessBar.replaceChildren(frag);
    }

    function renderCardClues() {
        const revealAll = state.status !== "playing";
        const fields = getCardClueFields(state.target);
        const chars = state.revealedChars;

        // Card Name input
        els.clueNameInput.value = maskText(fields.name, chars, { preservePunctuation: true, revealAll });

        // Color circles
        const colorSet = new Set(
            (revealAll ? fields.colors : state.revealedColors).map((c) => c.toLowerCase())
        );
        renderCirclePair(els.clueColors, fields.colors, colorSet, (circle, color, isRevealed) => {
            if (isRevealed) {
                circle.classList.add(`color-${color.toLowerCase()}`);
                circle.title = color;
                circle.textContent = color[0].toUpperCase();
            }
        });

        // Attribute circles
        const attrSet = new Set(
            (revealAll ? fields.attributes : state.revealedAttributes).map((a) => a.toLowerCase())
        );
        renderCirclePair(els.clueAttributes, fields.attributes, attrSet, (circle, attr, isRevealed) => {
            if (isRevealed) {
                circle.classList.add("attr-revealed");
                circle.dataset.attribute = attr.toLowerCase();
                circle.title = attr;
                const attrMap = {
                    "?": "questionMark",
                    "Ranged": "ranged",
                    "Slash": "slash",
                    "Strike": "strike",
                    "Special": "special",
                    "Wisdom": "wisdom"
                };
                const file = attrMap[attr] || "questionMark";
                const img = document.createElement("img");
                img.src = `./assets/attributes/${file}.png`;
                img.alt = attr;
                img.className = "clue-attr-img";
                circle.replaceChildren(img);
            }
        });

        // Counter, Cost, Card Type
        els.clueCounter.value = maskText(fields.counter, chars, { revealAll }) || "0000";
        els.clueCost.value = (revealAll || state.costRevealed) ? fields.cost : maskText(fields.cost, chars, { revealAll }) || "??";
        els.clueType.value = maskText(fields.cardType, chars, { revealAll }) || "-";

        // Sub-types (dynamic - supports any number)
        const subtypes = fields.subtypes.split(" / ").filter(Boolean);
        const frag = document.createDocumentFragment();
        if (subtypes.length === 0) {
            const input = document.createElement("input");
            input.type = "text";
            input.className = "clue-input-subtype";
            input.readOnly = true;
            input.value = "-";
            frag.appendChild(input);
        } else {
            subtypes.forEach((subtype, idx) => {
                const input = document.createElement("input");
                input.type = "text";
                input.className = "clue-input-subtype";
                input.readOnly = true;
                input.value = maskText(subtype, chars, { preservePunctuation: true, revealAll }) || "-";
                input.setAttribute("aria-label", `Sub-type ${idx + 1}`);
                frag.appendChild(input);
                if (idx < subtypes.length - 1) {
                    const sep = document.createElement("span");
                    sep.className = "clue-separator";
                    sep.textContent = " / ";
                    frag.appendChild(sep);
                }
            });
        }
        els.clueSubtypes.replaceChildren(frag);

        // Card Text
        els.clueText.textContent = fields.text
            ? maskText(fields.text, chars, { preserveBrackets: true, preservePunctuation: true, revealAll })
            : "";

        // Image
        if (typeof isSafeImageUrl === "function" && isSafeImageUrl(state.target.image)) {
            els.clueImage.src = state.target.image;
            els.clueImage.alt = revealAll ? state.target.name : "Mystery card";
            els.clueImage.hidden = false;
        } else {
            els.clueImage.removeAttribute("src");
            els.clueImage.hidden = true;
        }
        els.cardImageFrame.classList.toggle("revealed", revealAll);
    }

    function createKeyButton(kind, value, label) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "kb-key";
        btn.dataset.kind = kind;
        btn.dataset.value = value;

        if (kind === "color") {
            const dot = document.createElement("span");
            dot.className = `color-dot color-${value.toLowerCase()}`;
            btn.append(dot, document.createTextNode(label));
        } else if (kind === "attribute") {
            btn.classList.add("attr-key");
            const img = document.createElement("img");
            const attrMap = {
                "?": "questionMark",
                "Ranged": "ranged",
                "Slash": "slash",
                "Strike": "strike",
                "Special": "special",
                "Wisdom": "wisdom"
            };
            const file = attrMap[value] || "questionMark";
            img.src = `./assets/attributes/${file}.png`;
            img.alt = value;
            img.className = "attr-icon-img";
            btn.append(img, document.createTextNode(label));
        } else {
            btn.textContent = label;
        }

        btn.addEventListener("click", () => handleClueKey(kind, value));
        return btn;
    }

    function buildKeyboards() {
        const lettersFrag = document.createDocumentFragment();
        for (let i = 0; i < LETTER_ROWS.length; i++) {
            const row = LETTER_ROWS[i];
            const rowEl = document.createElement("div");
            rowEl.className = "kb-row";
            for (const letter of row) {
                rowEl.appendChild(createKeyButton("letter", letter, letter));
            }
            // Add toggle button to the last row (after M)
            if (i === LETTER_ROWS.length - 1) {
                const toggleBtn = document.createElement("button");
                toggleBtn.type = "button";
                toggleBtn.className = "kb-key kb-toggle";
                toggleBtn.innerHTML = '123 <img src="./assets/attributes/slash.png" alt="Slash" class="attr-icon-img">';
                toggleBtn.addEventListener("click", () => {
                    showSpecial = true;
                    els.keyboardLetters.hidden = true;
                    els.keyboardSpecial.hidden = false;
                });
                rowEl.appendChild(toggleBtn);
            }
            lettersFrag.appendChild(rowEl);
        }
        els.keyboardLetters.replaceChildren(lettersFrag);

        const specialFrag = document.createDocumentFragment();
        const sections = [
            { keys: NUMBER_KEYS.map((v) => ({ kind: "number", value: v, label: v })) },
            { keys: ATTRIBUTE_KEYS.map((a) => ({ kind: "attribute", value: a.value, label: a.label })) },
            { keys: COLOR_KEYS.map((v) => ({ kind: "color", value: v, label: v })) }
        ];

        for (let i = 0; i < sections.length; i++) {
            const rowEl = document.createElement("div");
            rowEl.className = "kb-row";
            for (const item of sections[i].keys) {
                rowEl.appendChild(createKeyButton(item.kind, item.value, item.label));
            }
            // Add ABC button to the last row (colors row)
            if (i === sections.length - 1) {
                const abcBtn = document.createElement("button");
                abcBtn.type = "button";
                abcBtn.className = "kb-key kb-toggle";
                abcBtn.textContent = "ABC";
                abcBtn.addEventListener("click", () => {
                    showSpecial = false;
                    els.keyboardLetters.hidden = false;
                    els.keyboardSpecial.hidden = true;
                });
                rowEl.appendChild(abcBtn);
            }
            specialFrag.appendChild(rowEl);
        }
        els.keyboardSpecial.replaceChildren(specialFrag);
    }

    function syncKeyboardStates() {
        const guessedMap = new Map(
            state.guesses.map((g) => [getGuessKey(g.kind, g.value), g.correct])
        );
        const finished = state.status !== "playing";

        for (const btn of document.querySelectorAll(".kb-key")) {
            const key = getGuessKey(btn.dataset.kind, btn.dataset.value);
            btn.classList.remove("key-correct", "key-wrong");
            if (guessedMap.has(key)) {
                btn.classList.add(guessedMap.get(key) ? "key-correct" : "key-wrong");
                btn.disabled = true;
            } else {
                btn.disabled = finished;
            }
        }
    }

    function openResultModal() {
        if (!state || state.status === "playing") return;
        const won = state.status === "won";
        els.modalTitle.textContent = won ? "You guessed it!" : "Out of guesses";
        els.modalSummary.textContent = won
            ? `Solved in ${state.guesses.length}/${state.maxGuesses} guesses.`
            : `Better luck next time! The card was ${state.target.name} (${state.target.setId}).`;
        renderCard(state.target, els.modalTarget);
        els.sharePreview.textContent = formatShareText(state);
        els.copyFeedback.textContent = "";
        els.modal.hidden = false;
    }

    function syncUI() {
        const isDaily = state.mode === "daily";
        els.modeDaily.setAttribute("aria-pressed", isDaily ? "true" : "false");
        els.modeEndless.setAttribute("aria-pressed", isDaily ? "false" : "true");
        els.newEndlessBtn.hidden = isDaily;
        els.openModalBtn.hidden = state.status === "playing";

        const finished = state.status !== "playing";
        els.searchInput.disabled = finished;
        els.submitBtn.disabled = finished;

        renderGuessBar();
        renderCardClues();
        syncKeyboardStates();
    }

    function applyState(nextState) {
        state = nextState;
        if (state.mode === "daily") {
            saveDailyProgress(state);
        }
        syncUI();
        if (state.status !== "playing") {
            openResultModal();
        }
    }

    function handleClueKey(kind, value) {
        if (!state || state.status !== "playing") return;
        const result = submitClueGuess(state, kind, value);
        if (!result.ok) {
            if (result.reason === "duplicate_guess") {
                setStatus("You already guessed that clue.", true);
            }
            return;
        }
        setStatus("");
        applyState(result.state);
    }

    function startMode(mode) {
        selectedCard = null;
        els.searchInput.value = "";
        els.modal.hidden = true;
        closeDropdown();
        setStatus("");

        if (mode === "daily") {
            const { progress } = loadDailyProgress();
            if (progress && progress.target) {
                state = progress;
            } else {
                const target = selectTargetCard(catalog, { mode: "daily" });
                state = createGameState({ target, mode: "daily" });
            }
        } else {
            const target = selectTargetCard(catalog, { mode: "endless" });
            state = createGameState({ target, mode: "endless" });
        }

        syncUI();
        if (state.status !== "playing") {
            openResultModal();
        }
    }

    async function handleNameSubmit(event) {
        event.preventDefault();
        if (!state || state.status !== "playing") return;

        let candidate = selectedCard;
        const rawQuery = els.searchInput.value.trim();

        if (!candidate && rawQuery) {
            const q = rawQuery.toLowerCase();
            candidate =
                catalog.find((c) => c.name.toLowerCase() === q || c.setId.toLowerCase() === q) ||
                filteredOptions[activeIndex] ||
                rawQuery;
        }

        if (!candidate) {
            setStatus("Type a card name to submit a guess.", true);
            return;
        }

        const result = submitCardGuess(state, candidate);
        if (!result.ok) {
            setStatus(
                result.reason === "duplicate_guess"
                    ? "You already guessed that card name."
                    : "Unable to submit that guess.",
                true
            );
            return;
        }

        selectedCard = null;
        els.searchInput.value = "";
        closeDropdown();
        setStatus("");
        applyState(result.state);
    }

    els.searchInput.addEventListener("input", () => {
        selectedCard = null;
        renderDropdown(els.searchInput.value);
    });

    els.searchInput.addEventListener("keydown", (e) => {
        if (els.dropdown.hidden || filteredOptions.length === 0) return;
        if (e.key === "ArrowDown") {
            e.preventDefault();
            activeIndex = (activeIndex + 1) % filteredOptions.length;
            updateActiveOption();
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            activeIndex = (activeIndex - 1 + filteredOptions.length) % filteredOptions.length;
            updateActiveOption();
        } else if (e.key === "Escape") {
            closeDropdown();
        } else if (e.key === "Enter" && activeIndex >= 0 && filteredOptions[activeIndex]) {
            e.preventDefault();
            selectedCard = filteredOptions[activeIndex];
            els.searchInput.value = selectedCard.name;
            closeDropdown();
        }
    });

    document.addEventListener("click", (e) => {
        if (!els.guessForm.contains(e.target)) {
            closeDropdown();
        }
    });

    document.addEventListener("keydown", (e) => {
        if (!state || state.status !== "playing") return;
        if (e.target === els.searchInput) return;

        const key = e.key.toUpperCase();
        if (/^[A-Z]$/.test(key)) {
            e.preventDefault();
            handleClueKey("letter", key);
        } else if (/^[0-9]$/.test(key)) {
            e.preventDefault();
            handleClueKey("number", key);
        }
    });

    els.guessForm.addEventListener("submit", handleNameSubmit);
    els.modeDaily.addEventListener("click", () => startMode("daily"));
    els.modeEndless.addEventListener("click", () => startMode("endless"));
    els.newEndlessBtn.addEventListener("click", () => startMode("endless"));
    els.openModalBtn.addEventListener("click", openResultModal);
    els.closeModalBtn.addEventListener("click", () => { els.modal.hidden = true; });
    els.modalEndlessBtn.addEventListener("click", () => startMode("endless"));
    els.copyShareBtn.addEventListener("click", async () => {
        const text = els.sharePreview.textContent;
        try {
            await navigator.clipboard.writeText(text);
            els.copyFeedback.textContent = "Copied share grid to clipboard!";
        } catch {
            els.copyFeedback.textContent = "Clipboard unavailable - copy the grid text above manually.";
        }
    });

    buildKeyboards();

    (async () => {
        const result = await fetchCardCatalog();
        catalog = result.cards;
        startMode("daily");
    })();
}

if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", initGameUI);
}

function gameLogic() {
    getCard();
}

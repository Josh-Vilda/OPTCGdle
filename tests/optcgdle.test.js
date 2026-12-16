const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadBrowserScripts() {
    const ctx = vm.createContext({
        Math, RegExp, Set, Map, Array, Number, String, Date, JSON, Error, Object, Promise, console
    });
    const root = path.resolve(__dirname, "..");
    for (const file of ["src/js/api.js", "src/js/formatting.js", "src/js/game-logic.js"]) {
        vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), ctx, { filename: file });
    }
    return ctx;
}

test("normalizeCard normalizes stats, cardType, 0 vs 0000 power/counter, and missing fields", () => {
    const ctx = loadBrowserScripts();

    const leader = ctx.normalizeCard({
        card_name: "Monkey.D.Luffy (001) (Parallel) - P-001",
        card_set_id: "P-001",
        card_type: "Leader",
        card_color: "Red Green",
        card_cost: null,
        card_power: "5000",
        counter_amount: null,
        rarity: "P",
        sub_types: "Straw Hat CrewSupernovas",
        attribute: "Strike",
        card_text: "[On Play] Gain +1000 power.",
        card_image: null
    });

    assert.equal(leader.name, "Monkey.D.Luffy");
    assert.equal(leader.setId, "P-001");
    assert.equal(leader.cardType, "Leader");
    assert.deepEqual([...leader.colors], ["Red", "Green"]);
    assert.equal(leader.cost, 0);
    assert.equal(leader.power, 5000);
    assert.equal(leader.powerText, "5000");
    assert.equal(leader.counter, 0);
    assert.equal(leader.counterText, "0000");
    assert.equal(leader.image, "./missingPictures/P-001.webp");

    const zeroPower = ctx.normalizeCard({
        card_name: "Test Event",
        card_set_id: "OP01-030",
        card_type: "Event",
        card_power: "0",
        counter_amount: "0"
    });
    assert.equal(zeroPower.powerText, "0");
    assert.equal(zeroPower.counterText, "0");

    const empty = ctx.normalizeCard(null);
    assert.equal(empty.cardType, "");
    assert.equal(empty.powerText, "0000");
    assert.equal(empty.counterText, "0000");
    assert.deepEqual([...empty.colors], []);
    assert.deepEqual([...empty.subtypes], []);
});

test("normalizeSubtypes splits concatenated subtypes, deduplicates SMILE/Smile, and keeps unknown tokens", () => {
    const ctx = loadBrowserScripts();

    const multi = [...ctx.normalizeSubtypes("Former Navy/Navy/SMILE/Smile")];
    assert.deepEqual(multi, ["Former Navy", "SMILE", "Navy"]);

    const withUnknown = [...ctx.normalizeSubtypes("Land of Wano/New Custom Crew/Land of Wano")];
    assert.deepEqual(withUnknown, ["Land of Wano", "New Custom Crew"]);

    assert.deepEqual([...ctx.normalizeSubtypes("NULL")], []);
});

test("maskText preserves spaces and square brackets in card text while revealing guessed chars", () => {
    const ctx = loadBrowserScripts();

    const masked = ctx.maskText("[On Play] Draw 1.", ["o", "1"], { preserveBrackets: true });
    assert.equal(masked, "[O_ ____] ____ 1_");

    const typeMask = ctx.maskText("Straw Hat Crew", ["a"]);
    assert.equal(typeMask, "___a_ _a_ ____");
});

test("Spellify clue guesses reveal colors, attributes, cost (including 10), text, and enforce 10-slot limit", () => {
    const ctx = loadBrowserScripts();

    const target = ctx.normalizeCard({
        card_name: "Kaido",
        card_set_id: "OP01-094",
        card_type: "Character",
        card_color: "Purple",
        card_cost: "10",
        card_power: "12000",
        counter_amount: null,
        rarity: "SR",
        sub_types: "The Four EmperorsAnimal Kingdom Pirates",
        attribute: "?",
        card_text: "[On Play] K.O. all!"
    });

    let state = ctx.createGameState({ target, mode: "daily", date: "2026-11-26" });

    // Wrong digit "5" -> red slot
    let step = ctx.submitClueGuess(state, "number", "5");
    assert.equal(step.ok, true);
    assert.equal(step.entry.correct, false);
    state = step.state;

    // Duplicate clue rejected without consuming slot
    assert.equal(ctx.submitClueGuess(state, "number", "5").reason, "duplicate_guess");
    assert.equal(state.guesses.length, 1);

    // Exact cost "10" reveals cost circle
    step = ctx.submitClueGuess(state, "number", "10");
    assert.equal(step.entry.correct, true);
    assert.equal(step.state.costRevealed, true);
    state = step.state;

    // Color "Purple" matches
    step = ctx.submitClueGuess(state, "color", "Purple");
    assert.equal(step.entry.correct, true);
    assert.deepEqual([...step.state.revealedColors], ["Purple"]);
    state = step.state;

    // Attribute "?" matches independently of punctuation "?"
    step = ctx.submitClueGuess(state, "attribute", "?");
    assert.equal(step.entry.correct, true);
    assert.deepEqual([...step.state.revealedAttributes], ["?"]);
    state = step.state;

    // Punctuation "?" is distinct and does NOT match "[On Play] K.O. all!"
    step = ctx.submitClueGuess(state, "punctuation", "?");
    assert.equal(step.entry.correct, false);
    state = step.state;

    // Solving by card name wins immediately
    const win = ctx.submitCardGuess(state, "kaido");
    assert.equal(win.ok, true);
    assert.equal(win.state.status, "won");
    assert.equal(ctx.submitClueGuess(win.state, "letter", "K").reason, "game_over");

    const oneGuessWin = ctx.submitCardGuess(
        ctx.createGameState({ target, mode: "endless" }),
        "kaido"
    );
    assert.equal(
        ctx.formatShareText(oneGuessWin.state),
        "OPTCGdle Endless (1/10)\n🟩⬜⬜⬜⬜⬜⬜⬜⬜⬜"
    );

    // 10-slot total limit (both green and red consume a slot)
    let limited = ctx.createGameState({ target, mode: "endless" });
    const letters = ["K", "A", "I", "D", "Z", "Q", "W", "X", "V", "B"];
    for (const ch of letters) {
        const res = ctx.submitClueGuess(limited, "letter", ch);
        assert.equal(res.ok, true);
        limited = res.state;
    }
    assert.equal(limited.guesses.length, 10);
    assert.equal(limited.status, "lost");
});

test("daily progress & streak persistence tracks consecutive UTC days and ignores endless mode", () => {
    const ctx = loadBrowserScripts();
    const store = new Map();
    const storage = {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v))
    };

    const target = ctx.normalizeCard({ card_name: "Luffy", card_set_id: "OP01-001" });

    let endless = ctx.createGameState({ target, mode: "endless" });
    endless = ctx.submitCardGuess(endless, target).state;
    assert.equal(ctx.saveDailyProgress(endless, storage), null);
    assert.equal(store.size, 0);

    let day1 = ctx.createGameState({ target, mode: "daily", date: "2026-11-26" });
    day1 = ctx.submitCardGuess(day1, target).state;
    assert.equal(ctx.saveDailyProgress(day1, storage).stats.currentStreak, 1);

    let day2 = ctx.createGameState({ target, mode: "daily", date: "2026-11-27" });
    day2 = ctx.submitCardGuess(day2, target).state;
    const saved2 = ctx.saveDailyProgress(day2, storage);
    assert.equal(saved2.stats.currentStreak, 2);
    assert.equal(saved2.stats.maxStreak, 2);

    assert.equal(ctx.loadDailyProgress("2026-11-28", storage).stats.effectiveStreak, 2);
    assert.equal(ctx.loadDailyProgress("2026-11-29", storage).stats.effectiveStreak, 0);
});

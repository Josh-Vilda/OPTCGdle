async function getData(url) {
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Response status: ${response.status}`);
    }

    const result = await response.json();
    return result;
  } catch (error) {
    console.error(error.message);
  }
}

const SET_SIZES = new Map([
    ["EB01", 61],
    ["EB02", 61],
    //["EB04", 41],
    ["PRB01", 1],
    ["PRB02", 18],
    ["OP01", 121],
    ["OP02", 121],
    ["OP03", 123],
    ["OP04", 119],
    ["OP05", 119],
    ["OP06", 119],
    ["OP07", 119],
    ["OP08", 119],
    ["OP09", 119],
    ["OP10", 119],
    ["OP11", 119],
    ["OP12", 119],
    ["OP13", 120],
    ["OP14", 120]
]);

const STARTER_SIZES = new Map([
    ["ST01", 17],
    ["ST02", 17],
    ["ST03", 17],
    ["ST04", 17],
    ["ST05", 17],
    ["ST06", 17],
    ["ST07", 17],
    ["ST08", 15],
    ["ST09", 15],
    ["ST10", 17],
    ["ST11", 5],
    ["ST12", 17],
    ["ST13", 19],
    ["ST14", 17],
    ["ST15", 5],
    ["ST16", 5],
    ["ST17", 5],
    ["ST18", 5],
    ["ST19", 5],
    ["ST20", 5],
    ["ST21", 17],
    ["ST22", 17],
    ["ST23", 5],
    ["ST24", 5],
    ["ST25", 5],
    ["ST26", 5],
    ["ST27", 5],
    ["ST28", 5]
    //["ST29", 17]
]);

const PROMO_COUNT = 92;

// Cards documented as non-existent in README.md
const MISSING_CARDS = new Set([
    "P-040",
    "P-080",
    "P-087",
    "ST14-004",
    "ST14-012",
    "ST14-014"
]);

function createSeededRng(seed) {
    let h = 2166136261;
    const str = String(seed);
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    let state = h >>> 0;
    return function () {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pickCardSpec(rng = Math.random) {
    const setKeys = Array.from(SET_SIZES.keys());
    const starterKeys = Array.from(STARTER_SIZES.keys());
    const randIndex = (max) => Math.floor(rng() * max);

    let url;
    let cardCode;
    let pickLast = false;

    do {
        switch (randIndex(3)) {
            case 0: { // Sets
                const randomSet = setKeys[randIndex(setKeys.length)];
                const cardID = numberFormat(randIndex(SET_SIZES.get(randomSet)) + 1);
                cardCode = `${randomSet}-${cardID}`;
                url = `https://www.optcgapi.com/api/sets/card/${cardCode}`;
                pickLast = false;
                break;
            }
            case 1: { // Starter Deck
                const randomStarter = starterKeys[randIndex(starterKeys.length)];
                const starterCardID = numberFormat(randIndex(STARTER_SIZES.get(randomStarter)) + 1);
                cardCode = `${randomStarter}-${starterCardID}`;
                url = `https://www.optcgapi.com/api/decks/card/${cardCode}`;
                pickLast = true;
                break;
            }
            case 2: { // Promo
                const promoCardID = numberFormat(randIndex(PROMO_COUNT) + 1);
                cardCode = `P-${promoCardID}`;
                url = `https://www.optcgapi.com/api/promos/card/${cardCode}`;
                pickLast = false;
                break;
            }
        }
    } while (MISSING_CARDS.has(cardCode));

    return { cardCode, url, pickLast };
}

const CATALOG_ENDPOINTS = [
    "https://www.optcgapi.com/api/allSetCards/",
    "https://www.optcgapi.com/api/allSTCards/",
    "https://www.optcgapi.com/api/allPromoCards/"
];

const FALLBACK_CARDS = [
    { card_name: "Monkey.D.Luffy", card_set_id: "OP01-001", card_type: "Leader", card_color: "Red", card_cost: "0", card_power: "5000", counter_amount: null, rarity: "L", sub_types: "Straw Hat CrewSupernovas", attribute: "Strike", card_text: "[DON!! x1] [Your Turn] All of your Characters gain +1000 power." },
    { card_name: "Trafalgar Law", card_set_id: "OP01-002", card_type: "Leader", card_color: "Red Green", card_cost: "0", card_power: "5000", counter_amount: null, rarity: "L", sub_types: "Heart PiratesSupernovas", attribute: "Slash", card_text: "[Activate: Main] [Once Per Turn] (2): Return 1 of your Characters to the owner's hand." },
    { card_name: "Nami", card_set_id: "OP01-016", card_type: "Character", card_color: "Red", card_cost: "1", card_power: "2000", counter_amount: "1000", rarity: "R", sub_types: "Straw Hat Crew", attribute: "Special", card_text: "[On Play] Look at 5 cards from the top of your deck and reveal up to 1 {Straw Hat Crew} type card." },
    { card_name: "Roronoa Zoro", card_set_id: "OP01-025", card_type: "Character", card_color: "Red", card_cost: "3", card_power: "5000", counter_amount: null, rarity: "SR", sub_types: "Straw Hat CrewSupernovas", attribute: "Slash", card_text: "[Rush] (This card can attack on the turn in which it is played.)" },
    { card_name: "Donquixote Doflamingo", card_set_id: "OP01-060", card_type: "Leader", card_color: "Blue", card_cost: "0", card_power: "5000", counter_amount: null, rarity: "L", sub_types: "The Seven Warlords of the SeaDonquixote Pirates", attribute: "Special", card_text: "[DON!! x2] [When Attacking] (1): Reveal 1 card from the top of your deck." },
    { card_name: "Edward.Newgate", card_set_id: "OP02-004", card_type: "Character", card_color: "Red", card_cost: "9", card_power: "10000", counter_amount: null, rarity: "SR", sub_types: "The Four EmperorsWhitebeard Pirates", attribute: "Special", card_text: "[On Play] Up to 1 of your Leader gains +2000 power until the start of your next turn." },
    { card_name: "Portgas.D.Ace", card_set_id: "OP02-013", card_type: "Character", card_color: "Red", card_cost: "7", card_power: "7000", counter_amount: null, rarity: "SR", sub_types: "Whitebeard Pirates", attribute: "Special", card_text: "[On Play] Give up to 2 of your opponent's Characters -3000 power during this turn." },
    { card_name: "Kaido", card_set_id: "ST04-001", card_type: "Leader", card_color: "Purple", card_cost: "0", card_power: "5000", counter_amount: null, rarity: "L", sub_types: "The Four EmperorsAnimal Kingdom Pirates", attribute: "Strike", card_text: "[Activate: Main] [Once Per Turn] DON!! -7: Trash up to 1 of your opponent's Life cards." },
    { card_name: "Monkey.D.Luffy", card_set_id: "ST01-001", card_type: "Leader", card_color: "Red", card_cost: "0", card_power: "5000", counter_amount: null, rarity: "L", sub_types: "Straw Hat CrewSupernovas", attribute: "Strike", card_text: "[Activate: Main] [Once Per Turn] Give this Leader or 1 of your Characters up to 1 rested DON!! card." },
    { card_name: "Trafalgar Law", card_set_id: "ST10-001", card_type: "Leader", card_color: "Red Purple", card_cost: "0", card_power: "5000", counter_amount: null, rarity: "L", sub_types: "Heart PiratesSupernovas", attribute: "Slash", card_text: "[Activate: Main] [Once Per Turn] DON!! -3: Place up to 1 opponent's Character with 3000 power or less at the bottom of the deck." },
    { card_name: "Monkey.D.Luffy", card_set_id: "P-001", card_type: "Character", card_color: "Red", card_cost: "6", card_power: "7000", counter_amount: null, rarity: "P", sub_types: "Straw Hat CrewSupernovas", attribute: "Strike", card_text: "[DON!! x2] [When Attacking] Your opponent cannot activate [Blocker] during this battle." },
    { card_name: "Yamato", card_set_id: "OP06-022", card_type: "Leader", card_color: "Green Yellow", card_cost: "0", card_power: "5000", counter_amount: null, rarity: "L", sub_types: "Land of Wano", attribute: "Strike", card_text: "[Double Attack] [Activate: Main] [Once Per Turn] If your opponent has 3 or less Life cards, give up to 2 rested DON!! cards to 1 of your Characters." }
];

let cachedCatalogPromise = null;

function getEndpointForCode(rawCode) {
    const cardCode = String(rawCode || "").trim().toUpperCase();
    if (!cardCode) {
        return null;
    }
    if (/^P-\d+$/i.test(cardCode)) {
        return { cardCode, url: `https://www.optcgapi.com/api/promos/card/${cardCode}`, pickLast: false };
    }
    if (/^ST\d+-\d+$/i.test(cardCode)) {
        return { cardCode, url: `https://www.optcgapi.com/api/decks/card/${cardCode}`, pickLast: true };
    }
    return { cardCode, url: `https://www.optcgapi.com/api/sets/card/${cardCode}`, pickLast: false };
}

async function fetchCardByCode(rawCode) {
    const spec = getEndpointForCode(rawCode);
    if (!spec) {
        return null;
    }
    const rawCard = await getData(spec.url);
    if (!Array.isArray(rawCard) || rawCard.length === 0) {
        return null;
    }
    const card = spec.pickLast ? rawCard[rawCard.length - 1] : rawCard[0];
    return normalizeCard(card);
}

async function fetchCardCatalog() {
    if (cachedCatalogPromise) {
        return cachedCatalogPromise;
    }

    cachedCatalogPromise = (async () => {
        const results = await Promise.allSettled(
            CATALOG_ENDPOINTS.map((url) => getData(url))
        );

        const byId = new Map();
        for (const res of results) {
            if (res.status !== "fulfilled" || !Array.isArray(res.value)) {
                continue;
            }
            for (const raw of res.value) {
                const normalized = normalizeCard(raw);
                if (!normalized.setId || !normalized.name) {
                    continue;
                }
                const key = normalized.setId.toUpperCase();
                if (!byId.has(key)) {
                    byId.set(key, normalized);
                }
            }
        }

        if (byId.size > 0) {
            return { cards: Array.from(byId.values()), source: "api" };
        }

        return { cards: FALLBACK_CARDS.map(normalizeCard), source: "fallback" };
    })();

    return cachedCatalogPromise;
}

async function getCard(options = {}) {
    const { seed = null, render = true } = options;
    const rng = seed != null ? createSeededRng(seed) : Math.random;
    const maxRetries = 5;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        const { cardCode, url, pickLast } = pickCardSpec(rng);

        try {
            const rawCard = await getData(url);
            if (!Array.isArray(rawCard) || rawCard.length === 0) {
                throw new Error(`No card data returned for ${cardCode}`);
            }
            const card = pickLast ? rawCard[rawCard.length - 1] : rawCard[0];
            const normalizedCard = normalizeCard(card);
            if (render) {
                renderCard(normalizedCard);
            }
            return normalizedCard;
        } catch (error) {
            console.error(`Failed to fetch card (attempt ${attempt}/${maxRetries}):`, error);
        }
    }
    console.error("Exceeded max retries fetching card.");
    return null;
}

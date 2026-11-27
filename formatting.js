const SORTED_SUBTYPES = [
    "Accino Family",
    "Alabasta",
    "Alchemi",
    "Alvida Pirates",
    "Amazon Lily",
    "Animal",
    "Animal Kingdom Pirates",
    "Arlong Pirates",
    "Asuka Island",
    "Baroque Works",
    "Barto Club",
    "Baterilla",
    "Beautiful Pirates",
    "Bellamy Pirates",
    "Big Mom Pirates",
    "Biological Weapon",
    "Black Cat Pirates",
    "Blackbeard Pirates",
    "Blackbeard Pirates Allies",
    "Bluejam Pirates",
    "Bonney Pirates",
    "Botanist",
    "Bowin Island",
    "Brownbeard Pirates",
    "Buggy Pirates",
    "Buggy's Delivery",
    "CP0",
    "CP6",
    "CP7",
    "CP9",
    "Caribou Pirates",
    "Celestial Dragons",
    "Cross Guild",
    "Crown Island",
    "Donquixote Pirates",
    "Drake Pirates",
    "Dressrosa",
    "Drum Kingdom",
    "East Blue",
    "Egghead",
    "Eldoraggo Crew",
    "Evil Black Drum Kingdom",
    "FILM",
    "Fake Straw Hat Crew",
    "Fallen Monk Pirates",
    "Firetank Pirates",
    "Fish-Man",
    "Fish-Man Island",
    "Five Elders",
    "Flevance",
    "Flying Pirates",
    "Foolshout Island",
    "Former Arlong Pirates",
    "Former Baroque Works",
    "Former Big Mom Pirates",
    "Former CP9",
    "Former Navy",
    "Former Rocks Pirates",
    "Former Roger Pirates",
    "Former Rolling Pirates",
    "Former Rumbar Pirates",
    "Former Whitebeard Pirates",
    "Foxy Pirates",
    "Frost Moon Village",
    "GERMA 66",
    "Galley-La Company",
    "Gasparde Pirates",
    "Giant",
    "Goa Kingdom",
    "Golden Lion Pirates",
    "Grantesoro",
    "Gyro Pirates",
    "Happosui Army",
    "Hawkins Pirates",
    "Heart Pirates",
    "Homies",
    "Impel Down",
    "Jailer Beast",
    "Jaya",
    "Jellyfish Pirates",
    "Journalist",
    "Kid Pirates",
    "King of the Pirates",
    "Kingdom of GERMA",
    "Kingdom of Prodence",
    "Kouzuki Clan",
    "Krieg Pirates",
    "Kuja Pirates",
    "Kurozumi Clan",
    "Land of Wano",
    "Long Ring Long Land",
    "Lulucia Kingdom",
    "Lunarian",
    "Mary Geoise",
    "Mecha Island",
    "Merfolk",
    "Minks",
    "Monkey Mountain Alliance",
    "Monsters",
    "Mountain Bandits",
    "Muggy Kingdom",
    "Mugiwara Chase",
    "Music",
    "Navy",
    "Neo Navy",
    "Neptunian",
    "New Fish-Man Pirates",
    "New Giant Pirates",
    "ODYSSEY",
    "Ohara",
    "Omatsuri Island",
    "On-Air Pirates",
    "Peachbeard Pirates",
    "Plague",
    "Punk Hazard",
    "Red-Haired Pirates",
    "Revolutionary Army",
    "Rocks Pirates",
    "Roger Pirates",
    "Rumbar Pirates",
    "SMILE",
    "SWORD",
    "Sabaody Archipelago",
    "Scientist",
    "Seraphim",
    "Shandian Warrior",
    "Shipbuilding Town",
    "Sky Island",
    "Sniper Island",
    "Spade Pirates",
    "Sprite",
    "Straw Hat Crew",
    "Supernovas",
    "The Akazaya Nine",
    "The Flying Fish Riders",
    "The Four Emperors",
    "The Franky Family",
    "The House of Lambs",
    "The Moon",
    "The Pirates Fest",
    "The Seven Warlords of the Sea",
    "The Sun Pirates",
    "The Tontattas",
    "The Vinsmoke Family",
    "Thriller Bark Pirates",
    "Treasure Pirates",
    "Trump Pirates",
    "Vassals",
    "Water Seven",
    "Weevil's Mother",
    "Whitebeard Pirates Allies",
    "Whitebeard Pirates",
    "Whole Cake Island",
    "Windmill Village",
    "World Government",
    "World Pirates",
    "Yonta Maria Fleet"
].sort((a, b) => b.length - a.length);

function cleanString(value) {
    if (value == null) {
        return "";
    }
    const str = String(value).trim();
    return str === "NULL" ? "" : str;
}

function toNumber(value, fallback = 0) {
    if (typeof value === "number") {
        return Number.isFinite(value) ? value : fallback;
    }
    if (typeof value !== "string") {
        return fallback;
    }
    const trimmed = value.trim();
    if (!trimmed || trimmed === "NULL") {
        return fallback;
    }
    const num = Number(trimmed);
    return Number.isFinite(num) ? num : fallback;
}

function normalizeColors(rawColors) {
    if (Array.isArray(rawColors)) {
        return [...new Set(rawColors.map(cleanString).filter(Boolean))];
    }
    const str = cleanString(rawColors);
    if (!str) {
        return [];
    }
    return [...new Set(str.split(/[\s/,]+/).filter(Boolean))];
}

function normalizeSubtypes(rawSubtypes) {
    if (Array.isArray(rawSubtypes)) {
        return [...new Set(rawSubtypes.map(cleanString).filter(Boolean))];
    }
    let remaining = cleanString(rawSubtypes);
    if (!remaining) {
        return [];
    }

    const found = new Set();
    for (const st of SORTED_SUBTYPES) {
        if (remaining.toLowerCase().includes(st.toLowerCase())) {
            found.add(st);
            const escaped = st.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            // Replace with "/" so leftover adjacent unknown subtypes stay separated.
            remaining = remaining.replace(new RegExp(escaped, "gi"), "/");
        }
    }

    for (const extra of remaining.split("/").map((s) => s.trim()).filter(Boolean)) {
        found.add(extra);
    }

    return [...found];
}

function formatStatText(rawValue) {
    const cleaned = cleanString(rawValue);
    if (!cleaned) {
        return "0000";
    }
    const num = toNumber(cleaned, null);
    if (num === null) {
        return "0000";
    }
    return num === 0 ? "0" : String(num);
}

function normalizeCard(rawCard) {
    const card = rawCard && typeof rawCard === "object" ? rawCard : {};
    const setId = cleanString(card.card_set_id);

    let name = cleanString(card.card_name).replace(/\(([^)]*)\)/g, (match, inner) => {
        if (/\d/.test(inner) || /(FILM|Parallel|Winner|Tournament|Premium|Alternate|Reprint)/i.test(inner)) {
            return "";
        }
        return match;
    });
    if (setId) {
        name = name.replace(` - ${setId}`, "");
    }
    name = name.replace(/\s+/g, " ").trim();

    const rawImage = cleanString(card.card_image);
    const image = rawImage || (setId ? `./missingPictures/${setId}.webp` : "");

    return {
        name,
        setId,
        cardType: cleanString(card.card_type),
        colors: normalizeColors(card.card_color),
        cost: toNumber(card.card_cost, 0),
        power: toNumber(card.card_power, 0),
        powerText: formatStatText(card.card_power),
        counter: toNumber(card.counter_amount, 0),
        counterText: formatStatText(card.counter_amount),
        rarity: cleanString(card.rarity),
        subtypes: normalizeSubtypes(card.sub_types),
        attribute: cleanString(card.attribute),
        text: cleanString(card.card_text),
        image
    };
}

function isSafeImageUrl(url) {
    return typeof url === "string" && (/^https?:\/\//i.test(url) || url.startsWith("./") || url.startsWith("/"));
}

function renderCard(card, container = document.getElementById("demo")) {
    if (!container) {
        return;
    }

    const normalized = card && typeof card === "object" ? card : {};
    const name = cleanString(normalized.name);
    const colors = Array.isArray(normalized.colors) ? normalized.colors : [];
    const subtypes = Array.isArray(normalized.subtypes) ? normalized.subtypes : [];

    const fragment = document.createDocumentFragment();
    const title = document.createElement("strong");
    title.textContent = name;
    fragment.append(title, document.createElement("br"));

    const fields = [
        ["Set", cleanString(normalized.setId)],
        ["Color", colors.join("/")],
        ["Cost", String(toNumber(normalized.cost, 0))],
        ["Power", String(toNumber(normalized.power, 0))],
        ["Counter", String(toNumber(normalized.counter, 0))],
        ["Rarity", cleanString(normalized.rarity)],
        ["Sub-types", subtypes.join("/")],
        ["Attribute", cleanString(normalized.attribute)],
        ["Text", cleanString(normalized.text)]
    ];

    for (const [label, value] of fields) {
        fragment.append(document.createTextNode(`${label}: ${value}`), document.createElement("br"));
    }

    if (isSafeImageUrl(normalized.image)) {
        const img = document.createElement("img");
        img.src = normalized.image;
        img.alt = name;
        img.style.maxWidth = "200px";
        fragment.appendChild(img);
    }

    container.replaceChildren(fragment);
}



function getRandomInt(max) {
  return Math.floor(Math.random() * max);
}

function numberFormat(nb){
    if (nb <10){
        return "00"+nb;
    }
    else if(nb<100){
       return "0"+nb; 
    }
    else{
        return nb;
    }
}
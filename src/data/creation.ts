// Character creation from Departmento Colonia v.0, pages 4-10, transcribed
// verbatim (spelling included) for the /create page and its colonist roller.
// The Role ability tables (pages 6-7) are not repeated here: they come from
// data/abilities.ts, so the page and the in-app catalog can never disagree.
// The Recent Outbreak and Weather tables (page 10) stay on /rules (town.ts).

import type { StatKey } from "../types";

// ---- Page 4: The Colony ------------------------------------------------------

export const COLONY_INTRO: string[] = [
  "You are a colonist, recently arrived on an unconquered world at the edge of the Imperium. Your goal is to protect the new town, expand into the unknown country, and pay the Tithe. You are the only line of defense on this new world. And you are barely enough to hold off the ever-present threat from aliens, heretics, mutants - and worse.",
  "Forget the power of technology and science, for so much has been forgotten, never to be re-learned. Forget the promise of progress and understanding, for in the grim darkness of the far future there is only war. There is no peace amongst the stars, only an eternity of carnage and slaughter, and the laughter of thirsting gods.",
];

export interface CreationStep {
  title: string;
  paragraphs: string[];
  /** Anchor on /create, or another page, for the step's tables. */
  link: { href: string; label: string };
}

export const CREATION_STEPS: CreationStep[] = [
  {
    title: "Create Your Colonist",
    paragraphs: [
      "You will begin by creating your single colonist: understanding their origin, what life events have left them beaten and battered, the features that define them, and what role they now take in the Colony. These steps will allow you to better understand the motivations of your character and how they will respond to danger.",
      "If you have a small group, you can create two colonists at this point to ensure your population is large enough to support the coming death.",
    ],
    link: { href: "#create-your-colonist", label: "Create Your Colonist" },
  },
  {
    title: "Develop Bonds",
    paragraphs: [
      "Next, you will define at least one relationship you have with another colonist created by your fellow players. And then, one relationship with a character that has not been created yet, who lives in the Colony These might be your child, your mentor, your sister, or a nemesis (amongst other options). Finally, you will pick a bond with someone Off World. This web of relationships will populate the Colony and give you a reason to protect those around you.",
      "Once again if you have a small group, you may choose to create two new Bonds within the Colony to create a thriving population.",
    ],
    link: { href: "#develop-bonds", label: "Develop Bonds" },
  },
  {
    title: "Build The Town",
    paragraphs: [
      "The Bonds need a home. You will choose or roll the main structures of the town that help define day to day life. You also will identify the Tithe you owe the Imperium each year and what recent disease outbreak ravaged the town. These are narrative additions to the Colony and will help define the shape of play for the early sessions.",
    ],
    link: { href: "#build-your-town", label: "Build Your Town" },
  },
  {
    title: "Buy Gear",
    paragraphs: [
      "What is a colonist without a weapon? Dead. So, stock up on things that will keep you and those around you alive. The enemies are coming and you must be prepared.",
    ],
    link: { href: "store", label: "Open the Store" },
  },
];

// ---- Page 5: Create Your Colonist ---------------------------------------------

export interface SpeciesStats {
  mov: number;
  str: number;
  agl: number;
  tgh: number;
  int: number;
  wil: number;
  prs: number;
  /** Fight dice (the PDF's "1D" / "2D"). */
  fgt: number;
}

export interface Species {
  range: [number, number];
  /** Singular name written into a sheet's Species field. */
  name: string;
  text: string;
  stats: SpeciesStats;
}

export const SPECIES_INTRO = "Species: roll D10";

export const SPECIES: Species[] = [
  {
    range: [0, 5],
    name: "Human",
    text: "Humans are one of the most prodigious races of the galaxy and are known for their ability to colonize almost any world.",
    stats: { mov: 5, str: 3, agl: 3, tgh: 3, int: 3, wil: 3, prs: 3, fgt: 1 },
  },
  {
    range: [6, 6],
    name: "Ratling",
    text: "Ratlings are small and hedonistically jovial abhumans who commonly work on colonial crews due to their cooking skills.",
    stats: { mov: 4, str: 2, agl: 4, tgh: 3, int: 3, wil: 4, prs: 2, fgt: 1 },
  },
  {
    range: [7, 7],
    name: "Squat",
    text: "Squats are human descendants commonly found amongst the colonial crews due to their sturdy nature and mining talents.",
    stats: { mov: 4, str: 4, agl: 2, tgh: 4, int: 3, wil: 3, prs: 2, fgt: 1 },
  },
  {
    range: [8, 8],
    name: "Beastman",
    text: "Beastmen are bestial abhumans generally taking goat-like shapes. They are strong warriors and tough colonists.",
    stats: { mov: 5, str: 3, agl: 4, tgh: 3, int: 2, wil: 3, prs: 2, fgt: 2 },
  },
  {
    range: [9, 9],
    name: "Ogryn",
    text: "Ogryns are the largest and most physically powerful type of abhuman. Their intellect is however lacking.",
    stats: { mov: 5, str: 5, agl: 3, tgh: 4, int: 2, wil: 2, prs: 2, fgt: 2 },
  },
];

/**
 * A D100 grid: the tens digit picks the row, the ones digit the column.
 * `columns` are the printed column labels ("0" or "0-1"); `footer` is the
 * printed STAT row, if any (first cell is its label).
 */
export interface D100Grid {
  title: string;
  intro: string;
  columns: string[];
  rows: string[][];
  footer?: string[];
}

export const DEFINING_TRAIT: D100Grid = {
  title: "Defining Trait",
  intro: "Defining Trait: roll D100",
  columns: ["0-1", "2-3", "4-5", "6-7", "8-9"],
  rows: [
    ["No Hair", "Sad Eyes", "Heavy Set", "Bossy", "Impulsive"],
    ["Ginger Hair", "Freckled", "Too Skinny", "Cheerful", "Unhelpful"],
    ["Jet Black Hair", "Bulging Eyes", "Emaciated", "Overly Trusting", "Bold"],
    ["Mousy Brown Hair", "Big Lips", "Athletic", "Naïve", "Adventurous"],
    ["Stringy Hair", "Facial Scar", "Clumsy", "Responsible", "Rude"],
    ["Hair always is damp", "Missing Tooth", "Forgettable", "Hospitable", "Fearful"],
    ["Mossy Hair", "Gold Tooth", "Sloth-like", "Forgiving", "Imposing"],
    ["Curly Hair", "Eye Patch", "Gangly", "Controlling", "Sarcastic"],
    ["Dyed Hair", "Pimply", "Stocky", "Peaceful", "Shifty"],
    ["Graying Hair", "Greasy", "Thick", "Aggressive", "Stinky"],
  ],
};

export const BACKGROUND: D100Grid = {
  title: "Background",
  intro: "Background: roll D100, increase stat by 1, or other outcomes.",
  columns: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"],
  rows: [
    ["Cook", "Bandit", "Acrobat", "Butler", "Artist", "Acolyte", "Actor", "Assassin", "Actor", "Chirurgeon"],
    ["Deserter", "Bosun", "Burglar", "Castaway", "Breeder", "Ascetic", "Barkeep", "Bailiff", "Celebrity", "Deputy"],
    ["Explorer", "Baker", "Catcher", "Chef", "Debater", "Citizen", "Captain", "Butcher", "Director", "Enginseer"],
    ["Florist", "Gunner", "Criminal", "Cleaner", "Detective", "Cultist", "Collector", "Duelist", "Landowner", "Hunter"],
    ["Loner", "Headsman", "Musician", "Doctor", "Herbalist", "Heretic", "Diplomat", "Guardsmen", "Merchant", "Mystic"],
    ["Scout", "Sapper", "Orphan", "Farmer", "Judge", "Hermit", "Firebrand", "Pirate", "Noble", "Orator"],
    ["Seller", "Servant", "Pilot", "Nurse", "Menial", "Preacher", "Innkeeper", "Privateer", "Scribe", "Peasant"],
    ["Smuggler", "Smyth", "Runner", "Prisoner", "Medic", "Priest", "Officer", "Soldier", "Socialite", "Savant"],
    ["Trapper", "Rigger", "Spy", "Refugee", "Student", "Shaman", "Professor", "Urchin", "Thief", "Warrior"],
    ["Vagabond", "Warden", "Waiter", "Vassal", "Wright", "Sorcerer", "Unionist", "Whaler", "Viceroy", "Zealot"],
  ],
  footer: ["STAT", "+MOV", "+STR", "+AGL", "+TGH", "+INT", "+WIL", "+PRS", "+FGT", "+50 Gold", "+Ability"],
};

/** What each Background column gives (the STAT row), by column index. */
export type BackgroundBonus = { kind: "stat"; stat: StatKey | "fgt" } | { kind: "gold"; amount: number } | { kind: "ability" };

export const BACKGROUND_BONUS: BackgroundBonus[] = [
  { kind: "stat", stat: "mov" },
  { kind: "stat", stat: "str" },
  { kind: "stat", stat: "agl" },
  { kind: "stat", stat: "tgh" },
  { kind: "stat", stat: "int" },
  { kind: "stat", stat: "wil" },
  { kind: "stat", stat: "prs" },
  { kind: "stat", stat: "fgt" },
  { kind: "gold", amount: 50 },
  { kind: "ability" },
];

export const OLD_INJURY: D100Grid = {
  title: "Old Injury",
  intro: "Old Injury: roll D100, decrease stat by 1",
  columns: ["0-1", "2-3", "4-5", "6-7", "8-9"],
  rows: [
    ["Broken Arm", "Broken Leg", "Broken Ribs", "Concussion", "Facial Scars"],
    ["Dislocated Shoulder", "Severed Tendon", "Broken Jaw", "Gas Inhalation", "Damaged Vocal Cords"],
    ["Missing Finger", "Bad Back", "Collapsed Lung", "Herbicide Use", "Broken Nose"],
    ["Frostbite", "Shattered Femur", "Lacerated Spleen", "Sonic Damage", "Missing Teeth"],
    ["Weak Twin", "Congenital Dysplasia", "Food Poisoning", "Tinnitus", "Bloodshot Eye"],
    ["Shattered Collarbone", "Chronic Ankle Sprain", "Allergies", "Warp Floaters", "Acid Scars"],
    ["Gangrene", "Busted Kneecap", "Hypothermia", "Smoke Mutilation", "Third Degree Burn"],
    ["Sepsis", "Torn Retina", "Oozing Wound", "Constant Migraines", "Chronic Cough"],
    ["Bionic Hand", "Deaf in one Ear", "Ruptured Aorta", "Insomnia", "Burned Nostrils"],
    ["Bionic Arm", "Bionic Leg", "Bionic Ribs", "Amnesia", "Bionic Eye"],
  ],
  footer: ["STAT", "-STR", "-AGL", "-TGH", "-INT", "-PRS"],
};

/** The stat each Old Injury column lowers, by column index. */
export const OLD_INJURY_STAT: StatKey[] = ["str", "agl", "tgh", "int", "prs"];

// ---- Pages 6-7: Choose Your Role ----------------------------------------------

export const ROLE_INTRO = "Choose Your Role roll a D10";

export interface Role {
  roll: number;
  /** Matches AbilityCatalogEntry.role in abilities.ts. */
  name: string;
  /** Printed after the role name. */
  text: string;
  /** Stats the role raises by 1. Two entries = the player picks one (Warrior). */
  statOptions: StatKey[];
}

export const ROLES: Role[] = [
  { roll: 0, name: "Chirurgeon", text: "Roll a D10 for Ability. Gain +1 INT", statOptions: ["int"] },
  { roll: 1, name: "Deputy", text: "Roll a D10 for Ability. Gain +1 PRS", statOptions: ["prs"] },
  { roll: 2, name: "Enginseer", text: "Roll a D10 for Ability. Gain +1 TGH", statOptions: ["tgh"] },
  { roll: 3, name: "Hunter", text: "Roll a D10 for Ability. Gain +1 AGL", statOptions: ["agl"] },
  { roll: 4, name: "Mystic", text: "Roll a D10 for Ability. Gain +1 WIL", statOptions: ["wil"] },
  { roll: 5, name: "Orator", text: "Roll a D10 for Ability. Gain +1 PRS", statOptions: ["prs"] },
  { roll: 6, name: "Peasant", text: "Roll a D10 for Ability. Gain +1 TGH", statOptions: ["tgh"] },
  { roll: 7, name: "Savant", text: "Roll a D10 for Ability. Gain +1 INT", statOptions: ["int"] },
  { roll: 8, name: "Warrior", text: "Roll a D10 for Ability. Gain +1 STR or AGL", statOptions: ["str", "agl"] },
  { roll: 9, name: "Zealot", text: "Roll a D10 for Ability. Gain +1 STR", statOptions: ["str"] },
];

// ---- Page 8: Name Generator ---------------------------------------------------

const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];

export const MASCULINE_NAME: D100Grid = {
  title: "Masculine Name",
  intro: "Masculine Name: roll D100",
  columns: DIGITS,
  rows: [
    ["Brody", "Alderic", "Adorjan", "Alvit", "Anar", "Amir", "Aoi", "Abraham", "Adebayo", "Augustus"],
    ["Callahan", "Arnaud", "Barta", "Carlen", "Baatar", "Avyaan", "Goro", "Baati", "Bako", "Dante"],
    ["Declan", "Elliot", "Ervin", "Elof", "Dalai", "Deepak", "Hayato", "Dawit", "Chimaobi", "Enzo"],
    ["Finn", "Gabriel", "Gaspar", "Gustaw", "Galbay", "Hassan", "Jiro", "Ebo", "Dickson", "Felix"],
    ["Kayden", "Lucas", "Istvan", "Joran", "Haad", "Ishaan", "Minato", "Kebret", "Garuba", "Julius"],
    ["Lennon", "Lyam", "Karoly", "Kjell", "Murun", "Kabir", "Riku", "Mamo", "Jatau", "Luca"],
    ["Oscar", "Matthias", "Louie", "Larsson", "Orkhon", "Kiran", "Ryota", "Melaku", "Lawal", "Mateo"],
    ["Rylee", "Pascal", "Odon", "Olaff", "Tamir", "Manish", "Sota", "Negasi", "Nwodo", "Oliver"],
    ["Ronan", "Raphael", "Sandor", "Sigfrid", "Tuul", "Rohan", "Taiga", "Noab", "Okori", "Rex"],
    ["Sloane", "Theo", "Vazul", "Toren", "Udval", "Zahir", "Yuto", "Tarik", "Terseer", "Santiago"],
  ],
};

export const FEMININE_NAME: D100Grid = {
  title: "Feminine Name",
  intro: "Feminine Name: roll D100",
  columns: DIGITS,
  rows: [
    ["Aine", "Alma", "Anna", "Astrid", "Ankset", "Aadhya", "Akari", "Abeba", "Akuada", "Antonia"],
    ["Aisling", "Camille", "Bella", "Ebba", "Delbee", "Aditi", "Chisako", "Adina", "Azuka", "Belva"],
    ["Ciara", "Chloe", "Dorka", "Freya", "Enkh", "Divya", "Erika", "Azeb", "Chetachi", "Cecillia"],
    ["Croia", "Delphine", "Jazmin", "Ida", "Khulan", "Ira", "Hiyori", "Birtukan", "Erinma", "Esta"],
    ["Mave", "Eloise", "Lilien", "Kajsa", "Mongon", "Kiara", "Io", "Dinah", "Ifeatu", "Juliana"],
    ["Neevee", "Genevive", "Maja", "Linnea", "Namuun", "Lipi", "Juka", "Fasika", "Ketandu", "Lucia"],
    ["Orla", "Louise", "Olivia", "Malin", "Odval", "Myra", "Marika", "Kokeb", "Ndidi", "Monserat"],
    ["Riona", "Margot", "Panna", "Petra", "Saran", "Nisha", "Mugi", "Lulit", "Nkenna", "Octavia"],
    ["Riosin", "Sylvie", "Szofia", "Ronja", "Sartuya", "Priya", "Nako", "Makeda", "Ozinna", "Rexanne"],
    ["Siobhan", "Yvette", "Viktoria", "Torvi", "Yargu", "Saanvi", "Yuki", "Tsehay", "Zelunjo", "Valerie"],
  ],
};

export const SURNAME: D100Grid = {
  title: "Surname",
  intro: "Surname: roll d100",
  columns: DIGITS,
  rows: [
    ["Boyle", "Aubert", "Abonyi", "Bergling", "Batbayar", "Atwal", "Akai", "Abadi", "Adewusi", "Aquila"],
    ["Callagan", "Barbier", "Botka", "Crona", "Bolorma", "Babu", "Chiba", "Bekele", "Bisola", "Canaveri"],
    ["Curran", "Delcroix", "Cseke", "Dahlvig", "Ganbaat", "Desai", "Egawa", "Desta", "Chidi", "Fabri"],
    ["Delaney", "Gagnon", "Fodor", "Ek", "Ganzorig", "Ghosh", "Fujita", "Getachew", "Dozie", "Gallus"],
    ["Fitz", "Labelle", "Hevesi", "Fagerrud", "Monkbat", "Jha", "Hamasak", "Hadera", "Egonu", "Jacobi"],
    ["Flanagan", "Marchan", "Kish", "Hartman", "Otgon", "Naidu", "Ikeda", "Hailu", "Fatai", "Lucci"],
    ["Gough", "Paquet", "Lekai", "Ingelow", "Qongqor", "Patel", "Kato", "Mekonen", "Gambo", "Olivar"],
    ["Kelley", "Rouleau", "Molnar", "Kroon", "Ragibag", "Reddy", "Mizuno", "Mengistu", "Idahor", "Quintus"],
    ["McArthur", "Solomon", "Nagy", "Qvist", "Ulgen", "Varma", "Okabe", "Nagash", "Ojomo", "Rector"],
    ["O’Boyle", "Travers", "Solyom", "Rakell", "Yesun", "Yadav", "Seki", "Tesfaye", "Yesufu", "Vietor"],
  ],
};

export const HANDLE: D100Grid = {
  title: "Handle",
  intro: "Handle: roll D100 once or twice",
  columns: DIGITS,
  rows: [
    ["Amber", "Blight", "Ambull", "Anvil", "Amasec", "Anxious", "Blaster", "Cloud", "Bottle", "Bit"],
    ["Azure", "Boil", "Arachnid", "Claw", "Gleece", "Cheeky", "Bomb", "Fog", "Collar", "Copper"],
    ["Amethyst", "Disease", "Auroch", "Cudgel", "Grog", "Crazy", "Cannon", "Hail", "Flag", "Crown"],
    ["Black", "Fever", "Canid", "Dagger", "Gyn", "Keen", "Catapult", "Snow", "Gloves", "Dubloon"],
    ["Coral", "Plague", "Cudbear", "Hammer", "Juice", "Lazy", "Grenade", "Sleet", "Hat", "Gold"],
    ["Crimson", "Pox", "Dragon", "Knife", "Recaf", "Naughty", "Flamer", "Snow", "Kerchief", "Penny"],
    ["Jade", "Puss", "Grox", "Maul", "Raenka", "Original", "Molotov", "Sun", "Pants", "Quid"],
    ["Red", "Rot", "Knarloc", "Rapier", "Rhum", "Rude", "Rifle", "Thunder", "Shoes", "Rupee"],
    ["Viridian", "Toxin", "Mukaali", "Shank", "Tonic", "Sly", "Ripper", "Tornado", "Socks", "Sheqel"],
    ["White", "Virus", "Wolf", "Scythe", "Tranq", "Untidy", "Sniper", "Typhoon", "Tie", "Silver"],
  ],
};

// ---- Page 9: Develop Bonds ----------------------------------------------------

export const BONDS_INTRO =
  "Bonds are an important anchor to the Colony. They give your character motivations that are tied to those within your Crew, those in the broader Colony, and to someone Off World that might keep them going. Work with the other players during this portion of character creation.";

/** The Bond relationship table (D10), by roll. */
export const BOND_TYPES = ["Sibling", "Parent", "Child", "Cousin", "Mate", "Love", "Partner", "Mentor", "Boss", "Nemesis"];

export const BOND_KINDS: { title: string; text: string }[] = [
  {
    title: "Within",
    text: "Roll D10 to determine how someone in your crew is Bonded to you. Choose who it is after you have determined the relationship type. You and the other player should then work out why you might have come to the Coloney together. You may find that this strings multiple characters together into a family unit. That is okay, it helps develop the Bonds to be even stronger.",
  },
  {
    title: "Without",
    text: "Roll D10 to determine how someone else in the Colony is Bonded to you. Once you have determined the relationship type, roll the whole character. You don’t need to buy Gear for this character yet, but you should determine their past and current role within the Colony and give them a name. If you choose to buy gear, this Bond may become a future character if you die.",
  },
  {
    title: "Beyond",
    text: "Roll D10 to determine a bond you have with someone Off World. You likely won’t need to roll the full character for this, but you can choose a name and some bits of background. This Bond that is outside the scope of the Colony may give your character a reason to stay alive, or maybe a reason they are trying to get out of the mess they have found themselves in.",
  },
];

export const TRINKET: D100Grid = {
  title: "Trinket From The Past",
  intro: "Trinket From The Past: roll D100",
  columns: ["0-1", "2-3", "4-5", "6-7", "8-9"],
  rows: [
    ["Home World Coin", "Seashell", "Guild Pin", "Harmonica", "Recaf Container"],
    ["Family Pict", "Xenos Foot Charm", "Miner’s Tag", "Sheet Music", "Bottle Cap"],
    ["Vial of Soil", "Battle Jacket", "Broken Cog", "Shrine Candle", "Rough Crystal"],
    ["Regiment Pict", "Pouch of Spices", "Tailor’s Needle", "Prayer Beads", "Piece of Noctilith"],
    ["Wedding Ring", "Treasured Letters", "Shard of Marble", "Blessed Oil", "Pebbles"],
    ["Wooden Saint", "Unsent Letter", "Piece of Brick", "Lucky Tooth", "Vial of Seawater"],
    ["Old House Key", "Map of Hometown", "Old Mug", "Squad Patch", "Pinch of Sand"],
    ["Lock of Hair", "Ration Token", "Pair of Dice", "Funeral Ribbon", "Scrap of Tree Bark"],
    ["Bone Charm", "Wooden Nickel", "Regicide Piece", "Marriage License", "Carved Fruit Pit"],
    ["Chip of Stained Glass", "Festival Ribbon", "Handmade Doll", "Star Chart", "Prayer Flag"],
  ],
};

// ---- Page 10: Build Your Town (Outbreak and Weather are on /rules) ------------

export interface TownEntry {
  roll: number;
  name: string;
  text: string;
}

export const CENTRAL_BUILDING_INTRO = "Central Building: roll 2D10";

export const CENTRAL_BUILDINGS: TownEntry[] = [
  { roll: 0, name: "Altar", text: "Your town is pious to the God Emperor; you pray in silence" },
  { roll: 1, name: "Church", text: "The Adeptus Minostorum has a strong presence in the community" },
  { roll: 2, name: "Fort", text: "The Astra Militarum maintains a platoon in the Colony" },
  { roll: 3, name: "Watch Tower", text: "You can spot attacks on the town with enough advance to prepare" },
  { roll: 4, name: "Market", text: "Trade is central to the town and goods are 10% cheaper" },
  { roll: 5, name: "Docks", text: "Fishermen are common and your sustenance is from the sea" },
  { roll: 6, name: "Union Lodge", text: "There is a strong labor movement supporting the Colonists" },
  { roll: 7, name: "City Hall", text: "The Adeptus Administratum have a strong presence in the Colony" },
  { roll: 8, name: "Smyth", text: "There is an Adeptus Mechanicus presence in the Colony" },
  { roll: 9, name: "Farm", text: "On the outskirts of town you are growing your own food" },
];

export const OTHER_STRUCTURE_INTRO = "Other Structure: roll another 2D10";

export const OTHER_STRUCTURES: TownEntry[] = [
  { roll: 0, name: "Tavern", text: "Can purchase all Alcohol from the Trading Post" },
  { roll: 1, name: "Cold Market", text: "Illicit goods are brought in from Off World (Access Cold Market)" },
  { roll: 2, name: "Drug Den", text: "When the tavern isn’t enough, can buy drugs from the Trading Post" },
  { roll: 3, name: "Weather Station", text: "Can re-roll on the Weather table before a mission." },
  { roll: 4, name: "Medicae Ward", text: "Can purchase Bionics in addition to normal Medicae Treatment" },
  { roll: 5, name: "School", text: "The next generation is key . Kids live in the Colony" },
  { roll: 6, name: "Scrap Yard", text: "Who knows what you might be able to find for a mission here" },
  { roll: 7, name: "Slopper", text: "Good Food keeps the rabble happy. Uprisings are less common" },
  { roll: 8, name: "Witch’s Hut", text: "On the outskirts of town lives a witch or a coven…" },
  { roll: 9, name: "Water Tower", text: "You do not have to worry about water during droughts" },
];

/** Tithe (D100): rows are tens ranges of 20 (00-19 …), columns the ones digit in pairs. */
export const TITHE = {
  intro: "Tithe: roll D100",
  columns: ["0-1", "2-3", "4-5", "6-7", "8-9"],
  rows: [
    { label: "00-19", cells: ["Grox", "Black Cap", "Promethium", "Corpse Ale", "Children"] },
    { label: "20-39", cells: ["Cudbears", "Stinkhorn", "Rockcrete", "Grog", "Ratlings"] },
    { label: "40-59", cells: ["Razor Clams", "Knife Grass", "Plasteel", "Fungus Hooch", "Squats"] },
    { label: "60-79", cells: ["Ripperjacks", "Priest’s Bloodwort", "Ambergris", "Amasec", "Ogryns"] },
    { label: "80-99", cells: ["Megadons", "Steelpalm", "Noctilith", "Rhum", "Psykers"] },
  ],
};

// ---- Lookups ------------------------------------------------------------------

/** Column index of a D100 roll's ones digit in a grid with "0" or "0-1" style labels. */
export function gridColumn(columns: string[], roll: number): number {
  const ones = roll % 10;
  const idx = columns.findIndex((label) => {
    const [a, b = a] = label.split("-").map(Number);
    return ones >= a && ones <= b;
  });
  return Math.max(0, idx);
}

export function gridCell(grid: D100Grid, roll: number): string {
  return grid.rows[Math.floor(roll / 10)][gridColumn(grid.columns, roll)];
}

export function speciesFor(roll: number): Species {
  return SPECIES.find((s) => roll >= s.range[0] && roll <= s.range[1])!;
}

export function titheFor(roll: number): string {
  return TITHE.rows[Math.floor(roll / 20)].cells[gridColumn(TITHE.columns, roll)];
}

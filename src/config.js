export const WORLD_SIZE = 5200;
export const GRID_SIZE = 80;
export const CELL_SIZE = WORLD_SIZE / GRID_SIZE; // 65

export const INITIAL_RESOURCES = {
  wood: 180,
  stone: 110,
  food: 160,
  gold: 80,
};

export const PLAYER_INITIAL_RESOURCES = {
  wood: 280,
  stone: 170,
  food: 240,
  gold: 130,
};

export const SPAWN_SHIELD_AI = 45;
export const SPAWN_SHIELD_PLAYER = 60;
export const ALLIANCE_COST_GOLD = 60;
export const ALLIANCE_DURATION = 90;
export const ALLIANCE_TRADE_GOLD_RATE = 1.2;
export const SHRINE_GOLD_RATE = 2.5;
export const SHRINE_ATTACK_BONUS = 0.1;
export const SEASON_DURATION = 85;
export const VICTORY_TERRITORY_RATIO = 0.38;

export const SEASONS = [
  {
    id: 'spring',
    name: 'Primavera',
    icon: '🌿',
    foodMult: 1.0,
    goldMult: 1.0,
    homeDefenseBonus: 0,
    desc: 'Clima equilibrado em todo o vale.',
  },
  {
    id: 'harvest',
    name: 'Colheita Farta',
    icon: '☀️',
    foodMult: 1.35,
    goldMult: 1.0,
    homeDefenseBonus: 0,
    desc: '+35% produção de comida nas fazendas e coleta.',
  },
  {
    id: 'goldrush',
    name: 'Febre do Ouro',
    icon: '🪙',
    foodMult: 1.0,
    goldMult: 1.4,
    homeDefenseBonus: 0,
    desc: '+40% extração de ouro nas minas e mercados.',
  },
  {
    id: 'winter',
    name: 'Inverno Rigoroso',
    icon: '❄️',
    foodMult: 0.75,
    goldMult: 1.0,
    homeDefenseBonus: 0.15,
    desc: '-25% comida, +15% defesa extra no próprio território.',
  },
];

export const TARGET_KINGDOMS = 7; // 6 AI + 1 Player (or 7 AI in spectator)
export const GENERATION_INTERVAL = 75; // seconds between automatic generation snapshots
export const RENEWAL_DELAY = 6; // seconds before a fallen AI is replaced by an evolved heir

export const AGES = {
  1: {
    id: 1,
    roman: 'I',
    name: 'Aldeia Feudal',
    desc: 'Fundação do feudo com economia básica e guarnição inicial.',
    cost: {},
    keepHpBonus: 0,
    keepTerritoryRadius: 380,
    gatherBonus: 0,
  },
  2: {
    id: 2,
    roman: 'II',
    name: 'Vila Fortificada',
    desc: 'Libera Mercado [9], +15% coleta global e +250 vida do Castelo.',
    cost: { wood: 120, stone: 90, gold: 70 },
    minBuildings: 4,
    keepHpBonus: 250,
    keepTerritoryRadius: 405,
    gatherBonus: 0.15,
  },
  3: {
    id: 3,
    roman: 'III',
    name: 'Reino Imperial',
    desc: 'Libera Catapulta [B], expande fronteira do Castelo e +400 vida.',
    cost: { wood: 200, stone: 160, gold: 150 },
    requires: ['barracks', 'blacksmith'],
    keepHpBonus: 400,
    keepTerritoryRadius: 440,
    gatherBonus: 0.25,
  },
};

export const BUILDINGS = {
  keep: {
    id: 'keep',
    name: 'Castelo',
    shortName: 'Castelo',
    desc: 'Coração do feudo. Armazena recursos, gera aldeões e protege o território.',
    cost: {},
    hp: 1200,
    radius: 34,
    popCap: 8,
    territoryRadius: 380,
    territoryWeight: 1.5,
    attack: 16,
    range: 230,
    attackCooldown: 1.25,
    dropOff: ['wood', 'stone', 'food', 'gold'],
    buildable: false,
    hotkey: null,
    icon: '🏰',
  },
  house: {
    id: 'house',
    name: 'Casa',
    shortName: 'Casa',
    desc: '+6 de população máxima e +0,25 ouro/s em impostos.',
    cost: { wood: 40, stone: 10 },
    hp: 260,
    radius: 20,
    popCap: 6,
    passiveGold: 0.25,
    buildable: true,
    hotkey: '1',
    icon: '🏠',
  },
  lumber: {
    id: 'lumber',
    name: 'Serraria',
    shortName: 'Serraria',
    desc: 'Extrai madeira das árvores próximas (até 230px) e serve de depósito.',
    cost: { wood: 45 },
    hp: 280,
    radius: 22,
    extractType: 'wood',
    extractRadius: 230,
    baseRate: 0.8,
    perNodeRate: 0.55,
    maxNodeBonus: 7,
    dropOff: ['wood'],
    buildable: true,
    hotkey: '2',
    icon: '🪓',
  },
  farm: {
    id: 'farm',
    name: 'Fazenda',
    shortName: 'Fazenda',
    desc: 'Produz +3,0 comida/s (+40% em solo fértil) e serve de depósito.',
    cost: { wood: 45, stone: 10 },
    hp: 260,
    radius: 26,
    extractType: 'food',
    baseRate: 3.0,
    fertileMultiplier: 1.4,
    dropOff: ['food'],
    buildable: true,
    hotkey: '3',
    icon: '🌾',
  },
  quarry: {
    id: 'quarry',
    name: 'Pedreira',
    shortName: 'Pedreira',
    desc: 'Extrai pedra de rochas próximas (até 240px) e serve de depósito.',
    cost: { wood: 55 },
    hp: 320,
    radius: 23,
    extractType: 'stone',
    extractRadius: 240,
    baseRate: 0.55,
    perNodeRate: 0.72,
    maxNodeBonus: 5,
    dropOff: ['stone'],
    buildable: true,
    hotkey: '4',
    icon: '⛏️',
  },
  mine: {
    id: 'mine',
    name: 'Mina de Ouro',
    shortName: 'Mina',
    desc: 'Extrai ouro de veios próximos (até 250px) e serve de depósito.',
    cost: { wood: 70, stone: 35 },
    hp: 340,
    radius: 23,
    extractType: 'gold',
    extractRadius: 250,
    baseRate: 0.4,
    perNodeRate: 0.85,
    maxNodeBonus: 4,
    dropOff: ['gold'],
    buildable: true,
    hotkey: '5',
    icon: '🪙',
  },
  barracks: {
    id: 'barracks',
    name: 'Quartel',
    shortName: 'Quartel',
    desc: 'Permite treinar Espadachins, Arqueiros, Cavaleiros e Catapultas (Era III).',
    cost: { wood: 80, stone: 40 },
    hp: 480,
    radius: 28,
    buildable: true,
    hotkey: '6',
    icon: '⚔️',
  },
  tower: {
    id: 'tower',
    name: 'Torre de Vigia',
    shortName: 'Torre',
    desc: 'Expande território e dispara flechas. Pode ser erguida até 140px fora da fronteira.',
    cost: { wood: 60, stone: 45 },
    hp: 520,
    radius: 20,
    territoryRadius: 240,
    territoryWeight: 1.0,
    frontierMargin: 140,
    attack: 14,
    range: 260,
    attackCooldown: 1.0,
    buildable: true,
    hotkey: '7',
    icon: '🗼',
  },
  blacksmith: {
    id: 'blacksmith',
    name: 'Ferreiro',
    shortName: 'Ferreiro',
    desc: 'Desbloqueia aprimoramentos militares, econômicos e de fortificação.',
    cost: { wood: 90, stone: 60, gold: 40 },
    hp: 420,
    radius: 24,
    buildable: true,
    hotkey: '8',
    icon: '🔨',
  },
  market: {
    id: 'market',
    name: 'Mercado',
    shortName: 'Mercado',
    desc: 'Era II+: gera +1,8 ouro/s escalado por edifícios vizinhos (até 260px).',
    cost: { wood: 95, stone: 45, gold: 30 },
    hp: 360,
    radius: 25,
    minAge: 2,
    marketRadius: 260,
    baseGoldRate: 1.8,
    perNeighborGold: 0.35,
    maxNeighbors: 6,
    dropOff: ['wood', 'stone', 'food', 'gold'],
    buildable: true,
    hotkey: '9',
    icon: '⚖️',
  },
};

export const BUILDABLE_ORDER = [
  'house',
  'lumber',
  'farm',
  'quarry',
  'mine',
  'barracks',
  'tower',
  'blacksmith',
  'market',
];

export const UNITS = {
  villager: {
    id: 'villager',
    name: 'Aldeão',
    desc: 'Coleta madeira, comida, pedra e ouro automaticamente.',
    cost: { food: 25 },
    hp: 48,
    attack: 4,
    range: 22,
    attackCooldown: 1.2,
    speed: 70,
    radius: 7,
    carryCap: 12,
    gatherRate: 5.5,
    upkeep: 0,
    requires: 'keep',
    minAge: 1,
    hotkey: 'Z',
    icon: '🧑‍🌾',
    military: false,
  },
  swordsman: {
    id: 'swordsman',
    name: 'Espadachim',
    desc: 'Infantaria resistente. Bônus ×1,35 contra Cavaleiros e ×1,2 vs edifícios.',
    cost: { food: 35, wood: 20, gold: 10 },
    hp: 120,
    attack: 14,
    range: 26,
    attackCooldown: 0.95,
    speed: 78,
    radius: 8,
    upkeep: 0.15,
    requires: 'barracks',
    minAge: 1,
    hotkey: 'X',
    icon: '🗡️',
    military: true,
  },
  archer: {
    id: 'archer',
    name: 'Arqueiro',
    desc: 'Atirador ágil. Bônus ×1,3 contra Espadachins.',
    cost: { food: 30, wood: 35, gold: 15 },
    hp: 72,
    attack: 12,
    range: 170,
    attackCooldown: 1.25,
    speed: 82,
    radius: 7.5,
    upkeep: 0.15,
    requires: 'barracks',
    minAge: 1,
    hotkey: 'C',
    icon: '🏹',
    military: true,
    ranged: true,
  },
  knight: {
    id: 'knight',
    name: 'Cavaleiro',
    desc: 'Cavalaria veloz. Bônus ×1,45 contra Arqueiros e Catapultas.',
    cost: { food: 55, wood: 20, gold: 45 },
    hp: 195,
    attack: 23,
    range: 30,
    attackCooldown: 1.0,
    speed: 120,
    radius: 10.5,
    upkeep: 0.25,
    requires: 'barracks',
    minAge: 1,
    hotkey: 'V',
    icon: '🐴',
    military: true,
  },
  catapult: {
    id: 'catapult',
    name: 'Catapulta',
    desc: 'Cerco da Era III. Dano em área (42px) e ×2,8 contra estruturas.',
    cost: { wood: 90, stone: 70, gold: 60 },
    hp: 165,
    attack: 34,
    range: 245,
    attackCooldown: 2.6,
    speed: 50,
    radius: 12,
    upkeep: 0.3,
    requires: 'barracks',
    minAge: 3,
    hotkey: 'B',
    icon: '☄️',
    military: true,
    ranged: true,
    siege: true,
    splashRadius: 42,
    splashRatio: 0.55,
  },
};

export const UNIT_ORDER = ['villager', 'swordsman', 'archer', 'knight', 'catapult'];

export const COMBAT_MULTIPLIERS = {
  swordsman: { knight: 1.35, building: 1.2 },
  archer: { swordsman: 1.3 },
  knight: { archer: 1.45, catapult: 1.45 },
  catapult: { building: 2.8 },
};

export const HOME_TERRITORY_DEFENSE_MULT = 0.88; // 12% menos dano no próprio território

export const UPGRADES = {
  forja: {
    id: 'forja',
    name: 'Forja Real',
    desc: '+20% ataque militar por nível.',
    maxTier: 3,
    baseCost: { wood: 60, stone: 40, gold: 55 },
    costScale: 1.75,
    icon: '🔥',
  },
  armadura: {
    id: 'armadura',
    name: 'Armadura de Placas',
    desc: '+20% vida das tropas por nível.',
    maxTier: 3,
    baseCost: { wood: 50, stone: 60, gold: 50 },
    costScale: 1.75,
    icon: '🛡️',
  },
  ferramentas: {
    id: 'ferramentas',
    name: 'Ferramentas de Aço',
    desc: '+25% extração e coleta por nível.',
    maxTier: 3,
    baseCost: { wood: 70, stone: 50, gold: 45 },
    costScale: 1.7,
    icon: '⚙️',
  },
  muralhas: {
    id: 'muralhas',
    name: 'Muralhas de Pedra',
    desc: '+25% vida das estruturas e +15% alcance das torres.',
    maxTier: 3,
    baseCost: { wood: 45, stone: 95, gold: 45 },
    costScale: 1.75,
    icon: '🧱',
  },
};

export const UPGRADE_ORDER = ['forja', 'armadura', 'ferramentas', 'muralhas'];

export const NN_INPUT_LABELS = [
  'Madeira (norm.)',
  'Pedra (norm.)',
  'Comida (norm.)',
  'Ouro (norm.)',
  'População / Cap.',
  'Poder Militar',
  'Ameaça Próxima',
  'Distância Inimigo',
  'Território (%)',
  'Vida do Castelo',
  'Força Inimigo Viz.',
  'Progresso Feudo',
  'Era do Feudo',
  'Fortif. Inimiga',
];

export const NN_OUTPUT_LABELS = [
  'Focar Economia',
  'Expandir Território',
  'Construir Casa',
  'Construir Quartel',
  'Treinar Exército',
  'Atacar Inimigo',
  'Defender Castelo',
  'Aprimorar Tech',
  'Avançar Era / Cerco',
];

export const BANNER_COLORS = [
  { id: 'crimson', name: 'Carmesim', primary: '#c84b3e', dark: '#8c2d23', light: '#e8786d' },
  { id: 'royal', name: 'Azul Real', primary: '#3f76c4', dark: '#274d84', light: '#6fa0e0' },
  { id: 'emerald', name: 'Esmeralda', primary: '#3e9666', dark: '#256140', light: '#69bf90' },
  { id: 'amber', name: 'Ouro Antigo', primary: '#cfa038', dark: '#8f6b1e', light: '#ecc465' },
  { id: 'violet', name: 'Púrpura', primary: '#8e55b5', dark: '#5e327d', light: '#b382d6' },
  { id: 'teal', name: 'Turquesa', primary: '#3696a6', dark: '#1f626e', light: '#63bdd0' },
  { id: 'rust', name: 'Bronze', primary: '#c46f3b', dark: '#854621', light: '#e39666' },
  { id: 'slate', name: 'Prata Férrea', primary: '#7a8a9e', dark: '#4d5969', light: '#a3b3c7' },
];

export const MEDIEVAL_NAMES = [
  'Valdemar',
  'Aldric',
  'Beatriz de Ferro',
  'Corvus',
  'Elenora',
  'Garrick',
  'Isolda',
  'Lothar',
  'Mirella',
  'Osric',
  'Rowena',
  'Sigurd',
  'Tarik',
  'Vespera',
  'Wulfric',
  'Yolanda',
  'Bramwell',
  'Célia',
  'Dorian',
  'Frederico',
  'Helena',
  'Jorik',
  'Kaelen',
  'Magnus',
];

export const REALM_NAMES = [
  'Valência',
  'Corvo Alto',
  'Montenegro',
  'Pedra Clara',
  'Vau do Lobo',
  'Serra Dourada',
  'Porto Velho',
  'Pinhal',
  'Vila Nova',
  'Forte Real',
  'Carvalho',
  'Aldeia Brava',
  'Torres Cinza',
  'Campina',
];

export function getUpgradeCost(upgradeId, currentTier) {
  const def = UPGRADES[upgradeId];
  const scale = Math.pow(def.costScale, currentTier);
  const cost = {};
  for (const [res, val] of Object.entries(def.baseCost)) {
    cost[res] = Math.round(val * scale);
  }
  return cost;
}

export function canAfford(resources, cost) {
  for (const [res, val] of Object.entries(cost)) {
    if ((resources[res] || 0) < val) return false;
  }
  return true;
}

export function spendResources(resources, cost) {
  for (const [res, val] of Object.entries(cost)) {
    resources[res] = Math.max(0, (resources[res] || 0) - val);
  }
}

export function formatCost(cost) {
  const icons = { wood: '🪵', stone: '🪨', food: '🌾', gold: '🪙' };
  return Object.entries(cost)
    .map(([res, val]) => `${icons[res] || ''}${val}`)
    .join(' ');
}

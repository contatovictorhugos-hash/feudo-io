import {
  AGES,
  BUILDINGS,
  UNITS,
  UPGRADES,
  COMBAT_MULTIPLIERS,
  HOME_TERRITORY_DEFENSE_MULT,
  BANNER_COLORS,
  MEDIEVAL_NAMES,
  REALM_NAMES,
  INITIAL_RESOURCES,
  PLAYER_INITIAL_RESOURCES,
  SPAWN_SHIELD_AI,
  SPAWN_SHIELD_PLAYER,
  ALLIANCE_COST_GOLD,
  ALLIANCE_DURATION,
  ALLIANCE_TRADE_GOLD_RATE,
  SHRINE_GOLD_RATE,
  SHRINE_ATTACK_BONUS,
  SEASONS,
  SEASON_DURATION,
  VICTORY_TERRITORY_RATIO,
  TARGET_KINGDOMS,
  GENERATION_INTERVAL,
  RENEWAL_DELAY,
  WORLD_SIZE,
  canAfford,
  spendResources,
  getUpgradeCost,
} from './config.js';
import { World } from './world.js';
import { EvolutionManager } from './evolution.js';
import { AIController } from './aiController.js';
import { MatchLogger } from './matchLogger.js';

function distSq(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

export class Simulation {
  constructor(sound = null) {
    this.sound = sound;
    this.world = new World();
    this.evolution = new EvolutionManager();
    this.aiController = new AIController();
    this.logger = new MatchLogger();

    this.kingdoms = [];
    this.kingdomById = new Map();
    this.buildings = [];
    this.units = [];
    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.rallyMarkers = [];
    this.slashArcs = [];
    this.chronicle = [];
    this.alliances = []; // { idA, idB, remaining, totalDuration }

    this.nextKingdomId = 1;
    this.nextEntityId = 1;

    this.elapsedTime = 0;
    this.generationTimer = 0;
    this.seasonIndex = 0;
    this.seasonTimer = 0;
    this.diplomacyTimer = 0;
    this.pendingRenewals = [];
    this.speedMultiplier = 1;
    this.paused = false;

    this.playerKingdomId = null;
    this.spectatorMode = false;
    this.gameOver = false;
    this.gameResult = null;

    this.setupInitialWorld();
  }

  getCurrentSeason() {
    return SEASONS[this.seasonIndex % SEASONS.length];
  }

  setupInitialWorld() {
    this.world.generate();
    this.kingdoms = [];
    this.kingdomById = new Map();
    this.buildings = [];
    this.units = [];
    this.projectiles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.rallyMarkers = [];
    this.slashArcs = [];
    this.chronicle = [];
    this.alliances = [];
    this.pendingRenewals = [];
    this.nextKingdomId = 1;
    this.nextEntityId = 1;
    this.elapsedTime = 0;
    this.generationTimer = 0;
    this.seasonIndex = 0;
    this.seasonTimer = 0;
    this.diplomacyTimer = 0;
    this.playerKingdomId = null;
    this.gameOver = false;
    this.gameResult = null;

    for (let i = 0; i < TARGET_KINGDOMS; i++) {
      this.spawnAIKingdom(true, { skipTerritoryRecompute: true });
    }
    this.world.recomputeTerritory(this.kingdoms, this.buildings);
    this.pushChronicle('O Vale Neural despertou. Sete feudos disputam a coroa.', 'info');
  }

  pickUniqueName() {
    const activeNames = new Set(this.kingdoms.filter((k) => k.alive).map((k) => k.name));
    const avail = MEDIEVAL_NAMES.filter((n) => !activeNames.has(n));
    if (avail.length > 0) {
      return avail[Math.floor(Math.random() * avail.length)];
    }
    return `${MEDIEVAL_NAMES[Math.floor(Math.random() * MEDIEVAL_NAMES.length)]} ${Math.floor(Math.random() * 99)}`;
  }

  pickColor(preferredId = null) {
    if (preferredId) {
      const found = BANNER_COLORS.find((c) => c.id === preferredId);
      if (found) return found;
    }
    const usedIds = new Set(this.kingdoms.filter((k) => k.alive).map((k) => k.color.id));
    const avail = BANNER_COLORS.filter((c) => !usedIds.has(c.id));
    if (avail.length > 0) return avail[Math.floor(Math.random() * avail.length)];
    return BANNER_COLORS[Math.floor(Math.random() * BANNER_COLORS.length)];
  }

  createKingdom({
    name,
    realmName,
    color,
    isPlayer = false,
    genomeBundle = null,
    skipTerritoryRecompute = false,
    catchUp = false,
    warmUpDelay = 0,
  }) {
    const existingKeeps = this.buildings.filter((b) => b.type === 'keep' && b.hp > 0);
    const spawn = this.world.findBestSpawnPoint(existingKeeps, this.buildings, this.units);
    this.world.ensureStarterResources(spawn.x, spawn.y);

    const startRes = isPlayer
      ? { ...PLAYER_INITIAL_RESOURCES }
      : catchUp
        ? {
            wood: Math.round(INITIAL_RESOURCES.wood * 1.4),
            stone: Math.round(INITIAL_RESOURCES.stone * 1.4),
            food: Math.round(INITIAL_RESOURCES.food * 1.4),
            gold: Math.round(INITIAL_RESOURCES.gold * 1.4),
          }
        : { ...INITIAL_RESOURCES };

    const shieldDuration = isPlayer ? SPAWN_SHIELD_PLAYER : SPAWN_SHIELD_AI;
    const id = this.nextKingdomId++;
    const kingdom = {
      id,
      name,
      realmName: realmName || REALM_NAMES[Math.floor(Math.random() * REALM_NAMES.length)],
      color,
      isPlayer,
      alive: true,
      age: 1,
      spawnShieldTimer: shieldDuration,
      shrinesOwned: 0,
      resources: startRes,
      rates: { wood: 0, stone: 0, food: 0, gold: 0 },
      rateAccum: { wood: 0, stone: 0, food: 0, gold: 0 },
      rateTimer: 0,
      upgrades: { forja: 0, armadura: 0, ferramentas: 0, muralhas: 0 },
      autoVillagers: true,
      autoVillagerTimer: 0,
      territoryCells: 0,
      fitness: 0,
      brain: genomeBundle ? genomeBundle.brain : null,
      generation: genomeBundle ? genomeBundle.generation : 1,
      lineage: genomeBundle ? genomeBundle.lineage : 'Humano',
      parentNames: genomeBundle ? genomeBundle.parentNames : [],
      origin: genomeBundle ? genomeBundle.origin : 'player',
      aiState: {
        timer: -warmUpDelay + Math.random() * 0.4,
        reinforceTimer: 0,
        topActionIndex: 0,
        topAction: '🌾 Economia',
        intentLabel: 'Fundando Feudo',
        targetKingdomId: null,
        nearestEnemyKingdomId: null,
        threatLevel: 0,
        enemyFortification: 0,
        savingForAge: false,
        decisionLog: [],
        actionCounts: {},
        lastFitnessSnapshot: 0,
      },
      stats: {
        gathered: 0,
        kills: 0,
        losses: 0,
        razed: 0,
        buildingsBuilt: 1,
        maxTerritory: 0,
        survivalTime: 0,
      },
    };

    this.kingdoms.push(kingdom);
    this.kingdomById.set(id, kingdom);

    const keepDef = BUILDINGS.keep;
    const keep = {
      id: this.nextEntityId++,
      kingdomId: id,
      type: 'keep',
      x: spawn.x,
      y: spawn.y,
      hp: keepDef.hp,
      maxHp: keepDef.hp,
      radius: keepDef.radius,
      attackCooldown: 0,
      builtAt: this.elapsedTime,
      lastDamagedAt: -999,
    };
    this.buildings.push(keep);

    if (isPlayer) {
      // Sovereign player start: free starter House + 5 Villagers + 2 Swordsmen + 1 Archer
      const houseDef = BUILDINGS.house;
      this.buildings.push({
        id: this.nextEntityId++,
        kingdomId: id,
        type: 'house',
        x: spawn.x + 82,
        y: spawn.y - 38,
        hp: houseDef.hp,
        maxHp: houseDef.hp,
        radius: houseDef.radius,
        attackCooldown: 0,
        builtAt: this.elapsedTime,
        lastDamagedAt: -999,
      });
      kingdom.stats.buildingsBuilt += 1;

      this.spawnUnit(kingdom, 'villager', spawn.x + 52, spawn.y + 18);
      this.spawnUnit(kingdom, 'villager', spawn.x - 48, spawn.y + 28);
      this.spawnUnit(kingdom, 'villager', spawn.x + 12, spawn.y + 56);
      this.spawnUnit(kingdom, 'villager', spawn.x - 24, spawn.y + 54);
      this.spawnUnit(kingdom, 'villager', spawn.x + 48, spawn.y + 42);
      this.spawnUnit(kingdom, 'swordsman', spawn.x + 42, spawn.y - 40);
      this.spawnUnit(kingdom, 'swordsman', spawn.x - 40, spawn.y - 38);
      this.spawnUnit(kingdom, 'archer', spawn.x, spawn.y - 52);
    } else {
      if (catchUp) {
        const houseDef = BUILDINGS.house;
        this.buildings.push({
          id: this.nextEntityId++,
          kingdomId: id,
          type: 'house',
          x: spawn.x + 78,
          y: spawn.y - 34,
          hp: houseDef.hp,
          maxHp: houseDef.hp,
          radius: houseDef.radius,
          attackCooldown: 0,
          builtAt: this.elapsedTime,
          lastDamagedAt: -999,
        });
        kingdom.stats.buildingsBuilt += 1;
        this.spawnUnit(kingdom, 'villager', spawn.x - 28, spawn.y + 54);
      }
      this.spawnUnit(kingdom, 'villager', spawn.x + 52, spawn.y + 18);
      this.spawnUnit(kingdom, 'villager', spawn.x - 46, spawn.y + 30);
      this.spawnUnit(kingdom, 'villager', spawn.x + 12, spawn.y + 56);
      this.spawnUnit(kingdom, 'swordsman', spawn.x + 42, spawn.y - 36);
    }

    if (!skipTerritoryRecompute) {
      this.world.markTerritoryDirty();
      this.world.recomputeTerritory(this.kingdoms, this.buildings);
    }
    return kingdom;
  }

  spawnAIKingdom(isInitial = false, options = {}) {
    const bundle = isInitial && this.evolution.hallOfFame.length < 2
      ? this.evolution.createSeedBrain()
      : this.evolution.spawnNextGenome(this.kingdoms, { countRenewal: !isInitial });

    const name = this.pickUniqueName();
    const color = this.pickColor();
    const kingdom = this.createKingdom({
      name,
      color,
      isPlayer: false,
      genomeBundle: bundle,
      skipTerritoryRecompute: Boolean(options.skipTerritoryRecompute),
      catchUp: !isInitial && this.elapsedTime > 120,
      warmUpDelay: isInitial ? 3.5 : 0,
    });

    if (!isInitial) {
      const arch = kingdom.brain.classifyArchetype();
      const msg = `Renovação: ${kingdom.name} (Gen ${kingdom.generation}, ${arch.name}) fundou ${kingdom.realmName} (Escudo ${SPAWN_SHIELD_AI}s).`;
      this.pushChronicle(msg, 'evolution');
      this.logger.recordEvent('renewal', msg, {
        kingdom: kingdom.name,
        generation: kingdom.generation,
        archetype: arch.name,
        lineage: kingdom.lineage,
      }, this.elapsedTime);
      if (this.sound) this.sound.playHorn();
    }
    return kingdom;
  }

  startPlayerGame(lordName, colorId) {
    if (this.logger.savedOnce || this.elapsedTime > 30) {
      this.logger.saveToServer(this);
    }
    this.spectatorMode = false;
    this.gameOver = false;
    this.gameResult = null;
    this.setupInitialWorld();
    this.logger.reset('player');

    const toRemove = this.kingdoms.pop();
    if (toRemove) {
      this.kingdomById.delete(toRemove.id);
      this.buildings = this.buildings.filter((b) => b.kingdomId !== toRemove.id);
      this.units = this.units.filter((u) => u.kingdomId !== toRemove.id);
    }

    const cleanName = (lordName || 'Lorde Soberano').trim().slice(0, 22) || 'Lorde Soberano';
    const player = this.createKingdom({
      name: cleanName,
      realmName: `Feudo de ${cleanName}`,
      color: this.pickColor(colorId),
      isPlayer: true,
    });
    this.playerKingdomId = player.id;
    this.world.recomputeTerritory(this.kingdoms, this.buildings);
    this.pushChronicle(`${player.name} entrou no vale com Escudo Real (${SPAWN_SHIELD_PLAYER}s)!`, 'info');
    this.logger.recordEvent('match_start', `${player.name} iniciou partida.`, { player: player.name }, 0);
    return player;
  }

  startSpectatorMode() {
    this.spectatorMode = true;
    this.playerKingdomId = null;
    this.gameOver = false;
    this.gameResult = null;
    this.logger.reset('spectator');
    this.pushChronicle('Modo Espectador ativo. Pressione [N] para abrir o Observatório Neural.', 'evolution');
    this.logger.recordEvent('match_start', 'Modo espectador iniciado.', { mode: 'spectator' }, this.elapsedTime);
  }

  getPlayerKingdom() {
    if (!this.playerKingdomId) return null;
    return this.kingdomById.get(this.playerKingdomId) || null;
  }

  getKingdom(id) {
    return this.kingdomById.get(id) || null;
  }

  getKeep(kingdomId) {
    return this.buildings.find((b) => b.kingdomId === kingdomId && b.type === 'keep' && b.hp > 0) || null;
  }

  // ---- Diplomacy / Alliances ----
  areAllied(idA, idB) {
    if (!idA || !idB || idA === idB) return false;
    return this.alliances.some(
      (a) => a.remaining > 0 && ((a.idA === idA && a.idB === idB) || (a.idA === idB && a.idB === idA))
    );
  }

  getAllies(kingdomId) {
    const out = [];
    for (const a of this.alliances) {
      if (a.remaining <= 0) continue;
      if (a.idA === kingdomId) out.push({ id: a.idB, remaining: a.remaining });
      else if (a.idB === kingdomId) out.push({ id: a.idA, remaining: a.remaining });
    }
    return out;
  }

  proposeAlliance(proposerId, targetId, { free = false, duration = ALLIANCE_DURATION } = {}) {
    if (proposerId === targetId) return { ok: false, reason: 'Não pode aliar consigo mesmo' };
    const kA = this.getKingdom(proposerId);
    const kB = this.getKingdom(targetId);
    if (!kA || !kB || !kA.alive || !kB.alive) return { ok: false, reason: 'Reino indisponível' };
    if (this.areAllied(proposerId, targetId)) return { ok: false, reason: 'Já são aliados' };

    if (!free) {
      if ((kA.resources.gold || 0) < ALLIANCE_COST_GOLD) {
        return { ok: false, reason: `Requer ${ALLIANCE_COST_GOLD} ouro` };
      }
      kA.resources.gold -= ALLIANCE_COST_GOLD;
    }

    this.alliances.push({
      idA: proposerId,
      idB: targetId,
      remaining: duration,
      totalDuration: duration,
    });

    const msg = `Aliança firmada: ${kA.name} 🤝 ${kB.name} (${Math.round(duration)}s, +${ALLIANCE_TRADE_GOLD_RATE} ouro/s).`;
    this.pushChronicle(msg, 'evolution');
    this.logger.recordEvent('alliance', msg, { a: kA.name, b: kB.name, duration }, this.elapsedTime);
    if ((kA.isPlayer || kB.isPlayer) && this.sound) this.sound.playHorn();
    return { ok: true };
  }

  breakAlliance(idA, idB) {
    const before = this.alliances.length;
    this.alliances = this.alliances.filter(
      (a) => !((a.idA === idA && a.idB === idB) || (a.idA === idB && a.idB === idA))
    );
    if (this.alliances.length < before) {
      const kA = this.getKingdom(idA);
      const kB = this.getKingdom(idB);
      if (kA && kB) {
        const msg = `Aliança rompida entre ${kA.name} e ${kB.name}.`;
        this.pushChronicle(msg, 'war');
        this.logger.recordEvent('alliance_break', msg, { a: kA.name, b: kB.name }, this.elapsedTime);
      }
      return true;
    }
    return false;
  }

  // ---- Structure Repair ----
  repairPlayerBuildings() {
    const player = this.getPlayerKingdom();
    if (!player || !player.alive) return { ok: false, restored: 0 };
    return this.repairKingdomBuildings(player);
  }

  repairKingdomBuildings(kingdom) {
    const damaged = this.buildings.filter(
      (b) => b.kingdomId === kingdom.id && b.hp > 0 && b.hp < b.maxHp
    );
    if (damaged.length === 0) return { ok: false, restored: 0, reason: 'Nenhuma estrutura danificada' };

    let missingTotal = 0;
    for (const b of damaged) missingTotal += b.maxHp - b.hp;
    const woodCost = Math.max(5, Math.ceil((missingTotal / 25) * 1));
    const stoneCost = Math.max(2, Math.ceil((missingTotal / 25) * 0.5));

    if (kingdom.resources.wood < woodCost || kingdom.resources.stone < stoneCost) {
      return { ok: false, restored: 0, reason: `Requer ${woodCost}🪵 e ${stoneCost}🪨` };
    }

    kingdom.resources.wood -= woodCost;
    kingdom.resources.stone -= stoneCost;
    for (const b of damaged) {
      b.hp = b.maxHp;
      this.spawnParticles(b.x, b.y, '#9ee6b2', 8, 50);
    }
    if (kingdom.isPlayer) {
      if (this.sound) this.sound.playBuild();
      this.pushChronicle(`Estruturas reparadas (+${Math.round(missingTotal)} vida).`, 'info');
    }
    return { ok: true, restored: Math.round(missingTotal), woodCost, stoneCost };
  }

  getKingdomSummary(kingdomId) {
    let pop = 0;
    let villagers = 0;
    let military = 0;
    let catapults = 0;
    let armyPower = 0;
    for (const u of this.units) {
      if (u.hp <= 0 || u.kingdomId !== kingdomId) continue;
      pop += 1;
      if (u.type === 'villager') villagers += 1;
      else {
        military += 1;
        if (u.type === 'catapult') catapults += 1;
        const def = UNITS[u.type];
        armyPower += def.hp * 0.45 + def.attack * 3.5;
      }
    }

    let popCap = 0;
    let houses = 0;
    let farms = 0;
    let lumbers = 0;
    let quarries = 0;
    let mines = 0;
    let barracks = 0;
    let towers = 0;
    let blacksmith = 0;
    let markets = 0;
    let buildingCount = 0;

    for (const b of this.buildings) {
      if (b.hp <= 0 || b.kingdomId !== kingdomId) continue;
      buildingCount += 1;
      const def = BUILDINGS[b.type];
      if (def.popCap) popCap += def.popCap;
      if (b.type === 'house') houses += 1;
      else if (b.type === 'farm') farms += 1;
      else if (b.type === 'lumber') lumbers += 1;
      else if (b.type === 'quarry') quarries += 1;
      else if (b.type === 'mine') mines += 1;
      else if (b.type === 'barracks') barracks += 1;
      else if (b.type === 'tower') towers += 1;
      else if (b.type === 'blacksmith') blacksmith += 1;
      else if (b.type === 'market') markets += 1;
    }

    const k = this.getKingdom(kingdomId);
    const totalUpgradeTier = k
      ? Object.values(k.upgrades).reduce((a, b) => a + b, 0)
      : 0;

    return {
      pop,
      popCap,
      villagers,
      military,
      catapults,
      armyPower,
      houses,
      farms,
      lumbers,
      quarries,
      mines,
      barracks,
      towers,
      blacksmith,
      markets,
      buildingCount,
      totalUpgradeTier,
    };
  }

  getArmyPower(kingdomId) {
    let power = 0;
    for (const u of this.units) {
      if (u.hp <= 0 || u.kingdomId !== kingdomId) continue;
      if (!UNITS[u.type].military) continue;
      const def = UNITS[u.type];
      power += def.hp * 0.45 + def.attack * 3.5;
    }
    return power;
  }

  canAdvanceAge(kingdom) {
    if (!kingdom || !kingdom.alive) return { ok: false, reason: 'Reino derrotado' };
    const nextAge = (kingdom.age || 1) + 1;
    const def = AGES[nextAge];
    if (!def) return { ok: false, reason: 'Era máxima atingida' };

    const sum = this.getKingdomSummary(kingdom.id);
    if (def.minBuildings && sum.buildingCount < def.minBuildings) {
      return { ok: false, reason: `Requer ${def.minBuildings} estruturas (${sum.buildingCount}/${def.minBuildings})` };
    }
    if (def.requires) {
      for (const req of def.requires) {
        const has = this.buildings.some((b) => b.kingdomId === kingdom.id && b.type === req && b.hp > 0);
        if (!has) return { ok: false, reason: `Requer ${BUILDINGS[req].name}` };
      }
    }
    if (!canAfford(kingdom.resources, def.cost)) {
      return { ok: false, reason: 'Recursos insuficientes' };
    }
    return { ok: true, nextAge, def };
  }

  advanceAge(kingdom) {
    const check = this.canAdvanceAge(kingdom);
    if (!check.ok) return false;

    const { nextAge, def } = check;
    spendResources(kingdom.resources, def.cost);
    kingdom.age = nextAge;
    kingdom.aiState.savingForAge = false;

    const keep = this.getKeep(kingdom.id);
    if (keep) {
      const wallMult = 1 + (kingdom.upgrades.muralhas || 0) * 0.25;
      const nextMax = Math.round((BUILDINGS.keep.hp + def.keepHpBonus) * wallMult);
      keep.hp += Math.max(0, nextMax - keep.maxHp);
      keep.maxHp = nextMax;
      this.spawnParticles(keep.x, keep.y, '#f2d06b', 18, 85);
      this.spawnFloatingText(keep.x, keep.y - 42, `Era ${def.roman}!`, '#f2d06b');
    }

    this.world.markTerritoryDirty();
    this.world.recomputeTerritory(this.kingdoms, this.buildings);

    const msg = `${kingdom.name} avançou para a Era ${def.roman} (${def.name})!`;
    this.pushChronicle(msg, kingdom.isPlayer ? 'info' : 'evolution');
    this.logger.recordEvent('age_up', msg, { kingdom: kingdom.name, age: nextAge, isPlayer: kingdom.isPlayer }, this.elapsedTime);
    if (kingdom.isPlayer && this.sound) this.sound.playHorn();
    return true;
  }

  estimateBuildingYield(type, x, y, kingdom = null) {
    const def = BUILDINGS[type];
    const season = this.getCurrentSeason();
    const ageBonus = kingdom && AGES[kingdom.age || 1] ? AGES[kingdom.age || 1].gatherBonus : 0;
    const toolsBonus = 1 + (kingdom ? (kingdom.upgrades.ferramentas || 0) * 0.25 : 0) + ageBonus;

    if (type === 'market') {
      const rSq = def.marketRadius * def.marketRadius;
      let neighbors = 0;
      for (const b of this.buildings) {
        if (b.hp <= 0 || (kingdom && b.kingdomId !== kingdom.id)) continue;
        if (Math.hypot(b.x - x, b.y - y) <= 4) continue;
        if (distSq(x, y, b.x, b.y) <= rSq) neighbors += 1;
      }
      neighbors = Math.min(def.maxNeighbors, neighbors);
      return {
        resource: 'gold',
        rate: (def.baseGoldRate + neighbors * def.perNeighborGold) * (1 + ageBonus) * season.goldMult,
        fertile: false,
        nodes: neighbors,
      };
    }

    if (type === 'farm') {
      const fertile = this.world.isFertile(x, y);
      const rate = def.baseRate * (fertile ? def.fertileMultiplier : 1) * toolsBonus * season.foodMult;
      return { resource: 'food', rate, fertile, nodes: 0 };
    }
    if (def.extractType && def.extractRadius) {
      const count = Math.min(
        def.maxNodeBonus || 5,
        this.world.countNodesNear(x, y, def.extractType, def.extractRadius)
      );
      const seasonMult = def.extractType === 'gold' ? season.goldMult : def.extractType === 'food' ? season.foodMult : 1;
      const rate = (def.baseRate + count * def.perNodeRate) * toolsBonus * seasonMult;
      return { resource: def.extractType, rate, fertile: false, nodes: count };
    }
    return null;
  }

  canPlaceBuilding(kingdom, type, x, y) {
    if (!kingdom || !kingdom.alive) return { ok: false, reason: 'Reino derrotado' };
    const def = BUILDINGS[type];
    if (!def || !def.buildable) return { ok: false, reason: 'Edifício inválido' };

    if (def.minAge && (kingdom.age || 1) < def.minAge) {
      return { ok: false, reason: `Requer Era ${AGES[def.minAge].roman}` };
    }

    if (!canAfford(kingdom.resources, def.cost)) {
      return { ok: false, reason: 'Recursos insuficientes' };
    }
    if (x < 60 || y < 60 || x > WORLD_SIZE - 60 || y > WORLD_SIZE - 60) {
      return { ok: false, reason: 'Fora do mapa' };
    }

    const margin = def.frontierMargin || 0;
    if (!this.world.isInsideTerritory(kingdom.id, x, y, margin)) {
      return {
        ok: false,
        reason: margin > 0
          ? 'Muito longe da fronteira (máx. 140px)'
          : 'Construa dentro do seu território',
      };
    }

    for (const b of this.buildings) {
      if (b.hp <= 0) continue;
      const minD = b.radius + def.radius + 10;
      if (distSq(x, y, b.x, b.y) < minD * minD) {
        return { ok: false, reason: 'Espaço ocupado por outra estrutura' };
      }
    }

    for (const n of this.world.nodes) {
      if (n.amount <= 0) continue;
      const minD = n.radius + def.radius + 2;
      if (distSq(x, y, n.x, n.y) < minD * minD) {
        return { ok: false, reason: 'Sobre depósito de recurso' };
      }
    }

    return { ok: true, reason: '' };
  }

  placeBuilding(kingdom, type, x, y) {
    const check = this.canPlaceBuilding(kingdom, type, x, y);
    if (!check.ok) return null;

    const def = BUILDINGS[type];
    spendResources(kingdom.resources, def.cost);

    const wallMult = 1 + (kingdom.upgrades.muralhas || 0) * 0.25;
    const maxHp = Math.round(def.hp * wallMult);
    const building = {
      id: this.nextEntityId++,
      kingdomId: kingdom.id,
      type,
      x,
      y,
      hp: maxHp,
      maxHp,
      radius: def.radius,
      attackCooldown: 0,
      builtAt: this.elapsedTime,
      lastDamagedAt: -999,
    };

    this.buildings.push(building);
    kingdom.stats.buildingsBuilt += 1;

    if (def.territoryRadius) {
      this.world.markTerritoryDirty();
      this.world.recomputeTerritory(this.kingdoms, this.buildings);
      if (kingdom.isPlayer && this.sound) this.sound.playHorn();
    } else if (kingdom.isPlayer && this.sound) {
      this.sound.playBuild();
    }

    this.spawnParticles(x, y, '#dfd0b0', 8, 55);
    return building;
  }

  spawnUnit(kingdom, type, x, y) {
    const def = UNITS[type];
    const armorMult = 1 + (kingdom.upgrades.armadura || 0) * 0.2;
    const maxHp = Math.round(def.hp * armorMult);
    const unit = {
      id: this.nextEntityId++,
      kingdomId: kingdom.id,
      type,
      x: Math.max(40, Math.min(WORLD_SIZE - 40, x)),
      y: Math.max(40, Math.min(WORLD_SIZE - 40, y)),
      hp: maxHp,
      maxHp,
      radius: def.radius,
      attackCooldown: 0,
      order: null,
      carryType: null,
      carryAmount: 0,
      gatherNodeId: null,
      selected: false,
      facing: 0,
    };
    this.units.push(unit);
    return unit;
  }

  trainUnit(kingdom, type) {
    if (!kingdom || !kingdom.alive) return null;
    const def = UNITS[type];
    if (!def) return null;
    if (def.minAge && (kingdom.age || 1) < def.minAge) return null;
    if (!canAfford(kingdom.resources, def.cost)) return null;

    const summary = this.getKingdomSummary(kingdom.id);
    if (summary.pop >= summary.popCap) return null;

    let spawner = null;
    if (def.requires === 'barracks') {
      spawner = this.buildings.find(
        (b) => b.kingdomId === kingdom.id && b.type === 'barracks' && b.hp > 0
      );
      if (!spawner) return null;
    } else {
      spawner = this.getKeep(kingdom.id);
      if (!spawner) return null;
    }

    spendResources(kingdom.resources, def.cost);
    const angle = Math.random() * Math.PI * 2;
    const dist = spawner.radius + 20;
    const unit = this.spawnUnit(
      kingdom,
      type,
      spawner.x + Math.cos(angle) * dist,
      spawner.y + Math.sin(angle) * dist
    );

    if (kingdom.isPlayer && this.sound) this.sound.playTrain();
    this.spawnFloatingText(unit.x, unit.y - 14, `+${def.name}`, kingdom.color.light);
    return unit;
  }

  buyUpgrade(kingdom, upgradeId) {
    if (!kingdom || !kingdom.alive) return false;
    const def = UPGRADES[upgradeId];
    if (!def) return false;
    const hasSmith = this.buildings.some(
      (b) => b.kingdomId === kingdom.id && b.type === 'blacksmith' && b.hp > 0
    );
    if (!hasSmith) return false;

    const current = kingdom.upgrades[upgradeId] || 0;
    if (current >= def.maxTier) return false;
    const cost = getUpgradeCost(upgradeId, current);
    if (!canAfford(kingdom.resources, cost)) return false;

    spendResources(kingdom.resources, cost);
    kingdom.upgrades[upgradeId] = current + 1;

    if (upgradeId === 'armadura') {
      for (const u of this.units) {
        if (u.kingdomId === kingdom.id && u.hp > 0) {
          const base = UNITS[u.type].hp;
          const nextMax = Math.round(base * (1 + kingdom.upgrades.armadura * 0.2));
          u.hp += nextMax - u.maxHp;
          u.maxHp = nextMax;
        }
      }
    } else if (upgradeId === 'muralhas') {
      const ageBonus = AGES[kingdom.age || 1]?.keepHpBonus || 0;
      for (const b of this.buildings) {
        if (b.kingdomId === kingdom.id && b.hp > 0) {
          const base = BUILDINGS[b.type].hp + (b.type === 'keep' ? ageBonus : 0);
          const nextMax = Math.round(base * (1 + kingdom.upgrades.muralhas * 0.25));
          b.hp += nextMax - b.maxHp;
          b.maxHp = nextMax;
        }
      }
    }

    if (kingdom.isPlayer) {
      if (this.sound) this.sound.playTrain();
      this.pushChronicle(`Aprimoramento concluído: ${def.name} (Nível ${current + 1})!`, 'info');
    }
    return true;
  }

  orderUnits(unitIds, order) {
    const idSet = new Set(unitIds);
    for (const u of this.units) {
      if (!idSet.has(u.id) || u.hp <= 0) continue;
      u.order = { ...order };
      if (order.type === 'gather') {
        u.gatherNodeId = order.nodeId;
      }
    }
  }

  addRallyMarker(x, y, kind = 'move') {
    this.rallyMarkers.push({ x, y, kind, life: 0.75, maxLife: 0.75 });
  }

  rallyKingdomArmy(kingdomId, x, y, mode = 'attackMove') {
    const ids = this.units
      .filter((u) => u.hp > 0 && u.kingdomId === kingdomId && UNITS[u.type].military)
      .map((u) => u.id);
    if (ids.length === 0) return;

    if (mode === 'guard' || mode === 'defend') {
      for (const id of ids) {
        const u = this.units.find((unit) => unit.id === id);
        if (!u) continue;
        if (mode === 'guard' && u.order) continue;
        const a = Math.random() * Math.PI * 2;
        u.order = { type: 'attackMove', x: x + Math.cos(a) * 95, y: y + Math.sin(a) * 95 };
      }
    } else {
      this.orderUnits(ids, { type: 'attackMove', x, y });
    }
  }

  commandPlayerAttackNearest() {
    const p = this.getPlayerKingdom();
    if (!p || !p.alive) return false;
    const keep = this.getKeep(p.id);
    if (!keep) return false;

    let nearest = null;
    let bestD = Infinity;
    for (const k of this.kingdoms) {
      if (!k.alive || k.id === p.id || this.areAllied(p.id, k.id)) continue;
      const ok = this.getKeep(k.id);
      if (!ok) continue;
      const d = Math.hypot(ok.x - keep.x, ok.y - keep.y);
      if (d < bestD) {
        bestD = d;
        nearest = { k, keep: ok };
      }
    }
    if (!nearest) return false;
    this.rallyKingdomArmy(p.id, nearest.keep.x, nearest.keep.y, 'attackMove');
    this.addRallyMarker(nearest.keep.x, nearest.keep.y, 'attack');
    this.pushChronicle(`Exército marchando contra ${nearest.k.name}!`, 'war');
    return true;
  }

  commandPlayerDefendKeep() {
    const p = this.getPlayerKingdom();
    if (!p || !p.alive) return false;
    const keep = this.getKeep(p.id);
    if (!keep) return false;
    this.rallyKingdomArmy(p.id, keep.x, keep.y, 'defend');
    this.addRallyMarker(keep.x, keep.y, 'defend');
    this.pushChronicle('Exército recuou para defender o Castelo.', 'info');
    return true;
  }

  forceRenewal() {
    const aiKingdoms = this.kingdoms.filter((k) => !k.isPlayer && k.alive);
    if (aiKingdoms.length === 0) return null;
    aiKingdoms.sort((a, b) => a.fitness - b.fitness);
    const weakest = aiKingdoms[0];
    this.eliminateKingdom(weakest, null, 'substituído por renovação evolutiva');
    const snapshot = this.evolution.recordGenerationSnapshot(this.kingdoms);
    const heir = this.spawnAIKingdom(false);
    return { removed: weakest, heir, snapshot };
  }

  pruneDeadKingdoms() {
    const dead = this.kingdoms.filter((k) => !k.alive);
    if (dead.length <= 20) return;
    const removeIds = new Set(dead.slice(0, dead.length - 20).map((k) => k.id));
    this.kingdoms = this.kingdoms.filter((k) => !removeIds.has(k.id));
    for (const id of removeIds) this.kingdomById.delete(id);
  }

  eliminateKingdom(victim, attacker = null, reason = 'conquistado') {
    if (!victim.alive) return;
    victim.alive = false;

    this.evolution.recordKingdomResult(victim);
    this.alliances = this.alliances.filter((a) => a.idA !== victim.id && a.idB !== victim.id);

    for (const b of this.buildings) {
      if (b.kingdomId === victim.id && b.hp > 0) {
        b.hp = 0;
        this.spawnParticles(b.x, b.y, '#c98842', 14, 90);
      }
    }
    for (const u of this.units) {
      if (u.kingdomId === victim.id) u.hp = 0;
    }

    this.world.markTerritoryDirty();
    this.world.recomputeTerritory(this.kingdoms, this.buildings);

    if (attacker) {
      const msg = `${attacker.name} conquistou o feudo de ${victim.name}!`;
      this.pushChronicle(msg, 'war');
      this.logger.recordEvent('conquest', msg, { attacker: attacker.name, victim: victim.name, victimGen: victim.generation }, this.elapsedTime);
    } else {
      const msg = `${victim.name} (Gen ${victim.generation}) foi ${reason}.`;
      this.pushChronicle(msg, 'evolution');
      this.logger.recordEvent('elimination', msg, { victim: victim.name, victimGen: victim.generation, fitness: victim.fitness }, this.elapsedTime);
    }

    this.pruneDeadKingdoms();

    if (victim.isPlayer) {
      this.gameOver = true;
      this.gameResult = 'defeat';
      this.logger.endedAt = new Date().toISOString();
      this.logger.saveToServer(this);
    } else if (reason === 'conquistado') {
      this.pendingRenewals.push(RENEWAL_DELAY);
    }
  }

  pushChronicle(text, kind = 'info') {
    this.chronicle.unshift({ text, kind, time: this.elapsedTime, id: this.nextEntityId++ });
    if (this.chronicle.length > 5) this.chronicle.pop();
  }

  spawnParticles(x, y, color, count = 6, speed = 50) {
    if (this.particles.length > 260) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        size: 2.2 + Math.random() * 3,
        color,
      });
    }
  }

  spawnFloatingText(x, y, text, color = '#ebe3d0') {
    if (this.floatingTexts.length > 60) return;
    this.floatingTexts.push({ x, y, text, color, life: 1.0, maxLife: 1.0 });
  }

  addResource(kingdom, type, amount) {
    if (amount <= 0) return;
    kingdom.resources[type] = (kingdom.resources[type] || 0) + amount;
    kingdom.rateAccum[type] = (kingdom.rateAccum[type] || 0) + amount;
    kingdom.stats.gathered += amount;
  }

  computeCombatDamage(attackerType, baseDamage, target, isBuilding = false) {
    let dmg = baseDamage;
    const multTable = COMBAT_MULTIPLIERS[attackerType];
    if (multTable) {
      const key = isBuilding ? 'building' : target.type;
      if (multTable[key]) dmg *= multTable[key];
    }

    // Home-territory defense morale bonus (+ seasonal winter bonus)
    const ownerAtTarget = this.world.getOwnerAt(target.x, target.y);
    if (ownerAtTarget === target.kingdomId) {
      const winterExtra = this.getCurrentSeason().homeDefenseBonus || 0;
      dmg *= Math.max(0.65, HOME_TERRITORY_DEFENSE_MULT - winterExtra);
    }
    return dmg;
  }

  step(rawDt) {
    if (this.paused) return;
    const clamped = Math.min(rawDt, 0.05);
    const totalDt = clamped * this.speedMultiplier;
    const subSteps = Math.max(1, Math.ceil(totalDt / 0.04));
    const dt = totalDt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      this.fixedUpdate(dt);
    }
  }

  fixedUpdate(dt) {
    this.elapsedTime += dt;
    this.world.update(dt);

    // Tick spawn shields
    for (const k of this.kingdoms) {
      if (k.alive && k.spawnShieldTimer > 0) {
        k.spawnShieldTimer = Math.max(0, k.spawnShieldTimer - dt);
      }
    }

    // Tick alliances & grant trade income
    for (const a of this.alliances) {
      a.remaining -= dt;
      if (a.remaining > 0) {
        const kA = this.getKingdom(a.idA);
        const kB = this.getKingdom(a.idB);
        if (kA && kA.alive) this.addResource(kA, 'gold', ALLIANCE_TRADE_GOLD_RATE * dt);
        if (kB && kB.alive) this.addResource(kB, 'gold', ALLIANCE_TRADE_GOLD_RATE * dt);
      }
    }
    const expired = this.alliances.filter((a) => a.remaining <= 0);
    if (expired.length > 0) {
      this.alliances = this.alliances.filter((a) => a.remaining > 0);
    }

    // Seasonal cycle
    this.seasonTimer += dt;
    if (this.seasonTimer >= SEASON_DURATION) {
      this.seasonTimer = 0;
      this.seasonIndex = (this.seasonIndex + 1) % SEASONS.length;
      const s = this.getCurrentSeason();
      const msg = `Estação mudou: ${s.icon} ${s.name} — ${s.desc}`;
      this.pushChronicle(msg, 'info');
      this.logger.recordEvent('season', msg, { season: s.id, name: s.name }, this.elapsedTime);
    }

    // Relic Shrine income & count
    for (const k of this.kingdoms) k.shrinesOwned = 0;
    for (const shrine of this.world.shrines) {
      if (shrine.ownerId) {
        const owner = this.getKingdom(shrine.ownerId);
        if (owner && owner.alive) {
          owner.shrinesOwned += 1;
          this.addResource(owner, 'gold', SHRINE_GOLD_RATE * dt);
        }
      }
    }

    // Anti-snowball AI diplomacy every 25s
    this.diplomacyTimer += dt;
    if (this.diplomacyTimer >= 25) {
      this.diplomacyTimer = 0;
      this.tryAIDiplomacy();
    }

    this.updateBuildings(dt);
    this.updateUnits(dt);
    this.updateProjectiles(dt);
    this.updateKingdomRatesAndFitness(dt);

    this.aiController.update(this, dt);

    this.units = this.units.filter((u) => u.hp > 0);
    this.buildings = this.buildings.filter((b) => b.hp > 0);

    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const f of this.floatingTexts) {
      f.y -= 24 * dt;
      f.life -= dt;
    }
    this.floatingTexts = this.floatingTexts.filter((f) => f.life > 0);

    for (const m of this.rallyMarkers) {
      m.life -= dt;
    }
    this.rallyMarkers = this.rallyMarkers.filter((m) => m.life > 0);

    for (const s of this.slashArcs) {
      s.life -= dt;
    }
    this.slashArcs = this.slashArcs.filter((s) => s.life > 0);

    if (this.world.territoryDirty) {
      this.world.recomputeTerritory(this.kingdoms, this.buildings);
    }

    if (this.pendingRenewals.length > 0) {
      for (let i = this.pendingRenewals.length - 1; i >= 0; i--) {
        this.pendingRenewals[i] -= dt;
        if (this.pendingRenewals[i] <= 0) {
          this.pendingRenewals.splice(i, 1);
          const livingCount = this.kingdoms.filter((k) => k.alive).length;
          if (livingCount < TARGET_KINGDOMS) {
            this.spawnAIKingdom(false);
          }
        }
      }
    }

    this.generationTimer += dt;
    if (this.generationTimer >= GENERATION_INTERVAL) {
      this.generationTimer = 0;
      const snap = this.evolution.recordGenerationSnapshot(this.kingdoms);
      if (snap) {
        const msg = `Geração ${snap.gen} registrada — Melhor Aptidão: ${snap.bestFitness} (${snap.dominantArchetype}).`;
        this.pushChronicle(msg, 'evolution');
        this.logger.recordEvent('generation', msg, snap, this.elapsedTime);
      }
    }

    this.logger.sample(this, dt);

    if (this.playerKingdomId && !this.gameOver) {
      const player = this.getPlayerKingdom();
      const totalCells = this.world.gridSize * this.world.gridSize;
      const livingEnemies = this.kingdoms.filter((k) => k.alive && !k.isPlayer).length;
      if (player && player.alive && (player.territoryCells >= totalCells * VICTORY_TERRITORY_RATIO || livingEnemies === 0)) {
        this.gameOver = true;
        this.gameResult = 'victory';
        this.logger.endedAt = new Date().toISOString();
        this.pushChronicle(`${player.name} dominou o vale e foi coroado Imperador!`, 'info');
        this.logger.saveToServer(this);
      }
    }
  }

  tryAIDiplomacy() {
    const livingAI = this.kingdoms.filter((k) => !k.isPlayer && k.alive);
    if (livingAI.length < 3) return;
    livingAI.sort((a, b) => b.fitness - a.fitness);
    const leader = livingAI[0];
    const weaker = livingAI.slice(1).filter((k) => k.fitness * 2.0 < leader.fitness);
    if (weaker.length >= 2) {
      const a = weaker[Math.floor(Math.random() * weaker.length)];
      const b = weaker.find((k) => k.id !== a.id && !this.areAllied(a.id, k.id));
      if (b && this.getAllies(a.id).length < 1 && this.getAllies(b.id).length < 1) {
        this.proposeAlliance(a.id, b.id, { free: true, duration: 75 });
      }
    }
  }

  updateBuildings(dt) {
    const goldMult = this.getCurrentSeason().goldMult;
    for (const b of this.buildings) {
      if (b.hp <= 0) continue;
      const kingdom = this.getKingdom(b.kingdomId);
      if (!kingdom || !kingdom.alive) continue;

      // Gentle auto-repair out of combat (after 8s without damage)
      if (b.hp < b.maxHp && this.elapsedTime - (b.lastDamagedAt ?? -999) > 8) {
        b.hp = Math.min(b.maxHp, b.hp + 6 * dt);
      }

      const def = BUILDINGS[b.type];

      if (def.passiveGold) {
        this.addResource(kingdom, 'gold', def.passiveGold * goldMult * dt);
      }

      if (def.extractType || b.type === 'market') {
        const yld = this.estimateBuildingYield(b.type, b.x, b.y, kingdom);
        if (yld && yld.rate > 0) {
          this.addResource(kingdom, yld.resource, yld.rate * dt);
        }
      }

      if (def.attack && def.range) {
        b.attackCooldown -= dt;
        if (b.attackCooldown <= 0) {
          const wallBonus = 1 + (kingdom.upgrades.muralhas || 0) * 0.15;
          const range = def.range * wallBonus;
          const target = this.findNearestEnemyUnit(b.x, b.y, kingdom.id, range);
          if (target) {
            b.attackCooldown = def.attackCooldown;
            this.fireProjectile(kingdom.id, b.x, b.y - 12, target, def.attack, 'arrow', b.type, false);
          }
        }
      }
    }
  }

  updateUnits(dt) {
    for (const u of this.units) {
      if (u.hp <= 0) continue;
      const kingdom = this.getKingdom(u.kingdomId);
      if (!kingdom || !kingdom.alive) {
        u.hp = 0;
        continue;
      }

      const def = UNITS[u.type];
      u.attackCooldown -= dt;

      if (def.upkeep > 0) {
        const consumed = def.upkeep * dt;
        kingdom.resources.food = Math.max(0, kingdom.resources.food - consumed);
        kingdom.rateAccum.food -= consumed;
      }

      if (u.type === 'villager') {
        this.updateVillager(u, kingdom, def, dt);
      } else {
        this.updateMilitaryUnit(u, kingdom, def, dt);
      }

      u.x = Math.max(24, Math.min(WORLD_SIZE - 24, u.x));
      u.y = Math.max(24, Math.min(WORLD_SIZE - 24, u.y));
    }

    // Spatial hash grid separation (O(U) instead of O(U²))
    const cell = 120;
    const grid = new Map();
    for (const u of this.units) {
      if (u.hp <= 0) continue;
      const cx = Math.floor(u.x / cell);
      const cy = Math.floor(u.y / cell);
      const key = `${cx},${cy}`;
      let list = grid.get(key);
      if (!list) {
        list = [];
        grid.set(key, list);
      }
      list.push(u);
    }

    for (const a of this.units) {
      if (a.hp <= 0) continue;
      const cx = Math.floor(a.x / cell);
      const cy = Math.floor(a.y / cell);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const list = grid.get(`${cx + dx},${cy + dy}`);
          if (!list) continue;
          for (const b of list) {
            if (b.id <= a.id || b.hp <= 0) continue;
            const ddx = b.x - a.x;
            const ddy = b.y - a.y;
            const minD = a.radius + b.radius + 1;
            const dSq = ddx * ddx + ddy * ddy;
            if (dSq > 0.001 && dSq < minD * minD) {
              const d = Math.sqrt(dSq);
              // Gentle push so gathering villagers don't bump each other off resources
              const pushFactor = a.type === 'villager' && b.type === 'villager' ? 0.14 : 0.28;
              const push = (minD - d) * pushFactor;
              const nx = ddx / d;
              const ny = ddy / d;
              a.x -= nx * push;
              a.y -= ny * push;
              b.x += nx * push;
              b.y += ny * push;
            }
          }
        }
      }
    }
  }

  updateVillager(u, kingdom, def, dt) {
    if (u.order && u.order.type === 'move') {
      const arrived = this.moveToward(u, u.order.x, u.order.y, def.speed, dt);
      if (arrived) u.order = null;
      return;
    }

    const season = this.getCurrentSeason();
    const ageBonus = AGES[kingdom.age || 1]?.gatherBonus || 0;
    const toolsMult = 1 + (kingdom.upgrades.ferramentas || 0) * 0.25 + ageBonus;

    let node = null;
    if (u.gatherNodeId) {
      node = this.world.nodes.find((n) => n.id === u.gatherNodeId && n.amount > 0) || null;
    }

    const mustReturn =
      u.carryAmount >= def.carryCap ||
      (u.carryAmount > 0.5 && u.carryType && !node);

    if (mustReturn) {
      const depot = this.findNearestDropOff(u.x, u.y, kingdom.id, u.carryType);
      if (!depot) return;
      const arrived = this.moveToward(u, depot.x, depot.y, def.speed, dt, depot.radius + u.radius + 8);
      if (arrived) {
        this.addResource(kingdom, u.carryType, u.carryAmount);
        if (kingdom.isPlayer) {
          const icons = { wood: '🪵', stone: '🪨', food: '🌾', gold: '🪙' };
          this.spawnFloatingText(
            depot.x,
            depot.y - 24,
            `+${Math.round(u.carryAmount)} ${icons[u.carryType] || ''}`,
            '#ebe3d0'
          );
        }
        u.carryAmount = 0;
        u.carryType = null;
      }
      return;
    }

    if (!node) {
      const r = kingdom.resources;
      let neededType = null;
      if (r.food < 70) neededType = 'food';
      else if (r.wood < 90) neededType = 'wood';
      else if (r.stone < 60) neededType = 'stone';
      else if (r.gold < 60) neededType = 'gold';
      node =
        this.world.findNearestNode(u.x, u.y, neededType, kingdom.id) ||
        this.world.findNearestNode(u.x, u.y, null, kingdom.id);
      if (node) u.gatherNodeId = node.id;
    }

    if (!node) return;

    const arrived = this.moveToward(u, node.x, node.y, def.speed, dt, node.radius + u.radius + 8);
    if (arrived) {
      if (u.carryAmount > 0.5 && u.carryType && u.carryType !== node.type) {
        u.gatherNodeId = null;
        return;
      }
      const seasonMult = node.type === 'food' ? season.foodMult : node.type === 'gold' ? season.goldMult : 1;
      const amt = Math.min(def.gatherRate * toolsMult * seasonMult * dt, node.amount, def.carryCap - u.carryAmount);
      node.amount -= amt;
      u.carryType = node.type;
      u.carryAmount += amt;
    }
  }

  updateMilitaryUnit(u, kingdom, def, dt) {
    const hungry = kingdom.resources.food <= 0;
    const moveSpeed = def.speed * (hungry ? 0.78 : 1);
    const forgeMult = 1 + (kingdom.upgrades.forja || 0) * 0.2;
    const shrineMult = 1 + (kingdom.shrinesOwned || 0) * SHRINE_ATTACK_BONUS;
    const attackDmg = def.attack * forgeMult * shrineMult * (hungry ? 0.85 : 1);

    if (u.order && u.order.type === 'move') {
      const arrived = this.moveToward(u, u.order.x, u.order.y, moveSpeed, dt);
      if (arrived) u.order = null;
      return;
    }

    let target = null;
    let targetIsBuilding = false;
    if (u.order && u.order.type === 'attackTarget') {
      if (u.order.isBuilding) {
        target = this.buildings.find((b) => b.id === u.order.targetId && b.hp > 0);
        targetIsBuilding = true;
      } else {
        target = this.units.find((t) => t.id === u.order.targetId && t.hp > 0);
      }
      if (!target || this.areAllied(kingdom.id, target.kingdomId)) {
        target = null;
        u.order = null;
      }
    }

    if (!target) {
      const aggroRange = u.order && u.order.type === 'attackMove' ? 245 : 215;
      if (def.siege) {
        target = this.findNearestEnemyBuilding(u.x, u.y, kingdom.id, aggroRange + 40);
        targetIsBuilding = Boolean(target);
        if (!target) {
          target = this.findNearestEnemyUnit(u.x, u.y, kingdom.id, aggroRange);
        }
      } else {
        target = this.findNearestEnemyUnit(u.x, u.y, kingdom.id, aggroRange);
        if (!target) {
          target = this.findNearestEnemyBuilding(u.x, u.y, kingdom.id, aggroRange + 40);
          targetIsBuilding = Boolean(target);
        }
      }
    }

    if (target) {
      const extraRadius = target.radius;
      const d = Math.hypot(target.x - u.x, target.y - u.y);
      u.facing = Math.atan2(target.y - u.y, target.x - u.x);

      if (d <= def.range + extraRadius) {
        if (u.attackCooldown <= 0) {
          u.attackCooldown = def.attackCooldown;
          if (def.ranged) {
            this.fireProjectile(
              kingdom.id,
              u.x,
              u.y,
              target,
              attackDmg,
              def.siege ? 'boulder' : 'arrow',
              u.type,
              targetIsBuilding,
              def.splashRadius || 0,
              def.splashRatio || 0
            );
          } else {
            const finalDmg = this.computeCombatDamage(u.type, attackDmg, target, targetIsBuilding);
            this.applyDamage(kingdom, target, finalDmg, targetIsBuilding);
            if (this.slashArcs.length < 40) {
              this.slashArcs.push({
                x: (u.x + target.x) * 0.5,
                y: (u.y + target.y) * 0.5,
                angle: u.facing,
                life: 0.22,
                maxLife: 0.22,
                radius: u.type === 'knight' ? 16 : 12,
              });
            }
          }
        }
        return;
      }

      this.moveToward(u, target.x, target.y, moveSpeed, dt, def.range * 0.8 + extraRadius);
      return;
    }

    if (u.order && u.order.type === 'attackMove') {
      const arrived = this.moveToward(u, u.order.x, u.order.y, moveSpeed, dt, 28);
      if (arrived) u.order = null;
    }
  }

  moveToward(unit, tx, ty, speed, dt, stopDist = 6) {
    const dx = tx - unit.x;
    const dy = ty - unit.y;
    const d = Math.hypot(dx, dy);
    if (d <= stopDist) return true;
    unit.facing = Math.atan2(dy, dx);
    const step = Math.min(d, speed * dt);
    unit.x += (dx / d) * step;
    unit.y += (dy / d) * step;
    return d - step <= stopDist;
  }

  fireProjectile(
    kingdomId,
    sx,
    sy,
    target,
    damage,
    kind = 'arrow',
    attackerType = 'archer',
    targetIsBuilding = false,
    splashRadius = 0,
    splashRatio = 0
  ) {
    this.projectiles.push({
      id: this.nextEntityId++,
      kingdomId,
      attackerType,
      x: sx,
      y: sy,
      targetId: target.id,
      targetIsBuilding,
      tx: target.x,
      ty: target.y,
      damage,
      speed: kind === 'boulder' ? 235 : 370,
      kind,
      splashRadius,
      splashRatio,
      life: 2.2,
    });
  }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      p.life -= dt;
      let target = null;
      if (p.targetIsBuilding) {
        target = this.buildings.find((b) => b.id === p.targetId && b.hp > 0);
      } else {
        target = this.units.find((u) => u.id === p.targetId && u.hp > 0);
      }
      if (target) {
        p.tx = target.x;
        p.ty = target.y;
      }

      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const d = Math.hypot(dx, dy);
      const step = p.speed * dt;

      if (d <= step + 8) {
        const attacker = this.getKingdom(p.kingdomId);
        if (attacker) {
          if (target) {
            const finalDmg = this.computeCombatDamage(p.attackerType, p.damage, target, p.targetIsBuilding);
            this.applyDamage(attacker, target, finalDmg, p.targetIsBuilding);
          }
          if (p.splashRadius > 0) {
            this.spawnParticles(p.tx, p.ty, '#e89038', 14, 90);
            const sSq = p.splashRadius * p.splashRadius;
            for (const u of this.units) {
              if (u.hp <= 0 || u.kingdomId === attacker.id || this.areAllied(attacker.id, u.kingdomId)) continue;
              if (!p.targetIsBuilding && target && u.id === target.id) continue;
              if (distSq(u.x, u.y, p.tx, p.ty) <= sSq) {
                const splashDmg = this.computeCombatDamage(p.attackerType, p.damage * p.splashRatio, u, false);
                this.applyDamage(attacker, u, splashDmg, false);
              }
            }
            for (const b of this.buildings) {
              if (b.hp <= 0 || b.kingdomId === attacker.id || this.areAllied(attacker.id, b.kingdomId)) continue;
              if (p.targetIsBuilding && target && b.id === target.id) continue;
              if (distSq(b.x, b.y, p.tx, p.ty) <= (p.splashRadius + b.radius) ** 2) {
                const splashDmg = this.computeCombatDamage(p.attackerType, p.damage * p.splashRatio, b, true);
                this.applyDamage(attacker, b, splashDmg, true);
              }
            }
          }
        }
        p.life = 0;
      } else {
        p.x += (dx / d) * step;
        p.y += (dy / d) * step;
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0);
  }

  applyDamage(attackerKingdom, target, amount, isBuilding = false) {
    if (!target || target.hp <= 0 || !attackerKingdom) return;
    if (this.areAllied(attackerKingdom.id, target.kingdomId)) return;

    const victimKingdom = this.getKingdom(target.kingdomId);
    // Spawn protection shield blocks damage inside/near the victim's own territory
    if (victimKingdom && victimKingdom.spawnShieldTimer > 0) {
      const ownerAtTarget = this.world.getOwnerAt(target.x, target.y);
      if (isBuilding || ownerAtTarget === victimKingdom.id) {
        return;
      }
    }

    // Shield breaks early if a shielded kingdom aggressively attacks outside its own territory
    if (attackerKingdom.spawnShieldTimer > 0 && victimKingdom) {
      const ownerAtTarget = this.world.getOwnerAt(target.x, target.y);
      if (ownerAtTarget !== attackerKingdom.id) {
        attackerKingdom.spawnShieldTimer = 0;
        if (attackerKingdom.isPlayer) {
          this.pushChronicle('Escudo de Fundação quebrado ao atacar fora do território!', 'war');
        }
      }
    }

    target.hp -= amount;
    if (isBuilding) target.lastDamagedAt = this.elapsedTime;
    this.spawnParticles(target.x, target.y, isBuilding ? '#d8b589' : '#d9534f', 3, 40);

    if (target.hp <= 0) {
      if (isBuilding) {
        attackerKingdom.stats.razed += 1;
        this.spawnParticles(target.x, target.y, '#7a6352', 14, 75);
        const def = BUILDINGS[target.type];
        if (def.territoryRadius) {
          this.world.markTerritoryDirty();
        }
        if (target.type === 'keep' && victimKingdom) {
          this.eliminateKingdom(victimKingdom, attackerKingdom, 'conquistado');
        }
      } else {
        attackerKingdom.stats.kills += 1;
        if (victimKingdom) victimKingdom.stats.losses += 1;
        this.spawnParticles(target.x, target.y, victimKingdom ? victimKingdom.color.primary : '#b93c34', 7, 55);
      }
      if (attackerKingdom.isPlayer && this.sound) this.sound.playHit();
    }
  }

  findNearestDropOff(x, y, kingdomId, resourceType) {
    let best = null;
    let bestD = Infinity;
    for (const b of this.buildings) {
      if (b.hp <= 0 || b.kingdomId !== kingdomId) continue;
      const def = BUILDINGS[b.type];
      if (!def.dropOff) continue;
      if (resourceType && !def.dropOff.includes(resourceType)) continue;
      const d = distSq(x, y, b.x, b.y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  findNearestEnemyUnit(x, y, myKingdomId, range) {
    let best = null;
    let bestD = range * range;
    for (const u of this.units) {
      if (u.hp <= 0 || u.kingdomId === myKingdomId) continue;
      if (this.areAllied(myKingdomId, u.kingdomId)) continue;
      const uk = this.getKingdom(u.kingdomId);
      if (uk && uk.spawnShieldTimer > 0 && this.world.getOwnerAt(u.x, u.y) === uk.id) continue;
      const d = distSq(x, y, u.x, u.y);
      if (d < bestD) {
        bestD = d;
        best = u;
      }
    }
    return best;
  }

  findNearestEnemyBuilding(x, y, myKingdomId, range) {
    let best = null;
    let bestD = range * range;
    for (const b of this.buildings) {
      if (b.hp <= 0 || b.kingdomId === myKingdomId) continue;
      if (this.areAllied(myKingdomId, b.kingdomId)) continue;
      const bk = this.getKingdom(b.kingdomId);
      if (bk && bk.spawnShieldTimer > 0) continue;
      const d = distSq(x, y, b.x, b.y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    return best;
  }

  updateKingdomRatesAndFitness(dt) {
    for (const k of this.kingdoms) {
      if (!k.alive) continue;
      k.stats.survivalTime += dt;

      k.rateTimer += dt;
      if (k.rateTimer >= 1.0) {
        const inv = 1 / k.rateTimer;
        k.rates.wood = k.rateAccum.wood * inv;
        k.rates.stone = k.rateAccum.stone * inv;
        k.rates.food = k.rateAccum.food * inv;
        k.rates.gold = k.rateAccum.gold * inv;
        k.rateAccum = { wood: 0, stone: 0, food: 0, gold: 0 };
        k.rateTimer = 0;
      }

      if (k.autoVillagers) {
        k.autoVillagerTimer += dt;
        if (k.autoVillagerTimer >= 13) {
          k.autoVillagerTimer = 0;
          const sum = this.getKingdomSummary(k.id);
          if (
            sum.pop < sum.popCap &&
            sum.villagers < Math.max(5, Math.floor(sum.popCap * 0.45)) &&
            k.resources.food >= 60
          ) {
            this.trainUnit(k, 'villager');
          }
        }
      }

      const upgradeSum = Object.values(k.upgrades).reduce((a, b) => a + b, 0);
      k.fitness = Math.round(
        k.territoryCells * 2.2 +
        k.stats.gathered * 0.14 +
        k.stats.buildingsBuilt * 24 +
        k.stats.kills * 38 +
        k.stats.razed * 90 +
        upgradeSum * 75 +
        ((k.age || 1) - 1) * 140 +
        (k.shrinesOwned || 0) * 450 +
        k.stats.survivalTime * 0.8
      );
    }
  }

  getLeaderboard() {
    const totalCells = this.world.gridSize * this.world.gridSize;
    return this.kingdoms
      .filter((k) => k.alive)
      .map((k) => ({
        kingdom: k,
        score: k.fitness,
        territoryPct: ((k.territoryCells / totalCells) * 100).toFixed(1),
        archetype: k.brain ? k.brain.classifyArchetype() : { name: 'Jogador', icon: '👑', color: k.color.primary },
      }))
      .sort((a, b) => b.score - a.score);
  }
}

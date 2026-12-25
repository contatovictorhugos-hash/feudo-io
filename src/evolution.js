import { NeuralNetwork, ARCHETYPE_LIST } from './nn.js';

const STORAGE_KEY = 'feudo_io_evolution_v2';
const MAX_HALL_OF_FAME = 18;
const MAX_HISTORY = 60;
const MAX_PER_ARCHETYPE_IN_POOL = 3;

function hasStorage() {
  return typeof localStorage !== 'undefined' && localStorage !== null;
}

export class EvolutionManager {
  constructor() {
    this.generation = 1;
    this.totalRenewals = 0;
    this.mutationRate = 0.16;
    this.onlineLearning = true;
    this.hallOfFame = [];
    this.history = [];
    this.archetypeCursor = 0;

    this.load();
  }

  load() {
    if (!hasStorage()) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (typeof data.generation === 'number' && data.generation >= 1) {
        this.generation = data.generation;
      }
      if (typeof data.totalRenewals === 'number' && data.totalRenewals >= 0) {
        this.totalRenewals = data.totalRenewals;
      }
      if (typeof data.mutationRate === 'number') {
        this.mutationRate = Math.max(0.02, Math.min(0.6, data.mutationRate));
      }
      if (typeof data.onlineLearning === 'boolean') {
        this.onlineLearning = data.onlineLearning;
      }
      if (Array.isArray(data.hallOfFame)) {
        this.hallOfFame = data.hallOfFame
          .filter((e) => e && e.genome && e.genome.inputSize === 14 && typeof e.fitness === 'number')
          .slice(0, MAX_HALL_OF_FAME);
      }
      if (Array.isArray(data.history)) {
        this.history = data.history.slice(-MAX_HISTORY);
      }
    } catch {
      // Ignore corrupt localStorage entries
    }
  }

  save() {
    if (!hasStorage()) return;
    try {
      const payload = {
        generation: this.generation,
        totalRenewals: this.totalRenewals,
        mutationRate: this.mutationRate,
        onlineLearning: this.onlineLearning,
        hallOfFame: this.hallOfFame.slice(0, MAX_HALL_OF_FAME),
        history: this.history.slice(-MAX_HISTORY),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }

  createSeedBrain() {
    const archetype = ARCHETYPE_LIST[this.archetypeCursor % ARCHETYPE_LIST.length];
    this.archetypeCursor += 1;
    const brain = new NeuralNetwork(archetype.id);
    brain.mutate(0.18, 0.25);
    return {
      brain,
      generation: 1,
      lineage: 'Semente Primordial',
      parentNames: [],
      origin: 'seed',
    };
  }

  recordKingdomResult(kingdom) {
    if (!kingdom || kingdom.isPlayer || !kingdom.brain) return;
    const fitness = Math.round(kingdom.fitness || 0);
    const archetype = kingdom.brain.classifyArchetype();
    const entry = {
      id: `${kingdom.name}-${kingdom.generation}-${Date.now()}`,
      name: kingdom.name,
      realmName: kingdom.realmName,
      generation: kingdom.generation,
      age: kingdom.age || 1,
      fitness,
      kills: kingdom.stats.kills || 0,
      razed: kingdom.stats.razed || 0,
      maxTerritory: kingdom.stats.maxTerritory || kingdom.territoryCells || 0,
      archetypeName: archetype.name,
      archetypeIcon: archetype.icon,
      archetypeColor: archetype.color,
      genome: kingdom.brain.toJSON(),
      timestamp: Date.now(),
    };

    this.hallOfFame.push(entry);
    this.hallOfFame.sort((a, b) => b.fitness - a.fitness);
    if (this.hallOfFame.length > MAX_HALL_OF_FAME) {
      this.hallOfFame = this.hallOfFame.slice(0, MAX_HALL_OF_FAME);
    }
    this.save();
  }

  getCandidatePool(livingKingdoms = []) {
    const rawPool = [];
    for (const k of livingKingdoms) {
      if (!k.isPlayer && k.alive && k.brain) {
        rawPool.push({
          name: k.name,
          fitness: Math.max(1, k.fitness || 0),
          generation: k.generation || 1,
          archetypeName: k.brain.classifyArchetype().name,
          brain: k.brain,
        });
      }
    }
    for (const entry of this.hallOfFame.slice(0, 12)) {
      rawPool.push({
        name: entry.name,
        fitness: Math.max(1, entry.fitness || 0),
        generation: entry.generation || 1,
        archetypeName: entry.archetypeName || 'Estrategista',
        brain: NeuralNetwork.fromJSON(entry.genome),
      });
    }
    rawPool.sort((a, b) => b.fitness - a.fitness);

    // Archetype diversity protection: soft-cap duplicate archetypes in top selection pool
    const pool = [];
    const counts = new Map();
    for (const cand of rawPool) {
      const c = counts.get(cand.archetypeName) || 0;
      if (c >= MAX_PER_ARCHETYPE_IN_POOL && rawPool.length > 6) continue;
      counts.set(cand.archetypeName, c + 1);
      pool.push(cand);
    }
    return pool.length >= 2 ? pool : rawPool;
  }

  tournamentSelect(pool) {
    if (pool.length === 0) return null;
    if (pool.length === 1) return pool[0];
    const k = Math.min(3, pool.length);
    let best = null;
    for (let i = 0; i < k; i++) {
      const candidate = pool[Math.floor(Math.random() * pool.length)];
      if (!best || candidate.fitness > best.fitness) {
        best = candidate;
      }
    }
    return best;
  }

  spawnNextGenome(livingKingdoms = [], options = {}) {
    const countRenewal = options.countRenewal !== false;
    const pool = this.getCandidatePool(livingKingdoms);
    if (pool.length < 2) {
      const seed = this.createSeedBrain();
      if (countRenewal) this.totalRenewals += 1;
      return seed;
    }

    if (countRenewal) this.totalRenewals += 1;
    const roll = Math.random();
    const rate = this.mutationRate;

    // 5% fresh explorer genome to prevent premature convergence
    if (roll < 0.05) {
      const archetype = ARCHETYPE_LIST[Math.floor(Math.random() * ARCHETYPE_LIST.length)];
      const brain = new NeuralNetwork(archetype.id).mutate(0.25, 0.38);
      const gen = this.generation;
      this.save();
      return {
        brain,
        generation: gen,
        lineage: 'Explorador Aleatório',
        parentNames: [],
        origin: 'explorer',
      };
    }

    // 15% elite clone + fine-tuning mutation
    if (roll < 0.2) {
      const elite = pool[0];
      const brain = elite.brain.clone().mutate(rate * 0.65, 0.22);
      const gen = Math.max(this.generation, elite.generation + 1);
      if (countRenewal) this.generation = Math.max(this.generation, gen);
      this.save();
      return {
        brain,
        generation: gen,
        lineage: `Elite de ${elite.name}`,
        parentNames: [elite.name],
        origin: 'elite',
      };
    }

    // 80% crossover of two tournament-selected elites + mutation
    const parentA = this.tournamentSelect(pool);
    let parentB = this.tournamentSelect(pool);
    if (pool.length > 1 && parentB === parentA) {
      parentB = pool.find((p) => p !== parentA) || parentA;
    }

    const brain = NeuralNetwork.crossover(parentA.brain, parentB.brain);
    brain.mutate(rate, 0.42);
    const gen = Math.max(parentA.generation, parentB.generation) + 1;
    if (countRenewal) this.generation = Math.max(this.generation, gen);
    this.save();

    return {
      brain,
      generation: gen,
      lineage: `${parentA.name} × ${parentB.name}`,
      parentNames: [parentA.name, parentB.name],
      origin: 'crossover',
    };
  }

  getArchetypeStats(livingKingdoms = []) {
    const map = new Map();
    const record = (name, icon, color, fitness, kills = 0, alive = false) => {
      if (!map.has(name)) {
        map.set(name, { name, icon, color, count: 0, aliveCount: 0, totalFitness: 0, totalKills: 0, bestFitness: 0 });
      }
      const stat = map.get(name);
      stat.count += 1;
      if (alive) stat.aliveCount += 1;
      stat.totalFitness += fitness;
      stat.totalKills += kills;
      if (fitness > stat.bestFitness) stat.bestFitness = fitness;
    };

    for (const k of livingKingdoms) {
      if (k.isPlayer || !k.alive || !k.brain) continue;
      const arch = k.brain.classifyArchetype();
      record(arch.name, arch.icon, arch.color, Math.round(k.fitness || 0), k.stats.kills || 0, true);
    }

    for (const e of this.hallOfFame) {
      record(e.archetypeName, e.archetypeIcon || '♟️', e.archetypeColor || '#a9a18e', e.fitness || 0, e.kills || 0, false);
    }

    return Array.from(map.values())
      .map((s) => ({
        ...s,
        avgFitness: s.count > 0 ? Math.round(s.totalFitness / s.count) : 0,
      }))
      .sort((a, b) => b.avgFitness - a.avgFitness);
  }

  recordGenerationSnapshot(livingKingdoms = []) {
    const aiKingdoms = livingKingdoms.filter((k) => !k.isPlayer && k.alive && k.brain);
    if (aiKingdoms.length === 0) return null;

    let sum = 0;
    let best = 0;
    const archetypeCounts = {};

    for (const k of aiKingdoms) {
      const f = k.fitness || 0;
      sum += f;
      if (f > best) best = f;
      const arch = k.brain.classifyArchetype().name;
      archetypeCounts[arch] = (archetypeCounts[arch] || 0) + 1;
    }

    const hofBest = this.hallOfFame.length > 0 ? this.hallOfFame[0].fitness : 0;
    let dominantArchetype = 'Estrategista';
    let maxCount = 0;
    for (const [name, count] of Object.entries(archetypeCounts)) {
      if (count > maxCount) {
        maxCount = count;
        dominantArchetype = name;
      }
    }

    this.generation += 1;
    const snapshot = {
      gen: this.generation,
      bestFitness: Math.round(Math.max(best, hofBest)),
      currentBest: Math.round(best),
      avgFitness: Math.round(sum / aiKingdoms.length),
      dominantArchetype,
      timestamp: Date.now(),
    };
    this.history.push(snapshot);
    if (this.history.length > MAX_HISTORY) {
      this.history = this.history.slice(-MAX_HISTORY);
    }
    this.save();
    return snapshot;
  }

  resetLineage() {
    this.generation = 1;
    this.totalRenewals = 0;
    this.hallOfFame = [];
    this.history = [];
    this.archetypeCursor = 0;
    if (hasStorage()) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore
      }
    }
  }
}

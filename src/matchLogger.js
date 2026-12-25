import { WORLD_SIZE, TARGET_KINGDOMS, GENERATION_INTERVAL } from './config.js';
import { INPUT_SIZE, HIDDEN_SIZE, OUTPUT_SIZE } from './nn.js';

function createMatchId() {
  const iso = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const rand = Math.random().toString(36).slice(2, 6);
  return `match-${iso}-${rand}`;
}

export class MatchLogger {
  constructor() {
    this.reset('lobby');
  }

  reset(mode = 'player') {
    this.matchId = createMatchId();
    this.startedAt = new Date().toISOString();
    this.endedAt = null;
    this.mode = mode;
    this.events = [];
    this.timeline = [];
    this.sampleTimer = 0;
    this.autoSaveTimer = 0;
    this.savedOnce = false;
  }

  recordEvent(type, message, data = {}, simTime = 0) {
    this.events.push({
      t: Number(simTime.toFixed(1)),
      type,
      message,
      ...data,
    });
    if (this.events.length > 220) {
      this.events = this.events.slice(-220);
    }
  }

  sample(sim, dt) {
    this.sampleTimer += dt;
    this.autoSaveTimer += dt;

    if (this.sampleTimer >= 15) {
      this.sampleTimer = 0;
      const aiLiving = sim.kingdoms.filter((k) => !k.isPlayer && k.alive);
      const totalCells = sim.world.gridSize * sim.world.gridSize;
      const avgFitness = aiLiving.length > 0
        ? Math.round(aiLiving.reduce((s, k) => s + k.fitness, 0) / aiLiving.length)
        : 0;
      const bestFitness = aiLiving.length > 0
        ? Math.max(...aiLiving.map((k) => k.fitness))
        : 0;

      this.timeline.push({
        t: Math.round(sim.elapsedTime),
        generation: sim.evolution.generation,
        totalRenewals: sim.evolution.totalRenewals,
        livingCount: sim.kingdoms.filter((k) => k.alive).length,
        avgAiFitness: avgFitness,
        bestAiFitness: bestFitness,
        avgAiAge: aiLiving.length > 0
          ? Number((aiLiving.reduce((s, k) => s + (k.age || 1), 0) / aiLiving.length).toFixed(2))
          : 1,
        playerTerritoryPct: (() => {
          const p = sim.getPlayerKingdom();
          return p && p.alive ? Number(((p.territoryCells / totalCells) * 100).toFixed(1)) : null;
        })(),
        unitCount: sim.units.length,
        buildingCount: sim.buildings.length,
      });
      if (this.timeline.length > 160) {
        this.timeline = this.timeline.slice(-160);
      }
    }

    if (this.autoSaveTimer >= 60) {
      this.autoSaveTimer = 0;
      this.saveToServer(sim);
    }
  }

  computeDiagnostics(sim) {
    const aiKingdoms = sim.kingdoms.filter((k) => !k.isPlayer);
    const stalledAIs = [];
    const balanceWarnings = [];

    for (const k of aiKingdoms) {
      if (k.alive && k.stats.survivalTime > 50 && k.stats.buildingsBuilt <= 2) {
        stalledAIs.push({
          name: k.name,
          generation: k.generation,
          survivalTime: Math.round(k.stats.survivalTime),
          buildingsBuilt: k.stats.buildingsBuilt,
          resources: { ...k.resources },
        });
      }
      if (k.alive && k.resources.food <= 0 && sim.getKingdomSummary(k.id).military >= 3) {
        balanceWarnings.push(`${k.name} está sem comida mantendo ${sim.getKingdomSummary(k.id).military} tropas.`);
      }
    }

    const avgSurvival = aiKingdoms.length > 0
      ? Number((aiKingdoms.reduce((s, k) => s + k.stats.survivalTime, 0) / aiKingdoms.length).toFixed(1))
      : 0;

    const archetypeStats = sim.evolution.getArchetypeStats(sim.kingdoms);
    if (archetypeStats.length >= 2) {
      const top = archetypeStats[0];
      const bot = archetypeStats[archetypeStats.length - 1];
      if (bot.avgFitness > 0 && top.avgFitness / bot.avgFitness >= 2.2) {
        balanceWarnings.push(
          `Desequilíbrio entre arquétipos: ${top.name} (${top.avgFitness}) está ${(top.avgFitness / bot.avgFitness).toFixed(1)}× acima de ${bot.name} (${bot.avgFitness}).`
        );
      }
    }

    if (stalledAIs.length > 0) {
      balanceWarnings.push(`${stalledAIs.length} IA(s) construíram ≤2 edifícios após 50s.`);
    }

    return {
      stalledAIs,
      averageAiSurvivalSeconds: avgSurvival,
      totalRenewalsGlobal: sim.evolution.totalRenewals,
      activeAlliances: sim.alliances ? sim.alliances.length : 0,
      currentSeason: sim.getCurrentSeason ? sim.getCurrentSeason().name : 'Primavera',
      balanceWarnings,
      bestGenomeSummary: sim.evolution.hallOfFame[0]
        ? {
            name: sim.evolution.hallOfFame[0].name,
            archetype: sim.evolution.hallOfFame[0].archetypeName,
            generation: sim.evolution.hallOfFame[0].generation,
            fitness: sim.evolution.hallOfFame[0].fitness,
          }
        : null,
    };
  }

  buildPayload(sim) {
    const totalCells = sim.world.gridSize * sim.world.gridSize;
    return {
      schemaVersion: '1.0.0',
      matchId: this.matchId,
      startedAt: this.startedAt,
      endedAt: this.endedAt || new Date().toISOString(),
      mode: sim.spectatorMode ? 'spectator' : 'player',
      result: sim.gameResult || 'in_progress',
      durationSeconds: Number(sim.elapsedTime.toFixed(1)),
      config: {
        worldSize: WORLD_SIZE,
        targetKingdoms: TARGET_KINGDOMS,
        generationInterval: GENERATION_INTERVAL,
        nnArchitecture: `${INPUT_SIZE}-${HIDDEN_SIZE}-${OUTPUT_SIZE}`,
        mutationRate: sim.evolution.mutationRate,
        onlineLearning: sim.evolution.onlineLearning,
      },
      season: sim.getCurrentSeason ? sim.getCurrentSeason().name : 'Primavera',
      alliancesCount: sim.alliances ? sim.alliances.length : 0,
      kingdoms: sim.kingdoms.map((k) => ({
        id: k.id,
        name: k.name,
        realmName: k.realmName,
        isPlayer: k.isPlayer,
        alive: k.alive,
        generation: k.generation,
        age: k.age || 1,
        lineage: k.lineage,
        archetype: k.brain ? k.brain.classifyArchetype().name : 'Jogador',
        tendencies: k.brain ? k.brain.computeTendencies() : null,
        fitness: k.fitness,
        territoryPct: Number(((k.territoryCells / totalCells) * 100).toFixed(2)),
        upgrades: { ...k.upgrades },
        resources: {
          wood: Math.round(k.resources.wood),
          stone: Math.round(k.resources.stone),
          food: Math.round(k.resources.food),
          gold: Math.round(k.resources.gold),
        },
        stats: {
          gathered: Math.round(k.stats.gathered),
          kills: k.stats.kills,
          losses: k.stats.losses,
          razed: k.stats.razed,
          buildingsBuilt: k.stats.buildingsBuilt,
          maxTerritoryPct: Number(((k.stats.maxTerritory / totalCells) * 100).toFixed(2)),
          survivalTime: Math.round(k.stats.survivalTime),
        },
        aiActionCounts: k.aiState ? { ...k.aiState.actionCounts } : null,
      })),
      archetypePerformance: sim.evolution.getArchetypeStats(sim.kingdoms),
      evolutionHistory: sim.evolution.history.slice(-30),
      timeline: this.timeline,
      events: this.events,
      diagnostics: this.computeDiagnostics(sim),
    };
  }

  async saveToServer(sim, { useBeacon = false } = {}) {
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
    if (!window.location || !window.location.origin.startsWith('http')) return null;

    const payload = this.buildPayload(sim);
    const json = JSON.stringify(payload);

    if (useBeacon && typeof navigator !== 'undefined' && navigator.sendBeacon) {
      try {
        const blob = new Blob([json], { type: 'application/json' });
        navigator.sendBeacon('/api/match-logs', blob);
        this.savedOnce = true;
        return { ok: true, file: `logs/${this.matchId}.json` };
      } catch {
        // Fallback to fetch below
      }
    }

    try {
      const res = await fetch('/api/match-logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: json,
      });
      if (!res.ok) return null;
      const data = await res.json();
      this.savedOnce = true;
      return data;
    } catch {
      return null;
    }
  }

  downloadJSON(sim) {
    if (typeof document === 'undefined') return null;
    const payload = this.buildPayload(sim);
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${this.matchId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return payload;
  }
}

import {
  AGES,
  BUILDINGS,
  UNITS,
  UPGRADE_ORDER,
  WORLD_SIZE,
  canAfford,
  getUpgradeCost,
} from './config.js';

const ACTION_BADGES = [
  '🌾 Economia',
  '🏰 Expandir',
  '🏠 Habitação',
  '⚔️ Quartel',
  '🛡️ Recrutar',
  '🔥 Atacar',
  '🏰 Defender',
  '🔨 Aprimorar',
  '👑 Era / Cerco',
];

export class AIController {
  constructor() {
    this.decisionInterval = 0.65;
    this.reinforceInterval = 10.0;
  }

  update(sim, dt) {
    for (const kingdom of sim.kingdoms) {
      if (!kingdom.alive || kingdom.isPlayer || !kingdom.brain) continue;

      kingdom.aiState.timer += dt;
      kingdom.aiState.reinforceTimer += dt;

      if (kingdom.aiState.timer >= this.decisionInterval) {
        kingdom.aiState.timer -= this.decisionInterval;
        this.stepKingdom(sim, kingdom);
      }

      if (sim.evolution.onlineLearning && kingdom.aiState.reinforceTimer >= this.reinforceInterval) {
        kingdom.aiState.reinforceTimer = 0;
        this.applyOnlineFeedback(kingdom);
      }
    }
  }

  applyOnlineFeedback(kingdom) {
    const prev = kingdom.aiState.lastFitnessSnapshot || 0;
    const curr = kingdom.fitness || 0;
    const delta = curr - prev;
    kingdom.aiState.lastFitnessSnapshot = curr;

    if (Math.abs(delta) < 1) return;
    const reward = Math.max(-1, Math.min(1, delta / 120));
    const lastOut = kingdom.brain.lastOutputs;
    const deltas = lastOut.map((o) => (o - 0.5) * reward);
    kingdom.brain.reinforce(deltas, 0.035);
  }

  buildInputs(sim, kingdom) {
    const keep = sim.getKeep(kingdom.id);
    if (!keep) return new Array(14).fill(0);

    const kStats = sim.getKingdomSummary(kingdom.id);
    const totalCells = sim.world.gridSize * sim.world.gridSize;
    const threatRadius = 560;
    let nearbyEnemyPower = 0;
    let nearestEnemyKeep = null;
    let nearestDist = Infinity;
    let nearestEnemyStrength = 0;
    let nearestEnemyFortification = 0;

    for (const other of sim.kingdoms) {
      if (!other.alive || other.id === kingdom.id) continue;
      const otherKeep = sim.getKeep(other.id);
      if (!otherKeep) continue;
      const d = Math.hypot(otherKeep.x - keep.x, otherKeep.y - keep.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearestEnemyKeep = otherKeep;
        const otherSum = sim.getKingdomSummary(other.id);
        nearestEnemyStrength = otherSum.armyPower;
        nearestEnemyFortification = Math.min(
          1,
          (otherSum.towers * 0.25 + (other.upgrades.muralhas || 0) * 0.18 + (other.age >= 2 ? 0.15 : 0))
        );
      }
    }

    for (const u of sim.units) {
      if (u.hp <= 0 || u.kingdomId === kingdom.id) continue;
      const d = Math.hypot(u.x - keep.x, u.y - keep.y);
      if (d < threatRadius) {
        nearbyEnemyPower += UNITS[u.type].military ? 1.2 : 0.3;
      }
    }

    const r = kingdom.resources;
    const cap = Math.max(1, kStats.popCap);
    const popRatio = Math.min(1, kStats.pop / cap);
    const armyPower = Math.min(1, kStats.armyPower / 460);
    const threat = Math.min(1, nearbyEnemyPower / 10);
    const distNorm = Math.min(1, nearestDist / (WORLD_SIZE * 0.85));
    const territoryNorm = Math.min(1, kingdom.territoryCells / (totalCells * 0.28));
    const keepHpNorm = Math.max(0, Math.min(1, keep.hp / keep.maxHp));
    const enemyStrengthNorm = Math.min(1, nearestEnemyStrength / 460);
    const progressNorm = Math.min(1, (kStats.buildingCount / 14 + kStats.totalUpgradeTier / 8) * 0.5);
    const ageNorm = Math.min(1, (kingdom.age || 1) / 3);

    kingdom.aiState.nearestEnemyKingdomId = nearestEnemyKeep ? nearestEnemyKeep.kingdomId : null;
    kingdom.aiState.threatLevel = threat;
    kingdom.aiState.enemyFortification = nearestEnemyFortification;

    return [
      Math.min(1, r.wood / 420),
      Math.min(1, r.stone / 320),
      Math.min(1, r.food / 420),
      Math.min(1, r.gold / 320),
      popRatio,
      armyPower,
      threat,
      distNorm,
      territoryNorm,
      keepHpNorm,
      enemyStrengthNorm,
      progressNorm,
      ageNorm,
      nearestEnemyFortification,
    ];
  }

  logDecision(kingdom, text) {
    const log = kingdom.aiState.decisionLog;
    if (log.length > 0 && log[0].text === text) {
      log[0].count += 1;
      return;
    }
    log.unshift({ text, time: Math.floor(kingdom.stats.survivalTime), count: 1 });
    if (log.length > 6) log.pop();
  }

  stepKingdom(sim, kingdom) {
    const keep = sim.getKeep(kingdom.id);
    if (!keep) return;

    const inputs = this.buildInputs(sim, kingdom);
    const outputs = kingdom.brain.forward(inputs);
    const kStats = sim.getKingdomSummary(kingdom.id);

    let topIdx = 0;
    let topVal = -1;
    for (let i = 0; i < outputs.length; i++) {
      if (outputs[i] > topVal) {
        topVal = outputs[i];
        topIdx = i;
      }
    }
    kingdom.aiState.topActionIndex = topIdx;
    kingdom.aiState.topAction = ACTION_BADGES[topIdx];
    const counts = kingdom.aiState.actionCounts;
    const actionKey = ACTION_BADGES[topIdx].replace(/^[^\s]+\s/, '');
    counts[actionKey] = (counts[actionKey] || 0) + 1;

    const ranked = outputs
      .map((val, idx) => ({ idx, val }))
      .sort((a, b) => b.val - a.val);

    let builtThisTick = false;

    // Basic villager floor so no AI permanently stalls early
    if (kStats.villagers < 3 && kStats.pop < kStats.popCap && canAfford(kingdom.resources, UNITS.villager.cost)) {
      sim.trainUnit(kingdom, 'villager');
    }

    // Gentle farm floor if food drops critically low with an active army
    if (!builtThisTick && kingdom.resources.food < 25 && kStats.farms < 4 && canAfford(kingdom.resources, BUILDINGS.farm.cost)) {
      const spot = this.findBuildSpotNear(sim, kingdom, keep, 'farm', 70, 240);
      if (spot && sim.placeBuilding(kingdom, 'farm', spot.x, spot.y)) {
        builtThisTick = true;
        this.logDecision(kingdom, 'Construiu Fazenda emergencial');
      }
    }

    // 1. Prioritize Age Advancement so AIs stop stagnating in Era I!
    const nextAge = (kingdom.age || 1) + 1;
    const nextAgeDef = AGES[nextAge];
    kingdom.aiState.savingForAge = false;
    if (nextAgeDef && outputs[8] > 0.35) {
      if (sim.canAdvanceAge(kingdom).ok) {
        if (sim.advanceAge(kingdom)) {
          builtThisTick = true;
          this.logDecision(kingdom, `Avançou para a Era ${nextAgeDef.roman}!`);
        }
      } else if (outputs[8] > 0.56) {
        // Reserve resources for next Age when structural requirements are satisfied
        const hasMinB = !nextAgeDef.minBuildings || kStats.buildingCount >= nextAgeDef.minBuildings;
        const hasReqs = !nextAgeDef.requires || nextAgeDef.requires.every(
          (req) => sim.buildings.some((b) => b.kingdomId === kingdom.id && b.type === req && b.hp > 0)
        );
        if (hasMinB && hasReqs) {
          kingdom.aiState.savingForAge = true;
        }
      }
    }

    for (const item of ranked) {
      const { idx, val } = item;
      if (val < 0.27) continue;
      if (kingdom.aiState.savingForAge && idx !== 4 && idx !== 6 && idx !== 8) continue;

      if (idx === 0 && !builtThisTick) {
        const ok = this.tryEconomyBuild(sim, kingdom, keep, kStats);
        if (ok) {
          builtThisTick = true;
          this.logDecision(kingdom, `Construiu estrutura econômica (${ok})`);
        } else if (kStats.villagers < Math.min(12, Math.floor(kStats.popCap * 0.52))) {
          sim.trainUnit(kingdom, 'villager');
        }
      } else if (idx === 1 && !builtThisTick) {
        if (kStats.towers < 6 && canAfford(kingdom.resources, BUILDINGS.tower.cost)) {
          const spot = this.findTowerSpot(sim, kingdom, keep);
          if (spot && sim.placeBuilding(kingdom, 'tower', spot.x, spot.y)) {
            builtThisTick = true;
            this.logDecision(kingdom, 'Expandiu fronteira com Torre de Vigia');
          }
        }
      } else if (idx === 2 && !builtThisTick) {
        if (kStats.pop >= kStats.popCap - 3 && kStats.houses < 10 && canAfford(kingdom.resources, BUILDINGS.house.cost)) {
          const spot = this.findBuildSpotNear(sim, kingdom, keep, 'house', 70, 210);
          if (spot && sim.placeBuilding(kingdom, 'house', spot.x, spot.y)) {
            builtThisTick = true;
            this.logDecision(kingdom, 'Ergueu nova Casa');
          }
        }
      } else if (idx === 3 && !builtThisTick) {
        if (kStats.barracks < 2 && canAfford(kingdom.resources, BUILDINGS.barracks.cost)) {
          const spot = this.findBuildSpotNear(sim, kingdom, keep, 'barracks', 90, 230);
          if (spot && sim.placeBuilding(kingdom, 'barracks', spot.x, spot.y)) {
            builtThisTick = true;
            this.logDecision(kingdom, 'Construiu Quartel militar');
          }
        }
      } else if (idx === 4) {
        if (kStats.barracks > 0 && kStats.pop < kStats.popCap) {
          const unitType = this.pickCounterUnit(sim, kingdom, kStats);
          if (unitType && sim.trainUnit(kingdom, unitType)) {
            this.logDecision(kingdom, `Treinou ${UNITS[unitType].name} (contra-tática)`);
          }
        } else if (kStats.barracks === 0 && !builtThisTick && canAfford(kingdom.resources, BUILDINGS.barracks.cost)) {
          const spot = this.findBuildSpotNear(sim, kingdom, keep, 'barracks', 90, 220);
          if (spot && sim.placeBuilding(kingdom, 'barracks', spot.x, spot.y)) {
            builtThisTick = true;
            this.logDecision(kingdom, 'Erguendo Quartel para formar exército');
          }
        }
      } else if (idx === 7 && !builtThisTick) {
        if (kStats.blacksmith === 0) {
          if (canAfford(kingdom.resources, BUILDINGS.blacksmith.cost)) {
            const spot = this.findBuildSpotNear(sim, kingdom, keep, 'blacksmith', 85, 220);
            if (spot && sim.placeBuilding(kingdom, 'blacksmith', spot.x, spot.y)) {
              builtThisTick = true;
              this.logDecision(kingdom, 'Construiu Ferreiro real');
            }
          }
        } else {
          for (const upId of UPGRADE_ORDER) {
            const tier = kingdom.upgrades[upId] || 0;
            if (tier >= 3) continue;
            const cost = getUpgradeCost(upId, tier);
            if (canAfford(kingdom.resources, cost)) {
              if (sim.buyUpgrade(kingdom, upId)) {
                this.logDecision(kingdom, `Aprimorou ${upId} (Nív. ${tier + 1})`);
                break;
              }
            }
          }
        }
      } else if (idx === 8 && !builtThisTick) {
        // Feature 3: Age progression, Market, and Siege Catapults
        const nextAge = (kingdom.age || 1) + 1;
        if (AGES[nextAge] && sim.canAdvanceAge(kingdom).ok) {
          if (sim.advanceAge(kingdom)) {
            builtThisTick = true;
            this.logDecision(kingdom, `Avançou para a Era ${AGES[nextAge].roman}!`);
          }
        } else if ((kingdom.age || 1) >= 2 && kStats.markets < 2 && canAfford(kingdom.resources, BUILDINGS.market.cost)) {
          const spot = this.findBuildSpotNear(sim, kingdom, keep, 'market', 80, 210);
          if (spot && sim.placeBuilding(kingdom, 'market', spot.x, spot.y)) {
            builtThisTick = true;
            this.logDecision(kingdom, 'Erguendo Mercado real');
          }
        } else if ((kingdom.age || 1) >= 3 && kStats.barracks > 0 && kStats.pop < kStats.popCap && kStats.catapults < 2 && canAfford(kingdom.resources, UNITS.catapult.cost)) {
          if (sim.trainUnit(kingdom, 'catapult')) {
            this.logDecision(kingdom, 'Construiu Catapulta de cerco!');
          }
        }
      }
    }

    if (!builtThisTick && kStats.pop >= kStats.popCap - 1 && kStats.houses < 10 && canAfford(kingdom.resources, BUILDINGS.house.cost)) {
      const spot = this.findBuildSpotNear(sim, kingdom, keep, 'house', 65, 220);
      if (spot && sim.placeBuilding(kingdom, 'house', spot.x, spot.y)) {
        this.logDecision(kingdom, 'Ampliou moradias');
      }
    }

    // Military decision without jitter/constant re-ordering
    const attackScore = outputs[5];
    const defendScore = outputs[6];
    const military = sim.units.filter(
      (u) => u.hp > 0 && u.kingdomId === kingdom.id && UNITS[u.type].military
    );

    if (kingdom.aiState.threatLevel > 0.22 || (defendScore > attackScore && kingdom.aiState.threatLevel > 0.08)) {
      kingdom.aiState.targetKingdomId = null;
      kingdom.aiState.intentLabel = 'Defendendo Castelo';
      sim.rallyKingdomArmy(kingdom.id, keep.x, keep.y, 'defend');
    } else if (kingdom.spawnShieldTimer <= 0 && attackScore > defendScore && attackScore > 0.42 && military.length >= 5) {
      // Non-suicidal attack gating (fixes Warlords throwing 3 swordsmen at castles)
      const target = this.pickAttackTarget(sim, kingdom, keep);
      if (target) {
        const targetChanged = kingdom.aiState.targetKingdomId !== target.kingdomId;
        const hasIdle = military.some((u) => !u.order);
        kingdom.aiState.targetKingdomId = target.kingdomId;
        kingdom.aiState.intentLabel = `Atacando ${target.kingdomName}`;
        if (targetChanged || hasIdle) {
          const ids = targetChanged
            ? military.map((u) => u.id)
            : military.filter((u) => !u.order).map((u) => u.id);
          sim.orderUnits(ids, { type: 'attackMove', x: target.x, y: target.y });
          if (targetChanged) {
            this.logDecision(kingdom, `Marcha de ataque contra ${target.kingdomName}`);
          }
        }
      } else {
        kingdom.aiState.targetKingdomId = null;
        kingdom.aiState.intentLabel = 'Reagrupando Tropas';
      }
    } else {
      // Retreat badly depleted raiding parties back home
      if (kingdom.aiState.targetKingdomId && military.length <= 2) {
        kingdom.aiState.targetKingdomId = null;
        sim.rallyKingdomArmy(kingdom.id, keep.x, keep.y, 'defend');
        this.logDecision(kingdom, 'Recuou tropas remanescentes');
      }
      kingdom.aiState.targetKingdomId = null;
      kingdom.aiState.intentLabel = ACTION_BADGES[topIdx];
      const strayIdle = military.filter(
        (u) => !u.order && Math.hypot(u.x - keep.x, u.y - keep.y) > 165
      );
      if (strayIdle.length > 0) {
        for (const u of strayIdle) {
          const a = Math.random() * Math.PI * 2;
          u.order = { type: 'attackMove', x: keep.x + Math.cos(a) * 105, y: keep.y + Math.sin(a) * 105 };
        }
      }
    }
  }

  pickCounterUnit(sim, kingdom, kStats) {
    const r = kingdom.resources;
    const rivalId = kingdom.aiState.nearestEnemyKingdomId;

    // Scout nearest rival's army composition to counter-draft
    const rivalCounts = { swordsman: 0, archer: 0, knight: 0, catapult: 0 };
    if (rivalId) {
      for (const u of sim.units) {
        if (u.hp > 0 && u.kingdomId === rivalId && rivalCounts[u.type] !== undefined) {
          rivalCounts[u.type] += 1;
        }
      }
    }

    // Build siege if Era III and rival is fortified
    if (
      (kingdom.age || 1) >= 3 &&
      kStats.catapults < 2 &&
      (kingdom.aiState.enemyFortification || 0) >= 0.25 &&
      canAfford(r, UNITS.catapult.cost)
    ) {
      return 'catapult';
    }

    // Counter matrix: Knights vs Archers/Catapults, Swordsmen vs Knights, Archers vs Swordsmen
    if (rivalCounts.archer + rivalCounts.catapult >= 2 && canAfford(r, UNITS.knight.cost)) {
      return 'knight';
    }
    if (rivalCounts.knight >= 2 && canAfford(r, UNITS.swordsman.cost)) {
      return 'swordsman';
    }
    if (rivalCounts.swordsman >= 3 && canAfford(r, UNITS.archer.cost)) {
      return 'archer';
    }

    const candidates = [];
    if (canAfford(r, UNITS.knight.cost) && kStats.military >= 2) candidates.push('knight');
    if (canAfford(r, UNITS.archer.cost)) candidates.push('archer');
    if (canAfford(r, UNITS.swordsman.cost)) candidates.push('swordsman');
    if (candidates.length === 0) return null;

    if (candidates.includes('knight') && kingdom.brain.lastOutputs[5] > 0.55 && Math.random() < 0.5) {
      return 'knight';
    }
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  tryEconomyBuild(sim, kingdom, keep, kStats) {
    const r = kingdom.resources;
    const options = [];
    if (kStats.farms < 3) options.push({ type: 'farm', weight: (3 - kStats.farms) + (r.food < 100 ? 1.5 : 0) });
    if (kStats.lumbers < 3) options.push({ type: 'lumber', weight: (3 - kStats.lumbers) + (r.wood < 100 ? 1.4 : 0) });
    if (kStats.quarries < 2) options.push({ type: 'quarry', weight: (2 - kStats.quarries) + (r.stone < 80 ? 1.3 : 0) });
    if (kStats.mines < 2) options.push({ type: 'mine', weight: (2 - kStats.mines) + (r.gold < 80 ? 1.4 : 0) });
    if ((kingdom.age || 1) >= 2 && kStats.markets < 1) options.push({ type: 'market', weight: 2.2 });

    options.sort((a, b) => b.weight - a.weight);

    for (const opt of options) {
      if (!canAfford(r, BUILDINGS[opt.type].cost)) continue;
      let spot = null;
      if (opt.type === 'lumber') spot = this.findSpotNearResource(sim, kingdom, keep, 'wood', 'lumber');
      else if (opt.type === 'quarry') spot = this.findSpotNearResource(sim, kingdom, keep, 'stone', 'quarry');
      else if (opt.type === 'mine') spot = this.findSpotNearResource(sim, kingdom, keep, 'gold', 'mine');
      else spot = this.findBuildSpotNear(sim, kingdom, keep, opt.type, 70, 240);

      if (spot && sim.placeBuilding(kingdom, opt.type, spot.x, spot.y)) {
        return BUILDINGS[opt.type].shortName;
      }
    }
    return null;
  }

  findSpotNearResource(sim, kingdom, keep, resourceType, buildingType) {
    const node = sim.world.findNearestNode(keep.x, keep.y, resourceType, kingdom.id);
    if (node && sim.world.isInsideTerritory(kingdom.id, node.x, node.y, 40)) {
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.3;
        const dist = 42 + Math.random() * 48;
        const x = node.x + Math.cos(angle) * dist;
        const y = node.y + Math.sin(angle) * dist;
        if (sim.canPlaceBuilding(kingdom, buildingType, x, y).ok) {
          return { x, y };
        }
      }
    }
    return this.findBuildSpotNear(sim, kingdom, keep, buildingType, 75, 250);
  }

  findBuildSpotNear(sim, kingdom, keep, buildingType, minDist, maxDist) {
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = minDist + Math.random() * (maxDist - minDist);
      const x = keep.x + Math.cos(angle) * dist;
      const y = keep.y + Math.sin(angle) * dist;
      if (sim.canPlaceBuilding(kingdom, buildingType, x, y).ok) {
        return { x, y };
      }
    }
    return null;
  }

  findTowerSpot(sim, kingdom, keep) {
    const centerX = WORLD_SIZE * 0.5;
    const centerY = WORLD_SIZE * 0.5;
    const dirAngle = Math.atan2(centerY - keep.y, centerX - keep.x);

    for (let i = 0; i < 26; i++) {
      const spread = (Math.random() - 0.5) * (i < 12 ? 1.4 : Math.PI * 2);
      const angle = dirAngle + spread;
      const dist = 250 + Math.random() * 230;
      const x = keep.x + Math.cos(angle) * dist;
      const y = keep.y + Math.sin(angle) * dist;
      if (!sim.world.isInsideTerritory(kingdom.id, x, y, 130)) continue;
      if (sim.world.getOwnerAt(x, y) === kingdom.id) continue;
      if (sim.canPlaceBuilding(kingdom, 'tower', x, y).ok) {
        return { x, y };
      }
    }
    return this.findBuildSpotNear(sim, kingdom, keep, 'tower', 180, 340);
  }

  pickAttackTarget(sim, kingdom, keep) {
    const myPower = sim.getArmyPower(kingdom.id);
    let best = null;
    let bestScore = -Infinity;

    for (const other of sim.kingdoms) {
      if (!other.alive || other.id === kingdom.id) continue;
      if (sim.areAllied(kingdom.id, other.id)) continue;
      if (other.spawnShieldTimer > 0) continue; // Respect spawn protection shields!

      const otherKeep = sim.getKeep(other.id);
      if (!otherKeep) continue;
      const d = Math.hypot(otherKeep.x - keep.x, otherKeep.y - keep.y);
      const otherSum = sim.getKingdomSummary(other.id);
      const effectiveDefense = otherSum.armyPower + otherSum.towers * 75 + 90;

      // Require realistic force ratio before committing to a siege
      if (myPower < effectiveDefense * 0.72) continue;

      const score = (myPower - effectiveDefense * 0.65) * 1.4 - d * 0.08;
      if (score > bestScore) {
        bestScore = score;
        best = {
          kingdomId: other.id,
          kingdomName: other.name,
          x: otherKeep.x,
          y: otherKeep.y,
        };
      }
    }
    return best;
  }
}

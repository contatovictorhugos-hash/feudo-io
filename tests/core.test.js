import test from 'node:test';
import assert from 'node:assert/strict';

import { NeuralNetwork, INPUT_SIZE, HIDDEN_SIZE, OUTPUT_SIZE } from '../src/nn.js';
import { EvolutionManager } from '../src/evolution.js';
import { World } from '../src/world.js';
import { Simulation } from '../src/simulation.js';
import { BUILDINGS, UNITS, HOME_TERRITORY_DEFENSE_MULT } from '../src/config.js';

test('NeuralNetwork (14->12->9) forward pass returns expected shape and [0,1] bounds', () => {
  assert.equal(INPUT_SIZE, 14);
  assert.equal(HIDDEN_SIZE, 12);
  assert.equal(OUTPUT_SIZE, 9);

  const nn = new NeuralNetwork('warlord');
  const inputs = Array.from({ length: INPUT_SIZE }, (_, i) => (i % 2 === 0 ? 0.8 : 0.2));
  const out = nn.forward(inputs);

  assert.equal(out.length, OUTPUT_SIZE);
  assert.equal(nn.lastHidden.length, HIDDEN_SIZE);
  for (const v of out) {
    assert.ok(v >= 0 && v <= 1, `output ${v} out of bounds`);
  }
});

test('NeuralNetwork crossover, mutation, and immutable JSON round-trip', () => {
  const a = new NeuralNetwork('warlord');
  const b = new NeuralNetwork('merchant');
  const child = NeuralNetwork.crossover(a, b);
  const before = child.toJSON();

  child.mutate(1.0, 0.5);
  const after = child.toJSON();

  assert.notDeepEqual(before.wHO, after.wHO);

  const restored = NeuralNetwork.fromJSON(after);
  const testIn = new Array(INPUT_SIZE).fill(0.5);
  assert.deepEqual(restored.forward(testIn), child.forward(testIn));

  const tendencies = restored.computeTendencies();
  for (const k of ['militarismo', 'economia', 'expansao', 'defesa', 'tecnologia']) {
    assert.ok(tendencies[k] >= 5 && tendencies[k] <= 100);
  }
  const arch = restored.classifyArchetype();
  assert.ok(typeof arch.name === 'string' && arch.name.length > 0);
});

test('EvolutionManager tracks Hall of Fame, diversity pool, archetype meta, and renewal counts', () => {
  const evo = new EvolutionManager();
  evo.resetLineage();

  const k1 = {
    isPlayer: false,
    alive: true,
    name: 'Aldric',
    realmName: 'Valência',
    generation: 1,
    age: 2,
    fitness: 420,
    territoryCells: 55,
    brain: new NeuralNetwork('warlord'),
    stats: { kills: 5, razed: 1, maxTerritory: 60 },
  };
  const k2 = {
    isPlayer: false,
    alive: true,
    name: 'Elenora',
    realmName: 'Pinhal',
    generation: 1,
    age: 1,
    fitness: 680,
    territoryCells: 72,
    brain: new NeuralNetwork('colonizer'),
    stats: { kills: 3, razed: 0, maxTerritory: 80 },
  };

  evo.recordKingdomResult(k1);
  evo.recordKingdomResult(k2);
  assert.equal(evo.hallOfFame.length, 2);
  assert.equal(evo.hallOfFame[0].name, 'Elenora');

  // Initial setup spawning with countRenewal: false should NOT increment totalRenewals
  evo.spawnNextGenome([k1, k2], { countRenewal: false });
  assert.equal(evo.totalRenewals, 0);

  const offspring = evo.spawnNextGenome([k1, k2]);
  assert.ok(offspring.brain instanceof NeuralNetwork);
  assert.equal(evo.totalRenewals, 1);

  const meta = evo.getArchetypeStats([k1, k2]);
  assert.ok(meta.length >= 1);
  assert.ok(meta[0].avgFitness > 0);

  const snap = evo.recordGenerationSnapshot([k1, k2]);
  assert.ok(snap);
  assert.equal(evo.history.length, 1);
  assert.ok(snap.bestFitness >= 680);
});

test('World computes territory ownership and tower expands borders', () => {
  const world = new World();
  const kingdoms = [{ id: 1, alive: true, age: 1, territoryCells: 0, stats: { maxTerritory: 0 } }];
  const buildings = [{ id: 1, kingdomId: 1, type: 'keep', x: 1000, y: 1000, hp: 1200 }];

  world.recomputeTerritory(kingdoms, buildings);
  const baseCells = kingdoms[0].territoryCells;
  assert.ok(baseCells > 0);
  assert.equal(world.getOwnerAt(1000, 1000), 1);

  buildings.push({ id: 2, kingdomId: 1, type: 'tower', x: 1320, y: 1000, hp: 520 });
  world.recomputeTerritory(kingdoms, buildings);
  assert.ok(kingdoms[0].territoryCells > baseCells);
  assert.equal(world.getOwnerAt(1320, 1000), 1);
});

test('Simulation supports Medieval Ages, Market, Catapult siege, combat triangle, and villager cargo integrity', () => {
  const sim = new Simulation(null);
  const player = sim.startPlayerGame('Rei Teste', 'royal');
  const keep = sim.getKeep(player.id);
  assert.ok(keep);
  assert.equal(player.age, 1);

  // Market should be blocked in Era I
  assert.equal(sim.canPlaceBuilding(player, 'market', keep.x + 80, keep.y + 80).ok, false);

  // Build 3 extra structures so Era II prerequisite (>=4 buildings) is met
  player.resources = { wood: 1200, stone: 900, food: 800, gold: 900 };
  const spots = [
    [keep.x + 90, keep.y + 80, 'house'],
    [keep.x - 95, keep.y - 80, 'barracks'],
    [keep.x + 95, keep.y - 85, 'blacksmith'],
  ];
  for (const [sx, sy, type] of spots) {
    sim.world.nodes = sim.world.nodes.filter((n) => Math.hypot(n.x - sx, n.y - sy) > 70);
    assert.ok(sim.placeBuilding(player, type, sx, sy), `Failed to place ${type}`);
  }

  // Advance to Era II -> unlocks Market
  assert.equal(sim.advanceAge(player), true);
  assert.equal(player.age, 2);
  const mSpot = [keep.x - 95, keep.y + 85];
  sim.world.nodes = sim.world.nodes.filter((n) => Math.hypot(n.x - mSpot[0], n.y - mSpot[1]) > 70);
  const market = sim.placeBuilding(player, 'market', mSpot[0], mSpot[1]);
  assert.ok(market);
  const marketYield = sim.estimateBuildingYield('market', market.x, market.y, player);
  assert.ok(marketYield && marketYield.rate > BUILDINGS.market.baseGoldRate);

  // Advance to Era III -> unlocks Catapult
  assert.equal(sim.advanceAge(player), true);
  assert.equal(player.age, 3);
  const cat = sim.trainUnit(player, 'catapult');
  assert.ok(cat && cat.type === 'catapult');

  // Verify tactical combat triangle & home-territory defense bonus
  const enemy = sim.kingdoms.find((k) => !k.isPlayer && k.alive);
  const enemyKeep = sim.getKeep(enemy.id);
  const fakeKnight = { type: 'knight', kingdomId: enemy.id, x: 50, y: 50 };
  const swordVsKnight = sim.computeCombatDamage('swordsman', 100, fakeKnight, false);
  assert.equal(swordVsKnight, 135);

  const catVsEnemyKeep = sim.computeCombatDamage('catapult', 100, enemyKeep, true);
  assert.ok(Math.abs(catVsEnemyKeep - 280 * HOME_TERRITORY_DEFENSE_MULT) < 0.01);

  // Verify villager does NOT convert carried wood into food/gold when node depletes
  const villager = sim.units.find((u) => u.kingdomId === player.id && u.type === 'villager');
  villager.carryType = 'wood';
  villager.carryAmount = 6;
  villager.gatherNodeId = 999999; // missing/depleted node
  villager.x = keep.x + 25;
  villager.y = keep.y + 25;
  const woodBefore = player.resources.wood;
  sim.updateVillager(villager, player, UNITS.villager, 0.05);
  assert.equal(villager.carryAmount, 0);
  assert.equal(player.resources.wood, woodBefore + 6);
});

test('MatchLogger produces structured JSON payload with diagnostics and events', () => {
  const sim = new Simulation(null);
  sim.startPlayerGame('Cronista', 'emerald');
  sim.forceRenewal();
  for (let i = 0; i < 40; i++) sim.fixedUpdate(0.4);

  const payload = sim.logger.buildPayload(sim);
  assert.equal(payload.schemaVersion, '1.0.0');
  assert.equal(payload.config.nnArchitecture, '14-12-9');
  assert.ok(payload.matchId.startsWith('match-'));
  assert.ok(Array.isArray(payload.kingdoms) && payload.kingdoms.length >= 6);
  assert.ok(Array.isArray(payload.events) && payload.events.length >= 1);
  assert.ok(Array.isArray(payload.timeline) && payload.timeline.length >= 1);
  assert.ok(Array.isArray(payload.archetypePerformance));
  assert.ok(payload.diagnostics && typeof payload.diagnostics.averageAiSurvivalSeconds === 'number');
  // Ensure clean JSON serializability
  const parsed = JSON.parse(JSON.stringify(payload));
  assert.equal(parsed.matchId, payload.matchId);
});

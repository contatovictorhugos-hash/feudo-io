import test from 'node:test';
import assert from 'node:assert/strict';

import { NeuralNetwork, INPUT_SIZE, HIDDEN_SIZE, OUTPUT_SIZE } from '../src/nn.js';
import { EvolutionManager } from '../src/evolution.js';
import { World } from '../src/world.js';
import { Simulation } from '../src/simulation.js';
import {
  BUILDINGS,
  UNITS,
  WORLD_SIZE,
  GRID_SIZE,
  PLAYER_INITIAL_RESOURCES,
  SPAWN_SHIELD_PLAYER,
  SPAWN_SHIELD_AI,
  HOME_TERRITORY_DEFENSE_MULT,
  SHRINE_ATTACK_BONUS,
} from '../src/config.js';

test('NeuralNetwork (14->12->9) forward pass, crossover, mutation, and geneticDistance', () => {
  assert.equal(INPUT_SIZE, 14);
  assert.equal(HIDDEN_SIZE, 12);
  assert.equal(OUTPUT_SIZE, 9);

  const a = new NeuralNetwork('warlord');
  const b = new NeuralNetwork('merchant');
  assert.equal(NeuralNetwork.geneticDistance(a, a), 0);
  const diffAB = NeuralNetwork.geneticDistance(a, b);
  assert.ok(diffAB > 0 && diffAB <= 100);

  const inputs = Array.from({ length: INPUT_SIZE }, (_, i) => (i % 2 === 0 ? 0.8 : 0.2));
  const out = a.forward(inputs);
  assert.equal(out.length, OUTPUT_SIZE);
  assert.equal(a.lastHidden.length, HIDDEN_SIZE);
  for (const v of out) assert.ok(v >= 0 && v <= 1);

  const child = NeuralNetwork.crossover(a, b);
  const before = child.toJSON();
  child.mutate(1.0, 0.5);
  const after = child.toJSON();
  assert.notDeepEqual(before.wHO, after.wHO);

  const restored = NeuralNetwork.fromJSON(after);
  assert.deepEqual(restored.forward(inputs), child.forward(inputs));
});

test('World is expanded to 5200x5200 with 80x80 grid, 3 Relic Shrines, and safe spawning', () => {
  assert.equal(WORLD_SIZE, 5200);
  assert.equal(GRID_SIZE, 80);

  const world = new World();
  assert.equal(world.shrines.length, 3);

  const kingdoms = [{ id: 1, alive: true, age: 1, territoryCells: 0, stats: { maxTerritory: 0 } }];
  const buildings = [{ id: 1, kingdomId: 1, type: 'keep', x: 1200, y: 1200, hp: 1200 }];
  world.recomputeTerritory(kingdoms, buildings);

  const safeSpot = world.findBestSpawnPoint(buildings, buildings, []);
  assert.ok(Math.hypot(safeSpot.x - 1200, safeSpot.y - 1200) > 1000, 'Spawn should be far from enemy keep');
  assert.equal(world.getOwnerAt(safeSpot.x, safeSpot.y), 0, 'Spawn should be in unclaimed territory');
});

test('Player Sovereign Start gives stronger economy, free House, 8 units, and 60s shield', () => {
  const sim = new Simulation(null);
  const player = sim.startPlayerGame('Soberano', 'royal');
  const sum = sim.getKingdomSummary(player.id);

  assert.equal(player.resources.wood, PLAYER_INITIAL_RESOURCES.wood);
  assert.equal(player.resources.stone, PLAYER_INITIAL_RESOURCES.stone);
  assert.equal(player.resources.food, PLAYER_INITIAL_RESOURCES.food);
  assert.equal(player.resources.gold, PLAYER_INITIAL_RESOURCES.gold);
  assert.equal(player.spawnShieldTimer, SPAWN_SHIELD_PLAYER);
  assert.equal(sum.houses, 1);
  assert.equal(sum.villagers, 5);
  assert.equal(sum.military, 3);
  assert.equal(sum.popCap, 14);
});

test('SpawnShield protects newborns and breaks early on aggression outside home territory', () => {
  const sim = new Simulation(null);
  const player = sim.startPlayerGame('Defensor', 'emerald');
  const enemy = sim.kingdoms.find((k) => !k.isPlayer && k.alive);
  const pKeep = sim.getKeep(player.id);
  const eKeep = sim.getKeep(enemy.id);

  assert.ok(enemy.spawnShieldTimer > 0 && enemy.spawnShieldTimer <= SPAWN_SHIELD_AI);
  const hpBefore = pKeep.hp;
  sim.applyDamage(enemy, pKeep, 200, true);
  assert.equal(pKeep.hp, hpBefore, 'Shielded Keep must take 0 damage');

  // Now enemy breaks its own shield by attacking inside player's territory
  player.spawnShieldTimer = 0;
  const hpBefore2 = pKeep.hp;
  sim.applyDamage(enemy, pKeep, 100, true);
  assert.equal(enemy.spawnShieldTimer, 0, 'Attacker shield must break on outside aggression');
  assert.ok(pKeep.hp < hpBefore2);
  assert.ok(eKeep.hp > 0);
});

test('Alliances prevent friendly fire, grant trade gold, and break cleanly', () => {
  const sim = new Simulation(null);
  const player = sim.startPlayerGame('Diplomata', 'royal');
  const ai = sim.kingdoms.find((k) => !k.isPlayer && k.alive);

  const res = sim.proposeAlliance(player.id, ai.id);
  assert.equal(res.ok, true);
  assert.equal(sim.areAllied(player.id, ai.id), true);

  const aiKeep = sim.getKeep(ai.id);
  const hpBefore = aiKeep.hp;
  sim.applyDamage(player, aiKeep, 150, true);
  assert.equal(aiKeep.hp, hpBefore, 'Allied structures cannot damage each other');

  const goldBefore = player.resources.gold;
  sim.fixedUpdate(1.0);
  assert.ok(player.resources.gold > goldBefore + 1.0, 'Active alliance grants trade gold/s');

  assert.equal(sim.breakAlliance(player.id, ai.id), true);
  assert.equal(sim.areAllied(player.id, ai.id), false);
});

test('Medieval Ages, Market, Catapult, Repair, Relic Shrine, and Combat Triangle work correctly', () => {
  const sim = new Simulation(null);
  const player = sim.startPlayerGame('Imperador', 'amber');
  const keep = sim.getKeep(player.id);
  player.resources = { wood: 1400, stone: 1000, food: 900, gold: 1000 };

  const spots = [
    [keep.x - 95, keep.y - 80, 'barracks'],
    [keep.x + 95, keep.y + 85, 'blacksmith'],
  ];
  for (const [sx, sy, type] of spots) {
    sim.world.nodes = sim.world.nodes.filter((n) => Math.hypot(n.x - sx, n.y - sy) > 70);
    assert.ok(sim.placeBuilding(player, type, sx, sy));
  }

  assert.equal(sim.advanceAge(player), true);
  assert.equal(player.age, 2);
  assert.equal(sim.advanceAge(player), true);
  assert.equal(player.age, 3);
  assert.ok(sim.trainUnit(player, 'catapult'));

  // Repair damaged keep
  keep.hp -= 300;
  const rep = sim.repairPlayerBuildings();
  assert.equal(rep.ok, true);
  assert.equal(keep.hp, keep.maxHp);

  // Combat triangle & home-territory bonus
  const enemy = sim.kingdoms.find((k) => !k.isPlayer && k.alive);
  const enemyKeep = sim.getKeep(enemy.id);
  const fakeKnight = { type: 'knight', kingdomId: enemy.id, x: 50, y: 50 };
  assert.equal(sim.computeCombatDamage('swordsman', 100, fakeKnight, false), 135);
  const catVsEnemyKeep = sim.computeCombatDamage('catapult', 100, enemyKeep, true);
  assert.ok(Math.abs(catVsEnemyKeep - 280 * HOME_TERRITORY_DEFENSE_MULT) < 0.01);
  assert.ok(SHRINE_ATTACK_BONUS === 0.1);

  // Villager cargo integrity
  const villager = sim.units.find((u) => u.kingdomId === player.id && u.type === 'villager');
  villager.carryType = 'wood';
  villager.carryAmount = 6;
  villager.gatherNodeId = 999999;
  villager.x = keep.x + 25;
  villager.y = keep.y + 25;
  const woodBefore = player.resources.wood;
  sim.updateVillager(villager, player, UNITS.villager, 0.05);
  assert.equal(villager.carryAmount, 0);
  assert.equal(player.resources.wood, woodBefore + 6);
});

test('EvolutionManager and MatchLogger record diversity, renewal, season, and diagnostics', () => {
  const evo = new EvolutionManager();
  evo.resetLineage();
  const sim = new Simulation(null);
  sim.startPlayerGame('Cronista', 'teal');
  sim.forceRenewal();
  for (let i = 0; i < 40; i++) sim.fixedUpdate(0.4);

  const payload = sim.logger.buildPayload(sim);
  assert.equal(payload.schemaVersion, '1.0.0');
  assert.equal(payload.config.nnArchitecture, '14-12-9');
  assert.equal(payload.config.worldSize, 5200);
  assert.ok(payload.season);
  assert.ok(payload.diagnostics.currentSeason);
  assert.equal(typeof payload.diagnostics.activeAlliances, 'number');
  assert.ok(Array.isArray(payload.events) && payload.events.length >= 1);
  assert.ok(BUILDINGS.market.minAge === 2);
});

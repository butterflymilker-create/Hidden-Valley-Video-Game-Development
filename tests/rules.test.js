import test from 'node:test';
import assert from 'node:assert/strict';
import { canBuildFire, canCraftCanteen, canCraftStoneAxe, canCraftStonePickaxe, craftCanteen, craftStoneAxe, craftStonePickaxe, getGraphicsPreset, getInventoryShortcutAction, getMoveVector, getMovementSpeed, getRidgeNavigation, getSignalFireObjective, isNearResource, isSurvivalStatLow, resolveMovement, resourceYield, startJump, stepJump, stepStamina, stepSurvivalNeeds } from '../src/rules.js';

test('fire recipe requires the ridge, materials, and an unlit fire', () => {
  assert.equal(canBuildFire({ wood: 3, stone: 2 }, false), false);
  assert.equal(canBuildFire({ wood: 3, stone: 1 }, true), false);
  assert.equal(canBuildFire({ wood: 3, stone: 2 }, true), true);
  assert.equal(canBuildFire({ wood: 3, stone: 2 }, true, true), false);
});

test('movement vector is normalized to prevent diagonal speed boosts', () => {
  assert.deepEqual(getMoveVector({ forward: true }), { x: 0, z: -1 });
  const diagonal = getMoveVector({ forward: true, right: true });
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z) - 1) < 1e-10);
  assert.deepEqual(getMoveVector({}), { x: 0, z: 0 });
});

test('exhausted swimming slows the player until stamina recovers', () => {
  assert.equal(getMovementSpeed({ inDeepWater: true, stamina: 40 }), 2.5);
  assert.equal(getMovementSpeed({ inDeepWater: true, stamina: 0 }), 1.25);
  assert.equal(getMovementSpeed({ inDeepWater: true, stamina: -5 }), 1.25);
  assert.equal(getMovementSpeed({ jogging: true, stamina: 30 }), 6.1);
  assert.equal(getMovementSpeed({ crouching: true }), 1.9);
  assert.equal(getMovementSpeed(), 3.8);
});

test('resource interaction uses a bounded distance', () => {
  assert.equal(isNearResource(2.8), true);
  assert.equal(isNearResource(3), false);
  assert.equal(isNearResource(Number.NaN), false);
});

test('jump starts only on the ground and returns to the terrain', () => {
  const grounded = { height: 0, velocity: 0, onGround: true };
  let jump = startJump(grounded);
  assert.equal(jump.onGround, false);
  assert.ok(jump.velocity > 0);
  const midair = stepJump(jump, 0.2);
  assert.ok(midair.height > 0);
  assert.equal(startJump(midair), midair, 'cannot start a second jump in midair');
  for (let i = 0; i < 30 && !jump.onGround; i++) jump = stepJump(jump, 0.04);
  assert.deepEqual(jump, grounded);
});

test('graphics presets trade visual quality for performance', () => {
  assert.equal(getGraphicsPreset('low').shadows, false);
  assert.equal(getGraphicsPreset('balanced').shadows, true);
  assert.ok(getGraphicsPreset('high').pixelRatio > getGraphicsPreset('low').pixelRatio);
  assert.equal(getGraphicsPreset('unknown'), getGraphicsPreset('balanced'));
});

test('collision resolution stops at obstacles but allows sliding along them', () => {
  const obstacle = [{ x: 1, z: 0, radius: 0.5 }];
  assert.deepEqual(resolveMovement({ x: 0, z: 0 }, { x: 1, z: 0 }, obstacle), { x: 0, z: 0 });
  assert.deepEqual(resolveMovement({ x: 0, z: 0 }, { x: 1, z: 1 }, obstacle), { x: 0, z: 1 });
});

test('stone axe recipe consumes materials and improves wood gathering', () => {
  const inventory = { wood: 2, stone: 2 };
  assert.equal(canCraftStoneAxe(inventory), true);
  assert.deepEqual(craftStoneAxe(inventory), { wood: 0, stone: 0, crafted: true });
  assert.equal(canCraftStoneAxe({ wood: 20, stone: 20 }, true), false);
  assert.equal(craftStoneAxe({ wood: 1, stone: 2 }), null);
  assert.equal(resourceYield('wood', 'axe'), 2);
  assert.equal(resourceYield('stone', 'axe'), 1);
});

test('stone pickaxe recipe improves stone gathering only', () => {
  const inventory = { wood: 1, stone: 3 };
  assert.equal(canCraftStonePickaxe(inventory), true);
  assert.deepEqual(craftStonePickaxe(inventory), { wood: 0, stone: 0, crafted: true });
  assert.equal(canCraftStonePickaxe({ wood: 5, stone: 5 }, true), false);
  assert.equal(craftStonePickaxe({ wood: 0, stone: 3 }), null);
  assert.equal(resourceYield('stone', 'pickaxe'), 2);
  assert.equal(resourceYield('wood', 'pickaxe'), 1);
});

test('bark canteen recipe consumes wood and berries once', () => {
  const inventory = { wood: 3, berries: 2 };
  assert.equal(canCraftCanteen(inventory), true);
  assert.deepEqual(craftCanteen(inventory), { wood: 0, berries: 0, crafted: true });
  assert.equal(canCraftCanteen({ wood: 2, berries: 2 }), false);
  assert.equal(canCraftCanteen({ wood: 3, berries: 1 }), false);
  assert.equal(canCraftCanteen({ wood: 3, berries: 2 }, true), false);
  assert.equal(craftCanteen({ wood: 3, berries: 1 }), null);
});

test('survival HUD warning starts at 25 percent and ignores invalid values', () => {
  assert.equal(isSurvivalStatLow(25), true);
  assert.equal(isSurvivalStatLow(25.01), false);
  assert.equal(isSurvivalStatLow(0), true);
  assert.equal(isSurvivalStatLow(Number.NaN), false);
  assert.equal(isSurvivalStatLow(7, 7), true);
  assert.equal(isSurvivalStatLow(7.01, 7), false);
});

test('sprinting drains stamina, pauses recovery briefly, and never damages health directly', () => {
  const sprint = stepStamina(100, 1, true, true, 0);
  assert.deepEqual(sprint, { stamina: 83, recoveryDelay: 1.25 });
  const duringDelay = stepStamina(sprint.stamina, 0.5, false, true, sprint.recoveryDelay);
  assert.deepEqual(duringDelay, { stamina: 83, recoveryDelay: 0.75 });
  const afterDelay = stepStamina(duringDelay.stamina, 1, false, true, duringDelay.recoveryDelay);
  assert.deepEqual(afterDelay, { stamina: 83.625, recoveryDelay: 0 });
  assert.deepEqual(stepStamina(100, 1, false, true, 0, true), { stamina: 92, recoveryDelay: 1.25 });
  assert.deepEqual(stepStamina(92, 0.5, false, false, 1.25, true), { stamina: 92, recoveryDelay: 0.75 });
  assert.equal(stepStamina(0, 1, false, false, 0).stamina, 12);
  assert.equal(stepStamina(99, 2, false, false, 0).stamina, 100);
  assert.deepEqual(stepStamina(50, 0, true, true, 0), { stamina: 50, recoveryDelay: 0 });
});

test('sprinting increases hunger and water use while preserving safe minimums', () => {
  assert.deepEqual(stepSurvivalNeeds(100, 100, 10, false), { hunger: 98.4, hydration: 97.6 });
  assert.deepEqual(stepSurvivalNeeds(100, 100, 10, true), { hunger: 97.6, hydration: 96.4 });
  assert.deepEqual(stepSurvivalNeeds(0.1, 0.1, 10, true), { hunger: 0, hydration: 0 });
  assert.deepEqual(stepSurvivalNeeds(50, 50, 0, true), { hunger: 50, hydration: 50 });
});
test('backpack crafting shortcut responds once to C and ignores repeats or other keys', () => {
  assert.equal(getInventoryShortcutAction('c'), 'craft');
  assert.equal(getInventoryShortcutAction('C'), 'craft');
  assert.equal(getInventoryShortcutAction('c', true), null);
  assert.equal(getInventoryShortcutAction('1'), null);
});

test('ridge navigation reports distance and all eight compass directions', () => {
  assert.deepEqual(getRidgeNavigation(0, 0, 0, -10), { distance: 10, direction: 'N' });
  assert.deepEqual(getRidgeNavigation(0, 0, 10, -10), { distance: 14, direction: 'NE' });
  assert.deepEqual(getRidgeNavigation(0, 0, 10, 0), { distance: 10, direction: 'E' });
  assert.deepEqual(getRidgeNavigation(0, 0, 10, 10), { distance: 14, direction: 'SE' });
  assert.deepEqual(getRidgeNavigation(0, 0, 0, 10), { distance: 10, direction: 'S' });
  assert.deepEqual(getRidgeNavigation(0, 0, -10, 10), { distance: 14, direction: 'SW' });
  assert.deepEqual(getRidgeNavigation(0, 0, -10, 0), { distance: 10, direction: 'W' });
  assert.deepEqual(getRidgeNavigation(0, 0, -10, -10), { distance: 14, direction: 'NW' });
  assert.deepEqual(getRidgeNavigation(4, 7, 4, 7), { distance: 0, direction: 'HERE' });
  assert.equal(getRidgeNavigation(0, 0, Number.NaN, 4), null);
});

test('signal-fire objective shows material progress and only prompts inside interaction range', () => {
  assert.equal(
    getSignalFireObjective({ wood: 1, stone: 0 }, false),
    'Gather wood (1/3) and stone (0/2), then reach the ridge and press E to light the signal fire.'
  );
  assert.equal(
    getSignalFireObjective({ wood: 3, stone: 1 }, true),
    'At ridge · gather 0 wood and 1 stone, then press E.'
  );
  assert.equal(getSignalFireObjective({ wood: 3, stone: 2 }, true), 'Press E to light the signal fire.');
  assert.equal(getSignalFireObjective({ wood: 3, stone: 2 }, false, true), 'Signal fire lit! Smoke marks your way out of the valley.');
});

[executed on device: Heavenly-Unit (6e547b89-094d-4c2a-8c6b-91ad89160a4b)]
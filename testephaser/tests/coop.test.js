import test from 'node:test';
import assert from 'node:assert/strict';
import { exitProgress } from '../src/systems/coop.js';

test('um personagem só: um na saída termina', () => assert.deepEqual(exitProgress([true], 1), { count: 1, total: 1, done: true }));
test('dois: um na saída não termina', () => assert.equal(exitProgress([true, false], 2).done, false));
test('dois: os dois terminam', () => assert.equal(exitProgress([true, true], 2).done, true));
test('saída esvazia', () => assert.equal(exitProgress([false, false], 2).count, 0));

import { canBoost } from '../src/systems/coop.js';
const boy = { x: 100, bottom: 640, grounded: true, busy: false };
const girl = { x: 130, bottom: 640, grounded: true, busy: false };
test('lado a lado no chão: dá pezinho', () => assert.equal(canBoost(boy, girl, 64), true));
test('longe', () => assert.equal(canBoost(boy, { ...girl, x: 300 }, 64), false));
test('alturas diferentes', () => assert.equal(canBoost(boy, { ...girl, bottom: 576 }, 64), false));
test('menino no ar', () => assert.equal(canBoost({ ...boy, grounded: false }, girl, 64), false));
test('menino ocupado (água/puxado)', () => assert.equal(canBoost({ ...boy, busy: true }, girl, 64), false));
test('menina ocupada (desmontada)', () => assert.equal(canBoost(boy, { ...girl, busy: true }, 64), false));

import { availableHelp } from '../src/systems/coop.js';
test('prioridade puxar', () => assert.equal(availableHelp({ boost: true, pull: true, bonesBelow: false }), 'pull'));
test('pezinho', () => assert.equal(availableHelp({ boost: true, pull: false, bonesBelow: false }), 'boost'));
test('ossos', () => assert.equal(availableHelp({ boost: false, pull: false, bonesBelow: true }), 'bones'));
test('nada', () => assert.equal(availableHelp({ boost: false, pull: false, bonesBelow: false }), null));

import { shouldHintSwitch } from '../src/systems/coop.js';
test('antes de 8 s não', () => assert.equal(shouldHintSwitch(7999, false), false));
test('aos 8 s sim', () => assert.equal(shouldHintSwitch(8000, false), true));
test('pisca uma vez', () => assert.equal(shouldHintSwitch(20000, true), false));

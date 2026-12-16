import test from 'node:test';
import assert from 'node:assert/strict';
import { exitProgress } from '../src/systems/coop.js';

test('um personagem só: um na saída termina', () => assert.deepEqual(exitProgress([true], 1), { count: 1, total: 1, done: true }));
test('dois: um na saída não termina', () => assert.equal(exitProgress([true, false], 2).done, false));
test('dois: os dois terminam', () => assert.equal(exitProgress([true, true], 2).done, true));
test('saída esvazia', () => assert.equal(exitProgress([false, false], 2).count, 0));

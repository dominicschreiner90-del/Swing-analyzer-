// Prüft, dass die JavaScript-Formeln dieselben Werte liefern wie SwingScan (Python).
// Fixture: 3 Profi-Schwünge aus der Bank, erzeugt mit scripts/dump_fixture.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { frameMetrics } from '../src/analysis/swingscan.js';

const fx = JSON.parse(readFileSync(new URL('./fixtures-swingscan.json', import.meta.url)));

test('JS-Port stimmt mit SwingScan überein', () => {
  for (const s of fx) {
    const ref = s.poses[0];
    s.poses.forEach((p, i) => {
      const js = frameMetrics(p, ref);
      for (const [k, v] of Object.entries(s.metrics[i])) {
        if (k === 'event') continue;
        assert.ok(Math.abs(js[k] - v) < 1e-3, `${k} @${s.metrics[i].event}: js ${js[k]} py ${v}`);
      }
    });
  }
});

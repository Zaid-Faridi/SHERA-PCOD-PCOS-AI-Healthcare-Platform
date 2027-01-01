import test from 'node:test';
import assert from 'node:assert/strict';
import { fromServerCycle, getCurrentCycle, getCycleStats, getForecast, sortCycles } from '../src/utils/cycleUtils.js';
import { buildClinicalFeatures } from '../src/utils/healthUtils.js';

const cycles = (...dates) => sortCycles(dates.map(startDate => ({ startDate })));

test('cycle stats do not depend on the order periods were logged in', () => {
  const stats = getCycleStats(cycles('2026-03-02', '2026-01-01', '2026-01-31'));
  assert.equal(stats.average, 30);
  assert.equal(stats.variation, 0);
  assert.deepEqual(stats.prediction, {
    nextPeriod: '2026-04-01', fertileWindowStart: '2026-03-13', fertileWindowEnd: '2026-03-19'
  });
});

test('cycle stats report variation and ignore gaps and duplicates', () => {
  assert.equal(getCycleStats(cycles('2026-01-01', '2026-01-26', '2026-03-12')).variation, 20);
  assert.equal(getCycleStats(cycles('2026-01-01')).prediction, null);
  assert.equal(getCycleStats(cycles('2026-01-01', '2026-01-01')).average, null);
  assert.equal(getCycleStats(cycles('2026-01-01', '2026-01-29', '2026-09-01')).average, 28);
});

test('current cycle shows nothing until a period is logged', () => {
  assert.deepEqual(getCurrentCycle([], null, '2026-01-10'), { day: null, phase: null });
  assert.equal(getCurrentCycle(cycles('2026-01-11'), null, '2026-01-10').day, null);
  const at = (today) => getCurrentCycle(cycles('2026-01-01'), 28, today);
  assert.deepEqual(at('2026-01-01'), { day: 1, phase: 'Menstrual' });
  assert.equal(at('2026-01-10').phase, 'Follicular');
  assert.equal(at('2026-01-14').phase, 'Ovulation');
  assert.equal(at('2026-01-20').phase, 'Luteal');
  assert.deepEqual(at('2026-01-31'), { day: 31, phase: 'Past expected date' });
});

test('forecast agrees with the main prediction', () => {
  const logged = [{ startDate: '2026-01-01', endDate: '2026-01-05' }, { startDate: '2026-01-31', endDate: '' }];
  const [next, second] = getForecast(logged, 2);
  assert.equal(next.startDate, getCycleStats(logged).prediction.nextPeriod);
  assert.equal(next.endDate, '2026-03-06');
  assert.equal(second.startDate, '2026-04-01');
  assert.deepEqual(getForecast(cycles('2026-01-01')), []);
});

test('server cycles keep their calendar day', () => {
  const cycle = fromServerCycle({ _id: 'x', startDate: '2026-01-05T00:00:00.000Z' });
  assert.deepEqual(cycle, { id: 'x', startDate: '2026-01-05', endDate: '', symptoms: [], mood: '', notes: '' });
});

test('clinical features contain only what was entered', () => {
  const profile = { age: 26, weight: 80, height: 160, symptoms: ['Skin darkening'], lifestyleFactors: [] };
  const features = buildClinicalFeatures(profile, { fsh: '6', lh: '12', amh: '' });
  assert.equal(features['FSH/LH'], 0.5);
  assert.equal(features['Skin darkening (Y/N)'], 1);
  assert.equal(features['Cycle(R/I)'], 2);
  for (const key of ['AMH(ng/mL)', 'Follicle No. (L)', 'Cycle length(days)', 'Blood Group']) {
    assert.ok(!(key in features), `${key} must not be invented`);
  }
});

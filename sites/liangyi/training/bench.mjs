import { writeFile } from 'node:fs/promises';
import { BOT_NAMES, chooseBotAction, createBotPolicy } from '../dist/core/bot.js';
import { basicBot, experiment, REFERENCE_WEIGHTS } from './simulate.mjs';

const count = Number(process.env.LIANGYI_BENCH_HANDS ?? 128);
const reference = [1, 2, 3].map(persona => createBotPolicy(REFERENCE_WEIGHTS, persona));
const trained = [1, 2, 3].map(persona => view => chooseBotAction(view, persona));
const report = { againstBasic: {}, againstReference: {}, mixedEast: null, mixedSouth: null };

for (const [i, policy] of trained.entries()) {
  const name = BOT_NAMES[i + 1];
  report.againstBasic[name] = experiment({ count, prefix: 'test-basic-v1', timed: true,
    policyFor: role => role ? basicBot : policy });
  report.againstReference[name] = {
    trained: experiment({ count, prefix: 'test-reference-v1',
      policyFor: role => role ? reference[role - 1] : policy }),
    initial: experiment({ count, prefix: 'test-reference-v1',
      policyFor: role => role ? reference[role - 1] : reference[i] }),
  };
  console.error(`Tested ${name} on independent seeds`);
}

const roles = [...trained, basicBot];
const policyFor = role => roles[role];
report.mixedEast = experiment({ count: 16, prefix: 'test-east-v1', length: 'east', policyFor, timed: true });
report.mixedSouth = experiment({ count: 4, prefix: 'test-south-v1', length: 'south', policyFor, timed: true });

if (process.argv.includes('--write')) {
  await writeFile(new URL('./bench-results.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
}
console.log(JSON.stringify(report, null, 2));

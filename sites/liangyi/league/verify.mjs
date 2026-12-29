import fs from 'node:fs';
import { replay } from './replay.mjs';

const samplePath = (process.env.LEAGUE_OUT||'./output')+'/sample.json';
const replayPath = (process.env.LEAGUE_OUT||'./output')+'/replays.json';
const reportPath = (process.env.LEAGUE_OUT||'./output')+'/verification.json';
const report = { startedAt: new Date().toISOString(), checks: [], errors: [], complete: false };
function save() { fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n'); }
function verifyOne(r, source) {
  try {
    replay(r, false);
    return true;
  } catch (e) {
    report.errors.push({ source, idx: r?.idx ?? null, diagnostic: String(e?.stack || e) });
    save();
    return false;
  }
}
const sample = JSON.parse(fs.readFileSync(samplePath, 'utf8'));
const replays = JSON.parse(fs.readFileSync(replayPath, 'utf8'));
report.expected = { sample: sample.length, replays: replays.length };
report.completed = { sample: 0, replays: 0 };
save();
for (const r of sample) {
  if (!verifyOne(r, 'sample')) {
    report.stoppedAt = 'sample'; save(); process.exit(1);
  }
  report.completed.sample++;
}
report.checks.push({ source: 'sample', count: report.completed.sample, status: 'ok' });
save();
// Check the first standout replay records before beginning the full ordered pass.
for (const r of replays.slice(0, 8)) {
  if (!verifyOne(r, 'replays-priority')) {
    report.stoppedAt = 'replays-priority'; save(); process.exit(1);
  }
  report.completed.replays++;
}
report.checks.push({ source: 'replays-priority', count: 8, status: 'ok' });
save();
for (const r of replays.slice(8)) {
  if (!verifyOne(r, 'replays')) {
    report.stoppedAt = 'replays'; save(); process.exit(1);
  }
  report.completed.replays++;
}
report.checks.push({ source: 'replays', count: report.completed.replays, status: 'ok' });
report.complete = true;
report.finishedAt = new Date().toISOString();
save();

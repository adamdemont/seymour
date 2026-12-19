// Prints all specs as one JSON object (for tools/workbook.py). Usage: node tools/dump.mjs > specs.json
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path';
import { specFiles } from './spec-order.mjs';
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'specs');
const ctx = {}; ctx.globalThis = ctx; vm.createContext(ctx);
const order = ['_lib.js', 'team.js', 'data.js', 'programs.js'];
for (const f of specFiles(dir)) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx);
const S = ctx.SEY; process.stdout.write(JSON.stringify({ groups: S.groups, D: S.D, P: S.P, team: S.team, app: S.app, cover: S.cover, sensitive: S.sensitive, starters: S.starters, map: S.frameworkMap, licenseClasses: S.licenseClasses, lifeEvents: S.lifeEvents }));

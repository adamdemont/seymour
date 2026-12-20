// The order spec files load in: shared definitions first, group files alphabetically, framework.js last
// (it moves tabs and modules between groups, so every group and SEY.addModules call must exist first).
import fs from 'node:fs';
export const FIRST = ['_lib.js', 'team.js', 'data.js', 'programs.js'];
export const LAST = ['framework.js'];
export function specFiles(dir) {
  const rest = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !FIRST.includes(f) && !LAST.includes(f)).sort();
  return FIRST.concat(rest, LAST.filter((f) => fs.existsSync(dir + '/' + f)));
}

// Run from any directory. The browser CI job has no TypeScript or VR dependencies.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { load2d } from '../vr/test/parity2d.mjs';

const path = name => new URL('../' + name, import.meta.url);
const read = name => readFileSync(path(name), 'utf8');
const version = read('VERSION').trim();
const vrVersion = read('vr/VERSION').trim();
const game = load2d();
assert.equal(game.src.match(/var VERSION='([^']+)'/)[1], version, '2D version');
assert.equal(JSON.parse(read('vr/package.json')).version, vrVersion, 'VR version');

// Compare identifiers as well as counts. A missing row or a changed source structure
// must fail generation instead of quietly documenting a zero or an incomplete list.
function rows(source, pattern) {
  const result = [...read('vr/src/game/' + source + '.ts').matchAll(pattern)];
  assert.ok(result.length, 'Cannot read rows from ' + source + '.ts');
  return result;
}
const districts = rows('districts', /\bid:\s*'(\w+)',\s*index:\s*(\d+)/g);
const dances = rows('rivals', /\bid:\s*'(\w+)',\s*kind:\s*'(rival|boss)'/g);
const places = rows('places', /\bid:\s*'(\w+)',\s*corner:/g);
const courses = rows('academy', /\bp:\s*'(\w+)',\s*L:\s*\[([^\]]+)\]/g);
assert.deepEqual(districts.map(m => [m[1], +m[2]]), game.districts.map(d => [d.id, d.index]), 'District order');
assert.deepEqual(dances.map(m => m.slice(1)), game.districts.flatMap(d => [
  ...d.rids.map(id => [id, 'rival']), [d.bossId, 'boss']
]), 'Rival and boss IDs');
assert.deepEqual(places.map(m => m[1]), game.spots.map(p => p.id), 'Downtown places');
assert.deepEqual(courses.map(m => [m[1], (m[2].match(/\bL\(/g) || []).length]),
  game.academy.courses.map(c => [c.p, c.L.length]), 'Academy lessons by course');
assert.match(read('vr/src/game/drive.ts'), /export const VR_DRIVING = false;/,
  'Recheck device validation and update the driving row');

const chapters = [...game.src.matchAll(/\btitle:\s*z\('([^']+)',\s*'([^']+)'\)/g)];
assert.equal(chapters.length, game.districts.length, 'Expected one bilingual ferry chapter per district');
const lessons = game.academy.courses.reduce((n, c) => n + c.L.length, 0);
const route = game.districts.map((d, i) => {
  const name = kind => d.npcs.find(n => n.type === kind).name;
  return '| ' + [i + 1, game.L.en[d.nameK] + ' / ' + game.L.et[d.nameK],
    chapters[i][1] + ' / ' + chapters[i][2], name('event'), name('boss')].join(' | ') + ' |';
});
const output = `# Which edition should I play?

This comparison describes the checked-out source. [Published builds](https://github.com/okaynowhat/Blocktown-Groove/releases) may differ.

| Feature | [2D](../README.md) | [WebXR alpha](../vr/README.md) |
| --- | --- | --- |
| Source version | ${version} | ${vrVersion} |
| Play | Open play.html with a keyboard, controller or pointer | Enter VR in a compatible browser or play on a computer with a keyboard and mouse |
| The Last Ferry | Follow Sam’s ticket, collect stage designs and play the finale | Check earned windows under Move progress, then copy your dancer to 2D for the show |
| Block Party | Build a stage, deliver speakers and earn a local poster | Play the district battles and events. Stage building is exclusive to 2D |
| [Blocktown Radio](BLOCKTOWN_RADIO.md) | Build and resume a set, answer all ten districts and direct the closing show | Preview, edit and export a set card on the start screen |
| [The Night Line](THE_NIGHT_LINE.md) | Restore five tram lines, pass the controller and stage First Light | Not available. Night Line records stay in 2D |
| Driving | Cars or walking | On foot in headsets. Experimental desktop driving is off by default |
| Languages | English and Estonian | English and Estonian |
| Districts | ${game.districts.length} | ${districts.length} |
| Dance charts including bosses | ${dances.length} | ${dances.length} |
| Downtown mini-games | ${game.spots.length} | ${places.length} |
| Academy | ${courses.length} courses, ${lessons} lessons | ${courses.length} courses, ${lessons} lessons |

## Follow the ferry

Win the local event and collect the rivals’ outfit pieces to face the boss. The boss victory lights a ticket window. Each edition keeps its own saves.

| Stop | District / Linnaosa | 2D chapter / Peatükk | Event host | Boss |
| --- | --- | --- | --- | --- |
${route.join('\n')}

## Take a dancer with you

Choose **Move progress** in the 2D Town menu or on the VR start screen. Export a file and preview it in the other edition. Importing uses an empty slot with online play off. Keep the original file. A round trip through VR drops 2D-only data such as posters and the workshop floor. [Transfer details](FORMATS.md#town-and-local-progress-copies)

A **set card** is a separate file with only the running order. Use **Town → Blocktown Radio → Set card** in 2D and **Move progress → Blocktown Radio** in WebXR. Neither travel files nor set cards carry Radio results or request stamps.

## Maintaining this page

Run \`node tests/editions-check.mjs --write\` to regenerate, then \`node tests/editions-check.mjs\` to check for drift. The generator reads both versions and compares district order, chart IDs, places and lesson counts by course. The route uses 2D names. Review the feature text in the generator when an edition changes. See [device checks](THE_LAST_FERRY.md#how-to-decide-whether-to-ship) before release.
`;
const target = 'docs/EDITIONS.md';
if (process.argv[2] === '--write') writeFileSync(path(target), output);
else if (process.argv.length > 2) throw Error('Usage: node tests/editions-check.mjs [--write]');
assert.ok(read(target) === output, 'Edition guide changed. Run node tests/editions-check.mjs --write');
console.log('Edition guide OK · ' + version + ' / ' + vrVersion);

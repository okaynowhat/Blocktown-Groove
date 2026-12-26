// Bundle the route editor for offline play. Use a separate save key and enter the depot directly.
import { readFileSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const output = process.argv[2] || 'Blocktown-Groove-Route-Editor.html';
const net = read('net.js');
assert(!/<\/script/i.test(net));
const html = read('play.html')
  .replace('<title>Blocktown Groove</title>', '<title>Blocktown Groove · The Night Line · Route Editor</title>')
  .replace('<body>', '<body data-night-preview="1">')
  .replace('<script src="net.js"></script>', () => '<script>\n' + net + '\n</script>');
assert(html.includes('<body data-night-preview="1">') && html.includes(net));
assert(!/<script[^>]+src=/i.test(html));
writeFileSync(output, html, {flag:'wx'});
console.log(output);

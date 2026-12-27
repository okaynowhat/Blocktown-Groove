// The landing page and the parents page, opened in a browser in both languages.
// Fails on any script error, on a local link or picture that is not in the checkout, on a Play link that
// does not reach the game, on a text that is missing in one language, and on a link too small for a finger.
// Pages come from the checkout through routing. Any request to another address is refused and counts as a failure.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const ORIGIN = 'http://localhost';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.css': 'text/css', '.ico': 'image/x-icon', '.md': 'text/plain' };
const version = fs.readFileSync(path.join(root, 'VERSION'), 'utf8').trim();
// The published site is put together by pages.yml: these files, the assets folder, and the built VR app under /vr/.
// A local address as a file in the checkout, or null when the published site would not have it.
const SITE = ['index.html', 'play.html', 'parents.html', 'net.js'];
function local(url) {
  const u = new URL(url);
  if (u.origin !== ORIGIN) return null;
  let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '');
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  if (rel.startsWith('vr/')) rel = 'vr/dist/' + rel.slice(3);
  else if (SITE.indexOf(rel) < 0 && !rel.startsWith('assets/')) return null;
  const file = path.join(root, rel);
  return file.startsWith(root + path.sep) ? file : null;
}
const outside = url => new URL(url).origin !== ORIGIN;

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--disable-gpu'] });
  let checks = 0;
  try {
    for (const name of ['index.html', 'parents.html']) {
      for (const vp of [{ width: 1280, height: 900 }, { width: 390, height: 800 }]) {
        const context = await browser.newContext({ viewport: vp, reducedMotion: 'reduce' });
        const page = await context.newPage();
        const errors = [];
        page.on('pageerror', e => errors.push('script error: ' + e));
        page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
        await page.route('**/*', r => {
          const file = local(r.request().url());
          if (!file) { errors.push((outside(r.request().url()) ? 'request to another address: ' : 'not part of the published site: ') + r.request().url()); return r.abort(); }
          if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { errors.push('not in the checkout: ' + r.request().url()); return r.fulfill({ status: 404, body: 'missing' }); }
          return r.fulfill({ contentType: TYPES[path.extname(file)] || 'application/octet-stream', body: fs.readFileSync(file) });
        });
        const texts = {};
        for (const lang of ['en', 'et']) {
          const tag = name + ' ' + vp.width + ' ' + lang;
          await page.goto(ORIGIN + '/' + name + '?lang=' + lang, { waitUntil: 'load' });
          const r = await page.evaluate(() => {
            const out = { lang: document.documentElement.lang, title: document.title, empty: [], small: [], links: [], texts: {},
              wide: document.documentElement.scrollWidth > window.innerWidth, pressed: [] };
            [].forEach.call(document.querySelectorAll('[data-i18n]'), e => {
              const k = e.getAttribute('data-i18n'), t = e.textContent.trim();
              out.texts[k] = t;
              if (!t && k !== 'gameLang') out.empty.push(k);
            });
            [].forEach.call(document.querySelectorAll('a,button,summary'), e => {
              const q = e.getBoundingClientRect();
              if (q.width && q.height < 44 && !e.closest('.shots')) out.small.push((e.textContent || '').trim().slice(0, 30) + ': ' + Math.round(q.height) + ' px');
            });
            [].forEach.call(document.querySelectorAll('a[href],img[src],script[src],link[href]'), e => out.links.push(e.href || e.src));
            [].forEach.call(document.querySelectorAll('.lang button'), b => out.pressed.push(b.getAttribute('data-lang') + '=' + b.getAttribute('aria-pressed')));
            return out;
          });
          assert.deepEqual(errors, [], tag + ': the page must load without errors');
          assert.equal(r.lang, lang, tag + ': the page script must set the language');
          assert.ok(r.title.length > 5, tag + ': title');
          assert.deepEqual(r.empty, [], tag + ': texts without words');
          assert.deepEqual(r.small, [], tag + ': links and buttons under 44 px tall');
          assert.equal(r.wide, false, tag + ': the page must not scroll sideways');
          assert.ok(r.pressed.indexOf(lang + '=true') >= 0, tag + ': the language button must show as chosen (' + r.pressed + ')');
          assert.ok(Object.keys(r.texts).length >= 20, tag + ': too few texts on the page');
          // Every local link and picture exists in the checkout. Links to other sites are only listed, never opened.
          let locals = 0;
          for (const link of r.links) {
            if (/^(mailto:|data:)/.test(link)) continue;
            if (outside(link)) continue;
            const file = local(link);
            locals++;
            assert.ok(file && fs.existsSync(file) && fs.statSync(file).isFile(), tag + ': ' + link + ' is not on the published site (pages.yml publishes ' + SITE.join(', ') + ', assets and the built VR app)');
          }
          assert.ok(locals >= 1, tag + ': too few local links (' + locals + ')');
          texts[lang] = r.texts;
          checks++;
        }
        // The two languages have the same keys and are really two languages.
        assert.deepEqual(Object.keys(texts.en).sort(), Object.keys(texts.et).sort(), name + ': both languages show the same set of texts');
        const same = Object.keys(texts.en).filter(k => texts.en[k] === texts.et[k]);
        assert.ok(same.length < Object.keys(texts.en).length / 4, name + ': too many texts are the same in both languages (' + same.length + '), the language switch does not work');
        // The buttons switch the language without a reload.
        await page.click('.lang button[data-lang="en"]');
        assert.equal(await page.evaluate(() => document.documentElement.lang), 'en', name + ': the EN button must switch the language');
        await page.click('.lang button[data-lang="et"]');
        assert.equal(await page.evaluate(() => document.documentElement.lang), 'et', name + ': the ET button must switch the language');
        assert.deepEqual(errors, [], name + ': no errors after switching language');

        if (name === 'index.html') {
          // What the page says about itself must match the release and what has really been tried.
          for (const lang of ['en', 'et']) {
            const t = texts[lang];
            assert.ok(t.foot.indexOf(version + '.') >= 0, lang + ': the footer names version ' + version);
            assert.ok(t.newH.indexOf(version.split('.').slice(0, 2).join('.')) >= 0, lang + ': the "What\'s new" heading names this version (' + t.newH + ')');
            assert.ok(/Chromium/.test(t.tried) && /PS4/.test(t.tried), lang + ': the note under the buttons names the one browser that was tried and the PS4 that was not');
          }
          assert.ok(/^Grown-ups:/.test(texts.en.tellUs) && /^Täiskasvanule:/.test(texts.et.tellUs), 'the link to an outside site with accounts is addressed to grown-ups');
          // Every Play link leads to the game, and the game starts there.
          const plays = await page.evaluate(() => [].map.call(document.querySelectorAll('a[href]'), a => a.getAttribute('href')).filter(h => /pl[a-z]*\.html/.test(h)));
          assert.ok(plays.length >= 3, 'the landing page has Play links (' + plays.length + ')');
          for (const h of plays) assert.ok(/^play\.html(\?[^#]*)?(#.*)?$/.test(h), 'a Play link points at "' + h + '", not at play.html');
          await page.goto(ORIGIN + '/index.html?lang=en', { waitUntil: 'load' });
          await Promise.all([page.waitForURL(/\/play\.html/), page.locator('a[href^="play.html"]').first().click()]);
          await page.waitForFunction(() => !!document.querySelector('canvas') && !!document.getElementById('sheet'));
          assert.deepEqual(errors, [], 'the game opens from the Play link without errors');
          const back = await page.evaluate(() => [].map.call(document.querySelectorAll('a[href]'), a => a.getAttribute('href')));
          for (const h of back) if (!/^(https?:|mailto:|#)/.test(h)) assert.ok(local(ORIGIN + '/' + h), 'play.html links to ' + h + ', which is not on the published site');
        } else {
          for (const lang of ['en', 'et']) assert.ok(/Chromium/.test(texts[lang].h_what_2), lang + ': the parents page names the one browser that was tried');
          const home = await page.evaluate(() => [].map.call(document.querySelectorAll('a[href]'), a => a.getAttribute('href')).filter(h => /^index\.html/.test(h)));
          assert.ok(home.length >= 1, 'the parents page links back to the game page');
        }
        await context.close();
      }
      console.log('PASS ' + name + ': loads without errors in English and Estonian at two sizes, every text is there in both languages, local links exist, buttons are finger sized');
    }
    assert.equal(checks, 8);
    console.log('PASS the Play links on the landing page reach play.html and the game starts');
    console.log('PAGES OK');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); console.log('PAGES FAIL'); process.exitCode = 1; });

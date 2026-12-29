import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { execFile } from 'node:child_process';
import test from 'node:test';
import { JSDOM, VirtualConsole } from 'jsdom';
import { openBook } from '../dist/book/reader.js';
import { chapters, choice, examples } from '../dist/book/chapters.js';

const exec = promisify(execFile);

function setup(options = {}, url = 'https://example.test/index.html') {
  const dom = new JSDOM('<button id="opener">规则书</button><main></main>', { url });
  const { document } = dom.window;
  document.querySelector('#opener').focus();
  const controller = openBook(document.querySelector('main'), options);
  const article = () => document.querySelector('.ly-book-reader article');
  return { dom, document, controller, article };
}

function enterTerm(document, dom, term) {
  const field = document.querySelector('input[type="search"]');
  field.value = term;
  field.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
}

test('opening hand completes through either legitimate tile, including its open-hand counterpart', () => {
  const { document, article, controller, dom } = setup();
  assert.equal(article().dataset.chapterId, 'first');
  assert.equal(article().querySelectorAll('.ly-book-hand .ly-tile').length, 13);
  const choices = article().querySelectorAll('[data-choice]');
  assert.equal(choices.length, 2);
  assert.ok(article().querySelector('[data-open-check]').hidden);
  choices[0].click();
  assert.equal(article().querySelectorAll('.ly-book-hand .ly-tile').length, 14);
  assert.equal(article().querySelector('.ly-book-hand [data-winning] .ly-tile').getAttribute('aria-label'), '六万');
  assert.equal(choices[0].getAttribute('aria-pressed'), 'true');
  assert.match(article().querySelector('[data-payoff]').textContent, /基本点 480/);
  assert.match(article().querySelector('[data-open-payoff]').textContent, /不能荣和/);
  assert.equal(article().querySelectorAll('.ly-book-hand [data-pair]').length, 0);
  choices[1].click();
  assert.equal(choices[0].getAttribute('aria-pressed'), 'false');
  assert.equal(choices[1].getAttribute('aria-pressed'), 'true');
  assert.equal(article().querySelector('.ly-book-hand [data-winning] .ly-tile').getAttribute('aria-label'), '九万');
  assert.equal(article().querySelectorAll('.ly-book-hand [data-pair]').length, 14);
  assert.match(article().querySelector('[data-payoff]').textContent, /两仪和 4 翻.*12,000 点/);
  assert.match(article().querySelector('[data-open-payoff]').textContent, /5,200 点/);
  assert.equal(document.querySelectorAll('[data-book-action="play"]').length, 0);
  controller.close();
  dom.window.close();
});

test('all 15 chapters expose the manuscript, the seven mirror pairs, and examples A–F', () => {
  const { document, article, controller, dom } = setup({ chapter: 'mirror' });
  assert.equal(article().dataset.chapterId, 'mirror');
  assert.equal(article().querySelectorAll('.ly-book-pair').length, 7);
  assert.equal(article().querySelectorAll('.ly-book-hand [data-pair="free"]').length, 4);
  assert.equal(article().querySelector('.ly-book-pair [data-kind]').dataset.kind, '0');
  article().querySelector('[data-suit="p"]').click();
  assert.equal(article().querySelector('.ly-book-pair [data-kind]').dataset.kind, '9');
  const seen = [];
  for (const chapter of chapters) {
    const link = document.querySelector(`[data-book-chapter="${chapter.id}"]`);
    assert.ok(link);
    link.click();
    assert.equal(link.getAttribute('aria-current'), 'page');
    assert.equal(article().querySelector('h2').textContent, chapter.title);
    assert.ok(article().textContent.includes(chapter.lead));
    for (const [blockType, body] of chapter.blocks) {
      if (['h', 'p', 'tip', 'formula'].includes(blockType)) assert.ok(article().textContent.includes(body));
    }
    for (const figure of article().querySelectorAll('.ly-book-example')) {
      const example = examples.find(entry => figure.textContent.includes(entry.title));
      assert.ok(example);
      seen.push(example.key);
      assert.ok(figure.textContent.includes(example.text));
      assert.equal(figure.querySelectorAll('.ly-book-set-kan').length, example.kans?.length ?? 0);
      if (example.kans) {
        const count = figure.querySelector('[data-count]');
        count.click();
        assert.ok(figure.hasAttribute('data-counting'));
        assert.equal(count.getAttribute('aria-pressed'), 'true');
        assert.equal(figure.querySelector('[data-counter]').hidden, false);
      }
    }
  }
  assert.deepEqual(seen, ['A', 'B', 'C', 'D', 'E', 'F']);
  assert.equal(article().querySelectorAll('details').length, 2);
  controller.close();
  dom.window.close();
});

test('contextual search finds chapter titles and table rows, then close returns prior focus', () => {
  let closed = 0;
  const { document, article, controller, dom } = setup({ onClose() { closed++; } });
  const show = document.querySelector('[data-book-action="search"]');
  show.click();
  enterTerm(document, dom, '立直与振听');
  assert.ok(document.querySelector('[data-hit="riichi"]'));
  enterTerm(document, dom, '三倍满');
  const result = document.querySelector('[data-hit="plus"]');
  assert.ok(result);
  assert.match(result.textContent, /三倍满/);
  result.click();
  assert.equal(article().dataset.chapterId, 'plus');
  assert.match(document.activeElement.textContent, /三倍满/);
  assert.equal(show.getAttribute('aria-expanded'), 'false');
  show.click();
  document.activeElement.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(document.activeElement, show);
  assert.equal(closed, 0);
  show.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(document.querySelector('.ly-book-reader'), null);
  assert.equal(document.activeElement.id, 'opener');
  controller.close();
  assert.equal(closed, 1);
  dom.window.close();
});

test('served book copies the active chapter link and closes before launching practice', async () => {
  const calls = [];
  const { document, dom } = setup({
    chapter: 'payments', onClose() { calls.push('closed'); }, onPlay() { calls.push('play'); }
  }, 'https://example.test/index.html?room=test&rules=first');
  Object.defineProperty(dom.window.navigator, 'clipboard', {
    value: { async writeText(link) { calls.push(link); } }
  });
  document.querySelector('[data-book-action="share"]').click();
  await Promise.resolve();
  assert.equal(calls[0], 'https://example.test/index.html?rules=payments');
  assert.equal(document.querySelector('a[download]').getAttribute('href'), './liangyi-rules.pdf');
  document.querySelector('[data-book-action="play"]').click();
  assert.deepEqual(calls.slice(1), ['closed', 'play']);
  dom.window.close();
});

test('standalone offline mode includes printable payoffs and the complete manuscript', () => {
  const { document, dom, controller } = setup({ standalone: true, chapter: 'fu' }, 'file:///tmp/rules.html');
  let printed = 0;
  dom.window.print = () => { printed++; };
  assert.equal(document.querySelector('a[href="./index.html"]'), null);
  assert.equal(document.querySelector('a[download]'), null);
  document.querySelector('[data-book-action="print"]').click();
  assert.equal(printed, 1);
  const printable = document.querySelector('.ly-book-print');
  assert.equal(printable.querySelectorAll('article').length, 15);
  assert.equal(printable.querySelectorAll('.ly-book-example').length, 6);
  for (const item of choice) assert.ok(printable.textContent.includes(item.detail));
  controller.close();
  assert.equal(document.querySelector('.ly-book-print'), null);
  dom.window.close();
});

test('the bundled rules file opens offline without runtime asset requests', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'ly-book-'));
  const output = join(directory, 'rules.html');
  try {
    await exec(process.execPath, ['tools/offline.mjs', 'dist/rules.html', output]);
    const html = await readFile(output, 'utf8');
    const errors = [];
    const console = new VirtualConsole();
    console.on('jsdomError', error => errors.push(error));
    const dom = new JSDOM(html, { url: 'file://' + output + '?rules=kans', runScripts: 'dangerously', virtualConsole: console });
    assert.deepEqual(errors.map(error => error.message), []);
    assert.equal(dom.window.document.querySelector('article').dataset.chapterId, 'kans');
    assert.match(dom.window.document.querySelector('.ly-book-brand img').src, /^data:image\/svg\+xml;base64,/);
    assert.equal(dom.window.document.querySelector('link[rel="stylesheet"],script[src]'), null);
    dom.window.close();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('numbered clauses remain searchable and cross-references land on the cited rules', () => {
  const { controller, dom, document, article } = setup({ standalone: true });
  const select = id => document.querySelector(`[data-book-chapter="${id}"]`).click();
  assert.deepEqual([...document.querySelectorAll('.ly-book-nav h2')].map(h => h.textContent),
    ['入门', '新规', '查役', '计分', '终场']);
  for (const [i, chapter] of chapters.entries()) {
    select(chapter.id);
    const clauses = [...article().querySelectorAll('.ly-book-clause')].map(span => span.textContent)
      .filter(value => /^\d+\.\d+$/.test(value));
    assert.ok(clauses.length);
    clauses.forEach((number, j) => {
      assert.equal(number, `${i+1}.${j+1}`);
      enterTerm(document, dom, `第 ${number} 条`);
      const results = document.querySelectorAll('[data-hit]');
      assert.equal(results.length, 1);
      assert.equal(results[0].dataset.hit, chapter.id);
      assert.ok(results[0].textContent.includes(number));
    });
    for (const link of article().querySelectorAll('.ly-book-ref')) {
      const [, number, part] = link.textContent.match(/第 (\d+)(?:\.(\d+))?/);
      assert.equal(link.dataset.to, chapters[number-1].id);
      if (part) assert.ok(chapters[number-1].blocks[Number(link.dataset.position)][1].startsWith(`${number}.${part}　`));
    }
  }
  select('call');
  article().querySelector('.ly-book-ref[data-to="riichi"]').click();
  assert.equal(article().dataset.chapterId, 'riichi');
  assert.equal(new URL(dom.window.location.href).searchParams.get('rules'), 'riichi');
  assert.match(document.activeElement.textContent, /4\.2　立直后的动作/);
  article().querySelector('.ly-book-chapter-end [data-to="mirror"]').click();
  assert.equal(article().dataset.chapterId, 'mirror');
  controller.close();
  dom.window.close();
});

test('call, indicator and wait diagrams keep all faces in print and online', () => {
  const { controller, dom, document, article } = setup({ standalone: true });
  dom.window.dispatchEvent(new dom.window.Event('beforeprint'));
  for (const [id, count] of [['call', 12], ['yaku', 8], ['fu', 12]]) {
    document.querySelector(`[data-book-chapter="${id}"]`).click();
    const print = document.querySelector(`.ly-book-print [data-chapter-id="${id}"]`);
    const faces = node => [...node.querySelectorAll('.ly-book-diagram .ly-tile')].map(tile => tile.getAttribute('aria-label'));
    assert.equal(faces(article()).length, count);
    assert.deepEqual(faces(article()), faces(print));
  }
  controller.close();
  dom.window.close();
});

test('the quick reference matches real payments for each seat, including independent rounding', async () => {
  const { winDeltas } = await import('../dist/core/settlement.js');
  const { controller, dom, article } = setup({ chapter: 'payments' });
  const rows = article().querySelectorAll('.ly-book-paytable tbody tr');
  assert.equal(rows.length, 7);
  for (const tr of rows) {
    const [base, ron, tsumo, dealerPay, dealerRon, dealerTsumo] = [...tr.cells]
      .flatMap(cell => cell.textContent.split('／').map(value => Number(value.replaceAll(',', ''))));
    const result = (seat, from) => winDeltas({ dealer: 0, honba: 0, kyotaku: 0 },
      [{ seat, from, score: { base } }]);
    assert.equal(result(1, 2)[1], ron);
    assert.deepEqual(result(1, null), [-dealerPay, dealerPay + 2 * tsumo, -tsumo, -tsumo]);
    assert.equal(result(0, 2)[0], dealerRon);
    assert.deepEqual(result(0, null), [3 * dealerTsumo, -dealerTsumo, -dealerTsumo, -dealerTsumo]);
  }
  controller.close();
  dom.window.close();
});

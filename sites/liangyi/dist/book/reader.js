import { tile, tileLabel } from '../ui/tiles.js';
import { renderHandSnapshot } from './hand.js';
import {
  bookTitle, edition, blurb, chapters, examples, choice, choiceNote,
  mirrorPairs, mirrorText, backNote, backAnswer, paymentTable, paymentNote
} from './chapters.js';

const byId = new Map(chapters.map((chapter, index) => [chapter.id, { chapter, index }]));
const groups = [...new Set(chapters.map(chapter => chapter.group))];
const openHand = [
  '副露平和与副露一般高各加 10 符，均不计翻。无其他役，不能荣和。',
  '两仪和计 3 翻。副露平和与副露一般高各加 10 符，共 40 符。闲家荣和收 5,200 点。'
];
const suitNames = { m: '万', p: '筒', s: '索' };
const suitOffsets = { m: 0, p: 9, s: 18, z: 27 };
const folio = index => String(index + 1).padStart(2, '0');
const words = value => value.normalize('NFKC').toLowerCase();
const asset = name => globalThis.__LY_FILES__?.['art/' + name] || './art/' + name;
const escape = text => String(text).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const icons = {
  menu: '<path d="M4 5h16M4 12h16M4 19h16"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.75"/><path d="m15 15 4 4"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  print: '<path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7zM7 11h1"/>',
  pdf: '<path d="M6 3h8l4 4v14H6zM14 3v5h4m-6 2v7m-3-3 3 3 3-3"/>',
  link: '<path d="m9 15 6-6M9 17l-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m0 4a3 3 0 0 0 4 0l4-4a3 3 0 0 0-4-4l-1 1"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;

function splitTiles(group) {
  const suit = group.at(-1);
  return [...group.slice(0, -1)].map(rank => rank + suit);
}

function physical(code) {
  const offset = suitOffsets[code[1]];
  const rank = Number(code[0]);
  return 4 * (offset + (rank || 5) - 1) + (rank ? 1 : 0);
}

function pairIndex(code) {
  const normal = code.replace('0', '5');
  if (normal[0] === '5') return 'free';
  return mirrorPairs.findIndex(pair => pair.includes(normal.replace(/[ps]/, 'm')));
}

function face(code, { matches, won, extra, decorative } = {}) {
  const labels = [
    matches === true || matches === 'free' && pairIndex(code) === 'free' ? `data-pair="${pairIndex(code)}"` : '',
    won ? 'data-winning' : '',
    extra ? 'data-extra' : ''
  ].filter(Boolean).join(' ');
  return labels ? `<span class="ly-book-face" ${labels}>${tile(physical(code), { decorative })}</span>`
    : tile(physical(code), { decorative });
}

function tileRow(groups, { kans = [], matches, won } = {}) {
  return `<div class="ly-book-tiles">${groups.map((group, index) => {
    const isKan = kans.includes(index);
    const winningIndex = index === 1 && won ? splitTiles(group).indexOf(won) : -1;
    return `<span class="ly-book-set${isKan ? ' ly-book-set-kan' : ''}">
      <span class="ly-book-set-tiles">${splitTiles(group).map((code, spot) => face(code, {
        matches, won: Boolean(won) && spot === winningIndex, extra: isKan && spot === 3
      })).join('')}</span>
      ${isKan ? '<span class="ly-book-kan-label">杠</span>' : ''}
    </span>`;
  }).join('')}</div>`;
}

function renderHand(groups, caption, first, free) {
  const kans = groups.flatMap((group, index) => group.length === 5 ? [index] : []);
  return `<figure class="ly-book-hand${first ? ' ly-book-hand-first' : ''}">
    ${first ? '<div class="ly-book-hand-label" data-hand-label>听牌 · 13 张</div>' : ''}
    <div${first ? ' data-first-hand' : ''}>${tileRow(groups, { kans, matches: free ? 'free' : false })}</div>
    <figcaption>${escape(caption)}</figcaption>
  </figure>`;
}

function renderChoice(print) {
  return `<div class="ly-book-choices">
    ${print ? '' : '<div class="ly-book-select-hint"><h3>荣和得点对照</h3><span>选择和牌张查看明细</span></div>'}
    <div class="ly-book-options">
      ${choice.map((item, index) => {
        const label = `${face(item.tile, { decorative: true })}<span class="ly-book-option-label"><span>${item.title}</span><strong>${item.points}</strong></span>`;
        return print ? `<div class="ly-book-print-choice"><div>${label}</div><p>${item.yaku}</p><p>${item.detail}</p></div>`
          : `<button type="button" class="ly-book-option" data-choice="${index}" aria-pressed="false">${label}<span class="ly-book-option-check" aria-hidden="true"></span></button>`;
      }).join('')}
    </div>
    ${print ? '' : '<div class="ly-book-payoff" data-payoff aria-live="polite" aria-atomic="true"></div>'}
    ${print
      ? `<div class="ly-book-open-check"><h3>副露对照 · 吃入一副四五六索</h3>
          ${choice.map((item, index) => `<p><strong>${item.title}　</strong>${openHand[index]}</p>`).join('')}</div>`
      : '<details class="ly-book-open-check" data-open-check hidden><summary>副露对照 · 吃入一副四五六索</summary><p data-open-payoff aria-live="polite"></p></details>'}
    <p class="ly-book-note">${choiceNote}</p>
  </div>`;
}

function pairRows(suit) {
  return mirrorPairs.map(pair => {
    const codes = pair.map(code => code.replace('m', suit));
    return `<div class="ly-book-pair">
      ${face(codes[0], { matches: true })}
      <span class="ly-book-pair-line" aria-hidden="true"></span>
      ${face(codes[1], { matches: true })}
    </div>`;
  }).join('');
}

function renderMirror(print) {
  return `<figure class="ly-book-mirror">
    <div class="ly-book-mirror-head">
      <strong>数牌与字牌</strong>
      ${print ? '' : `<div class="ly-book-segment" role="group" aria-label="选择数牌花色">
        ${Object.entries(suitNames).map(([suit, label]) => `<button type="button" data-suit="${suit}" aria-pressed="${suit === 'm'}">${label}</button>`).join('')}
      </div>`}
    </div>
    <div class="ly-book-pairs" data-pairs>${pairRows('m')}</div>
    <figcaption>${print ? mirrorText : mirrorText.replace('，图以万子为例','')}</figcaption>
  </figure>`;
}

function renderExamples(start, end, print) {
  return `<div class="ly-book-examples">
    ${examples.slice(start, end).map(example => `<figure class="ly-book-example">
      <header>
        <span class="ly-book-example-letter" aria-label="牌例 ${example.key}">${example.key}</span>
        <h3>${escape(example.title)}</h3>
        ${example.kans && !print ? '<button type="button" class="ly-book-count" data-count aria-pressed="false">按镜像计数</button>' : ''}
      </header>
      ${tileRow(example.tiles, { kans: example.kans, matches: true })}
      ${example.kans && !print ? '<p class="ly-book-counter" data-counter hidden aria-live="polite">每杠扣除一张，按 14 张核验。宝牌仍按实牌数计算。</p>' : ''}
      <figcaption>${escape(example.text)}</figcaption>
    </figure>`).join('')}
  </div>`;
}

function diagram(rows, caption) {
  return `<figure class="ly-book-diagram">
    <div class="ly-book-illustrations">
      ${rows.map(([label, ...groups]) => `<div class="ly-book-illustration">
        <strong>${escape(label)}</strong>
        <div>${groups.map((group, i) => `${i ? `<span class="ly-book-operator">${i === 1 && groups.length === 3 ? '+' : '→'}</span>` : ''}
          <span class="ly-book-set-tiles">${splitTiles(group).map(code => face(code)).join('')}</span>`).join('')}</div>
      </div>`).join('')}
    </div>
    <figcaption>${escape(caption)}</figcaption>
  </figure>`;
}

function heading(label) {
  const [number, name] = label.split('　');
  return name ? `<h3><span class="ly-book-clause">${escape(number)}</span>　${escape(name)}</h3>`
    : `<h3>${escape(label)}</h3>`;
}

// The text remains usable in the printed book and when read aloud.
function references(text, print) {
  if (print) return escape(text);
  return escape(text).replace(/第 (\d+)(?:\.(\d+))? (章|条)/g, (name, ch, part) => {
    const target = chapters[Number(ch) - 1];
    if (!target) return name;
    const block = part ? target.blocks.findIndex(([, title]) =>
      typeof title === 'string' && title.startsWith(`${ch}.${part}　`)) : -1;
    return `<button type="button" class="ly-book-ref" data-to="${target.id}" data-position="${block}">${name}</button>`;
  });
}

function renderBlock(block, chapter, print) {
  const [type, value, context] = block;
  switch (type) {
    case 'hand': return renderHand(value, context, chapter.id === 'first', chapter.id === 'mirror');
    case 'diagram': return diagram(value, context);
    case 'h': return heading(value);
    case 'p': return `<p>${references(value, print)}</p>`;
    case 'tip': return `<aside class="ly-book-tip">${heading(value)}<p>${references(context, print)}</p></aside>`;
    case 'formula': return `<p class="ly-book-formula">${escape(value)}</p>`;
    case 'choice': return renderChoice(print);
    case 'mirror': return renderMirror(print);
    case 'examples': return renderExamples(value, context, print);
    case 'table': return `<div class="ly-book-table-wrap"><table><thead><tr>${value.map(name =>
      `<th scope="col">${escape(name)}</th>`).join('')}</tr></thead><tbody>${context.map(row =>
      `<tr><th scope="row">${escape(row[0])}</th>${row.slice(1).map(cell =>
        `<td>${references(cell, print)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    default: return '';
  }
}

function chapterEnd(index) {
  const link = (to, label) => chapters[to] ? `<button type="button" data-to="${chapters[to].id}"><span>${label}</span>${chapters[to].title}</button>` : '<span></span>';
  return `<footer class="ly-book-chapter-end">${link(index-1, '上一章')}<span>${folio(index)} / ${chapters.length}</span>${link(index+1, '下一章')}</footer>`;
}

function renderArticle(chapter, index, print = false) {
  const appendix = chapter.blocks.length;
  return `<article class="ly-book-article" data-chapter-id="${chapter.id}" aria-labelledby="ly-book-${print ? 'print-' : ''}${chapter.id}">
    <header class="ly-book-chapter-head" data-block="-1">
      <div class="ly-book-mast">
        <div class="ly-book-folio">${escape(chapter.group)}<span></span>第 ${index + 1} 章</div>
        <h2 id="ly-book-${print ? 'print-' : ''}${chapter.id}" tabindex="-1">${escape(chapter.title)}</h2>
      </div>
      <p class="ly-book-lead">${references(chapter.lead, print)}</p>
    </header>
    ${chapter.blocks.map((block, blockIndex) =>
      `<div class="ly-book-block" data-block="${blockIndex}">${renderBlock(block, chapter, print)}</div>`).join('')}
    ${chapter.id === 'payments' ? `<div class="ly-book-block ly-book-paytable" data-block="${appendix}">
      <h3>点数速查</h3>${renderBlock(['table', ...paymentTable], chapter, print)}
      <p class="ly-book-note">${paymentNote}</p></div>` : ''}
    ${chapter.id === 'ranking' ? `<div class="ly-book-block ly-book-puzzle" data-block="${appendix}">
      ${print ? `<h3>附例　门前与副露对照</h3><p>${backNote}</p><p>${backAnswer}</p>`
        : `<details><summary>附例　门前与副露对照</summary><p>${references(backNote, false)}</p>
           ${tileRow(chapters[0].blocks[0][1])}
           <details><summary>判定与得点</summary><p>${backAnswer}</p></details></details>`}
    </div>` : ''}
    ${print ? '' : chapterEnd(index)}
  </article>`;
}

function searchBlocks(chapter) {
  const blocks = chapter.blocks.map((block, index) => {
    const [type, value, context] = block;
    switch (type) {
      case 'diagram': return [context, ...value.map(([label, ...sets]) =>
        [label, ...sets.flatMap(set => splitTiles(set).map(code => tileLabel(physical(code))))].join(' '))];
      case 'hand': return [context, ...value.flatMap(group => splitTiles(group).map(code => tileLabel(physical(code))))];
      case 'table': return [...value, ...context.map(row => row.join(' · '))];
      case 'choice': return [...choice.map(item => `${item.title} ${item.points} ${item.yaku} ${item.detail}`), ...openHand, choiceNote];
      case 'mirror': return [mirrorText, ...mirrorPairs.map(pair => pair.map(code => tileLabel(physical(code))).join('与'))];
      case 'examples': return examples.slice(value, context).map(example => `牌例 ${example.key} · ${example.title}。 ${example.text}`);
      default: return [value, context].filter(Boolean);
    }
  });
  if (chapter.id === 'payments') blocks.push(['点数速查', paymentNote, ...paymentTable[1].map(row => row.join(' · '))]);
  if (chapter.id === 'ranking') blocks.push([backNote, backAnswer]);
  return [[chapter.short, chapter.title, chapter.lead, chapter.id === 'payments' ? '谁付多少' : ''], ...blocks];
}

const searchable = chapters.map(chapter => searchBlocks(chapter).flatMap((block, index) =>
  block.map(line => ({ line, normalized: words(line), block: index - 1 }))));

function search(query) {
  const normalized = words(query.trim());
  const clause = normalized.match(/^(?:第\s*)?(\d+)\.(\d+)\s*(?:条)?$/);
  if (clause) {
    const index = Number(clause[1]) - 1;
    const chapter = chapters[index];
    const prefix = `${index + 1}.${clause[2]}　`;
    const block = chapter?.blocks.findIndex(([, title]) =>
      typeof title === 'string' && title.startsWith(prefix));
    return block >= 0 ? [{ chapter, index, block, snippet: chapter.blocks[block][1] }] : [];
  }
  const terms = normalized.split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return searchable.flatMap((entries, index) => {
    if (!terms.every(term => entries.some(entry => entry.normalized.includes(term)))) return [];
    const score = entry => terms.filter(term => entry.normalized.includes(term)).length;
    const ranked = entries.filter(entry => score(entry)).sort((first, second) => score(second) - score(first));
    const best = ranked[0];
    const start = Math.max(0, best.normalized.indexOf(terms.find(term => best.normalized.includes(term))) - 16);
    const snippet = (start ? '…' : '') + best.line.slice(start, start + 86) + (best.line.length > start + 86 ? '…' : '');
    return [{ chapter: chapters[index], index, block: best.block, snippet }];
  });
}

function readerMarkup({ standalone, online, play, id }) {
  return `<div class="ly-book-frame">
    <button type="button" class="ly-book-drawer-backdrop" data-book-action="dismiss-drawer" tabindex="-1" aria-label="关闭目录" hidden></button>
    <aside class="ly-book-rail" id="${id}-menu">
      <div class="ly-book-binding">
        <button type="button" class="ly-book-drawer-close" data-book-action="dismiss-drawer" aria-label="关闭目录">${icon('close')}</button>
        <div class="ly-book-brand"><h1 id="${id}-title"><span class="ly-book-sr">${bookTitle}规则书</span><span class="ly-book-brand-ink" aria-hidden="true"></span></h1><img src="${escape(asset('crest.svg'))}" alt="" width="22" height="35" /></div>
        <div class="ly-book-binding-caption"><span>规则书</span><small>${edition.split(" · ")[1]}</small></div>
      </div>
      <nav aria-label="规则目录" class="ly-book-nav">
        ${groups.map(group => `<section>
          <h2>${escape(group)}</h2>
          ${chapters.map((chapter, index) => chapter.group === group ?
            `<button type="button" data-book-chapter="${chapter.id}"><span class="ly-book-nav-num">${folio(index)}</span><span>${escape(chapter.short)}</span></button>` : '').join('')}
        </section>`).join('')}
      </nav>
      ${play ? '<div class="ly-book-rail-bottom"><button type="button" class="ly-book-play" data-book-action="play">单人练习</button></div>' : ''}
    </aside>
    <div class="ly-book-leaf">
      <header class="ly-book-bar">
        <button type="button" class="ly-book-menu" data-book-action="menu" aria-controls="${id}-menu" aria-expanded="false">${icon('menu')}<span>目录</span></button>
        <span class="ly-book-bar-title">${bookTitle}<b> / </b><span>四人麻将规则书</span></span>
        <div class="ly-book-tools">
          <button type="button" data-book-action="search" aria-label="查找规则" aria-controls="${id}-search" aria-expanded="false">${icon('search')}<span>查找规则</span></button>
          ${online ? `<button type="button" data-book-action="share" aria-label="复制本章链接" title="复制本章链接">${icon('link')}<span class="ly-book-tool-wide">链接</span></button>
            <a href="./liangyi-rules.pdf" download aria-label="下载 PDF 规则书" title="下载 PDF 规则书">${icon('pdf')}<span class="ly-book-tool-wide">PDF</span></a>`
            : `<button type="button" data-book-action="print" aria-label="打印全书" title="打印全书">${icon('print')}<span>打印</span></button>`}
          ${standalone ? (online ? '<a class="ly-book-return" href="./index.html">返回牌桌</a>' : '')
            : `<button type="button" class="ly-book-close" data-book-action="close" aria-label="关闭规则书" title="关闭规则书">${icon('close')}</button>`}
        </div>
      </header>
      <section class="ly-book-search" id="${id}-search" aria-label="查找规则" hidden>
        <div class="ly-book-search-form">
          ${icon('search')}
          <label class="ly-book-sr" for="${id}-query">查找规则</label>
          <input type="search" id="${id}-query" placeholder="查找规则或条号" autocomplete="off">
          <button type="button" data-book-action="dismiss-search">收起</button>
        </div>
        <p class="ly-book-search-status" aria-live="polite">可查役名、条号或点数</p>
        <ol class="ly-book-search-results"></ol>
      </section>
      <div class="ly-book-paper" data-paper tabindex="-1" role="region"></div>
      <p class="ly-book-toast" role="status" hidden></p>
    </div>
  </div>`;
}

let readerCount = 0;
export function openBook(host, { chapter = 'first', onClose, onPlay, playSound, reducedMotion, standalone = false, handSnapshot } = {}) {
  const doc = host.ownerDocument;
  const win = doc.defaultView;
  const priorFocus = doc.activeElement;
  const online = ['http:', 'https:'].includes(win.location.protocol);
  const root = doc.createElement(standalone ? 'section' : 'dialog');
  const id = 'ly-book-' + ++readerCount;
  root.className = 'ly-book-reader';
  root.lang = 'zh-CN';
  root.setAttribute('aria-labelledby', id + '-title');
  if (standalone) root.classList.add('ly-book-standalone');
  else root.setAttribute('aria-modal', 'true');
  if (reducedMotion) root.classList.add('ly-book-reduced');
  root.innerHTML = readerMarkup({ standalone, online, play: typeof onPlay === 'function', id });

  const paper = root.querySelector('[data-paper]');
  const menu = root.querySelector('[data-book-action="menu"]');
  const rail = root.querySelector('.ly-book-rail');
  const leaf = root.querySelector('.ly-book-leaf');
  const curtain = root.querySelector('.ly-book-drawer-backdrop');
  const searchPanel = root.querySelector('.ly-book-search');
  const searchButton = root.querySelector('[data-book-action="search"]');
  const query = root.querySelector('input');
  const results = root.querySelector('.ly-book-search-results');
  const searchStatus = root.querySelector('.ly-book-search-status');
  const toast = root.querySelector('.ly-book-toast');
  const navButtons = [...root.querySelectorAll('[data-book-chapter]')];
  const positions = new Map();
  const media = win.matchMedia?.('(max-width: 790px)');
  let liveHand = !standalone && handSnapshot ? renderHandSnapshot(doc, handSnapshot) : null;
  handSnapshot = null;
  let current, chosen, printBook, toastTimer;
  let nativeModal = false;
  let closed = false;

  function goTo(chapterId, { focus = false, block } = {}) {
    const entry = byId.get(chapterId) || byId.get('first');
    const sameChapter = current === entry.chapter.id;
    if (current) positions.set(current, paper.scrollTop);
    if (!sameChapter) {
      current = entry.chapter.id;
      for (const button of navButtons) {
        if (button.dataset.bookChapter === current) button.setAttribute('aria-current', 'page');
        else button.removeAttribute('aria-current');
      }
      paper.innerHTML = renderArticle(entry.chapter, entry.index);
      if (current === 'mirror' && liveHand) paper.querySelector('.ly-book-chapter-head').after(liveHand);
      paper.setAttribute('aria-labelledby', 'ly-book-' + current);
      if (current === 'first' && chosen !== undefined) showChoice(chosen);
      paper.scrollTop = positions.get(current) || 0;
      const active = rail.querySelector('[aria-current]');
      const nav = active.closest('nav');
      if (active.offsetTop < nav.scrollTop || active.offsetTop + active.offsetHeight > nav.scrollTop + nav.clientHeight) {
        nav.scrollTop = active.offsetTop - nav.clientHeight / 2;
      }
      if (standalone) {
        doc.title = entry.chapter.title + ' · ' + bookTitle + '规则书';
        if (online && root.isConnected) {
          const url = new URL(win.location.href);
          url.hash = '';
          url.searchParams.set('rules', current);
          win.history.replaceState(win.history.state, '', url);
        }
      }
    }
    const oldHit = paper.querySelector('[data-book-hit]');
    oldHit?.removeAttribute('data-book-hit');
    let target = paper.querySelector('h2');
    if (block !== undefined && block >= 0) {
      const hit = paper.querySelector(`[data-block="${block}"]`);
      if (hit) {
        hit.setAttribute('data-book-hit', '');
        for (const details of hit.querySelectorAll('details')) details.open = true;
        hit.tabIndex = -1;
        paper.scrollTop += hit.getBoundingClientRect().top - paper.getBoundingClientRect().top - 24;
        target = hit;
      }
    } else if (block === -1 || focus && sameChapter) {
      paper.scrollTop = 0;
    } else if (paper.scrollTop > 0) {
      target = paper;
    }
    if (focus) target.focus({ preventScroll: true });
  }

  function showChoice(index) {
    chosen = index;
    const item = choice[index];
    const start = chapters[0].blocks[0][1];
    const newHand = [...start];
    newHand[1] = index === 0 ? '678m' : '789m';
    for (const button of paper.querySelectorAll('[data-choice]')) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.choice) === index));
    }
    paper.querySelector('[data-first-hand]').innerHTML = tileRow(newHand, { won: item.tile, matches: index === 1 });
    paper.querySelector('[data-hand-label]').textContent = item.title + '荣和 · 14 张';
    const payoff = paper.querySelector('[data-payoff]');
    payoff.innerHTML = `<strong>${escape(item.yaku)}</strong><p>${escape(item.detail)}</p>`;
    payoff.toggleAttribute('data-mirror-win', index === 1);
    paper.querySelector('[data-open-payoff]').textContent = openHand[index];
    paper.querySelector('[data-open-check]').hidden = false;
  }

  function fillSearch() {
    const text = query.value.trim();
    const hits = search(text);
    searchStatus.textContent = text ? (hits.length ? `找到 ${hits.length} 章` : '没有找到相关章节') : '可查役名、条号或点数';
    results.replaceChildren(...hits.map(hit => {
      const item = doc.createElement('li');
      const button = doc.createElement('button');
      const heading = doc.createElement('strong');
      const excerpt = doc.createElement('span');
      button.type = 'button';
      button.dataset.hit = hit.chapter.id;
      button.dataset.blockIndex = String(hit.block);
      heading.textContent = folio(hit.index) + '  ' + hit.chapter.short;
      excerpt.textContent = hit.snippet;
      button.append(heading, excerpt);
      item.append(button);
      return item;
    }));
  }

  function setSearch(open, focus = true) {
    searchPanel.hidden = !open;
    searchButton.setAttribute('aria-expanded', String(open));
    if (open) { fillSearch(); query.focus(); }
    else if (focus) searchButton.focus();
  }

  function setDrawer(open, focus = true) {
    root.classList.toggle('ly-book-drawer-open', open);
    menu.setAttribute('aria-expanded', String(open));
    curtain.hidden = !open;
    rail.inert = Boolean(media?.matches) && !open;
    leaf.inert = open;
    if (open) {
      if (!searchPanel.hidden) setSearch(false, false);
      rail.querySelector('[aria-current]')?.focus();
    } else if (focus) menu.focus();
  }

  function updateMedia() {
    setDrawer(false, Boolean(media?.matches) && rail.contains(doc.activeElement));
  }

  function ensurePrint() {
    if (closed || printBook) return;
    printBook = doc.createElement('div');
    printBook.className = 'ly-book-print';
    printBook.lang = 'zh-CN';
    printBook.innerHTML = `<header class="ly-book-print-cover"><img src="${escape(asset('daylight.webp'))}" alt="">
      <div><h1>${bookTitle}</h1><p>${blurb}</p><small>${edition.split(" · ")[1]}</small></div>
    </header>` + chapters.map((item, index) => renderArticle(item, index, true)).join('');
    doc.body.append(printBook);
  }

  async function copyLink() {
    const url = new URL(win.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('rules', current);
    try {
      await win.navigator.clipboard.writeText(url.href);
      if (closed) return;
      toast.textContent = '已复制本章链接';
      toast.hidden = false;
      win.clearTimeout(toastTimer);
      toastTimer = win.setTimeout(() => { toast.hidden = true; }, 2500);
    } catch {
      if (closed) return;
      const field = doc.createElement('input');
      field.readOnly = true;
      field.value = url.href;
      field.setAttribute('aria-label', '本章链接');
      const label = doc.createElement('span');
      label.textContent = '本章链接';
      toast.replaceChildren(label, field);
      toast.hidden = false;
      field.focus();
      field.select();
    }
  }

  function close() {
    if (closed) return;
    closed = true;
    win.removeEventListener('beforeprint', ensurePrint);
    media?.removeEventListener('change', updateMedia);
    win.clearTimeout(toastTimer);
    if (nativeModal && root.open) root.close();
    liveHand?.remove();
    liveHand = null;
    root.remove();
    printBook?.remove();
    onClose?.();
    if (priorFocus?.isConnected && (doc.activeElement === doc.body || doc.activeElement === root)) {
      priorFocus.focus({ preventScroll: true });
    }
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (event.target === root && !standalone) return close();
    if (!button) return;
    if (button.dataset.bookChapter) {
      setDrawer(false, false);
      setSearch(false, false);
      goTo(button.dataset.bookChapter, { focus: true });
    } else if (button.dataset.to) {
      setSearch(false, false);
      goTo(button.dataset.to, { focus: true, block: Number(button.dataset.position ?? -1) });
    } else if (button.dataset.hit) {
      setSearch(false, false);
      goTo(button.dataset.hit, { focus: true, block: Number(button.dataset.blockIndex) });
    } else if ('choice' in button.dataset) {
      showChoice(Number(button.dataset.choice));
    } else if (button.dataset.suit) {
      const mirror = button.closest('figure');
      for (const option of mirror.querySelectorAll('[data-suit]')) {
        option.setAttribute('aria-pressed', String(option === button));
      }
      mirror.querySelector('[data-pairs]').innerHTML = pairRows(button.dataset.suit);
    } else if ('count' in button.dataset) {
      const example = button.closest('figure');
      const counting = example.toggleAttribute('data-counting');
      button.setAttribute('aria-pressed', String(counting));
      example.querySelector('[data-counter]').hidden = !counting;
      button.textContent = counting ? '按实牌计数' : '按镜像计数';
    } else {
      switch (button.dataset.bookAction) {
        case 'close': close(); return;
        case 'play': close(); onPlay?.(); return;
        case 'menu': setDrawer(!root.classList.contains('ly-book-drawer-open')); break;
        case 'dismiss-drawer': setDrawer(false); break;
        case 'search': setSearch(searchPanel.hidden); break;
        case 'dismiss-search': setSearch(false); break;
        case 'share': copyLink(); break;
        case 'print': ensurePrint(); win.print(); break;
        default: return;
      }
    }
    playSound?.('click');
  });

  query.addEventListener('input', fillSearch);
  query.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === 'ArrowDown') && !event.isComposing) {
      const first = results.querySelector('button');
      if (!first) return;
      event.preventDefault();
      if (event.key === 'ArrowDown') first.focus();
      else first.click();
    }
  });

  root.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (!searchPanel.hidden) setSearch(false);
      else if (root.classList.contains('ly-book-drawer-open')) setDrawer(false);
      else if (!standalone) close();
      else return;
      event.stopPropagation();
      event.preventDefault();
    }
    const drawerOpen = root.classList.contains('ly-book-drawer-open');
    if (event.key === 'Tab' && (drawerOpen || !standalone && !nativeModal)) {
      const focusable = [...root.querySelectorAll('button, a[href], input, summary')].filter(node =>
        node.tabIndex >= 0 && !node.disabled && !node.closest('[hidden]') &&
        !(rail.inert && rail.contains(node)) && (!drawerOpen || rail.contains(node)) &&
        win.getComputedStyle(node).display !== 'none');
      const atStart = doc.activeElement === focusable[0];
      const atEnd = doc.activeElement === focusable.at(-1);
      if (event.shiftKey ? atStart : atEnd) {
        event.preventDefault();
        (event.shiftKey ? focusable.at(-1) : focusable[0])?.focus();
      }
    }
  });

  root.addEventListener('cancel', event => {
    event.preventDefault();
    close();
  });
  goTo(chapter);
  host.append(root);
  if (!standalone) {
    if (typeof root.showModal === 'function') {
      root.showModal();
      nativeModal = true;
    } else {
      root.setAttribute('open', '');
    }
    paper.querySelector('h2').focus({ preventScroll: true });
  }
  updateMedia();
  media?.addEventListener('change', updateMedia);
  win.addEventListener('beforeprint', ensurePrint);
  return { close };
}

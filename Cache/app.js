/* ==========================================================================
   CacheLab 缓存练习器 · 直接映射 / 相连映射 / 组相连映射
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'cachelab.state.v1';

  const DEFAULT_SETTINGS = Object.freeze({
    blocks: 6,
    wordsPerBlock: 2,
    ways: 2,
    k: 5,
    count: 13
  });

  const SAMPLE_ADDRESSES = Object.freeze([
    '604', '608', '618', '62C', '6F0', '6F4',
    '608', '604', '618', '62C', '64C', '6F4', '640'
  ]);

  const LIMITS = Object.freeze({
    blocks: { min: 2, max: 8 },
    wordsPerBlock: { min: 1, max: 4 },
    ways: { min: 2, max: 8 },
    k: { min: 1, max: 8 },
    count: { min: 4, max: 16 }
  });

  const MODE_META = Object.freeze({
    direct: { name: '直接映射', en: 'Direct Mapping', shortEn: 'Direct' },
    assoc: { name: '相连映射', en: 'Associative Mapping', shortEn: 'Associative' },
    setassoc: { name: '组相连映射', en: 'Set-Associative Mapping', shortEn: 'Set-Associative' }
  });

  const ICONS = {
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 5.5v15M8.5 7.5h7M8.5 11h5"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.7-3.8M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.7 3.8M20 20v-4h-4"/>',
    home: '<path d="M3 10.8 12 3l9 7.8"/><path d="M5.5 9.5V20h13V9.5"/>',
    sample: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4M9 11h7M9 15h7M9 19h4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 6.8"/>',
    reset: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    grip: '<circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>'
  };

  function icon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function range(start, end) {
    const out = [];
    for (let i = start; i <= end; i += 1) out.push(i);
    return out;
  }

  function clampInt(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, Math.round(n)));
  }

  function randomInt(min, max) {
    const span = max - min + 1;
    const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
    if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
      const limit = Math.floor(0x100000000 / span) * span;
      const buf = new Uint32Array(1);
      let value = 0;
      do {
        cryptoObj.getRandomValues(buf);
        value = buf[0];
      } while (value >= limit);
      return min + (value % span);
    }
    return min + Math.floor(Math.random() * span);
  }

  function pickRandom(list) {
    return list[randomInt(0, list.length - 1)];
  }

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = randomInt(0, i);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /* ------------------------------------------------------------------------
     Settings, cache geometry, simulation
     ------------------------------------------------------------------------ */

  function normalizeSettings(candidate) {
    const raw = candidate && typeof candidate === 'object' ? candidate : {};
    return {
      blocks: clampInt(raw.blocks, LIMITS.blocks.min, LIMITS.blocks.max, DEFAULT_SETTINGS.blocks),
      wordsPerBlock: clampInt(raw.wordsPerBlock, LIMITS.wordsPerBlock.min, LIMITS.wordsPerBlock.max, DEFAULT_SETTINGS.wordsPerBlock),
      ways: clampInt(raw.ways, LIMITS.ways.min, LIMITS.ways.max, DEFAULT_SETTINGS.ways),
      k: clampInt(raw.k, LIMITS.k.min, LIMITS.k.max, DEFAULT_SETTINGS.k),
      count: clampInt(raw.count, LIMITS.count.min, LIMITS.count.max, DEFAULT_SETTINGS.count)
    };
  }

  function getValidWays(blocks) {
    const out = [];
    for (let ways = 2; ways < blocks; ways += 1) {
      if (blocks % ways === 0) out.push(ways);
    }
    return out;
  }

  function normalizeDraftWays(draft) {
    const valid = getValidWays(draft.blocks);
    if (valid.length && !valid.includes(draft.ways)) draft.ways = valid[0];
    return valid;
  }

  function deriveConfig(settings, requestedMode) {
    const blocks = settings.blocks;
    const words = settings.wordsPerBlock;
    const valid = getValidWays(blocks);
    let mode = requestedMode;
    let ways;
    let sets;

    if (mode === 'assoc') {
      ways = blocks;
      sets = 1;
    } else if (mode === 'setassoc' && valid.length) {
      ways = valid.includes(settings.ways) ? settings.ways : valid[0];
      sets = blocks / ways;
    } else if (mode === 'direct') {
      ways = 1;
      sets = blocks;
    } else {
      mode = 'assoc';
      ways = blocks;
      sets = 1;
    }

    return {
      mode,
      blocks,
      words,
      ways,
      sets,
      rows: blocks * words,
      k: settings.k,
      count: settings.count,
      lru: mode !== 'direct'
    };
  }

  function hex3(value) {
    return value.toString(16).toUpperCase().padStart(3, '0');
  }

  function blockInfo(address, wordsPerBlock) {
    const byte = parseInt(address, 16);
    const wordIndex = Math.floor(byte / 4);
    return {
      byte,
      wordIndex,
      block: Math.floor(wordIndex / wordsPerBlock),
      offset: wordIndex % wordsPerBlock
    };
  }

  function blockWordAddresses(block, wordsPerBlock) {
    const wordSize = 4;
    const base = block * wordsPerBlock * wordSize;
    const out = [];
    for (let offset = 0; offset < wordsPerBlock; offset += 1) {
      out.push(hex3(base + offset * wordSize));
    }
    return out;
  }

  function buildTableRows(cfg) {
    const rows = [];
    for (let set = 0; set < cfg.sets; set += 1) {
      for (let way = 0; way < cfg.ways; way += 1) {
        for (let word = 0; word < cfg.words; word += 1) {
          rows.push({ set, way, word, index: rows.length });
        }
      }
    }
    return rows;
  }

  function rowPrimaryLabel(cfg, row) {
    if (cfg.mode === 'direct') return `Line ${row.set}`;
    if (cfg.mode === 'assoc') return `Way ${row.way}`;
    return `Set ${row.set} · Way ${row.way}`;
  }

  function simulate(settings, mode, addresses) {
    const cfg = deriveConfig(settings, mode);
    const sets = Array.from({ length: cfg.sets }, () => []);
    let hits = 0;
    let misses = 0;
    const passHits = [];
    const passMisses = [];
    const passSnapshots = [];

    for (let pass = 0; pass < cfg.k; pass += 1) {
      let passHit = 0;
      let passMiss = 0;
      for (const address of addresses) {
        const info = blockInfo(address, cfg.words);
        const setIndex = info.block % cfg.sets;
        const stack = sets[setIndex];
        const pos = stack.indexOf(info.block);
        if (pos >= 0) {
          hits += 1;
          passHit += 1;
          stack.splice(pos, 1);
          stack.push(info.block);
        } else {
          misses += 1;
          passMiss += 1;
          stack.push(info.block);
          if (stack.length > cfg.ways) stack.shift();
        }
      }
      passHits.push(passHit);
      passMisses.push(passMiss);
      passSnapshots.push(sets.map((stack) => stack
        .slice()
        .reverse()
        .map((block) => blockWordAddresses(block, cfg.words))));
    }

    const expectedSets = sets.map((stack) => stack
      .map((block) => blockWordAddresses(block, cfg.words))
      .sort((a, b) => a.join('|').localeCompare(b.join('|'))));

    return {
      cfg,
      hits,
      misses,
      passHits,
      passMisses,
      passSnapshots,
      expectedSets,
      total: cfg.k * addresses.length
    };
  }

  /* ------------------------------------------------------------------------
     Random problem generation
     ------------------------------------------------------------------------ */

  function generateAddresses(settings, requestedMode) {
    const cfg = deriveConfig(settings, requestedMode);
    const { words: W, blocks: B, sets: S, ways: A, count: N } = cfg;
    const maxBlock = Math.floor(1023 / W);
    const baseBlock = randomInt(64, Math.max(64, Math.min(160, maxBlock - 32)));
    let template = [];
    let pool = [];

    if (cfg.mode === 'direct') {
      // c0 and c1 collide in the same direct-mapped line; d is in another line.
      const c0 = randomInt(0, B - 1);
      const c1 = c0 + B;
      const c2 = c0 + 2 * B;
      let otherSet = randomInt(0, B - 2);
      if (otherSet >= c0) otherSet += 1;
      const d = otherSet;
      template = [d, d, c0, c1, c0, d, c1, c2, d];
      pool = [c0, c1, c2, d];
    } else if (cfg.mode === 'assoc') {
      const rel = shuffle(range(0, 31)).slice(0, B + 1);
      // p0 repeats for a hit; p1..pB force an LRU eviction, then p1 misses.
      template = [rel[0], rel[0]].concat(rel.slice(1), [rel[1]]);
      pool = rel;
    } else {
      const s0 = randomInt(0, S - 1);
      let otherSet = randomInt(0, S - 2);
      if (otherSet >= s0) otherSet += 1;
      const d = otherSet;
      const conflicts = [];
      for (let i = 0; i <= A; i += 1) conflicts.push(s0 + i * S);
      // d repeats for a hit; A+1 conflict blocks force an LRU eviction, then c0 misses.
      template = [d, d].concat(conflicts, [conflicts[0]]);
      pool = [d].concat(conflicts);
    }

    let relativeBlocks;
    if (N <= template.length) {
      relativeBlocks = template.slice(0, N);
    } else {
      relativeBlocks = template.slice();
      while (relativeBlocks.length < N) relativeBlocks.push(pickRandom(pool));
    }

    return relativeBlocks.map((rel) => {
      const block = baseBlock + rel;
      const offset = randomInt(0, W - 1);
      return hex3(block * W * 4 + offset * 4);
    });
  }

  /* ------------------------------------------------------------------------
     State persistence
     ------------------------------------------------------------------------ */

  function loadStoredState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.addresses)) return null;
      const settings = normalizeSettings(parsed.settings);
      if (parsed.addresses.length !== settings.count) return null;
      if (!parsed.addresses.every((addr) => typeof addr === 'string' && /^[0-9A-F]{3}$/.test(addr))) return null;
      let mode = ['direct', 'assoc', 'setassoc'].includes(parsed.mode) ? parsed.mode : 'direct';
      if (mode === 'setassoc' && !getValidWays(settings.blocks).length) mode = 'assoc';
      return {
        settings,
        mode,
        addresses: parsed.addresses.slice(),
        isSample: Boolean(parsed.isSample)
      };
    } catch (error) {
      return null;
    }
  }

  const stored = loadStoredState();
  const state = stored || {
    settings: { ...DEFAULT_SETTINGS },
    mode: 'direct',
    addresses: SAMPLE_ADDRESSES.slice(),
    isSample: true
  };
  state.showAnswer = false;
  normalizeDraftWays(state.settings);

  let modalState = null;
  let draggedValue = '';
  let dropFlashTimer = 0;
  let copyFlashTimer = 0;

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 1,
        settings: state.settings,
        mode: state.mode,
        addresses: state.addresses,
        isSample: state.isSample
      }));
    } catch (error) {
      /* Storage may be unavailable in restricted contexts. */
    }
  }

  /* ------------------------------------------------------------------------
     View templates
     ------------------------------------------------------------------------ */

  function topbarHTML() {
    return `
      <header class="topbar">
        <div class="topbar-inner">
          <a class="brand" href="#" data-action="brand-home" aria-label="CacheLab 缓存练习器">
            <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <span class="brand-text"><strong>缓存练习</strong><small>CACHELAB</small></span>
          </a>
          <div class="topbar-actions">
            <a class="nav-btn nav-portal" href="../index.html" title="返回练习中心首页">${icon('home')} <span>返回首页</span></a>
            <button type="button" class="nav-btn" data-action="open-rules">${icon('book')} <span>规则</span></button>
            <button type="button" class="nav-btn" data-action="open-settings">${icon('sliders')} <span>设置</span></button>
          </div>
        </div>
      </header>`;
  }

  function modeTabsHTML(cfg) {
    const validWays = getValidWays(state.settings.blocks);
    const setAssocDisabled = validWays.length === 0;
    const tabs = ['direct', 'assoc', 'setassoc'].map((mode) => {
      const meta = MODE_META[mode];
      const active = cfg.mode === mode;
      const disabled = mode === 'setassoc' && setAssocDisabled;
      const title = disabled
        ? `当前 Blocks = ${state.settings.blocks} 无法均分为多组，组相连映射暂不可用`
        : `${meta.name} · ${meta.en}`;
      return `
        <button type="button" class="mode-tab mode-${mode} ${active ? 'is-active' : ''}" role="tab" aria-selected="${active}" data-action="set-mode" data-mode="${mode}" ${disabled ? 'disabled' : ''} title="${title}">
          <span class="tab-zh">${meta.name}</span>
          <span class="tab-en">${meta.en}</span>
        </button>`;
    }).join('');

    return `<div class="mode-tabs" role="tablist" aria-label="缓存映射方式">${tabs}</div>`;
  }

  function modeSummaryHTML(cfg) {
    const shape = cfg.mode === 'direct'
      ? `<b>${cfg.blocks}</b> Lines × <b>${cfg.words}</b> Words`
      : cfg.mode === 'assoc'
        ? `<b>${cfg.blocks}</b> Ways × <b>${cfg.words}</b> Words`
        : `<b>${cfg.sets}</b> Sets × <b>${cfg.ways}</b> Ways × <b>${cfg.words}</b> Words`;
    const replace = cfg.mode === 'direct' ? '直接定位 · 无需替换' : 'LRU 替换';
    const validWays = getValidWays(state.settings.blocks);
    const warning = validWays.length === 0
      ? `<span class="summary-warning">Blocks = ${cfg.blocks} 无法均分为多组，组相连映射需改用可整除的 Blocks。</span>`
      : '';
    return `
      <div class="summary-row">
        <span class="spec-chip">${shape}</span>
        <span class="spec-chip">m = <b>${cfg.rows}</b> 行</span>
        <span class="spec-chip">${replace}</span>
        <span class="spec-chip">k = <b>${cfg.k}</b></span>
        <span class="spec-chip">N = <b>${cfg.count}</b></span>
        ${warning}
      </div>`;
  }

  function modePanelHTML(cfg) {
    return `
      <section class="panel mode-panel" aria-label="映射方式与配置">
        <div class="mode-row">
          ${modeTabsHTML(cfg)}
          <div class="mode-actions">
            <button type="button" class="btn btn-ghost btn-compact" data-action="load-sample" title="载入样题地址与配置">${icon('sample')} <span>样题</span></button>
            <button type="button" class="btn btn-ink btn-compact" data-action="new-problem" title="随机生成新的访问序列">${icon('refresh')} <span>New</span></button>
          </div>
        </div>
        ${modeSummaryHTML(cfg)}
      </section>`;
  }

  function chipHTML(address, index) {
    return `
      <div class="addr-chip" draggable="true" data-addr="${address}" role="listitem" title="拖到表格单元格">
        <span class="chip-grip" aria-hidden="true">${icon('grip')}</span>
        <span class="chip-idx">${String(index + 1).padStart(2, '0')}</span>
        <span class="chip-addr">${address}</span>
      </div>`;
  }

  function tracePanelHTML(cfg) {
    const chips = state.addresses.map((address, index) => chipHTML(address, index)).join('');
    return `
      <section class="panel trace-panel" aria-label="地址访问序列">
        <div class="panel-head">
          <div class="panel-title">
            <span class="kicker">ACCESS TRACE</span>
            <h2>访问序列</h2>
            ${state.isSample ? '<span class="mini-tag">样题序列</span>' : '<span class="mini-tag is-random">随机序列</span>'}
          </div>
          <div class="panel-meta">
            <span class="spec-chip">N = <b>${cfg.count}</b> 条指令</span>
            <span class="spec-chip">重复 k = <b>${cfg.k}</b> 次</span>
            <span class="spec-chip accent">总访问 <b>${cfg.k * cfg.count}</b> 次</span>
          </div>
        </div>
        <div class="addr-list" role="list" aria-label="可拖动的地址块">${chips}</div>
        <p class="trace-note">每条指令长 1 Word（4 Bytes）。拖动地址块到表格单元格，或直接输入 3 位 Hex 字地址；表格中的空白表示该位置无效。</p>
      </section>`;
  }

  function tablePanelHTML(cfg) {
    const rows = buildTableRows(cfg);
    let headCells = '<th scope="col" class="corner-head"><span>缓存位置</span><small>Block → Word</small></th>';
    for (let col = 0; col < cfg.k; col += 1) {
      const isLast = col === cfg.k - 1;
      if (isLast) {
        headCells += `<th scope="col" class="pass-head is-last"><span class="pass-title">Pass ${col + 1}</span><span class="pass-note">核对列</span></th>`;
      } else {
        headCells += `
          <th scope="col" class="pass-head has-copy">
            <button type="button" class="pass-copy-btn" data-action="copy-column" data-col="${col}" title="复制 Pass ${col + 1} 到 Pass ${col + 2}" aria-label="复制 Pass ${col + 1} 到右侧 Pass ${col + 2}">
              <span class="pass-title">Pass ${col + 1}</span>
              <span class="pass-copy-hint">复制 ${icon('arrowRight')}</span>
            </button>
          </th>`;
      }
    }

    const bodyRows = rows.map((row) => {
      const primary = rowPrimaryLabel(cfg, row);
      const groupNumber = row.set * cfg.ways + row.way;
      const groupClass = groupNumber % 2 === 1 ? 'group-alt' : '';
      const startClass = row.word === 0 ? 'way-start' : '';
      let cells = '';
      for (let col = 0; col < cfg.k; col += 1) {
        const isLast = col === cfg.k - 1;
        cells += `
          <td class="cache-cell ${isLast ? 'is-last' : ''}">
            <input class="cache-input" type="text" maxlength="3" inputmode="text" autocomplete="off" spellcheck="false" placeholder="—" data-col="${col}" data-row="${row.index}" aria-label="Pass ${col + 1}，${primary}，word ${row.word}" value="">
          </td>`;
      }
      const orderInput = cfg.mode === 'direct'
        ? ''
        : `<input class="order-input" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="–" data-order-row="${row.index}" title="记录访问先后顺序（草稿）" aria-label="${primary} word ${row.word} 访问顺序">`;
      return `
        <tr class="cache-row ${groupClass} ${startClass}" data-row="${row.index}">
          <th scope="row" class="row-head ${cfg.mode === 'direct' ? '' : 'has-order'}">
            <div class="row-head-inner">
              <div class="row-head-text">
                <span class="row-main">${primary}</span>
                <span class="row-word">word ${row.word}</span>
              </div>
              ${orderInput}
            </div>
          </th>
          ${cells}
        </tr>`;
    }).join('');

    const draftRow = (key, label) => {
      const cells = range(0, cfg.k - 1).map((col) => {
        const isLast = col === cfg.k - 1;
        return `
          <td class="draft-cell draft-${key} ${isLast ? 'is-last' : ''}">
            <input class="draft-input draft-${key}-input" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="—" data-draft="${key}" data-col="${col}" aria-label="Pass ${col + 1} ${label} 草稿">
          </td>`;
      }).join('');
      return `
        <tr class="draft-row draft-row-${key}">
          <th scope="row" class="draft-label"><span class="draft-key">${label}</span><span class="draft-sub">草稿</span></th>
          ${cells}
        </tr>`;
    };
    const draftFoot = `${draftRow('hit', 'HIT')}${draftRow('miss', 'MISS')}`;

    const legend = (cfg.mode === 'direct'
      ? '最后一列参与 Check；每行对应一条缓存行中的一个 Word'
      : '最后一列参与 Check；同一 Set 内 Way 的排列顺序不影响判定') + '；行头顺序框与末尾 HIT / MISS 草稿槽仅作记录，不参与 Check';

    return `
      <section class="panel table-panel" aria-label="每轮结束时的缓存内容">
        <div class="panel-head">
          <div class="panel-title">
            <span class="kicker">CACHE CONTENTS</span>
            <h2>每轮结束时的缓存内容</h2>
          </div>
          <div class="table-head-right">
            <div class="table-legend">
              <span class="legend-item"><i class="legend-swatch"></i>空白 = 无效</span>
              <span class="legend-item legend-check"><i class="legend-swatch"></i>核对列</span>
            </div>
            <button type="button" class="answer-toggle ${state.showAnswer ? 'is-active' : ''}" data-action="toggle-cache-answer" data-focus-id="toggle-cache-answer" aria-pressed="${state.showAnswer}" aria-expanded="${state.showAnswer}" aria-controls="cache-answer-panel" title="显示或隐藏正确过程">${icon('eye')} <span>Show Answer</span></button>
          </div>
        </div>
        <p class="table-subnote">${legend}</p>
        <div class="table-scroll">
          <table class="cache-table" style="--k: ${cfg.k}">
            <thead><tr>${headCells}</tr></thead>
            <tbody>${bodyRows}</tbody>
            <tfoot>${draftFoot}</tfoot>
          </table>
        </div>
        <div class="cache-answer-panel" id="cache-answer-panel" ${state.showAnswer ? '' : 'hidden'}>
          ${renderCacheAnswerHTML()}
        </div>
      </section>`;
  }

  function renderCacheAnswerHTML() {
    const expected = simulate(state.settings, state.mode, state.addresses);
    const cfg = expected.cfg;

    const passes = expected.passSnapshots.map((snapshot, passIndex) => {
      let body = '';
      if (cfg.mode === 'direct') {
        for (let line = 0; line < cfg.sets; line += 1) {
          const words = snapshot[line][0] || null;
          body += `
            <div class="flow-slot ${words ? '' : 'is-empty'}">
              <span class="flow-slot-key">Line ${line}</span>
              <span class="flow-slot-words">${words ? words.join(' · ') : '—'}</span>
            </div>`;
        }
      } else {
        for (let set = 0; set < cfg.sets; set += 1) {
          const blocks = snapshot[set];
          const slots = [];
          for (let way = 0; way < cfg.ways; way += 1) {
            const words = blocks[way] || null;
            slots.push(`
              <div class="flow-slot ${words ? '' : 'is-empty'}">
                <span class="flow-order">${words ? way + 1 : '–'}</span>
                <span class="flow-slot-words">${words ? words.join(' · ') : '空'}</span>
              </div>`);
          }
          body += `
            <div class="flow-set">
              ${cfg.mode === 'setassoc' ? `<div class="flow-set-title">Set ${set}</div>` : ''}
              ${slots.join('')}
            </div>`;
        }
      }

      return `
        <article class="flow-pass">
          <div class="flow-pass-head">
            <strong>Pass ${passIndex + 1}</strong>
            <span class="flow-count is-hit">HIT ${expected.passHits[passIndex]}</span>
            <span class="flow-count is-miss">MISS ${expected.passMisses[passIndex]}</span>
          </div>
          <div class="flow-pass-body">${body}</div>
        </article>`;
    }).join('');

    const rate = expected.total > 0 ? ((expected.hits / expected.total) * 100).toFixed(2) : '0.00';
    const orderNote = cfg.mode === 'direct'
      ? '各 Line 在每轮结束时的内容'
      : '各 Way 在每轮结束时的内容；序号 1 = 最近访问（MRU），依次到最久未访问（LRU）';

    return `
      <div class="flow-head">
        <div class="flow-title">
          <span class="answer-kicker">正确过程</span>
          <span class="flow-note">${orderNote}</span>
        </div>
        <span class="flow-total">总计：HIT <b>${expected.hits}</b> · MISS <b>${expected.misses}</b> · 命中率 <b>${rate}%</b></span>
      </div>
      <div class="flow-passes">${passes}</div>`;
  }

  function refreshCacheAnswerDOM() {
    const panel = document.getElementById('cache-answer-panel');
    if (panel) panel.innerHTML = renderCacheAnswerHTML();
  }

  function applyCacheAnswerVisibility() {
    const panel = document.getElementById('cache-answer-panel');
    const button = document.querySelector('[data-focus-id="toggle-cache-answer"]');
    if (panel) panel.hidden = !state.showAnswer;
    if (button) {
      button.classList.toggle('is-active', state.showAnswer);
      button.setAttribute('aria-pressed', String(state.showAnswer));
      button.setAttribute('aria-expanded', String(state.showAnswer));
    }
  }

  function toggleCacheAnswer() {
    state.showAnswer = !state.showAnswer;
    applyCacheAnswerVisibility();
    if (state.showAnswer) refreshCacheAnswerDOM();
  }

  function stepperHTML(key, label, sub, tone) {
    return `
      <div class="answer-field tone-${tone}">
        <div class="field-label">
          <span class="field-key">${label}</span>
          <span class="field-sub">${sub}</span>
        </div>
        <div class="count-stepper">
          <button type="button" class="step-btn" data-action="step-answer" data-key="${key}" data-delta="-1" aria-label="${label} 减 1">−</button>
          <input id="answer-${key}" class="count-input" type="text" inputmode="numeric" maxlength="4" value="0" autocomplete="off" spellcheck="false" aria-label="${label} 数值">
          <button type="button" class="step-btn" data-action="step-answer" data-key="${key}" data-delta="1" aria-label="${label} 加 1">+</button>
        </div>
      </div>`;
  }

  function answerPanelHTML(cfg) {
    return `
      <section class="panel answer-panel" aria-label="命中率作答">
        <div class="panel-head">
          <div class="panel-title">
            <span class="kicker">HIT / MISS</span>
            <h2>命中率作答</h2>
          </div>
          <div class="panel-meta">
            <span class="spec-chip">总访问次数 = k × N = <b>${cfg.k} × ${cfg.count} = ${cfg.k * cfg.count}</b></span>
          </div>
        </div>
        <div class="answer-grid">
          <div class="answer-fields">
            ${stepperHTML('hit', 'HIT', '命中次数', 'hit')}
            ${stepperHTML('miss', 'MISS', '未命中次数', 'miss')}
          </div>
          <div class="rate-box">
            <span class="rate-label">命中率</span>
            <strong class="rate-value" id="rate-value">—</strong>
            <span class="rate-formula" id="rate-formula">HIT ÷ (HIT + MISS)</span>
          </div>
          <div class="answer-actions">
            <button type="button" class="btn btn-check" data-action="check-answer">${icon('check')} <span>Check</span></button>
            <button type="button" class="btn btn-ghost" data-action="reset-attempt">${icon('reset')} <span>Reset</span></button>
          </div>
        </div>
        <div class="feedback-slot" id="feedback" aria-live="polite"></div>
      </section>`;
  }

  function renderApp() {
    const cfg = deriveConfig(state.settings, state.mode);
    state.mode = cfg.mode;
    state.showAnswer = false;
    const app = document.getElementById('app');
    app.innerHTML = `
      ${topbarHTML()}
      <main class="view" id="main" tabindex="-1">
        <header class="page-head">
          <p class="eyebrow">Cache Mapping · 缓存映射练习</p>
          <div class="page-head-row">
            <h1>缓存映射练习</h1>
            <p>分析访问序列在缓存中的命中情况，填写每轮结束时的缓存内容与 HIT / MISS。</p>
          </div>
        </header>
        ${modePanelHTML(cfg)}
        ${tracePanelHTML(cfg)}
        ${tablePanelHTML(cfg)}
        ${answerPanelHTML(cfg)}
      </main>
      <footer class="site-footer">
        <span>CacheLab 缓存练习器 · 直接映射 / 相连映射 / 组相连映射</span>
        <span class="footer-mono">DIRECT · ASSOCIATIVE · SET-ASSOCIATIVE</span>
      </footer>`;
    updateHitRateDisplay();
    document.title = `缓存映射练习 · ${MODE_META[cfg.mode].name} · CacheLab`;
  }

  /* ------------------------------------------------------------------------
     Modals
     ------------------------------------------------------------------------ */

  function selectOptions(min, max, selected, labels) {
    return range(min, max).map((value) => {
      const text = labels && labels[value] ? labels[value] : String(value);
      return `<option value="${value}" ${value === selected ? 'selected' : ''}>${text}</option>`;
    }).join('');
  }

  function settingsModalHTML() {
    const draft = modalState.draft;
    const valid = normalizeDraftWays(draft);
    const hasValid = valid.length > 0;
    const rows = draft.blocks * draft.wordsPerBlock;
    const waysSelect = hasValid
      ? `<select id="modal-ways" data-modal-field="ways" data-focus-id="modal-ways">${selectOptions(0, valid.length - 1, valid.indexOf(draft.ways), Object.fromEntries(valid.map((w, i) => [i, `${w} Ways`])))}</select>`
      : '<select id="modal-ways" disabled><option>不可用</option></select>';
    const setAssocPreview = hasValid
      ? `Sets = ${draft.blocks} ÷ ${draft.ways} = ${draft.blocks / draft.ways}`
      : `Blocks = ${draft.blocks} 无法均分为多组`;

    return `
      <div class="modal-backdrop" data-modal-backdrop>
        <div class="modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-head">
            <div>
              <p class="eyebrow no-rule">SETTINGS</p>
              <h2 id="modal-title">练习设置</h2>
            </div>
            <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭设置">${icon('close')}</button>
          </div>
          <div class="modal-body">
            <div class="form-grid">
              <label class="form-field">
                <span>缓存块数 <b>Blocks</b></span>
                <select id="modal-blocks" data-modal-field="blocks" data-focus-id="modal-blocks">${selectOptions(LIMITS.blocks.min, LIMITS.blocks.max, draft.blocks)}</select>
                <small>2–8 个 Blocks</small>
              </label>
              <label class="form-field">
                <span>每块字数 <b>Words / Block</b></span>
                <select id="modal-words" data-modal-field="wordsPerBlock" data-focus-id="modal-words">${selectOptions(LIMITS.wordsPerBlock.min, LIMITS.wordsPerBlock.max, draft.wordsPerBlock)}</select>
                <small>每个 Block 包含的 Word 数，m = Blocks × Words</small>
              </label>
              <label class="form-field">
                <span>组相联路数 <b>Ways</b></span>
                ${waysSelect}
                <small>${hasValid ? '仅组相连映射使用；必须整除 Blocks 且小于 Blocks' : '当前 Blocks 没有可用的 Ways，请改用 4、6、8 等可整除的 Blocks'}</small>
              </label>
              <label class="form-field">
                <span>重复次数 <b>k</b></span>
                <select id="modal-k" data-modal-field="k" data-focus-id="modal-k">${selectOptions(LIMITS.k.min, LIMITS.k.max, draft.k)}</select>
                <small>访问序列重复执行的轮数，即表格列数</small>
              </label>
              <label class="form-field">
                <span>地址数量 <b>N</b></span>
                <select id="modal-count" data-modal-field="count" data-focus-id="modal-count">${selectOptions(LIMITS.count.min, LIMITS.count.max, draft.count)}</select>
                <small>每轮访问的指令地址个数</small>
              </label>
            </div>

            <div class="config-preview">
              <div><span>表格规模</span><strong>k × m = ${draft.k} × ${rows} = ${draft.k * rows} 格</strong></div>
              <div><span>缓存行数</span><strong>m = ${draft.blocks} × ${draft.wordsPerBlock} = ${rows} 行</strong></div>
              <div><span>组相连结构</span><strong>${setAssocPreview}</strong></div>
            </div>

            ${hasValid ? '' : `<p class="form-warning">Blocks = ${draft.blocks} 无法均分为多组多路（需要 2 ≤ Ways < Blocks 且 Ways 整除 Blocks），因此组相连映射暂时不可用。应用设置后若当前为组相连映射，会自动切换到相连映射。</p>`}
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-ghost" data-action="modal-load-sample">${icon('sample')} <span>载入样题</span></button>
            <div class="modal-foot-right">
              <button type="button" class="btn btn-ghost" data-action="close-modal">取消</button>
              <button type="button" class="btn btn-ink" data-action="modal-apply">应用并重新出题</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  function rulesModalHTML() {
    return `
      <div class="modal-backdrop" data-modal-backdrop>
        <div class="modal rules-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <div class="modal-head">
            <div>
              <p class="eyebrow no-rule">RULES</p>
              <h2 id="modal-title">缓存规则说明</h2>
            </div>
            <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭规则说明" data-autofocus>${icon('close')}</button>
          </div>
          <div class="modal-body rules-body">
            <section>
              <h3>地址与块</h3>
              <p>地址为 3 位 Hex 字节地址，每条指令长 1 Word（4 Bytes）。设每块有 W 个 Word，则块大小为 4W Bytes：</p>
              <div class="formula-row">
                <code>Block = ⌊地址 ÷ (4W)⌋</code>
                <code>Word Offset = (地址 ÷ 4) mod W</code>
              </div>
              <p>块号为 <code>b</code> 的块包含 W 个连续字地址：<code>b·4W, b·4W+4, …, b·4W+4(W−1)</code>。Cache 初始为空；访问某字未命中时，把该字所在整块装入 Cache。</p>
            </section>
            <section>
              <h3>三种映射方式</h3>
              <ul class="rule-list">
                <li><b>直接映射 Direct Mapping</b>：共 B 条 Line，块只能放在 <code>Line = Block mod B</code>；发生冲突时直接替换该 Line 中的旧块。</li>
                <li><b>相连映射 Associative Mapping</b>：整个 Cache 是 1 个 Set，所有 B 个 Way 都可放任意块；满时按 <b>LRU</b> 替换最久未使用的块。</li>
                <li><b>组相连映射 Set-Associative Mapping</b>：B 个 Blocks 分为 <code>Sets = B ÷ Ways</code> 个 Set，每个 Set 有 Ways 个 Way；<code>Set = Block mod Sets</code>，同一 Set 内按 <b>LRU</b> 替换。</li>
              </ul>
            </section>
            <section>
              <h3>表格填写</h3>
              <ul class="rule-list">
                <li>表格有 k 列，第 j 列表示第 j 轮访问全部结束后的 Cache 内容；共有 m = B × W 行。</li>
                <li>每个 Way（直接映射中为每个 Line）占 W 行，对应 <code>word 0 … word W−1</code>；已装入块的 W 个字地址依次填入这 W 行，无效位置留空。</li>
                <li>同一 Set 内各 Way 的排列顺序不影响判定；每个 Way 的 W 个格必须按 <code>word 0, word 1, …</code> 顺序填写完整。</li>
                <li>只有<b>最后一列</b>参与 Check，结果仍按最终回答区的 HIT / MISS 与最后一列判定。地址块可拖动到单元格，也可以直接输入 3 位 Hex（不用区分大小写，空白表示无效）。</li>
                <li>点击 <code>Pass 1 … Pass k−1</code> 表头，可把该列的全部单元格与 HIT / MISS 草稿值复制到右侧一列并覆盖目标列；最后一列 <code>Pass k</code> 为核对列，没有右列可复制。</li>
                <li>每列末尾的 <b>HIT / MISS 草稿槽</b>仅用于分轮记录，不参与 Check。</li>
                <li>相连映射与组相连映射中，每行行头提供<b>访问顺序</b>数字输入框（仅作草稿，不参与 Check）；可记录该 Way 的相对访问先后，例如 1 = 最近访问（MRU）。</li>
                <li>点击表格右上角 <b>Show Answer</b> 可展开正确过程：逐个 Pass 显示缓存内容与当轮 HIT / MISS 次数；相连 / 组相连按 1 = MRU 的顺序列出各 Set 的 Way。</li>
              </ul>
            </section>
            <section>
              <h3>HIT / MISS 与命中率</h3>
              <p>HIT 与 MISS 是 k 轮全部访问的累计次数，总访问次数为 <code>k × N</code>；命中率 = <code>HIT ÷ (HIT + MISS)</code>。Check 同时检查 HIT、MISS 与表格最后一列。</p>
            </section>
          </div>
          <div class="modal-foot">
            <span class="modal-foot-note">修改设置后点击“应用并重新出题”会生成新的随机序列。</span>
            <div class="modal-foot-right">
              <button type="button" class="btn btn-ink" data-action="close-modal">知道了</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  function renderModal(focusId) {
    const root = document.getElementById('modal-root');
    if (!modalState) {
      root.innerHTML = '';
      document.body.classList.remove('modal-open');
      return;
    }
    root.innerHTML = modalState.type === 'settings' ? settingsModalHTML() : rulesModalHTML();
    document.body.classList.add('modal-open');
    const target = focusId ? document.getElementById(focusId) : null;
    if (target && !target.disabled) {
      try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
    } else {
      const auto = root.querySelector('[data-autofocus]') || root.querySelector('.modal select:not(:disabled)') || root.querySelector('.modal .icon-btn');
      if (auto) {
        try { auto.focus({ preventScroll: true }); } catch (error) { auto.focus(); }
      }
    }
  }

  function openSettingsModal() {
    modalState = { type: 'settings', draft: { ...state.settings } };
    renderModal('modal-blocks');
  }

  function openRulesModal() {
    modalState = { type: 'rules' };
    renderModal();
  }

  function closeModal() {
    modalState = null;
    renderModal();
  }

  /* ------------------------------------------------------------------------
     Practice state transitions
     ------------------------------------------------------------------------ */

  function setMode(mode) {
    if (!MODE_META[mode]) return;
    const cfg = deriveConfig(state.settings, mode);
    if (cfg.mode !== mode) return;
    if (state.mode === mode) return;
    state.mode = mode;
    saveState();
    renderApp();
  }

  function newProblem() {
    state.addresses = generateAddresses(state.settings, state.mode);
    state.isSample = false;
    saveState();
    renderApp();
    window.scrollTo(0, 0);
  }

  function loadSample() {
    state.settings = { ...DEFAULT_SETTINGS };
    normalizeDraftWays(state.settings);
    state.mode = 'direct';
    state.addresses = SAMPLE_ADDRESSES.slice();
    state.isSample = true;
    closeModal();
    saveState();
    renderApp();
    window.scrollTo(0, 0);
  }

  function applySettings() {
    if (!modalState || modalState.type !== 'settings') return;
    const draft = modalState.draft;
    const valid = getValidWays(draft.blocks);
    const next = normalizeSettings(draft);
    if (valid.length) {
      next.ways = valid.includes(draft.ways) ? draft.ways : valid[0];
    }
    state.settings = next;
    if (state.mode === 'setassoc' && !valid.length) {
      state.mode = 'assoc';
    }
    state.addresses = generateAddresses(state.settings, state.mode);
    state.isSample = false;
    closeModal();
    saveState();
    renderApp();
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------------------
     Table cells, dragging, HIT / MISS, Check & Reset
     ------------------------------------------------------------------------ */

  function sanitizeHex(value) {
    return String(value || '').toUpperCase().replace(/[^0-9A-F]/g, '').slice(0, 3);
  }

  function normalizeCell(value) {
    const cleaned = sanitizeHex(value);
    if (!cleaned) return '';
    return cleaned.padStart(3, '0');
  }

  function setCellValue(input, value) {
    const normalized = sanitizeHex(value);
    input.value = normalized;
    input.classList.toggle('has-value', normalized.length > 0);
  }

  function clearVerification() {
    const feedback = document.getElementById('feedback');
    if (feedback) feedback.innerHTML = '';
    document.querySelectorAll('.cache-input.is-correct, .cache-input.is-wrong').forEach((input) => {
      input.classList.remove('is-correct', 'is-wrong');
    });
    document.querySelectorAll('.pass-head.is-correct, .pass-head.is-wrong').forEach((head) => {
      head.classList.remove('is-correct', 'is-wrong');
    });
  }

  function clearAllCells() {
    document.querySelectorAll('.cache-input').forEach((input) => {
      input.value = '';
      input.classList.remove('has-value', 'is-correct', 'is-wrong', 'col-copied');
    });
    document.querySelectorAll('.draft-input').forEach((input) => {
      input.value = '';
      input.classList.remove('has-value', 'col-copied');
    });
    document.querySelectorAll('.order-input').forEach((input) => {
      input.value = '';
      input.classList.remove('has-value');
    });
    document.querySelectorAll('.pass-head.is-correct, .pass-head.is-wrong, .pass-head.col-copied').forEach((head) => {
      head.classList.remove('is-correct', 'is-wrong', 'col-copied');
    });
    document.querySelectorAll('.cache-cell.is-dragover').forEach((cell) => cell.classList.remove('is-dragover'));
  }

  function copyColumnToRight(sourceCol) {
    const col = Number(sourceCol);
    const cfg = deriveConfig(state.settings, state.mode);
    if (!Number.isInteger(col) || col < 0 || col >= cfg.k - 1) return;
    const targetCol = col + 1;

    window.clearTimeout(copyFlashTimer);
    document.querySelectorAll('.col-copied').forEach((el) => el.classList.remove('col-copied'));

    document.querySelectorAll(`.cache-input[data-col="${col}"]`).forEach((source) => {
      const target = document.querySelector(`.cache-input[data-col="${targetCol}"][data-row="${source.dataset.row}"]`);
      if (!target) return;
      setCellValue(target, source.value);
      target.classList.remove('is-correct', 'is-wrong');
      target.classList.add('col-copied');
    });

    ['hit', 'miss'].forEach((key) => {
      const source = document.querySelector(`.draft-input[data-draft="${key}"][data-col="${col}"]`);
      const target = document.querySelector(`.draft-input[data-draft="${key}"][data-col="${targetCol}"]`);
      if (!source || !target) return;
      target.value = source.value;
      target.classList.toggle('has-value', source.value.length > 0);
      target.classList.add('col-copied');
    });

    const targetHead = document.querySelectorAll('.pass-head')[targetCol];
    if (targetHead) targetHead.classList.add('col-copied');

    clearVerification();
    copyFlashTimer = window.setTimeout(() => {
      document.querySelectorAll('.col-copied').forEach((el) => el.classList.remove('col-copied'));
    }, 620);
  }

  function readAnswerValue(key) {
    const input = document.getElementById(`answer-${key}`);
    if (!input) return null;
    const raw = input.value.trim();
    if (!/^\d+$/.test(raw)) return null;
    return parseInt(raw, 10);
  }

  function updateHitRateDisplay() {
    const valueEl = document.getElementById('rate-value');
    const formulaEl = document.getElementById('rate-formula');
    if (!valueEl || !formulaEl) return;
    const hit = readAnswerValue('hit');
    const miss = readAnswerValue('miss');
    if (hit === null || miss === null) {
      valueEl.textContent = '—';
      formulaEl.textContent = 'HIT ÷ (HIT + MISS)';
      return;
    }
    const total = hit + miss;
    if (total === 0) {
      valueEl.textContent = '—';
      formulaEl.textContent = 'HIT ÷ (HIT + MISS)';
      return;
    }
    const rate = (hit / total) * 100;
    valueEl.textContent = `${rate.toFixed(2)}%`;
    formulaEl.textContent = `${hit} ÷ ${total}`;
  }

  function resetAttempt() {
    clearAllCells();
    const hitInput = document.getElementById('answer-hit');
    const missInput = document.getElementById('answer-miss');
    if (hitInput) hitInput.value = '0';
    if (missInput) missInput.value = '0';
    clearVerification();
    updateHitRateDisplay();
    state.showAnswer = false;
    applyCacheAnswerVisibility();
  }

  function readGrid(cfg) {
    const grid = Array.from({ length: cfg.k }, () => Array(cfg.rows).fill(''));
    document.querySelectorAll('.cache-input').forEach((input) => {
      const col = Number(input.dataset.col);
      const row = Number(input.dataset.row);
      if (Number.isInteger(col) && Number.isInteger(row) && grid[col] && row >= 0 && row < cfg.rows) {
        grid[col][row] = normalizeCell(input.value);
      }
    });
    return grid;
  }

  function validateLastColumn(cfg, expectedSets, grid) {
    const lastCol = cfg.k - 1;
    for (let set = 0; set < cfg.sets; set += 1) {
      const gotGroups = [];
      for (let way = 0; way < cfg.ways; way += 1) {
        const values = [];
        for (let word = 0; word < cfg.words; word += 1) {
          const rowIndex = (set * cfg.ways + way) * cfg.words + word;
          values.push(grid[lastCol][rowIndex]);
        }
        const emptyCount = values.filter((v) => v === '').length;
        if (emptyCount === values.length) continue;
        if (emptyCount > 0) return false;
        gotGroups.push(values);
      }
      const expected = expectedSets[set];
      if (gotGroups.length !== expected.length) return false;
      const gotKeys = gotGroups.map((group) => group.join('|')).sort();
      const expKeys = expected.map((group) => group.join('|')).sort();
      for (let i = 0; i < gotKeys.length; i += 1) {
        if (gotKeys[i] !== expKeys[i]) return false;
      }
    }
    return true;
  }

  function checkPillHTML(label, ok) {
    return `<span class="check-pill ${ok ? 'is-ok' : 'is-bad'}">${label}<b>${ok ? '✓' : '✗'}</b></span>`;
  }

  function checkAnswer() {
    const expected = simulate(state.settings, state.mode, state.addresses);
    const cfg = expected.cfg;
    const hitValue = readAnswerValue('hit');
    const missValue = readAnswerValue('miss');
    const hitOk = hitValue !== null && hitValue === expected.hits;
    const missOk = missValue !== null && missValue === expected.misses;
    const grid = readGrid(cfg);
    const tableOk = validateLastColumn(cfg, expected.expectedSets, grid);
    const allOk = hitOk && missOk && tableOk;

    document.querySelectorAll('.cache-input.is-correct, .cache-input.is-wrong').forEach((input) => {
      input.classList.remove('is-correct', 'is-wrong');
    });
    document.querySelectorAll('.pass-head.is-correct, .pass-head.is-wrong').forEach((head) => {
      head.classList.remove('is-correct', 'is-wrong');
    });
    const markClass = tableOk ? 'is-correct' : 'is-wrong';
    document.querySelectorAll(`.cache-input[data-col="${cfg.k - 1}"]`).forEach((input) => {
      input.classList.add(markClass);
    });
    document.querySelectorAll('.pass-head.is-last').forEach((head) => head.classList.add(markClass));

    const feedback = document.getElementById('feedback');
    if (!feedback) return;
    const rate = expected.total > 0 ? ((expected.hits / expected.total) * 100).toFixed(2) : '0.00';
    const invalidCounts = hitValue === null || missValue === null;
    const currentSum = hitValue !== null && missValue !== null ? hitValue + missValue : null;

    let extra = '';
    if (!allOk) {
      if (invalidCounts) {
        extra = `<div class="fb-note">HIT 与 MISS 需要填写非负整数。</div>`;
      } else if (currentSum !== expected.total) {
        extra = `<div class="fb-note">当前 HIT + MISS = ${currentSum}，而总访问次数 k × N = ${expected.total}。</div>`;
      }
    }

    feedback.innerHTML = `
      <div class="feedback ${allOk ? 'is-ok' : 'is-bad'}" role="status">
        <span class="fb-icon" aria-hidden="true">${allOk ? '✓' : '!'}</span>
        <div class="fb-content">
          <div class="fb-title">
            <strong>${allOk ? '核对通过' : '核对未通过'}</strong>
            <span class="fb-sep">·</span>
            <span>${allOk ? 'HIT、MISS 与最后一列全部正确。' : '请根据下面三项结果修改后再次 Check。'}</span>
          </div>
          <div class="fb-checks">
            ${checkPillHTML('HIT', hitOk)}
            ${checkPillHTML('MISS', missOk)}
            ${checkPillHTML('最后一列', tableOk)}
          </div>
          ${allOk ? `<div class="fb-note fb-success">命中率 = ${expected.hits} ÷ ${expected.total} = ${rate}%</div>` : extra}
        </div>
      </div>`;
  }

  function stepAnswer(key, delta) {
    const input = document.getElementById(`answer-${key}`);
    if (!input) return;
    const current = readAnswerValue(key);
    const next = Math.max(0, Math.min(9999, (current === null ? 0 : current) + delta));
    input.value = String(next);
    clearVerification();
    updateHitRateDisplay();
  }

  /* ------------------------------------------------------------------------
     Event wiring
     ------------------------------------------------------------------------ */

  function handleAction(actionEl, event) {
    const action = actionEl.dataset.action;
    if (action === 'skip-main') {
      event.preventDefault();
      const main = document.getElementById('main');
      if (main) main.focus();
    } else if (action === 'brand-home') {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (action === 'open-settings') openSettingsModal();
    else if (action === 'open-rules') openRulesModal();
    else if (action === 'close-modal') closeModal();
    else if (action === 'modal-load-sample') loadSample();
    else if (action === 'modal-apply') applySettings();
    else if (action === 'set-mode') setMode(actionEl.dataset.mode);
    else if (action === 'new-problem') newProblem();
    else if (action === 'load-sample') loadSample();
    else if (action === 'step-answer') stepAnswer(actionEl.dataset.key, Number(actionEl.dataset.delta));
    else if (action === 'check-answer') checkAnswer();
    else if (action === 'reset-attempt') resetAttempt();
    else if (action === 'copy-column') copyColumnToRight(actionEl.dataset.col);
    else if (action === 'toggle-cache-answer') toggleCacheAnswer();
  }

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.matches('[data-modal-backdrop]')) {
      closeModal();
      return;
    }
    const actionEl = target.closest('[data-action]');
    if (actionEl) handleAction(actionEl, event);
  });

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.classList.contains('cache-input')) {
      const cleaned = sanitizeHex(target.value);
      if (target.value !== cleaned) target.value = cleaned;
      target.classList.toggle('has-value', cleaned.length > 0);
      clearVerification();
    } else if (target.classList.contains('draft-input')) {
      const cleaned = target.value.replace(/[^0-9]/g, '').slice(0, 4);
      if (target.value !== cleaned) target.value = cleaned;
      target.classList.toggle('has-value', cleaned.length > 0);
    } else if (target.classList.contains('order-input')) {
      const cleaned = target.value.replace(/[^0-9]/g, '').slice(0, 2);
      if (target.value !== cleaned) target.value = cleaned;
      target.classList.toggle('has-value', cleaned.length > 0);
    } else if (target.id === 'answer-hit' || target.id === 'answer-miss') {
      const cleaned = target.value.replace(/[^0-9]/g, '').slice(0, 4);
      if (target.value !== cleaned) target.value = cleaned;
      clearVerification();
      updateHitRateDisplay();
    }
  });

  document.addEventListener('focusout', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.classList.contains('cache-input')) {
      setCellValue(target, normalizeCell(target.value));
    } else if (target.classList.contains('draft-input')) {
      if (target.value.trim() === '') {
        target.value = '';
        target.classList.remove('has-value');
      } else {
        target.value = String(parseInt(target.value, 10));
        target.classList.add('has-value');
      }
    } else if (target.classList.contains('order-input')) {
      if (target.value.trim() === '') {
        target.value = '';
        target.classList.remove('has-value');
      } else {
        target.value = String(parseInt(target.value, 10));
        target.classList.add('has-value');
      }
    } else if (target.id === 'answer-hit' || target.id === 'answer-miss') {
      if (target.value.trim() === '') target.value = '0';
      if (/^\d+$/.test(target.value)) target.value = String(parseInt(target.value, 10));
      updateHitRateDisplay();
    }
  });

  document.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    if (!modalState || modalState.type !== 'settings') return;
    const field = target.dataset.modalField;
    if (!field) return;
    const value = parseInt(target.value, 10);
    if (!Number.isFinite(value)) return;
    if (field === 'blocks') {
      modalState.draft.blocks = clampInt(value, LIMITS.blocks.min, LIMITS.blocks.max, modalState.draft.blocks);
      normalizeDraftWays(modalState.draft);
      renderModal('modal-blocks');
    } else if (field === 'wordsPerBlock') {
      modalState.draft.wordsPerBlock = clampInt(value, LIMITS.wordsPerBlock.min, LIMITS.wordsPerBlock.max, modalState.draft.wordsPerBlock);
      renderModal('modal-words');
    } else if (field === 'ways') {
      const valid = getValidWays(modalState.draft.blocks);
      modalState.draft.ways = valid[value] || valid[0] || modalState.draft.ways;
      renderModal('modal-ways');
    } else if (field === 'k') {
      modalState.draft.k = clampInt(value, LIMITS.k.min, LIMITS.k.max, modalState.draft.k);
      renderModal('modal-k');
    } else if (field === 'count') {
      modalState.draft.count = clampInt(value, LIMITS.count.min, LIMITS.count.max, modalState.draft.count);
      renderModal('modal-count');
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modalState) {
      closeModal();
      event.preventDefault();
      return;
    }
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
      if (event.target.id === 'answer-hit' || event.target.id === 'answer-miss') {
        event.preventDefault();
        checkAnswer();
      }
    }
  });

  /* Drag and drop from address blocks to cache cells */
  document.addEventListener('dragstart', (event) => {
    const chip = event.target instanceof Element ? event.target.closest('.addr-chip') : null;
    if (!chip) return;
    draggedValue = chip.dataset.addr || '';
    chip.classList.add('is-dragging');
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData('text/plain', draggedValue);
    }
  });

  document.addEventListener('dragend', () => {
    draggedValue = '';
    document.querySelectorAll('.addr-chip.is-dragging').forEach((chip) => chip.classList.remove('is-dragging'));
    document.querySelectorAll('.cache-cell.is-dragover').forEach((cell) => cell.classList.remove('is-dragover'));
  });

  document.addEventListener('dragover', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const cell = target ? target.closest('.cache-cell') : null;
    if (!cell) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    document.querySelectorAll('.cache-cell.is-dragover').forEach((other) => {
      if (other !== cell) other.classList.remove('is-dragover');
    });
    cell.classList.add('is-dragover');
  });

  document.addEventListener('dragleave', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const cell = target ? target.closest('.cache-cell') : null;
    if (!cell) return;
    const related = event.relatedTarget;
    if (!(related instanceof Node) || !cell.contains(related)) cell.classList.remove('is-dragover');
  });

  document.addEventListener('drop', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const cell = target ? target.closest('.cache-cell') : null;
    if (!cell) return;
    event.preventDefault();
    const input = cell.querySelector('.cache-input');
    if (!input) return;
    let value = '';
    try {
      value = event.dataTransfer ? event.dataTransfer.getData('text/plain') : '';
    } catch (error) {
      value = '';
    }
    if (!value) value = draggedValue;
    const normalized = sanitizeHex(value);
    cell.classList.remove('is-dragover');
    if (!normalized) return;
    setCellValue(input, normalized.padStart(3, '0'));
    document.querySelectorAll('.cache-cell.just-dropped').forEach((other) => other.classList.remove('just-dropped'));
    void cell.offsetWidth;
    cell.classList.add('just-dropped');
    window.clearTimeout(dropFlashTimer);
    dropFlashTimer = window.setTimeout(() => cell.classList.remove('just-dropped'), 420);
    clearVerification();
  });

  saveState();
  renderApp();

  /* Exposed for console checks / automated tests */
  window.CacheLab = Object.freeze({
    simulate: (settings, mode, addresses) => simulate(normalizeSettings(settings), mode, addresses),
    generateAddresses: (settings, mode) => generateAddresses(normalizeSettings(settings), mode),
    deriveConfig: (settings, mode) => deriveConfig(normalizeSettings(settings), mode),
    getValidWays,
    defaults: { ...DEFAULT_SETTINGS },
    sample: SAMPLE_ADDRESSES.slice()
  });
})();

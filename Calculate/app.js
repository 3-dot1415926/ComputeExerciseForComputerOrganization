/* ==========================================================================
   BitLab 位算 · 计算机组成原理运算练习
   ========================================================================== */

(function () {
  'use strict';

  const N_MIN = 2;
  const N_MAX = 8;
  const DEFAULT_SETTINGS = Object.freeze({ n: 4, signed: false, source: 'random' });
  const STORAGE_KEY = 'bitlab.settings.v1';

  const OP_LABEL = {
    set: 'Set',
    add: 'Add',
    shiftL: 'Shift Left',
    shiftR: 'Shift Right',
    negA: '取补 A',
    negQ: '取补 Q',
    negAQ: '取补 A-Q'
  };

  const OP_CLASS = {
    set: 'op-set',
    add: 'op-add',
    shiftL: 'op-shift-left',
    shiftR: 'op-shift-right',
    negA: 'op-fix',
    negQ: 'op-fix',
    negAQ: 'op-fix'
  };

  const ICONS = {
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowLeft: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    home: '<path d="M3 10.8 12 3l9 7.8"/><path d="M5.5 9.5V20h13V9.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    set: '<path d="M12 3v12M7.5 10.5 12 15l4.5-4.5"/><path d="M5 20h14"/>',
    shiftLeft: '<path d="M5 5v14"/><path d="M19 12H9M13 8l-4 4 4 4"/>',
    shiftRight: '<path d="M19 5v14"/><path d="M5 12h10M11 8l4 4-4 4"/>',
    undo: '<path d="M4 10h9a5.5 5.5 0 0 1 0 11h-2"/><path d="M8 6 4 10l4 4"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 6.8"/>',
    reset: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.7-3.8M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.7 3.8M20 20v-4h-4"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8.2 12.3 2.6 2.6 5-5.4"/>'
  };

  function icon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  /* ------------------------------------------------------------------------
     Small utilities
     ------------------------------------------------------------------------ */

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

  function formatDecimal(value) {
    return value < 0 ? `−${Math.abs(value)}` : String(value);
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

  function toBits(value, width) {
    const mod = 2 ** width;
    const normalized = ((value % mod) + mod) % mod;
    return normalized.toString(2).padStart(width, '0');
  }

  function fromBits(bits, signed) {
    const raw = bits ? parseInt(bits, 2) : 0;
    if (signed && bits && bits[0] === '1') return raw - 2 ** bits.length;
    return raw;
  }

  function groupBits(bits, n) {
    return `${bits[0]} ${bits.slice(1, n + 1)} ${bits.slice(n + 1)}`;
  }

  /* ------------------------------------------------------------------------
     Settings persistence
     ------------------------------------------------------------------------ */

  function normalizeSettings(candidate) {
    const nValue = Number(candidate && candidate.n);
    const n = Number.isInteger(nValue) ? Math.min(N_MAX, Math.max(N_MIN, nValue)) : DEFAULT_SETTINGS.n;
    const signed = candidate && typeof candidate.signed === 'boolean' ? candidate.signed : DEFAULT_SETTINGS.signed;
    const source = candidate && candidate.source === 'custom' ? 'custom' : 'random';
    return { n, signed, source };
  }

  function loadSettings() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      return normalizeSettings(JSON.parse(raw));
    } catch (error) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function persistSettings() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.settings));
    } catch (error) {
      /* Storage can be unavailable in private or restricted contexts. */
    }
  }

  /* ------------------------------------------------------------------------
     Problem generation & answer keys
     ------------------------------------------------------------------------ */

  function generateMul(n, signed) {
    const maxUnsigned = 2 ** n - 1;
    let rawM;
    let rawQ;

    if (!signed) {
      rawM = randomInt(1, maxUnsigned);
      rawQ = randomInt(1, maxUnsigned);
    } else {
      const min = -(2 ** (n - 1));
      const max = 2 ** (n - 1) - 1;
      let valueM;
      let valueQ;
      do {
        valueM = randomInt(min, max);
        valueQ = randomInt(min, max);
      } while (valueM === 0 || valueQ === 0);
      rawM = valueM < 0 ? valueM + 2 ** n : valueM;
      rawQ = valueQ < 0 ? valueQ + 2 ** n : valueQ;
    }

    const mBits = toBits(rawM, n);
    const qBits = toBits(rawQ, n);
    const mValue = fromBits(mBits, signed);
    const qValue = fromBits(qBits, signed);
    const product = mValue * qValue;
    const productLower = toBits(product, 2 * n);
    const target = `0${productLower}`;

    return {
      operands: {
        m: { bits: mBits, value: mValue },
        q: { bits: qBits, value: qValue }
      },
      target,
      answer: { product },
      valid: true,
      invalidReason: ''
    };
  }

  function generateDiv(n, signed) {
    const half = 2 ** (n - 1);
    const maxUnsigned = 2 ** n - 1;
    let rawM;
    let rawQ;
    let quotient;
    let remainder;

    if (!signed) {
      // Keep the divisor within the positive n-bit signed range so an n-bit
      // partial-remainder register is sufficient throughout the division.
      const divisor = randomInt(2, half);
      const dividend = randomInt(divisor, maxUnsigned);
      rawM = divisor;
      rawQ = dividend;
      quotient = Math.floor(dividend / divisor);
      remainder = dividend % divisor;
    } else {
      const min = -half;
      const max = half - 1;
      let x;
      let y;
      do {
        y = randomInt(min, max);
        if (y === 0) continue;
        x = randomInt(min, max);
        if (x === 0) continue;
        if (x === min && y === -1) continue; // +2^(n-1) is not representable in n-bit signed.
        if (Math.abs(x) < Math.abs(y)) continue;
        quotient = Math.trunc(x / y);
        if (quotient < min || quotient > max) continue;
        remainder = x - quotient * y;
        if (remainder < min || remainder > max) continue;
        break;
      } while (true);
      rawM = y < 0 ? y + 2 ** n : y;
      rawQ = x < 0 ? x + 2 ** n : x;
    }

    const mBits = toBits(rawM, n);
    const qBits = toBits(rawQ, n);
    const mValue = fromBits(mBits, signed);
    const qValue = fromBits(qBits, signed);
    // Division results are read from A-Q: n-bit remainder followed by n-bit quotient.
    const target = `${toBits(remainder, n)}${toBits(quotient, n)}`;

    return {
      operands: {
        m: { bits: mBits, value: mValue },
        q: { bits: qBits, value: qValue }
      },
      target,
      answer: { quotient, remainder },
      valid: true,
      invalidReason: ''
    };
  }

  function computeProblemFromOperands(mode, n, signed, mBits, qBits) {
    const mValue = fromBits(mBits, signed);
    const qValue = fromBits(qBits, signed);
    const operands = {
      m: { bits: mBits, value: mValue },
      q: { bits: qBits, value: qValue }
    };

    if (mode === 'mul') {
      const product = mValue * qValue;
      return {
        operands,
        target: `0${toBits(product, 2 * n)}`,
        answer: { product },
        valid: true,
        invalidReason: ''
      };
    }

    if (mValue === 0) {
      return {
        operands,
        target: null,
        answer: null,
        valid: false,
        invalidReason: 'M = 0，除法算式无效'
      };
    }

    const quotient = Math.trunc(qValue / mValue);
    const remainder = qValue - quotient * mValue;
    const min = -(2 ** (n - 1));
    const max = 2 ** (n - 1) - 1;
    if (signed && (quotient < min || quotient > max)) {
      return {
        operands,
        target: null,
        answer: { quotient, remainder },
        valid: false,
        invalidReason: '商超出 n 位补码范围'
      };
    }

    return {
      operands,
      target: `${toBits(remainder, n)}${toBits(quotient, n)}`,
      answer: { quotient, remainder },
      valid: true,
      invalidReason: ''
    };
  }

  function generateProblem(mode, n, signed) {
    return mode === 'mul' ? generateMul(n, signed) : generateDiv(n, signed);
  }

  function problemFingerprint(mode, n, signed, raw) {
    return [mode, n, signed ? 1 : 0, raw.operands.m.bits, raw.operands.q.bits].join('|');
  }

  function buildPractice(mode, avoidFingerprint, options) {
    const { n, signed, source } = state.settings;
    const opts = options || {};
    let raw = null;
    let fingerprint = '';
    let expr = null;

    if (source === 'custom') {
      const initialBits = opts.customBits || {
        m: Array(n).fill('0'),
        q: Array(n).fill('0')
      };
      expr = {
        m: initialBits.m.slice(0, n).concat(Array(Math.max(0, n - initialBits.m.length)).fill('0')),
        q: initialBits.q.slice(0, n).concat(Array(Math.max(0, n - initialBits.q.length)).fill('0'))
      };
      const mBits = expr.m.join('');
      const qBits = expr.q.join('');
      raw = computeProblemFromOperands(mode, n, signed, mBits, qBits);
      fingerprint = ['custom', mode, n, signed ? 1 : 0, mBits, qBits].join('|');
    } else {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        raw = generateProblem(mode, n, signed);
        fingerprint = problemFingerprint(mode, n, signed, raw);
        if (fingerprint !== avoidFingerprint) break;
      }
      expr = {
        m: raw.operands.m.bits.split(''),
        q: raw.operands.q.bits.split('')
      };
    }

    return {
      mode,
      n,
      signed,
      source,
      custom: source === 'custom',
      operands: raw.operands,
      target: raw.target,
      answer: raw.answer,
      valid: raw.valid,
      invalidReason: raw.invalidReason,
      expr,
      fingerprint,
      slots: {
        c: ['0'],
        a: Array(n).fill('0'),
        m: Array(n).fill('0'),
        q: Array(n).fill('0')
      },
      input: Array(2 * n + 1).fill('0'),
      log: [],
      feedback: null,
      showAnswer: false,
      lastAdded: null,
      nextOpId: 1,
      scrollLog: false
    };
  }

  /* ------------------------------------------------------------------------
     Application state & routing
     ------------------------------------------------------------------------ */

  const state = {
    settings: loadSettings(),
    view: null,
    mode: 'mul',
    practice: null,
    returnTo: 'home'
  };

  function parseRoute() {
    const clean = window.location.hash.replace(/^#\/?/, '').replace(/\/+$/, '');
    const parts = clean.split('/').filter(Boolean);
    if (parts[0] === 'practice' && (parts[1] === 'mul' || parts[1] === 'div')) {
      return { view: 'practice', mode: parts[1], recognized: true };
    }
    if (parts[0] === 'settings') return { view: 'settings', recognized: true };
    if (parts.length === 0 || parts[0] === 'home') return { view: 'home', recognized: true };
    return { view: 'home', recognized: false };
  }

  function handleRoute() {
    const oldView = state.view;
    const route = parseRoute();

    if (!route.recognized) {
      try {
        window.history.replaceState(null, '', '#/home');
      } catch (error) {
        /* Ignore history restrictions. */
      }
    }

    if (route.view === 'practice') {
      const current = state.practice;
      const reusable = current
        && current.mode === route.mode
        && current.n === state.settings.n
        && current.signed === state.settings.signed
        && current.source === state.settings.source
        && oldView === 'settings'
        && state.returnTo === 'practice';
      state.mode = route.mode;
      if (!reusable) {
        state.practice = buildPractice(route.mode, current ? current.fingerprint : null);
      }
    } else if (route.view === 'settings') {
      if (oldView === 'practice') state.returnTo = 'practice';
      else if (oldView === 'home' || oldView === null) state.returnTo = 'home';
    } else {
      state.returnTo = 'home';
    }

    state.view = route.view;
    render();
    window.scrollTo(0, 0);
  }

  function navigate(hash) {
    if (window.location.hash === hash) handleRoute();
    else window.location.hash = hash;
  }

  function invalidatePracticeIfNeeded() {
    if (!state.practice) return;
    if (
      state.practice.n !== state.settings.n
      || state.practice.signed !== state.settings.signed
      || state.practice.source !== state.settings.source
    ) {
      state.practice = null;
    }
  }

  function setN(nextN) {
    const value = Math.max(N_MIN, Math.min(N_MAX, Number(nextN)));
    if (!Number.isInteger(value) || value === state.settings.n) return;
    state.settings.n = value;
    persistSettings();
    invalidatePracticeIfNeeded();
    render();
  }

  function setSigned(nextSigned) {
    const value = Boolean(nextSigned);
    if (value === state.settings.signed) return;
    state.settings.signed = value;
    persistSettings();
    invalidatePracticeIfNeeded();
    render();
  }

  function setSource(nextSource) {
    const value = nextSource === 'custom' ? 'custom' : 'random';
    if (value === state.settings.source) return;
    state.settings.source = value;
    persistSettings();
    invalidatePracticeIfNeeded();
    render();
  }

  function resetSettings() {
    state.settings = { ...DEFAULT_SETTINGS };
    persistSettings();
    invalidatePracticeIfNeeded();
    render();
  }

  function goBackFromSettings() {
    if (state.returnTo === 'practice') {
      const mode = state.practice ? state.practice.mode : state.mode;
      navigate(`#/practice/${mode}`);
    } else {
      navigate('#/home');
    }
  }

  /* ------------------------------------------------------------------------
     View templates: shared pieces
     ------------------------------------------------------------------------ */

  function topbarHTML() {
    const view = state.view;
    let context = '';
    if (view === 'practice' && state.practice) {
      const p = state.practice;
      context = `
        <div class="topbar-context" aria-label="当前练习">
          <strong>${p.mode === 'mul' ? '乘法练习' : '除法练习'}</strong>
          <span class="ctx-sep" aria-hidden="true"></span>
          <span>n = ${p.n}</span>
          <span class="ctx-sep" aria-hidden="true"></span>
          <span>${p.signed ? '有符号' : '无符号'}</span>
        </div>`;
    }

    return `
      <header class="topbar">
        <div class="topbar-inner">
          <a class="brand" href="#/home" aria-label="BitLab 位算 · 首页">
            <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <span class="brand-text"><strong>位算</strong><small>BITLAB</small></span>
          </a>
          ${context}
          <nav class="top-actions" aria-label="主导航">
            <a class="nav-link ${view === 'home' ? 'is-active' : ''}" href="#/home" ${view === 'home' ? 'aria-current="page"' : ''}>${icon('home')} 首页</a>
            <a class="nav-link ${view === 'settings' ? 'is-active' : ''}" href="#/settings" ${view === 'settings' ? 'aria-current="page"' : ''}>${icon('sliders')} 设置</a>
            <a class="nav-link nav-portal" href="../index.html" title="返回练习中心首页">${icon('arrowLeft')} 返回首页</a>
          </nav>
        </div>
      </header>`;
  }

  function siteFooterHTML() {
    return `
      <footer class="site-footer">
        <span>BitLab 位算 · 计算机组成原理运算练习</span>
        <span class="footer-mono">MUL / NON-RESTORING DIV</span>
      </footer>`;
  }

  /* ------------------------------------------------------------------------
     View templates: home
     ------------------------------------------------------------------------ */

  function heroVisualHTML() {
    const waves = Array.from({ length: 15 }, () => '<i></i>').join('');
    return `
      <div class="hero-visual" aria-hidden="true">
        <div class="hv-ring"></div>
        <div class="hv-panel">
          <div class="hv-head"><span>REGISTER VIEW</span><span class="hv-live">READY</span></div>
          <div class="hv-mrow">
            <span class="hv-tag amber">M</span>
            <div class="hv-bits mbits"><i>1</i><i>0</i><i>1</i><i>1</i></div>
          </div>
          <div class="hv-crow">
            <span class="hv-tag coral">C</span>
            <div class="hv-bits cbits"><i>0</i></div>
            <span class="hv-tag blue">A</span>
            <div class="hv-bits abits"><i>0</i><i>1</i><i>1</i><i>0</i></div>
            <span class="hv-tag teal">Q</span>
            <div class="hv-bits qbits"><i>1</i><i>0</i><i>1</i><i>1</i></div>
          </div>
          <div class="hv-wave">${waves}</div>
          <div class="hv-foot"><span>n 位操作数</span><span>2n + 1 位记录</span></div>
        </div>
        <div class="hv-badge hv-badge-mul">×</div>
        <div class="hv-badge hv-badge-div">÷</div>
        <div class="hv-sticker">BIT BY BIT</div>
      </div>`;
  }

  function renderHome() {
    const { n, signed, source } = state.settings;
    const custom = source === 'custom';
    return `
      <main class="view home-view" id="main" tabindex="-1">
        <section class="hero">
          <div class="hero-copy">
            <p class="eyebrow">Computer Organization · 运算练习</p>
            <h1>把二进制运算，<br><span class="mark">一步一步</span>写下来。</h1>
            <p class="hero-desc">乘法与非恢复除法的随堂练习。随机出题或自定义算式，手动填写寄存器，逐条记录操作，再核对最后一行的结果。</p>
            <div class="hero-chips" aria-label="练习特点">
              <span class="hero-chip">${custom ? '自定义算式' : '随机出题'}</span>
              <span class="hero-chip">手动推演</span>
              <span class="hero-chip">即时核对</span>
            </div>
          </div>
          ${heroVisualHTML()}
        </section>

        <section class="mode-grid" aria-label="选择练习模式">
          <a class="mode-card mode-mul" href="#/practice/mul" data-glyph="×">
            <div class="mode-top">
              <span class="mode-icon" aria-hidden="true">×</span>
              <span class="mode-num">MODE 01 · MULTIPLICATION</span>
              <span class="mode-arrow" aria-hidden="true">${icon('arrowRight')}</span>
            </div>
            <div class="mode-title-row">
              <h2 class="mode-title">乘法</h2>
              <span class="mode-en">MULTIPLICATION</span>
            </div>
            <p class="mode-desc">${custom ? '在可编辑的顶部算式上填写两个 n 位操作数，在 C-A-Q 寄存器中手动推演并逐条记录。' : '随机生成两个 n 位二进制数，在 C-A-Q 寄存器中手动推演，逐条记录每一步操作与 2n+1 位结果。'}</p>
            <div class="mode-meta">
              <span>C · A · Q</span>
              <span>2n+1 位</span>
              <span>Add / Shift</span>
            </div>
          </a>

          <a class="mode-card mode-div" href="#/practice/div" data-glyph="÷">
            <div class="mode-top">
              <span class="mode-icon" aria-hidden="true">÷</span>
              <span class="mode-num">MODE 02 · NON-RESTORING DIVISION</span>
              <span class="mode-arrow" aria-hidden="true">${icon('arrowRight')}</span>
            </div>
            <div class="mode-title-row">
              <h2 class="mode-title">除法</h2>
              <span class="mode-en">NON-RESTORING DIVISION</span>
            </div>
            <p class="mode-desc">练习非恢复除法的完整过程，除数旁同步给出补码表示，在同样的寄存器与操作记录中完成推演。</p>
            <div class="mode-meta">
              <span>非恢复除法</span>
              <span>商 · 余数</span>
              <span>补码对照</span>
            </div>
          </a>
        </section>

        <section class="quick-config" aria-label="快速配置">
          <span class="qc-title">${icon('sliders')} 练习配置</span>
          <span class="qc-divider" aria-hidden="true"></span>

          <div class="qc-group">
            <span class="qc-label">操作数位数 <b>n</b></span>
            <div class="stepper" role="group" aria-label="操作数位数 n">
              <button type="button" class="stepper-btn" data-action="set-n" data-n="${n - 1}" data-focus-id="home-n-dec" aria-label="减少操作数位数" ${n <= N_MIN ? 'disabled' : ''}>−</button>
              <span class="stepper-val" aria-live="polite">${n}</span>
              <button type="button" class="stepper-btn" data-action="set-n" data-n="${n + 1}" data-focus-id="home-n-inc" aria-label="增加操作数位数" ${n >= N_MAX ? 'disabled' : ''}>+</button>
            </div>
          </div>

          <div class="qc-group">
            <span class="qc-label">数的表示</span>
            <div class="segmented" role="group" aria-label="有无符号">
              <button type="button" class="seg-btn ${!signed ? 'is-active' : ''}" data-action="set-sign" data-signed="false" data-focus-id="home-sign-unsigned" aria-pressed="${!signed}">无符号</button>
              <button type="button" class="seg-btn ${signed ? 'is-active' : ''}" data-action="set-sign" data-signed="true" data-focus-id="home-sign-signed" aria-pressed="${signed}">有符号</button>
            </div>
          </div>

          <span class="qc-divider" aria-hidden="true"></span>
          <div class="qc-group">
            <span class="qc-label">出题方式 <b>${custom ? '自定义算式' : '随机出题'}</b></span>
          </div>

          <span class="qc-spacer"></span>
          <a class="qc-link" href="#/settings">全部设置 ${icon('arrowRight')}</a>
        </section>
      </main>
      ${siteFooterHTML()}`;
  }

  /* ------------------------------------------------------------------------
     View templates: settings
     ------------------------------------------------------------------------ */

  function renderSettings() {
    const { n, signed, source } = state.settings;
    const backLabel = state.returnTo === 'practice' ? '返回练习' : '返回首页';
    const unsignedMax = 2 ** n - 1;
    const signedMin = -(2 ** (n - 1));
    const signedMax = 2 ** (n - 1) - 1;

    const presets = range(N_MIN, N_MAX).map((value) => `
      <button type="button" class="n-preset ${value === n ? 'is-active' : ''}" data-action="set-n" data-n="${value}" data-focus-id="settings-n-preset-${value}" aria-pressed="${value === n}" aria-label="操作数位数 n = ${value}">${value}</button>
    `).join('');

    return `
      <main class="view settings-view" id="main" tabindex="-1">
        <button type="button" class="back-link" data-action="settings-back" data-focus-id="settings-back">${icon('arrowLeft')} ${backLabel}</button>

        <header class="page-heading">
          <p class="eyebrow">Settings · 练习设置</p>
          <h1>练习设置</h1>
          <p class="page-sub">调整操作数位数、出题方式与数的表示方式。更改会立即生效并自动保存，用于下一道题目。</p>
        </header>

        <section class="settings-card" aria-label="练习参数">
          <div class="setting-block">
            <div class="setting-row">
              <div class="setting-title">
                <h2>操作数位数 n</h2>
                <p>每个操作数占 <b>${n}</b> 位，寄存器 C-A-Q 与计算面板共 <b>${2 * n + 1}</b> 位。可设置范围为 <b>${N_MIN}–${N_MAX}</b>。</p>
              </div>
              <div class="n-controls">
                <div class="n-stepper" role="group" aria-label="调整操作数位数">
                  <button type="button" class="n-step-btn" data-action="set-n" data-n="${n - 1}" data-focus-id="settings-n-dec" aria-label="减少一位" ${n <= N_MIN ? 'disabled' : ''}>−</button>
                  <output class="n-value" aria-live="polite">${n}</output>
                  <button type="button" class="n-step-btn" data-action="set-n" data-n="${n + 1}" data-focus-id="settings-n-inc" aria-label="增加一位" ${n >= N_MAX ? 'disabled' : ''}>+</button>
                </div>
                <div class="n-presets" role="group" aria-label="快捷选择操作数位数">
                  ${presets}
                </div>
              </div>
            </div>
          </div>

          <div class="setting-block">
            <div class="setting-title">
              <h2>出题方式</h2>
              <p>随机出题会为每轮生成新的操作数；自定义算式会打开可编辑的顶部算式，并随输入同步更新十进制值与核对目标。</p>
            </div>
            <div class="sign-grid" role="radiogroup" aria-label="出题方式">
              <button type="button" class="sign-card ${source === 'random' ? 'is-active' : ''}" role="radio" aria-checked="${source === 'random'}" data-action="set-source" data-source="random" data-focus-id="settings-source-random">
                <span class="sign-card-top">
                  <span class="sign-name">随机出题 <span class="sign-en">RANDOM</span></span>
                  <span class="sign-radio" aria-hidden="true"></span>
                </span>
                <span class="sign-desc">每轮随机生成两个 n 位操作数。</span>
                <span class="sign-range">自动生成算式</span>
              </button>

              <button type="button" class="sign-card ${source === 'custom' ? 'is-active' : ''}" role="radio" aria-checked="${source === 'custom'}" data-action="set-source" data-source="custom" data-focus-id="settings-source-custom">
                <span class="sign-card-top">
                  <span class="sign-name">自定义算式 <span class="sign-en">CUSTOM</span></span>
                  <span class="sign-radio" aria-hidden="true"></span>
                </span>
                <span class="sign-desc">顶部算式可编辑，十进制值随输入动态更新。</span>
                <span class="sign-range">顶部算式可编辑</span>
              </button>
            </div>
          </div>

          <div class="setting-block">
            <div class="setting-title">
              <h2>有无符号</h2>
              <p>决定操作数与结果的解释方式。有符号数采用 n 位补码表示。</p>
            </div>
            <div class="sign-grid" role="radiogroup" aria-label="数的表示">
              <button type="button" class="sign-card ${!signed ? 'is-active' : ''}" role="radio" aria-checked="${!signed}" data-action="set-sign" data-signed="false" data-focus-id="settings-sign-unsigned">
                <span class="sign-card-top">
                  <span class="sign-name">无符号 <span class="sign-en">UNSIGNED</span></span>
                  <span class="sign-radio" aria-hidden="true"></span>
                </span>
                <span class="sign-desc">n 位全部用于表示数值，不含符号位。</span>
                <span class="sign-range">0 ~ ${unsignedMax}　·　n = ${n}</span>
              </button>

              <button type="button" class="sign-card ${signed ? 'is-active' : ''}" role="radio" aria-checked="${signed}" data-action="set-sign" data-signed="true" data-focus-id="settings-sign-signed">
                <span class="sign-card-top">
                  <span class="sign-name">有符号 <span class="sign-en">SIGNED</span></span>
                  <span class="sign-radio" aria-hidden="true"></span>
                </span>
                <span class="sign-desc">n 位补码，最高位为符号位。</span>
                <span class="sign-range">${formatDecimal(signedMin)} ~ ${signedMax}　·　n = ${n}</span>
              </button>
            </div>
          </div>
        </section>

        <div class="settings-footer">
          <span class="auto-save-note">${icon('checkCircle')} 设置会自动保存在当前浏览器</span>
          <div class="settings-actions">
            <button type="button" class="btn btn-ghost" data-action="reset-settings" data-focus-id="settings-reset">${icon('refresh')} 恢复默认</button>
            <button type="button" class="btn btn-ink" data-action="settings-back" data-focus-id="settings-done">${backLabel} ${icon('arrowRight')}</button>
          </div>
        </div>
      </main>
      ${siteFooterHTML()}`;
  }

  /* ------------------------------------------------------------------------
     View templates: practice
     ------------------------------------------------------------------------ */

  function slotBitLabel(field, index, value) {
    const names = { m: 'M', c: 'C', a: 'A', q: 'Q' };
    const current = value === '' ? '为空' : value;
    return `${names[field]} 第 ${index + 1} 位，当前${current}，点击切换`;
  }

  function inputBitLabel(p, index, value) {
    let position = '';
    if (index === 0) position = 'C 位';
    else if (index <= p.n) position = `A 第 ${index} 位`;
    else position = `Q 第 ${index - p.n} 位`;
    return `输入槽 ${position}，当前 ${value}，点击切换`;
  }

  function renderSlotCells(field, values, p) {
    return values.map((value, index) => {
      const stateClass = value === '' ? 'is-empty' : value === '1' ? 'is-one' : 'is-zero';
      return `
        <button type="button" class="bit-cell ${stateClass}" data-bit-field="${field}" data-index="${index}" aria-label="${slotBitLabel(field, index, value)}" aria-pressed="${value === '1'}">${value}</button>
      `;
    }).join('');
  }

  function renderInputCells(p) {
    const total = 2 * p.n + 1;
    const out = [];
    for (let index = 0; index < total; index += 1) {
      const value = p.input[index];
      out.push(`
        <button type="button" class="bit-cell input-cell ${value === '1' ? 'is-one' : 'is-zero'}" data-bit-field="input" data-index="${index}" aria-label="${inputBitLabel(p, index, value)}" aria-pressed="${value === '1'}">${value}</button>
      `);
    }
    return out;
  }

  function currentMValue(p) {
    return fromBits(slotDigits(p.slots.m), p.signed);
  }

  function currentComplementBits(p) {
    return toBits(-currentMValue(p), p.n);
  }

  function complementBitsHTML(bits) {
    return bits.split('').map((bit, index) => `<span class="comp-bit ${index === 0 ? 'is-sign' : ''}">${bit}</span>`).join('');
  }

  function renderComplement(p) {
    const complement = currentComplementBits(p);
    return `
      <button type="button" class="complement" data-action="copy-comp" data-focus-id="copy-comp" title="[−M]补（${p.n} 位）· 点击复制到输入槽 A">
        <span class="comp-label">[−M]<sub>补</sub></span>
        <span class="comp-bits" role="img" aria-label="[−M]补：${complement.split('').join(' ')}">${complementBitsHTML(complement)}</span>
      </button>`;
  }

  function problemAriaLabel(p) {
    if (p.mode === 'mul') return `计算 ${p.operands.m.bits} 乘以 ${p.operands.q.bits}`;
    return `计算 ${p.operands.q.bits} 除以 ${p.operands.m.bits}`;
  }

  function exprOperandHTML(p, field, bits, value) {
    const decKey = field === 'xm' ? 'm' : 'q';
    let bitsHTML = '';
    if (p.custom) {
      const label = field === 'xm' ? '左操作数' : '右操作数';
      const buttons = bits.split('').map((bit, index) => `
        <button type="button" class="expr-bit ${bit === '1' ? 'is-one' : 'is-zero'}" data-bit-field="${field}" data-index="${index}" aria-label="${label} 第 ${index + 1} 位，当前 ${bit}，点击切换" aria-pressed="${bit === '1'}">${bit}</button>
      `).join('');
      bitsHTML = `<span class="expr-bits" role="group" aria-label="${label}">${buttons}</span>`;
    } else {
      bitsHTML = `<span class="operand-bits">${bits}</span>`;
    }
    return `
      <span class="operand">
        ${bitsHTML}
        <span class="operand-dec" data-dec="${decKey}">(${formatDecimal(value)})</span>
      </span>`;
  }

  function renderProblemBar(p) {
    const { n, signed, mode } = p;
    const m = p.operands.m;
    const q = p.operands.q;
    const left = mode === 'mul'
      ? exprOperandHTML(p, 'xm', m.bits, m.value)
      : exprOperandHTML(p, 'xq', q.bits, q.value);
    const right = mode === 'mul'
      ? exprOperandHTML(p, 'xq', q.bits, q.value)
      : exprOperandHTML(p, 'xm', m.bits, m.value);
    const operator = mode === 'mul' ? '×' : '÷';

    return `
      <div class="problem-bar">
        <div class="problem-expr" aria-label="${problemAriaLabel(p)}">
          <span class="expr-prefix">计算</span>
          ${left}
          <span class="expr-op" aria-hidden="true">${operator}</span>
          ${right}
        </div>
        <div class="problem-tags">
          <span class="tag-pill accent">${signed ? '有符号' : '无符号'}</span>
          <span class="tag-pill">n = ${n}</span>
          <span class="tag-pill">${mode === 'mul' ? `${2 * n + 1} 位记录` : '非恢复除法'}</span>
        </div>
      </div>`;
  }

  function renderBoard(p) {
    const { mode } = p;
    const cField = mode === 'mul'
      ? renderSlotCells('c', p.slots.c, p)
      : '<span class="bit-cell is-inactive" role="img" aria-label="C 位在除法中不参与计算">0</span>';
    const cLabelClass = mode === 'mul' ? '' : ' is-muted';

    return `
      <section class="practice-card board-card" aria-label="寄存器">
        ${renderProblemBar(p)}

        <div class="board-body">
          <div class="board-head">
            <div class="board-title">
              <h2>寄存器</h2>
              <span class="soft-badge scroll-badge">左右滑动查看</span>
            </div>
          </div>

          <div class="board-scroll">
            <div class="caq-grid register-grid" aria-label="寄存器槽位">
              <button type="button" class="cell-lead m-copy" data-action="copy-m" data-focus-id="copy-m" title="点击将 M 复制到输入槽 A（C 与 Q 置 0）" aria-label="将 M 复制到输入槽 A，并将 C 与 Q 置 0"><b>M</b></button>
              <div class="bit-row m-field m-group">${renderSlotCells('m', p.slots.m, p)}</div>
              ${mode === 'div' ? renderComplement(p) : ''}

              <div class="grp-label c c-label${cLabelClass}"><b>C</b></div>
              <div class="grp-label a a-label"><b>A</b></div>
              <div class="grp-label q q-label"><b>Q</b></div>

              <div class="bit-row c-field c-group">${cField}</div>
              <div class="bit-row a-field a-group">${renderSlotCells('a', p.slots.a, p)}</div>
              <div class="bit-row q-field q-group">${renderSlotCells('q', p.slots.q, p)}</div>
            </div>
          </div>
        </div>
      </section>`;
  }

  function renderStepLines(entry, index, p) {
    const bits = entry.result;
    const c = bits[0];
    const a = bits.slice(1, p.n + 1);
    const q = bits.slice(p.n + 1);
    const spans = (text) => text.split('').map((bit) => `<span class="log-bit">${bit}</span>`).join('');

    let addendLine = '';
    if (entry.op === 'add') {
      addendLine = `
        <div class="log-line log-addend" aria-hidden="true">
          <span></span>
          <span></span>
          <span class="log-plus">+</span>
          <span></span>
          <div class="log-group">${spans(entry.addend)}</div>
          <span></span>
          <span></span>
        </div>`;
    }

    return `
      ${addendLine}
      <div class="log-line log-result">
        <span class="log-index">${String(index).padStart(2, '0')}</span>
        <span class="log-action"><span class="op-pill ${OP_CLASS[entry.op]}">${OP_LABEL[entry.op]}</span></span>
        <span class="log-group log-c">${spans(c)}</span>
        <span></span>
        <span class="log-group log-a">${spans(a)}</span>
        <span></span>
        <span class="log-group log-q">${spans(q)}</span>
      </div>`;
  }

  function stepAriaLabel(entry, index, prefix) {
    return `${prefix}第 ${index} 步：${OP_LABEL[entry.op]}${entry.op === 'add' ? `，加数 ${entry.addend}` : ''}，结果 ${groupBits(entry.result, entry.result.length >= 3 ? (entry.result.length - 1) / 2 : 1)}`;
  }

  function renderLogItem(entry, index, p) {
    const label = `第 ${index} 步：${OP_LABEL[entry.op]}${entry.op === 'add' ? `，加数 ${entry.addend}` : ''}，结果 ${groupBits(entry.result, p.n)}`;
    return `
      <div class="log-item ${entry.id === p.lastAdded ? 'is-new' : ''}" data-log-id="${entry.id}" role="listitem" tabindex="0" title="点击复制到输入槽" aria-label="${label}">
        ${renderStepLines(entry, index, p)}
      </div>`;
  }

  function logBodyInnerHTML(p) {
    if (p.log.length === 0) {
      return `
        <div class="log-empty">
          <span class="empty-bits" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
          <strong>还没有操作记录</strong>
          <span>操作结果会依次显示在这里</span>
        </div>`;
    }
    return `<div class="log-stack" role="list" aria-label="操作列表">${p.log.map((entry, index) => renderLogItem(entry, index + 1, p)).join('')}</div>`;
  }

  function buildMulAnswerFlow(p) {
    const n = p.n;
    const total = 2 * n + 1;
    const mValue = p.operands.m.value;
    const qValue = p.operands.q.value;
    const useAbs = p.signed && (mValue < 0 || qValue < 0);
    const mBits = useAbs ? toBits(Math.abs(mValue), n) : p.operands.m.bits;
    const qBits = useAbs ? toBits(Math.abs(qValue), n) : p.operands.q.bits;
    const mUnsigned = parseInt(mBits, 2);

    let result = `0${'0'.repeat(n)}${qBits}`;
    const steps = [{ op: 'set', result, addend: null }];

    for (let cycle = 0; cycle < n; cycle += 1) {
      if (result[result.length - 1] === '1') {
        result = toBits(parseInt(result, 2) + mUnsigned * (2 ** n), total);
        steps.push({ op: 'add', result, addend: mBits });
      }
      result = `0${result.slice(0, -1)}`;
      steps.push({ op: 'shiftR', result, addend: null });
    }

    let negated = false;
    if (useAbs && (mValue < 0) !== (qValue < 0)) {
      const magnitude = parseInt(result.slice(1), 2);
      if (magnitude !== 0) {
        result = `0${toBits(-magnitude, 2 * n)}`;
        steps.push({ op: 'negAQ', result, addend: null });
        negated = true;
      }
    }

    const countText = `共 ${steps.length} 步`;
    let note = countText;
    if (useAbs) {
      note = `取绝对值：|M| = ${mBits}（${Math.abs(mValue)}），|Q| = ${qBits}（${Math.abs(qValue)}）${negated ? ' · 末尾取补' : ''} · ${countText}`;
    }
    return { steps, note, invalid: false };
  }

  function buildDivAnswerFlow(p) {
    const n = p.n;
    const half = 2 ** (n - 1);
    const full = 2 ** n;
    const mValue = p.operands.m.value;
    const qValue = p.operands.q.value;
    const useAbs = p.signed && (mValue < 0 || qValue < 0);
    const mBits = useAbs ? toBits(Math.abs(mValue), n) : p.operands.m.bits;
    const qInitBits = useAbs ? toBits(Math.abs(qValue), n) : p.operands.q.bits;
    const M = parseInt(mBits, 2);
    const compM = (full - M) % full;

    let A = 0;
    let Q = parseInt(qInitBits, 2);
    const CAQ = () => `0${toBits(A, n)}${toBits(Q, n)}`;
    const steps = [{ op: 'set', result: CAQ(), addend: null }];

    for (let cycle = 0; cycle < n; cycle += 1) {
      const negativeBefore = A >= half;
      const msbQ = Q >= half ? 1 : 0;
      A = ((A * 2) % full) + msbQ;
      Q = (Q * 2) % full;
      steps.push({ op: 'shiftL', result: CAQ(), addend: null });

      const addend = negativeBefore ? M : compM;
      A = (A + addend) % full;
      const qBit = A < half ? 1 : 0;
      Q = (Q - (Q % 2)) + qBit;
      steps.push({ op: 'add', result: CAQ(), addend: toBits(addend, n) });
    }

    if (A >= half) {
      A = (A + M) % full;
      steps.push({ op: 'add', result: CAQ(), addend: mBits });
    }

    let remainderBits = toBits(A, n);
    let quotientBits = toBits(Q, n);
    const fixes = [];

    if (useAbs) {
      const dividendNegative = qValue < 0;
      const divisorNegative = mValue < 0;
      if (dividendNegative && A !== 0) {
        remainderBits = toBits(-A, n);
        steps.push({ op: 'negA', result: `0${remainderBits}${quotientBits}`, addend: null });
        fixes.push('余数取补');
      }
      if ((dividendNegative !== divisorNegative) && Q !== 0) {
        quotientBits = toBits(-Q, n);
        steps.push({ op: 'negQ', result: `0${remainderBits}${quotientBits}`, addend: null });
        fixes.push('商取补');
      }
    }

    const countText = `共 ${steps.length} 步`;
    let note = countText;
    if (useAbs) {
      note = `取绝对值：|Q| = ${qInitBits}（${Math.abs(qValue)}），|M| = ${mBits}（${Math.abs(mValue)}）${fixes.length ? ` · ${fixes.join('、')}` : ''} · ${countText}`;
    }
    return { steps, note, invalid: false };
  }

  function buildAnswerFlow(p) {
    if (!p.valid) {
      return {
        steps: [],
        note: `${p.invalidReason || '算式无效'}，无法生成正确流程`,
        invalid: true
      };
    }
    return p.mode === 'mul' ? buildMulAnswerFlow(p) : buildDivAnswerFlow(p);
  }

  function renderAnswerBodyHTML(flow, p) {
    if (flow.invalid) {
      return `<div class="answer-empty">${escapeHtml(flow.note)}。</div>`;
    }
    return `
      <div class="answer-stack" role="list" aria-label="正确流程">
        ${flow.steps.map((step, index) => {
          const isFinal = index === flow.steps.length - 1;
          const label = stepAriaLabel(step, index + 1, '正确流程');
          return `<div class="answer-item ${isFinal ? 'is-final' : ''}" role="listitem" aria-label="${label}">${renderStepLines(step, index + 1, p)}</div>`;
        }).join('')}
      </div>`;
  }

  function renderLog(p) {
    const emptyClass = p.log.length === 0 ? 'is-empty' : '';
    const flow = buildAnswerFlow(p);
    return `
      <section class="practice-card log-card ${p.showAnswer ? 'show-answer' : ''}" aria-label="操作记录">
        <div class="log-head">
          <div class="log-title">
            <h2>操作记录</h2>
            <span class="count-pill"><b>${p.log.length}</b> 步</span>
          </div>
          <div class="log-head-right">
            <span class="log-order">最新记录在底部</span>
            <span class="log-scroll-hint">左右滑动查看完整结果</span>
            <button type="button" class="answer-toggle ${p.showAnswer ? 'is-active' : ''}" data-action="toggle-answer" data-focus-id="toggle-answer" aria-pressed="${p.showAnswer}" aria-expanded="${p.showAnswer}" aria-controls="answer-panel" title="显示或隐藏正确流程">${icon('eye')} <span>Show Answer</span></button>
          </div>
        </div>
        <div class="log-body ${emptyClass}" id="log-body">${logBodyInnerHTML(p)}</div>
        <div class="answer-panel" id="answer-panel" ${p.showAnswer ? '' : 'hidden'}>
          <div class="answer-head">
            <span class="answer-kicker">正确流程</span>
            <span class="answer-meta">${escapeHtml(flow.note)}</span>
          </div>
          <div class="answer-body" id="answer-body">${renderAnswerBodyHTML(flow, p)}</div>
        </div>
      </section>`;
  }

  function inputGridHTML(p) {
    const cells = renderInputCells(p);
    const n = p.n;
    return `
      <div class="caq-grid input-grid">
        <div class="input-lead"><b>输入</b><small>${2 * n + 1} 位</small></div>

        <div class="grp-label c c-label"><b>C</b></div>
        <div class="grp-label a a-label"><b>A</b></div>
        <div class="grp-label q q-label"><b>Q</b></div>

        <div class="bit-row c-field c-input">${cells[0]}</div>
        <div class="bit-row a-field a-input">${cells.slice(1, n + 1).join('')}</div>
        <div class="bit-row q-field q-input">${cells.slice(n + 1).join('')}</div>
      </div>`;
  }

  function answerSummary(p) {
    if (p.mode === 'mul') {
      return `积 = ${formatDecimal(p.answer.product)}`;
    }
    return `余数 = ${formatDecimal(p.answer.remainder)}，商 = ${formatDecimal(p.answer.quotient)}`;
  }

  function currentDecimalText(p, resultBits) {
    if (p.mode === 'mul') {
      // The carried-out C bit is checked separately; the decimal value is read from A-Q.
      return `积 = ${formatDecimal(fromBits(resultBits.slice(1), p.signed))}`;
    }
    const remainder = fromBits(resultBits.slice(1, p.n + 1), p.signed);
    const quotient = fromBits(resultBits.slice(p.n + 1), p.signed);
    return `余数 = ${formatDecimal(remainder)}，商 = ${formatDecimal(quotient)}`;
  }

  function feedbackHTML(p) {
    const feedback = p.feedback;
    if (!feedback) return '';
    if (feedback.type === 'ok') {
      return `
        <div class="feedback is-ok" role="status">
          <span class="fb-icon" aria-hidden="true">✓</span>
          <div class="fb-content"><strong>核对通过</strong><span class="fb-sep">·</span>最后一行结果正确。当前十进制结果：<b class="fb-current">${feedback.current}</b>。</div>
        </div>`;
    }

    if (feedback.type === 'invalid') {
      return `
        <div class="feedback is-bad" role="status">
          <span class="fb-icon" aria-hidden="true">!</span>
          <div class="fb-content">
            <strong>无法核对</strong><span class="fb-sep">·</span>当前十进制结果：<b class="fb-current">${feedback.current}</b>。<span class="fb-value">${escapeHtml(p.invalidReason || '算式无效')}。</span>
          </div>
        </div>`;
    }

    const referenceLabel = p.mode === 'mul' ? 'C-A-Q' : 'A-Q';
    const referenceBits = p.mode === 'mul'
      ? groupBits(p.target, p.n)
      : `${p.target.slice(0, p.n)} ${p.target.slice(p.n)}`;

    return `
      <div class="feedback is-bad" role="status">
        <span class="fb-icon" aria-hidden="true">!</span>
        <div class="fb-content">
          <strong>核对未通过</strong><span class="fb-sep">·</span>当前十进制结果：<b class="fb-current">${feedback.current}</b>。参考 ${referenceLabel}：<code class="fb-ref">${referenceBits}</code><span class="fb-value">（${answerSummary(p)}）</span>
        </div>
      </div>`;
  }

  function renderPanel(p) {
    const { n, mode } = p;
    const hasLog = p.log.length > 0;
    const historyDisabled = hasLog ? '' : 'disabled';
    let spec = '';
    if (mode === 'mul') {
      spec = '核对 <b>C-A-Q</b> · <b>C = 0</b>';
    } else {
      spec = '核对 <b>A-Q</b> · 忽略 <b>C</b>';
    }

    return `
      <section class="practice-card panel-card" aria-label="计算面板">
        <div class="control-head">
          <div class="control-title">
            <h2>计算面板</h2>
            <span class="soft-badge">${2 * n + 1} 位输入</span>
          </div>
          <div class="control-meta">
            <span class="spec-chip">${spec}</span>
            <span class="input-hint">点击切换，或输入 / 粘贴 0 · 1</span>
            <span class="input-hint scroll-hint">· 左右滑动查看</span>
          </div>
        </div>

        <div class="input-scroll">
          ${inputGridHTML(p)}
        </div>

        <div class="input-panel-divider"></div>

        <div class="panel-actions" role="group" aria-label="计算操作">
          <div class="btn-group">
            <button type="button" class="btn btn-add" data-action="op-add" data-focus-id="op-add" title="将输入槽的值加到最后一个结果">${icon('plus')} Add</button>
            <button type="button" class="btn btn-set" data-action="op-set" data-focus-id="op-set" title="将输入槽的值直接追加为最新结果">${icon('set')} Set</button>
          </div>

          <span class="action-sep" aria-hidden="true"></span>

          <div class="btn-group">
            <button type="button" class="btn btn-quiet" data-action="op-shift-left" data-focus-id="op-shift-left" title="将最后一个结果左移一位，低位补 0">${icon('shiftLeft')} Shift Left</button>
            <button type="button" class="btn btn-quiet" data-action="op-shift-right" data-focus-id="op-shift-right" title="将最后一个结果右移一位，高位补 0">${icon('shiftRight')} Shift Right</button>
            <button type="button" class="btn btn-quiet" data-action="op-undo" data-focus-id="op-undo" ${historyDisabled} title="撤回最近一次操作">${icon('undo')} Undo</button>
            <button type="button" class="btn btn-quiet" data-action="op-reset" data-focus-id="op-reset" ${historyDisabled} title="清空操作列表">${icon('reset')} Reset</button>
          </div>

          <div class="btn-group btn-group-end">
            <button type="button" class="btn btn-check" data-action="op-check" data-focus-id="op-check" ${historyDisabled} title="核对最后一行的结果">${icon('check')} Check</button>
            <button type="button" class="btn btn-new" data-action="op-new" data-focus-id="op-new" title="重新随机出题">${icon('refresh')} New</button>
          </div>
        </div>

        <div class="feedback-slot" aria-live="polite">${feedbackHTML(p)}</div>
      </section>`;
  }

  function renderPractice() {
    const p = state.practice;
    if (!p) return '';
    const title = p.mode === 'mul' ? '乘法练习' : '除法练习';
    return `
      <main class="view practice-view" id="main" tabindex="-1" data-mode="${p.mode}" data-signed="${p.signed}" style="--n: ${p.n}">
        <h1 class="sr-only">${title}</h1>
        <div class="workspace">
          ${renderBoard(p)}
          ${renderLog(p)}
          ${renderPanel(p)}
        </div>
      </main>
      ${siteFooterHTML()}`;
  }

  /* ------------------------------------------------------------------------
     Rendering & focus
     ------------------------------------------------------------------------ */

  function restoreFocus(focusId) {
    if (!focusId) return;
    let target = document.querySelector(`[data-focus-id="${focusId}"]`);

    if ((!target || target.disabled) && /-(inc|dec)$/.test(focusId)) {
      const alternateId = focusId.endsWith('-inc')
        ? focusId.replace(/-inc$/, '-dec')
        : focusId.replace(/-dec$/, '-inc');
      const alternate = document.querySelector(`[data-focus-id="${alternateId}"]`);
      if (alternate && !alternate.disabled) target = alternate;
      else target = null;
    }

    if ((!target || target.disabled) && focusId.startsWith('op-')) {
      const fallback = document.querySelector('[data-focus-id="op-set"]');
      if (fallback && !fallback.disabled) target = fallback;
      else target = null;
    }

    if (target && !target.disabled) {
      try {
        target.focus({ preventScroll: true });
      } catch (error) {
        target.focus();
      }
    }
  }

  function updateOverflowHints() {
    const boardCard = document.querySelector('.board-card');
    const boardScroll = boardCard ? boardCard.querySelector('.board-scroll') : null;
    if (boardCard && boardScroll) {
      boardCard.classList.toggle('has-overflow', boardScroll.scrollWidth > boardScroll.clientWidth + 1);
    }

    const panelCard = document.querySelector('.panel-card');
    const inputScroll = panelCard ? panelCard.querySelector('.input-scroll') : null;
    if (panelCard && inputScroll) {
      panelCard.classList.toggle('has-overflow', inputScroll.scrollWidth > inputScroll.clientWidth + 1);
    }

    const logCard = document.querySelector('.log-card');
    const logBody = document.getElementById('log-body');
    if (logCard && logBody) {
      logCard.classList.toggle('has-overflow', logBody.scrollWidth > logBody.clientWidth + 1);
    }
  }

  function capturePracticeScroll() {
    const boardScroll = document.querySelector('.board-scroll');
    const inputScroll = document.querySelector('.input-scroll');
    const logBody = document.getElementById('log-body');
    return {
      boardLeft: boardScroll ? boardScroll.scrollLeft : 0,
      inputLeft: inputScroll ? inputScroll.scrollLeft : 0,
      logTop: logBody ? logBody.scrollTop : 0,
      logLeft: logBody ? logBody.scrollLeft : 0
    };
  }

  function restorePracticeScroll(previous) {
    const p = state.practice;
    if (state.view !== 'practice' || !p) return;

    const boardScroll = document.querySelector('.board-scroll');
    const inputScroll = document.querySelector('.input-scroll');
    const logBody = document.getElementById('log-body');

    if (previous) {
      if (boardScroll && previous.boardLeft) boardScroll.scrollLeft = previous.boardLeft;
      if (inputScroll && previous.inputLeft) inputScroll.scrollLeft = previous.inputLeft;
      if (logBody) {
        if (previous.logLeft) logBody.scrollLeft = previous.logLeft;
        logBody.scrollTop = previous.logTop;
      }
    }

    updateOverflowHints();

    if (p.scrollLog) {
      if (logBody) logBody.scrollTop = logBody.scrollHeight;
      p.scrollLog = false;
    }
  }

  function resetPracticeScroll() {
    const boardScroll = document.querySelector('.board-scroll');
    const inputScroll = document.querySelector('.input-scroll');
    const logBody = document.getElementById('log-body');
    if (boardScroll) boardScroll.scrollLeft = 0;
    if (inputScroll) inputScroll.scrollLeft = 0;
    if (logBody) {
      logBody.scrollLeft = 0;
      logBody.scrollTop = 0;
    }
  }

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if (state.view === 'practice') updateOverflowHints();
    }, 80);
  });

  function render() {
    const active = document.activeElement;
    const focusId = active && active.dataset ? active.dataset.focusId : null;
    const app = document.getElementById('app');
    const previousScroll = state.view === 'practice' ? capturePracticeScroll() : null;

    let content = '';
    if (state.view === 'settings') content = renderSettings();
    else if (state.view === 'practice') content = renderPractice();
    else content = renderHome();

    app.innerHTML = `${topbarHTML()}${content}`;
    document.body.dataset.view = state.view || 'home';
    document.body.dataset.mode = state.view === 'practice' && state.practice ? state.practice.mode : '';
    document.title = state.view === 'practice' && state.practice
      ? `${state.practice.mode === 'mul' ? '乘法' : '除法'}练习 · BitLab 位算`
      : state.view === 'settings'
        ? '练习设置 · BitLab 位算'
        : 'BitLab 位算 · 运算练习';

    restoreFocus(focusId);
    restorePracticeScroll(previousScroll);
  }

  /* ------------------------------------------------------------------------
     Bit slot interactions
     ------------------------------------------------------------------------ */

  function isBinaryOnlyField(field) {
    return field === 'input' || field === 'xm' || field === 'xq';
  }

  function getFieldArray(p, field) {
    if (field === 'input') return p.input;
    if (field === 'xm') return p.expr ? p.expr.m : null;
    if (field === 'xq') return p.expr ? p.expr.q : null;
    return p.slots[field];
  }

  function ariaLabelFor(field, index, value, p) {
    if (field === 'input') return inputBitLabel(p, index, value);
    if (field === 'xm' || field === 'xq') {
      const label = field === 'xm' ? '左操作数' : '右操作数';
      return `${label} 第 ${index + 1} 位，当前 ${value}，点击切换`;
    }
    return slotBitLabel(field, index, value);
  }

  function updateBitCell(cell, field, index, value, p) {
    cell.classList.remove('is-empty', 'is-zero', 'is-one');
    if (!isBinaryOnlyField(field) && value === '') cell.classList.add('is-empty');
    else if (value === '1') cell.classList.add('is-one');
    else cell.classList.add('is-zero');
    cell.textContent = value;
    cell.setAttribute('aria-pressed', value === '1' ? 'true' : 'false');
    cell.setAttribute('aria-label', ariaLabelFor(field, index, value, p));
  }

  function bitCellSelector(field, index) {
    return `[data-bit-field="${field}"][data-index="${index}"]`;
  }

  function focusBit(field, index) {
    const cell = document.querySelector(bitCellSelector(field, index));
    if (cell) cell.focus();
  }

  function cycleBit(cell) {
    const p = state.practice;
    if (!p) return;
    const field = cell.dataset.bitField;
    const index = Number(cell.dataset.index);
    const arr = getFieldArray(p, field);
    if (!arr || index < 0 || index >= arr.length) return;
    const current = arr[index];
    let next;
    if (isBinaryOnlyField(field)) next = current === '1' ? '0' : '1';
    else next = current === '' ? '0' : current === '0' ? '1' : '0';
    arr[index] = next;
    updateBitCell(cell, field, index, next, p);
    afterFieldEdit(p, field);
  }

  function handleBitKeydown(event) {
    const cell = event.target.closest ? event.target.closest('.bit-cell, .expr-bit') : null;
    if (!cell) return false;
    const p = state.practice;
    if (!p) return false;

    const field = cell.dataset.bitField;
    const index = Number(cell.dataset.index);
    const arr = getFieldArray(p, field);
    if (!arr) return false;
    const key = event.key;
    const binaryOnly = isBinaryOnlyField(field);

    if (key === '0' || key === '1') {
      arr[index] = key;
      updateBitCell(cell, field, index, key, p);
      afterFieldEdit(p, field);
      focusBit(field, Math.min(index + 1, arr.length - 1));
      event.preventDefault();
      return true;
    }

    if (key === 'Delete') {
      const next = binaryOnly ? '0' : '';
      arr[index] = next;
      updateBitCell(cell, field, index, next, p);
      afterFieldEdit(p, field);
      event.preventDefault();
      return true;
    }

    if (key === 'Backspace') {
      const next = binaryOnly ? '0' : '';
      const currentIsEmptyLike = binaryOnly ? arr[index] === '0' : arr[index] === '';
      const targetIndex = currentIsEmptyLike && index > 0 ? index - 1 : index;
      arr[targetIndex] = next;
      const targetCell = targetIndex === index
        ? cell
        : document.querySelector(bitCellSelector(field, targetIndex));
      if (targetCell) updateBitCell(targetCell, field, targetIndex, next, p);
      afterFieldEdit(p, field);
      focusBit(field, targetIndex);
      event.preventDefault();
      return true;
    }

    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End') {
      let target = index;
      if (key === 'ArrowLeft') target = Math.max(0, index - 1);
      else if (key === 'ArrowRight') target = Math.min(arr.length - 1, index + 1);
      else if (key === 'Home') target = 0;
      else target = arr.length - 1;
      focusBit(field, target);
      event.preventDefault();
      return true;
    }

    return false;
  }

  function handlePaste(event) {
    const target = event.target instanceof Element ? event.target : null;
    const active = document.activeElement instanceof Element ? document.activeElement : null;
    const cell = (target && target.closest('.bit-cell, .expr-bit')) || (active && active.closest('.bit-cell, .expr-bit')) || null;
    if (!cell) return;
    const p = state.practice;
    if (!p) return;

    const clipboard = event.clipboardData || window.clipboardData;
    if (!clipboard) return;
    const text = clipboard.getData('text') || '';
    const bits = text.replace(/[^01]/g, '');
    if (!bits) return;
    event.preventDefault();

    const field = cell.dataset.bitField;
    const index = Number(cell.dataset.index);
    const arr = getFieldArray(p, field);
    if (!arr) return;

    let cursor = index;
    for (const bit of bits) {
      if (cursor >= arr.length) break;
      arr[cursor] = bit;
      const targetCell = document.querySelector(bitCellSelector(field, cursor));
      if (targetCell) updateBitCell(targetCell, field, cursor, bit, p);
      cursor += 1;
    }
    afterFieldEdit(p, field);
    focusBit(field, Math.min(cursor, arr.length - 1));
  }

  /* ------------------------------------------------------------------------
     Practice operations
     ------------------------------------------------------------------------ */

  function slotDigits(arr) {
    return arr.map((value) => (value === '' ? '0' : value)).join('');
  }

  function currentBaseCAQ(p) {
    return `${slotDigits(p.slots.c)}${slotDigits(p.slots.a)}${slotDigits(p.slots.q)}`;
  }

  function updateComplementDOM(p) {
    if (!p || p.mode !== 'div') return;
    const complement = currentComplementBits(p);
    const bitsEl = document.querySelector('.complement .comp-bits');
    if (!bitsEl) return;
    bitsEl.innerHTML = complementBitsHTML(complement);
    bitsEl.setAttribute('aria-label', `[−M]补：${complement.split('').join(' ')}`);
  }

  function setInputBits(p, bits) {
    p.input = bits.split('');
    for (let index = 0; index < p.input.length; index += 1) {
      const cell = document.querySelector(`.bit-cell[data-bit-field="input"][data-index="${index}"]`);
      if (cell) updateBitCell(cell, 'input', index, p.input[index], p);
    }
  }

  function copyMToInput() {
    const p = state.practice;
    if (!p) return;
    setInputBits(p, `0${slotDigits(p.slots.m)}${'0'.repeat(p.n)}`);
  }

  function copyCompToInput() {
    const p = state.practice;
    if (!p || p.mode !== 'div') return;
    setInputBits(p, `0${currentComplementBits(p)}${'0'.repeat(p.n)}`);
  }

  function copyLogResultToInput(id, itemEl) {
    const p = state.practice;
    if (!p) return;
    const entry = p.log.find((item) => item.id === id);
    if (!entry) return;
    setInputBits(p, entry.result);
    if (itemEl) {
      itemEl.classList.remove('is-copied');
      itemEl.classList.add('is-copied');
      window.setTimeout(() => itemEl.classList.remove('is-copied'), 380);
    }
  }

  function recomputeCustomProblem(p) {
    if (!p || !p.custom) return;
    const computed = computeProblemFromOperands(p.mode, p.n, p.signed, p.expr.m.join(''), p.expr.q.join(''));
    p.operands = computed.operands;
    p.target = computed.target;
    p.answer = computed.answer;
    p.valid = computed.valid;
    p.invalidReason = computed.invalidReason;
  }

  function updateProblemBarDecimals(p) {
    const expr = document.querySelector('.problem-expr');
    if (!expr) return;
    const mDec = expr.querySelector('[data-dec="m"]');
    const qDec = expr.querySelector('[data-dec="q"]');
    if (mDec) mDec.textContent = `(${formatDecimal(p.operands.m.value)})`;
    if (qDec) qDec.textContent = `(${formatDecimal(p.operands.q.value)})`;
    expr.setAttribute('aria-label', problemAriaLabel(p));
  }

  function handleExpressionEdit(p) {
    if (!p || !p.custom) return;
    recomputeCustomProblem(p);
    updateProblemBarDecimals(p);
    p.feedback = null;
    refreshFeedbackDOM();
    refreshAnswerDOM();
  }

  function afterFieldEdit(p, field) {
    if (field === 'm' && p.mode === 'div') updateComplementDOM(p);
    if (field === 'xm' || field === 'xq') handleExpressionEdit(p);
  }

  function refreshLogDOM(scrollToBottom) {
    const p = state.practice;
    if (!p) return;
    const body = document.getElementById('log-body');
    const logCard = document.querySelector('.log-card');
    const countEl = document.querySelector('.log-title .count-pill b');
    const previousLeft = body ? body.scrollLeft : 0;
    const previousTop = body ? body.scrollTop : 0;

    if (countEl) countEl.textContent = String(p.log.length);
    if (body) {
      body.className = `log-body ${p.log.length === 0 ? 'is-empty' : ''}`;
      body.innerHTML = logBodyInnerHTML(p);
      body.scrollLeft = previousLeft;
      body.scrollTop = scrollToBottom ? body.scrollHeight : previousTop;
    }
    if (logCard) logCard.classList.remove('has-overflow');
    updateOverflowHints();
  }

  function refreshFeedbackDOM() {
    const p = state.practice;
    if (!p) return;
    const slot = document.querySelector('.feedback-slot');
    if (slot) slot.innerHTML = feedbackHTML(p);
  }

  function refreshAnswerDOM() {
    const p = state.practice;
    if (!p) return;
    const flow = buildAnswerFlow(p);
    const meta = document.querySelector('.answer-meta');
    const body = document.getElementById('answer-body');
    if (meta) meta.textContent = flow.note;
    if (body) {
      body.innerHTML = renderAnswerBodyHTML(flow, p);
      body.scrollTop = 0;
      body.scrollLeft = 0;
    }
  }

  function toggleAnswer() {
    const p = state.practice;
    if (!p) return;
    p.showAnswer = !p.showAnswer;
    const card = document.querySelector('.log-card');
    const panel = document.getElementById('answer-panel');
    const button = document.querySelector('[data-focus-id="toggle-answer"]');
    if (card) card.classList.toggle('show-answer', p.showAnswer);
    if (panel) panel.hidden = !p.showAnswer;
    if (button) {
      button.classList.toggle('is-active', p.showAnswer);
      button.setAttribute('aria-pressed', String(p.showAnswer));
      button.setAttribute('aria-expanded', String(p.showAnswer));
    }
    if (p.showAnswer) refreshAnswerDOM();
  }

  function refreshActionButtons() {
    const p = state.practice;
    if (!p) return;
    const empty = p.log.length === 0;
    const activeFocusId = document.activeElement && document.activeElement.dataset
      ? document.activeElement.dataset.focusId
      : null;

    ['op-undo', 'op-check', 'op-reset'].forEach((id) => {
      const button = document.querySelector(`[data-focus-id="${id}"]`);
      if (button) button.disabled = empty;
    });
    ['op-add', 'op-shift-left', 'op-shift-right', 'op-set', 'op-new'].forEach((id) => {
      const button = document.querySelector(`[data-focus-id="${id}"]`);
      if (button) button.disabled = false;
    });

    if (activeFocusId && ['op-undo', 'op-check', 'op-reset'].includes(activeFocusId) && empty) {
      const fallback = document.querySelector('[data-focus-id="op-set"]');
      if (fallback && !fallback.disabled) fallback.focus({ preventScroll: true });
    }
  }

  function refreshAfterLogChange(scrollToBottom) {
    refreshLogDOM(scrollToBottom);
    refreshFeedbackDOM();
    refreshActionButtons();
  }

  function appendOperation(kind) {
    const p = state.practice;
    if (!p) return;
    const total = 2 * p.n + 1;
    const inputBits = p.input.join('');

    // With an empty log, Add and Shift operate on the current C-A-Q register slots.
    const lastResult = p.log.length ? p.log[p.log.length - 1].result : currentBaseCAQ(p);
    let entry = null;

    if (kind === 'set') {
      entry = { op: 'set', result: inputBits, addend: null };
    } else if (kind === 'add') {
      const sum = (parseInt(lastResult, 2) + parseInt(inputBits, 2)) % (2 ** total);
      entry = {
        op: 'add',
        result: toBits(sum, total),
        addend: slotDigits(p.input.slice(1, p.n + 1))
      };
    } else if (kind === 'shiftL') {
      entry = { op: 'shiftL', result: `${lastResult.slice(1)}0`, addend: null };
    } else if (kind === 'shiftR') {
      entry = { op: 'shiftR', result: `0${lastResult.slice(0, -1)}`, addend: null };
    }

    if (!entry) return;
    entry.id = p.nextOpId;
    p.nextOpId += 1;
    p.log.push(entry);
    p.lastAdded = entry.id;
    p.feedback = null;
    refreshAfterLogChange(true);
  }

  function undoOperation() {
    const p = state.practice;
    if (!p || p.log.length === 0) return;
    p.log.pop();
    p.lastAdded = null;
    p.feedback = null;
    refreshAfterLogChange(true);
  }

  function resetLog() {
    const p = state.practice;
    if (!p || p.log.length === 0) return;
    p.log = [];
    p.lastAdded = null;
    p.feedback = null;
    refreshAfterLogChange(true);
  }

  function checkOperation() {
    const p = state.practice;
    if (!p || p.log.length === 0) return;
    const lastResult = p.log[p.log.length - 1].result;
    const current = currentDecimalText(p, lastResult);
    if (!p.valid) {
      p.feedback = { type: 'invalid', current };
      refreshFeedbackDOM();
      return;
    }
    // Multiplication is checked on C-A-Q; division ignores C and reads A-Q.
    const checkedResult = p.mode === 'mul' ? lastResult : lastResult.slice(1);
    p.feedback = {
      type: checkedResult === p.target ? 'ok' : 'bad',
      current
    };
    refreshFeedbackDOM();
  }

  function newRound() {
    if (state.view !== 'practice' || !state.practice) return;
    const current = state.practice;
    const previous = current.fingerprint;
    const customOptions = current.custom
      ? { customBits: { m: current.expr.m.slice(), q: current.expr.q.slice() } }
      : undefined;
    resetPracticeScroll();
    state.practice = buildPractice(current.mode, previous, customOptions);
    state.practice.scrollLog = false;
    render();
  }

  /* ------------------------------------------------------------------------
     Event delegation
     ------------------------------------------------------------------------ */

  function handleClick(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;

    const bitCell = target.closest('.bit-cell, .expr-bit');
    if (bitCell) {
      cycleBit(bitCell);
      return;
    }

    const actionEl = target.closest('[data-action]');
    if (actionEl) {
      const action = actionEl.dataset.action;
      if (action === 'skip-main') {
        event.preventDefault();
        const main = document.getElementById('main');
        if (main) main.focus();
      } else if (action === 'set-n') setN(actionEl.dataset.n);
      else if (action === 'set-sign') setSigned(actionEl.dataset.signed === 'true');
      else if (action === 'set-source') setSource(actionEl.dataset.source);
      else if (action === 'reset-settings') resetSettings();
      else if (action === 'settings-back') goBackFromSettings();
      else if (action === 'copy-m') copyMToInput();
      else if (action === 'copy-comp') copyCompToInput();
      else if (action === 'op-set') appendOperation('set');
      else if (action === 'op-add') appendOperation('add');
      else if (action === 'op-shift-left') appendOperation('shiftL');
      else if (action === 'op-shift-right') appendOperation('shiftR');
      else if (action === 'op-undo') undoOperation();
      else if (action === 'op-reset') resetLog();
      else if (action === 'op-check') checkOperation();
      else if (action === 'op-new') newRound();
      else if (action === 'toggle-answer') toggleAnswer();
      return;
    }

    const logItem = target.closest('.log-item');
    if (logItem) copyLogResultToInput(Number(logItem.dataset.logId), logItem);
  }

  function handleLogKeydown(event) {
    const logItem = event.target.closest ? event.target.closest('.log-item') : null;
    if (!logItem || (event.key !== 'Enter' && event.key !== ' ')) return false;
    event.preventDefault();
    copyLogResultToInput(Number(logItem.dataset.logId), logItem);
    return true;
  }

  window.addEventListener('hashchange', handleRoute);

  document.addEventListener('click', handleClick);
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (handleBitKeydown(event)) return;
    handleLogKeydown(event);
  });
  document.addEventListener('paste', handlePaste);

  /* ------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------ */

  (function boot() {
    const hash = window.location.hash;
    if (!hash || !/^#\/(home|settings|practice\/(mul|div))\/?$/.test(hash)) {
      try {
        window.history.replaceState(null, '', '#/home');
      } catch (error) {
        window.location.hash = '#/home';
      }
    }
    handleRoute();
  })();

  /* Exposed for lightweight console checks and automated tests. */
  window.BitLab = Object.freeze({
    generateProblem,
    buildAnswerFlow,
    buildPractice: (mode, settings, avoidFingerprint) => {
      const previous = state.settings;
      state.settings = normalizeSettings(settings);
      const p = buildPractice(mode, avoidFingerprint);
      state.settings = previous;
      return p;
    },
    constants: Object.freeze({ N_MIN, N_MAX })
  });
})();

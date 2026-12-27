/* ==========================================================================
   FloatLab 浮点数表示练习器 · IEEE 风格 S-E-M 表示与核对
   ========================================================================== */

(function () {
  'use strict';

  const STORAGE_KEY = 'floatlab.state.v2';
  const DEFAULT_SETTINGS = Object.freeze({ m: 8, x: 3 });
  const LIMITS = Object.freeze({
    m: { min: 4, max: 16 },
    x: { min: 2, max: 14 }
  });

  const ICONS = {
    home: '<path d="M3 10.8 12 3l9 7.8"/><path d="M5.5 9.5V20h13V9.5"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 5.5v15M8.5 7.5h7M8.5 11h5"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.7-3.8M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.7 3.8M20 20v-4h-4"/>',
    reset: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 6.8"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    eye: '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>'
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

  function toBits(value, width) {
    const mod = 2 ** width;
    const normalized = ((value % mod) + mod) % mod;
    return normalized.toString(2).padStart(width, '0');
  }

  /* ------------------------------------------------------------------------
     Format geometry & IEEE-style encoding
     ------------------------------------------------------------------------ */

  function normalizeSettings(candidate) {
    const raw = candidate && typeof candidate === 'object' ? candidate : {};
    const m = clampInt(raw.m, LIMITS.m.min, LIMITS.m.max, DEFAULT_SETTINGS.m);
    const maxX = Math.max(LIMITS.x.min, m - 2);
    const x = clampInt(raw.x, LIMITS.x.min, maxX, Math.min(DEFAULT_SETTINGS.x, maxX));
    return { m, x };
  }

  function formatInfo(settings) {
    const { m, x } = settings;
    const mantissaBits = m - x - 1;
    const bias = 2 ** (x - 1) - 1;
    const maxEField = 2 ** x - 2;
    return {
      m,
      x,
      mantissaBits,
      bias,
      maxEField,
      minNormalExponent: 1 - bias,
      maxNormalExponent: maxEField - bias
    };
  }

  function roundTiesToEven(x) {
    if (!Number.isFinite(x)) return x;
    const lower = Math.floor(x);
    const diff = x - lower;
    if (diff > 0.5) return lower + 1;
    if (diff < 0.5) return lower;
    return lower % 2 === 0 ? lower : lower + 1;
  }

  function encodeDecimal(value, settings) {
    const info = formatInfo(settings);
    const signBit = value < 0 ? '1' : '0';
    const abs = Math.abs(value);

    if (abs === 0) {
      return {
        overflow: false,
        bits: {
          s: ['0'],
          e: Array(info.x).fill('0'),
          m: Array(info.mantissaBits).fill('0')
        }
      };
    }

    const p = info.mantissaBits;
    const bias = info.bias;
    const minNormalExp = info.minNormalExponent;
    const maxNormalExp = info.maxNormalExponent;
    const minNormalThreshold = 2 ** minNormalExp;

    // Zero / subnormal region
    if (minNormalThreshold > 0 && abs < minNormalThreshold) {
      const step = 2 ** (minNormalExp - p);
      const q = step > 0 ? roundTiesToEven(abs / step) : 0;
      if (q <= 0) {
        return {
          overflow: false,
          bits: { s: [signBit], e: Array(info.x).fill('0'), m: Array(p).fill('0') }
        };
      }
      if (q >= 2 ** p) {
        return {
          overflow: false,
          bits: { s: [signBit], e: `${toBits(1, info.x)}`.split(''), m: Array(p).fill('0') }
        };
      }
      return {
        overflow: false,
        bits: { s: [signBit], e: Array(info.x).fill('0'), m: toBits(q, p).split('') }
      };
    }

    // Normal region: value = (1 + frac) * 2^e
    let e = Math.floor(Math.log2(abs));
    if (!Number.isFinite(e)) return { overflow: true };
    let scaled = (abs / 2 ** e) * 2 ** p;
    if (!Number.isFinite(scaled)) return { overflow: true };
    let significand = roundTiesToEven(scaled);
    if (significand >= 2 ** (p + 1)) {
      significand /= 2;
      e += 1;
    }
    let fraction = significand - 2 ** p;
    if (fraction < 0) fraction = 0;
    if (fraction >= 2 ** p) {
      fraction = 0;
      e += 1;
    }
    if (e < minNormalExp) {
      // Rounded down into subnormal range (defensive; ordinary path handles it above).
      const step = 2 ** (minNormalExp - p);
      const q = step > 0 ? roundTiesToEven(abs / step) : 0;
      return {
        overflow: false,
        bits: {
          s: [signBit],
          e: Array(info.x).fill('0'),
          m: q > 0 && q < 2 ** p ? toBits(q, p).split('') : Array(p).fill('0')
        }
      };
    }
    if (e > maxNormalExp) return { overflow: true };
    const eField = e + bias;
    if (eField < 1 || eField > info.maxEField) return { overflow: true };

    return {
      overflow: false,
      bits: {
        s: [signBit],
        e: toBits(eField, info.x).split(''),
        m: toBits(fraction, p).split('')
      }
    };
  }

  function generateRandomTarget(settings) {
    const info = formatInfo(settings);
    const { mantissaBits: p, bias, minNormalExponent, maxNormalExponent } = info;
    const low = Math.max(minNormalExponent, -4);
    const high = Math.min(maxNormalExponent, 6);

    for (let attempt = 0; attempt < 80; attempt += 1) {
      const sign = randomInt(0, 1);
      const e = randomInt(low, high);
      const qMax = Math.min(p, Math.max(0, e + 6));
      const q = randomInt(0, qMax);
      const fraction = q > 0 ? randomInt(0, 2 ** q - 1) * 2 ** (p - q) : 0;
      const value = (sign ? -1 : 1) * (1 + fraction / 2 ** p) * 2 ** e;
      if (!Number.isFinite(value) || value === 0) continue;
      const eField = e + bias;
      if (eField < 1 || eField > info.maxEField) continue;
      return {
        value,
        bits: {
          s: [sign ? '1' : '0'],
          e: toBits(eField, info.x).split(''),
          m: toBits(fraction, p).split('')
        }
      };
    }

    // Fallback: +1.0
    return {
      value: 1,
      bits: {
        s: ['0'],
        e: toBits(bias, info.x).split(''),
        m: Array(p).fill('0')
      }
    };
  }

  function parseDecimalText(text) {
    const trimmed = String(text || '').trim();
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(trimmed)) return null;
    const value = Number(trimmed);
    if (!Number.isFinite(value)) return null;
    return value;
  }

  function plainNumber(value) {
    if (Object.is(value, -0) || value === 0) return '0';
    return String(value);
  }

  function formatTargetDisplay(value) {
    if (value === 0) return '0';
    const text = plainNumber(Math.abs(value));
    return value > 0 ? `+${text}` : `−${text}`;
  }

  function createCustomTarget(settings, text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return { error: '请输入一个十进制有符号浮点数，例如 -3.75' };
    const value = parseDecimalText(trimmed);
    if (value === null) return { error: '请输入有效的十进制数（可带正负号与小数点）' };
    const normalized = value === 0 ? 0 : value;
    const encoded = encodeDecimal(normalized, settings);
    if (encoded.overflow) {
      const info = formatInfo(settings);
      const maxFinite = (2 - 2 ** -info.mantissaBits) * 2 ** info.maxNormalExponent;
      return {
        error: `该数值超出当前格式可表示范围（最大有限值约为 ${Number.isFinite(maxFinite) ? plainNumber(maxFinite) : '∞'}）`
      };
    }
    return {
      target: {
        value: normalized,
        bits: encoded.bits,
        rawText: trimmed
      }
    };
  }

  function validTargetForSettings(target, settings) {
    const info = formatInfo(settings);
    if (!target || typeof target !== 'object' || !Number.isFinite(target.value) || !target.bits) return false;
    const { s, e, m } = target.bits;
    if (!Array.isArray(s) || !Array.isArray(e) || !Array.isArray(m)) return false;
    if (s.length !== 1 || e.length !== settings.x || m.length !== info.mantissaBits) return false;
    return [].concat(s, e, m).every((bit) => bit === '0' || bit === '1');
  }

  /* ------------------------------------------------------------------------
     State & persistence
     ------------------------------------------------------------------------ */

  function freshBits(settings) {
    return {
      s: ['0'],
      e: Array(settings.x).fill('0'),
      m: Array(formatInfo(settings).mantissaBits).fill('0')
    };
  }

  function loadStoredState() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return null;
      const settings = normalizeSettings(parsed.settings);
      const targetOk = validTargetForSettings(parsed.target, settings);
      if (!targetOk) return null;
      const source = parsed.source === 'custom' ? 'custom' : 'random';
      return {
        settings,
        source,
        customText: typeof parsed.customText === 'string' ? parsed.customText : '',
        target: { value: parsed.target.value, bits: parsed.target.bits }
      };
    } catch (error) {
      return null;
    }
  }

  const stored = loadStoredState();
  let initialSettings = stored ? stored.settings : { ...DEFAULT_SETTINGS };
  const state = stored
    ? {
        settings: stored.settings,
        source: stored.source,
        customText: stored.customText,
        target: stored.target
      }
    : {
        settings: initialSettings,
        source: 'random',
        customText: '',
        target: generateRandomTarget(initialSettings)
      };

  state.bits = freshBits(state.settings);
  state.showAnswer = false;
  state.draft = { text: '', lastOp: null, lastResult: null };
  let modalState = null;

  function saveState() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        version: 2,
        settings: state.settings,
        source: state.source,
        customText: state.customText,
        target: { value: state.target.value, bits: state.target.bits }
      }));
    } catch (error) {
      /* Ignore storage restrictions. */
    }
  }

  /* ------------------------------------------------------------------------
     Bit helpers
     ------------------------------------------------------------------------ */

  const GROUP_LABEL = { s: 'S', e: 'E', m: 'M' };

  function getGroupArray(group) {
    return state.bits[group];
  }

  function eUnsignedValue() {
    return parseInt(state.bits.e.join(''), 2) || 0;
  }

  function updateEValue() {
    const el = document.getElementById('e-unsigned-value');
    if (el) el.textContent = String(eUnsignedValue());
  }

  function bitAriaLabel(group, index, value) {
    return `${GROUP_LABEL[group]} 第 ${index + 1} 位，当前 ${value}，点击切换`;
  }

  function updateBitCell(cell, group, index, value) {
    cell.classList.remove('is-zero', 'is-one');
    cell.classList.add(value === '1' ? 'is-one' : 'is-zero');
    cell.textContent = value;
    cell.setAttribute('aria-pressed', value === '1' ? 'true' : 'false');
    cell.setAttribute('aria-label', bitAriaLabel(group, index, value));
  }

  function focusBit(group, index) {
    const cell = document.querySelector(`.fp-bit[data-fp-group="${group}"][data-fp-index="${index}"]`);
    if (cell) cell.focus();
  }

  function clearVerification() {
    const feedback = document.getElementById('float-feedback');
    if (feedback) feedback.innerHTML = '';
    document.querySelectorAll('.sem-group.is-correct, .sem-group.is-wrong').forEach((group) => {
      group.classList.remove('is-correct', 'is-wrong');
    });
  }

  function cycleBit(cell) {
    const group = cell.dataset.fpGroup;
    const index = Number(cell.dataset.fpIndex);
    const arr = getGroupArray(group);
    if (!arr || index < 0 || index >= arr.length) return;
    const next = arr[index] === '1' ? '0' : '1';
    arr[index] = next;
    updateBitCell(cell, group, index, next);
    if (group === 'e') updateEValue();
    clearVerification();
  }

  function handleBitKeydown(event) {
    const cell = event.target.closest ? event.target.closest('.fp-bit') : null;
    if (!cell) return false;
    const group = cell.dataset.fpGroup;
    const index = Number(cell.dataset.fpIndex);
    const arr = getGroupArray(group);
    if (!arr) return false;
    const key = event.key;

    if (key === '0' || key === '1') {
      arr[index] = key;
      updateBitCell(cell, group, index, key);
      if (group === 'e') updateEValue();
      clearVerification();
      focusBit(group, Math.min(index + 1, arr.length - 1));
      event.preventDefault();
      return true;
    }

    if (key === 'Delete') {
      arr[index] = '0';
      updateBitCell(cell, group, index, '0');
      if (group === 'e') updateEValue();
      clearVerification();
      event.preventDefault();
      return true;
    }

    if (key === 'Backspace') {
      const targetIndex = arr[index] === '0' && index > 0 ? index - 1 : index;
      arr[targetIndex] = '0';
      const targetCell = targetIndex === index ? cell : document.querySelector(`.fp-bit[data-fp-group="${group}"][data-fp-index="${targetIndex}"]`);
      if (targetCell) updateBitCell(targetCell, group, targetIndex, '0');
      if (group === 'e') updateEValue();
      clearVerification();
      focusBit(group, targetIndex);
      event.preventDefault();
      return true;
    }

    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'Home' || key === 'End') {
      let target = index;
      if (key === 'ArrowLeft') target = Math.max(0, index - 1);
      else if (key === 'ArrowRight') target = Math.min(arr.length - 1, index + 1);
      else if (key === 'Home') target = 0;
      else target = arr.length - 1;
      focusBit(group, target);
      event.preventDefault();
      return true;
    }

    return false;
  }

  function handlePaste(event) {
    const target = event.target instanceof Element ? event.target : null;
    const active = document.activeElement instanceof Element ? document.activeElement : null;
    const cell = (target && target.closest('.fp-bit')) || (active && active.closest('.fp-bit')) || null;
    if (!cell) return;
    const clipboard = event.clipboardData || window.clipboardData;
    if (!clipboard) return;
    const text = clipboard.getData('text') || '';
    const bits = text.replace(/[^01]/g, '');
    if (!bits) return;
    event.preventDefault();

    const group = cell.dataset.fpGroup;
    const start = Number(cell.dataset.fpIndex);
    const arr = getGroupArray(group);
    if (!arr) return;

    let cursor = start;
    for (const bit of bits) {
      if (cursor >= arr.length) break;
      arr[cursor] = bit;
      const targetCell = document.querySelector(`.fp-bit[data-fp-group="${group}"][data-fp-index="${cursor}"]`);
      if (targetCell) updateBitCell(targetCell, group, cursor, bit);
      cursor += 1;
    }
    if (group === 'e') updateEValue();
    clearVerification();
    focusBit(group, Math.min(cursor, arr.length - 1));
  }

  function clearBits() {
    Object.keys(state.bits).forEach((group) => {
      const arr = state.bits[group];
      for (let i = 0; i < arr.length; i += 1) arr[i] = '0';
    });
    document.querySelectorAll('.fp-bit').forEach((cell) => {
      const group = cell.dataset.fpGroup;
      const index = Number(cell.dataset.fpIndex);
      updateBitCell(cell, group, index, '0');
    });
    updateEValue();
    clearVerification();
    state.showAnswer = false;
    applyFloatAnswerVisibility();
  }

  /* ------------------------------------------------------------------------
     Check & Show Answer
     ------------------------------------------------------------------------ */

  function checkPillHTML(label, ok) {
    return `<span class="check-pill ${ok ? 'is-ok' : 'is-bad'}">${label}<b>${ok ? '✓' : '✗'}</b></span>`;
  }

  function checkFloatAnswer() {
    const target = state.target.bits;
    const sOk = state.bits.s.join('') === target.s.join('');
    const eOk = state.bits.e.join('') === target.e.join('');
    const mOk = state.bits.m.join('') === target.m.join('');
    const allOk = sOk && eOk && mOk;

    const marks = { s: sOk, e: eOk, m: mOk };
    document.querySelectorAll('.sem-group').forEach((groupEl) => {
      groupEl.classList.remove('is-correct', 'is-wrong');
      const key = groupEl.dataset.group;
      groupEl.classList.add(marks[key] ? 'is-correct' : 'is-wrong');
    });

    const feedback = document.getElementById('float-feedback');
    if (!feedback) return;
    feedback.innerHTML = `
      <div class="feedback ${allOk ? 'is-ok' : 'is-bad'}" role="status">
        <span class="fb-icon" aria-hidden="true">${allOk ? '✓' : '!'}</span>
        <div class="fb-content">
          <div class="fb-title">
            <strong>${allOk ? '核对通过' : '核对未通过'}</strong>
            <span class="fb-sep">·</span>
            <span>${allOk ? 'S-E-M 二进制串正确。' : '请对照下列 S / E / M 的核对结果修改槽位。'}</span>
          </div>
          <div class="fb-checks">
            ${checkPillHTML('S', sOk)}
            ${checkPillHTML('E', eOk)}
            ${checkPillHTML('M', mOk)}
          </div>
        </div>
      </div>`;
  }

  function renderFloatAnswerHTML() {
    const s = state.target.bits.s.join('');
    const e = state.target.bits.e.join('');
    const m = state.target.bits.m.join('');
    return `
      <div class="float-answer-inner">
        <div class="float-answer-head">
          <span class="answer-kicker">正确答案</span>
          <span class="float-answer-full">完整二进制串：<code>${s}${e}${m}</code></span>
        </div>
        <div class="float-answer-groups" aria-label="正确二进制串分组">
          <span class="fa-group fa-s"><small>S</small><b>${s}</b></span>
          <span class="fa-group fa-e"><small>E</small><b>${e}</b></span>
          <span class="fa-group fa-m"><small>M</small><b>${m}</b></span>
        </div>
      </div>`;
  }

  function applyFloatAnswerVisibility() {
    const panel = document.getElementById('float-answer-panel');
    const button = document.querySelector('[data-focus-id="toggle-float-answer"]');
    if (panel) {
      panel.hidden = !state.showAnswer;
      if (state.showAnswer) panel.innerHTML = renderFloatAnswerHTML();
    }
    if (button) {
      button.classList.toggle('is-active', state.showAnswer);
      button.setAttribute('aria-pressed', String(state.showAnswer));
      button.setAttribute('aria-expanded', String(state.showAnswer));
    }
  }

  function toggleFloatAnswer() {
    state.showAnswer = !state.showAnswer;
    applyFloatAnswerVisibility();
  }

  /* ------------------------------------------------------------------------
     Targets & settings
     ------------------------------------------------------------------------ */

  function resetForNewTarget() {
    state.bits = freshBits(state.settings);
    state.showAnswer = false;
  }

  function newRandomTarget() {
    if (state.source !== 'random') return;
    state.target = generateRandomTarget(state.settings);
    resetForNewTarget();
    saveState();
    renderApp('new-target');
  }

  function openSettingsModal() {
    modalState = {
      type: 'settings',
      draft: {
        m: state.settings.m,
        x: state.settings.x,
        source: state.source,
        customText: state.customText || plainNumber(state.target.value)
      },
      error: ''
    };
    renderModal('modal-m');
  }

  function openRulesModal() {
    modalState = { type: 'rules' };
    renderModal();
  }

  function closeModal() {
    modalState = null;
    renderModal();
  }

  function applySettings() {
    if (!modalState || modalState.type !== 'settings') return;
    const draft = modalState.draft;
    const next = normalizeSettings({ m: draft.m, x: draft.x });
    if (draft.source === 'custom') {
      const result = createCustomTarget(next, draft.customText);
      if (result.error) {
        modalState.error = result.error;
        renderModal('custom-value-input');
        return;
      }
      state.settings = next;
      state.source = 'custom';
      state.customText = draft.customText.trim();
      state.target = result.target;
    } else {
      state.settings = next;
      state.source = 'random';
      state.customText = draft.customText;
      state.target = generateRandomTarget(next);
    }
    resetForNewTarget();
    closeModal();
    saveState();
    renderApp();
    window.scrollTo(0, 0);
  }

  /* ------------------------------------------------------------------------
     Draft calculator
     ------------------------------------------------------------------------ */

  function parseDecimalInput(raw) {
    return parseDecimalText(raw);
  }

  function formatNumber(value) {
    if (!Number.isFinite(value)) return null;
    if (Object.is(value, -0)) return '0';
    const abs = Math.abs(value);
    if (abs !== 0 && (abs >= 1e15 || abs < 1e-9)) {
      return value.toExponential(10).replace(/\.?0+e/, 'e');
    }
    return String(value);
  }

  function updateDraftResult() {
    const exprEl = document.getElementById('draft-expr');
    const valueEl = document.getElementById('draft-value');
    const backfillBtn = document.getElementById('backfill-btn');
    if (!exprEl || !valueEl || !backfillBtn) return;

    const raw = state.draft.text || '';
    const { lastOp } = state.draft;

    if (!lastOp) {
      exprEl.textContent = '输入十进制小数，点击 ×2 或 ÷2';
      valueEl.textContent = '—';
      valueEl.classList.remove('is-error');
      backfillBtn.disabled = true;
      state.draft.lastResult = null;
      return;
    }

    const parsed = parseDecimalInput(raw);
    if (parsed === null) {
      exprEl.textContent = '请输入有效的十进制小数';
      valueEl.textContent = '—';
      valueEl.classList.add('is-error');
      backfillBtn.disabled = true;
      state.draft.lastResult = null;
      return;
    }

    const result = lastOp === 'mul' ? parsed * 2 : parsed / 2;
    const formatted = formatNumber(result);
    if (formatted === null) {
      exprEl.textContent = '数值超出可显示范围';
      valueEl.textContent = '—';
      valueEl.classList.add('is-error');
      backfillBtn.disabled = true;
      state.draft.lastResult = null;
      return;
    }

    exprEl.textContent = `${raw.trim()} ${lastOp === 'mul' ? '×' : '÷'} 2 =`;
    valueEl.textContent = formatted;
    valueEl.classList.remove('is-error');
    backfillBtn.disabled = false;
    state.draft.lastResult = formatted;
  }

  function applyDraftOperation(op) {
    state.draft.lastOp = op === 'div' ? 'div' : 'mul';
    updateDraftResult();
  }

  function backfillDraft() {
    if (!state.draft.lastResult) return;
    state.draft.text = state.draft.lastResult;
    state.draft.lastOp = null;
    state.draft.lastResult = null;
    const input = document.getElementById('decimal-input');
    if (input) input.value = state.draft.text;
    updateDraftResult();
    if (input) input.focus();
  }

  /* ------------------------------------------------------------------------
     Modals rendering
     ------------------------------------------------------------------------ */

  function selectOptions(min, max, selected) {
    return range(min, max).map((value) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${value}</option>`).join('');
  }

  function renderModal(focusId) {
    const root = document.getElementById('modal-root');
    if (!modalState) {
      root.innerHTML = '';
      document.body.classList.remove('modal-open');
      return;
    }

    if (modalState.type === 'rules') {
      root.innerHTML = rulesModalHTML();
    } else {
      root.innerHTML = settingsModalHTML();
    }
    document.body.classList.add('modal-open');

    const target = focusId ? document.getElementById(focusId) : null;
    const fallback = root.querySelector('[data-autofocus]') || root.querySelector('.modal select') || root.querySelector('.modal .icon-btn');
    const focusTarget = target && !target.disabled ? target : fallback;
    if (focusTarget) {
      try { focusTarget.focus({ preventScroll: true }); } catch (error) { focusTarget.focus(); }
    }
  }

  function settingsModalHTML() {
    const draft = modalState.draft;
    const settings = normalizeSettings({ m: draft.m, x: draft.x });
    const info = formatInfo(settings);
    const maxX = Math.max(LIMITS.x.min, settings.m - 2);
    const maxFinite = (2 - 2 ** -info.mantissaBits) * 2 ** info.maxNormalExponent;
    const maxFiniteText = Number.isFinite(maxFinite) ? plainNumber(maxFinite) : '∞';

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
            <div class="form-section-title">浮点格式</div>
            <div class="form-grid">
              <label class="form-field">
                <span>总二进制长度 <b>m</b></span>
                <select id="modal-m" data-modal-field="m" data-focus-id="modal-m">${selectOptions(LIMITS.m.min, LIMITS.m.max, settings.m)}</select>
                <small>4–16 bits；固定包含 1 bit 符号位 S</small>
              </label>
              <label class="form-field">
                <span>指数（阶码）位数 <b>x</b></span>
                <select id="modal-x" data-modal-field="x" data-focus-id="modal-x">${selectOptions(LIMITS.x.min, maxX, settings.x)}</select>
                <small>2 … m−2；尾数 M 占 m − x − 1 bits</small>
              </label>
            </div>

            <div class="config-preview">
              <div><span>位宽划分</span><strong>S 1 + E ${settings.x} + M ${info.mantissaBits} = ${settings.m}</strong></div>
              <div><span>指数偏置 Bias</span><strong>2^(${settings.x}−1) − 1 = ${info.bias}</strong></div>
              <div><span>正规数指数范围</span><strong>${info.minNormalExponent} … ${info.maxNormalExponent}</strong></div>
              <div><span>最大有限值</span><strong>≈ ${maxFiniteText}</strong></div>
            </div>

            <div class="form-section-title form-section-gap">题目数值</div>
            <div class="source-grid" role="radiogroup" aria-label="出题方式">
              <button type="button" id="source-random" class="${draft.source === 'random' ? 'is-active' : ''}" role="radio" aria-checked="${draft.source === 'random'}" data-action="modal-set-source" data-source="random" data-focus-id="source-random">
                <span class="source-top"><b>随机取数</b><i class="source-radio" aria-hidden="true"></i></span>
                <span class="source-desc">按当前格式随机生成一个可精确表示的正规数。</span>
              </button>
              <button type="button" id="source-custom" class="${draft.source === 'custom' ? 'is-active' : ''}" role="radio" aria-checked="${draft.source === 'custom'}" data-action="modal-set-source" data-source="custom" data-focus-id="source-custom">
                <span class="source-top"><b>自设数值</b><i class="source-radio" aria-hidden="true"></i></span>
                <span class="source-desc">自行输入十进制有符号浮点数，按该格式编码。</span>
              </button>
            </div>

            ${draft.source === 'custom' ? `
              <div class="custom-value-row">
                <label for="custom-value-input">十进制有符号浮点数</label>
                <input id="custom-value-input" class="custom-value-input" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="例如 -3.75 或 0.375" value="${escapeHtml(draft.customText)}">
                <small>允许正负号与小数；不能精确表示时按 IEEE 最近偶数舍入，超出最大有限值时无法应用。</small>
              </div>` : ''}

            ${modalState.error ? `<p class="form-warning" id="modal-error">${escapeHtml(modalState.error)}</p>` : ''}
          </div>
          <div class="modal-foot">
            <span class="modal-foot-note">应用后将生成新题目，并将 S-E-M 槽位重置为全 0。</span>
            <div class="modal-foot-right">
              <button type="button" class="btn btn-ghost" data-action="close-modal">取消</button>
              <button type="button" class="btn btn-ink" data-action="modal-apply">应用并出题</button>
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
              <h2 id="modal-title">IEEE 风格浮点规则</h2>
            </div>
            <button type="button" class="icon-btn" data-action="close-modal" aria-label="关闭规则说明" data-autofocus>${icon('close')}</button>
          </div>
          <div class="modal-body rules-body">
            <section>
              <h3>格式与偏置</h3>
              <p>总长 m bits，依次为 1 bit 符号位 <code>S</code>、x bits 指数（阶码）<code>E</code>、M = m − x − 1 bits 尾数 <code>M</code>。指数偏置为：</p>
              <div class="formula-row"><code>Bias = 2^(x−1) − 1</code></div>
            </section>
            <section>
              <h3>编码规则</h3>
              <ul class="rule-list">
                <li><b>正规数</b>（1 ≤ E ≤ 2^x − 2）：<code>值 = (−1)^S × (1.M)₂ × 2^(E − Bias)</code>，其中 <code>1.M</code> 含隐含的前导 1。</li>
                <li><b>零与次正规数</b>（E = 0）：M = 0 表示 ±0；M ≠ 0 时 <code>值 = (−1)^S × (0.M)₂ × 2^(1 − Bias)</code>。</li>
                <li><b>保留指数</b>：E = 2^x − 1（全 1）保留给无穷大 / NaN；随机取数不会产生该指数，自设数值超出最大有限值时不会被接受。</li>
                <li><b>舍入</b>：随机取数生成可精确表示的正规数；自设数值若不能精确表示，按 IEEE 最近偶数（round-to-nearest, ties-to-even）舍入。</li>
              </ul>
            </section>
            <section>
              <h3>作答、Check 与 Show Answer</h3>
              <ul class="rule-list">
                <li>S-E-M 槽位初始全 0；点击切换 0/1，也可键盘输入、退格或组内粘贴二进制串。</li>
                <li><code>E</code> 下方实时显示 E 二进制串对应的无符号十进制值（不含 Bias）。</li>
                <li><code>Check</code> 将当前 S、E、M 三段分别与正确编码比较；<code>Show Answer</code> 展开完整正确二进制串及分段结果。</li>
                <li>草稿区的十进制小数与 ×2 / ÷2 仅用于草稿缩放，不影响 S-E-M 槽位与核对。</li>
              </ul>
            </section>
          </div>
          <div class="modal-foot">
            <span class="modal-foot-note">格式配置与随机 / 自设数值均在“设置”中调整。</span>
            <div class="modal-foot-right">
              <button type="button" class="btn btn-ink" data-action="close-modal">知道了</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  /* ------------------------------------------------------------------------
     Main render
     ------------------------------------------------------------------------ */

  function renderBitsGroup(group, arr) {
    return arr.map((bit, index) => `
      <button type="button" class="fp-bit bit-${group} ${bit === '1' ? 'is-one' : 'is-zero'}" data-fp-group="${group}" data-fp-index="${index}" aria-label="${bitAriaLabel(group, index, bit)}" aria-pressed="${bit === '1'}">${bit}</button>
    `).join('');
  }

  function renderApp(focusId) {
    const settings = state.settings;
    const info = formatInfo(settings);
    const eVal = eUnsignedValue();
    const targetText = formatTargetDisplay(state.target.value);
    const sourceLabel = state.source === 'custom' ? '自设数值' : '随机取数';

    const app = document.getElementById('app');
    app.innerHTML = `
      <header class="topbar">
        <div class="topbar-inner">
          <a class="brand" href="#" data-action="brand-home" aria-label="FloatLab 浮点数表示练习">
            <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
            <span class="brand-text"><strong>浮点表示</strong><small>FLOATLAB</small></span>
          </a>
          <div class="topbar-right">
            <div class="topbar-meta">
              <span class="topbar-chip">m = <b>${settings.m}</b></span>
              <span class="topbar-chip">x = <b>${settings.x}</b></span>
              <span class="topbar-chip">bias = <b>${info.bias}</b></span>
            </div>
            <div class="topbar-actions">
              <a class="nav-btn nav-portal" href="../index.html" title="返回练习中心首页">${icon('home')} <span>返回首页</span></a>
              <button type="button" class="nav-btn" data-action="open-rules">${icon('book')} <span>规则</span></button>
              <button type="button" class="nav-btn" data-action="open-settings" data-focus-id="open-settings">${icon('sliders')} <span>设置</span></button>
            </div>
          </div>
        </div>
      </header>

      <main class="view" id="main" tabindex="-1">
        <header class="page-head">
          <p class="eyebrow">IEEE-Style Floating Point · 浮点数表示练习</p>
          <div class="page-head-row">
            <h1>浮点数表示练习</h1>
            <p>把顶部给出的十进制有符号浮点数编码为 S-E-M 二进制串，底部草稿区可用于 ×2 / ÷2 缩放。</p>
          </div>
        </header>

        <section class="panel target-panel" aria-label="题目数值">
          <div class="target-main">
            <div class="target-copy">
              <span class="kicker">TARGET VALUE</span>
              <h2>请表示下面的十进制有符号浮点数</h2>
              <div class="target-meta">
                <span class="spec-chip chip-s">S = <b>1</b> bit</span>
                <span class="spec-chip chip-e">E = <b>${settings.x}</b> bits</span>
                <span class="spec-chip chip-m">M = <b>${info.mantissaBits}</b> bits</span>
                <span class="spec-chip">bias = <b>${info.bias}</b></span>
                <span class="spec-chip accent">${sourceLabel}</span>
              </div>
            </div>
            <div class="target-side">
              <div class="target-number" id="target-value" aria-label="题目十进制数值">${targetText}</div>
              ${state.source === 'random' ? `<button type="button" class="btn btn-ghost btn-compact" data-action="new-target" data-focus-id="new-target">${icon('refresh')} <span>换一题</span></button>` : ''}
            </div>
          </div>
        </section>

        <section class="panel sem-panel" aria-label="S-E-M 提交区">
          <div class="panel-head">
            <div class="panel-title">
              <span class="kicker">S · E · M</span>
              <h2>提交区</h2>
            </div>
            <button type="button" class="btn btn-ghost btn-compact" data-action="clear-bits" data-focus-id="clear-bits">${icon('reset')} <span>清零</span></button>
          </div>

          <div class="sem-stage">
            <div class="sem-scroll">
              <div class="sem-groups" role="group" aria-label="S-E-M 二进制槽位">
                <div class="sem-group group-s" data-group="s">
                  <div class="fp-label"><b>S</b><small>1 bit</small></div>
                  <div class="fp-bits">${renderBitsGroup('s', state.bits.s)}</div>
                  <div class="group-foot" aria-hidden="true"></div>
                </div>

                <div class="sem-group group-e" data-group="e">
                  <div class="fp-label"><b>E</b><small>${settings.x} bits</small></div>
                  <div class="fp-bits">${renderBitsGroup('e', state.bits.e)}</div>
                  <div class="group-foot e-value-box" title="E 内当前二进制串对应的无符号十进制值">
                    <span>E 无符号值</span>
                    <strong id="e-unsigned-value">${eVal}</strong>
                  </div>
                </div>

                <div class="sem-group group-m" data-group="m">
                  <div class="fp-label"><b>M</b><small>${info.mantissaBits} bits</small></div>
                  <div class="fp-bits">${renderBitsGroup('m', state.bits.m)}</div>
                  <div class="group-foot" aria-hidden="true"></div>
                </div>
              </div>
            </div>
          </div>

          <div class="sem-actions">
            <button type="button" class="btn btn-check" data-action="check-float" data-focus-id="check-float">${icon('check')} <span>Check</span></button>
            <button type="button" class="answer-toggle ${state.showAnswer ? 'is-active' : ''}" data-action="toggle-float-answer" data-focus-id="toggle-float-answer" aria-pressed="${state.showAnswer}" aria-expanded="${state.showAnswer}" aria-controls="float-answer-panel" title="显示或隐藏正确二进制串">${icon('eye')} <span>Show Answer</span></button>
          </div>
          <div class="feedback-slot" id="float-feedback" aria-live="polite"></div>
          <div class="float-answer-panel" id="float-answer-panel" ${state.showAnswer ? '' : 'hidden'}>
            ${renderFloatAnswerHTML()}
          </div>
          <p class="sem-note">点击槽位切换 0 / 1，也可直接输入或粘贴二进制串。</p>
        </section>

        <section class="panel draft-panel" aria-label="草稿区">
          <div class="panel-head">
            <div class="panel-title">
              <span class="kicker">SCRATCHPAD</span>
              <h2>草稿区</h2>
            </div>
            <span class="mini-tag">十进制小数缩放</span>
          </div>

          <div class="draft-grid">
            <div class="draft-input-wrap">
              <label for="decimal-input">输入十进制小数</label>
              <input id="decimal-input" class="decimal-input" type="text" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="例如 0.375" value="${escapeHtml(state.draft.text)}">
            </div>

            <div class="draft-buttons" role="group" aria-label="草稿运算">
              <button type="button" class="btn btn-scale btn-mul" data-action="draft-op" data-op="mul">×2</button>
              <button type="button" class="btn btn-scale btn-div" data-action="draft-op" data-op="div">÷2</button>
            </div>

            <div class="draft-result" aria-live="polite">
              <div class="result-head">
                <span class="result-label">结果</span>
                <button type="button" class="backfill-btn" id="backfill-btn" data-action="backfill-result" disabled title="把结果填回输入框，便于继续 ×2 / ÷2">回填到输入</button>
              </div>
              <div class="result-line">
                <span class="result-expr" id="draft-expr">输入十进制小数，点击 ×2 或 ÷2</span>
                <strong class="result-value" id="draft-value">—</strong>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer class="site-footer">
        <span>FloatLab 浮点数表示练习 · IEEE 风格 S-E-M</span>
        <span class="footer-mono">SIGN · EXPONENT · MANTISSA</span>
      </footer>`;

    updateDraftResult();
    restoreFocus(focusId);
    document.title = `浮点数表示练习 · ${sourceLabel} · FloatLab`;
  }

  function restoreFocus(focusId) {
    if (!focusId) return;
    const target = document.querySelector(`[data-focus-id="${focusId}"]`);
    if (target && !target.disabled) {
      try { target.focus({ preventScroll: true }); } catch (error) { target.focus(); }
    }
  }

  /* ------------------------------------------------------------------------
     Events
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
    else if (action === 'modal-apply') applySettings();
    else if (action === 'modal-set-source') {
      if (!modalState || modalState.type !== 'settings') return;
      modalState.draft.source = actionEl.dataset.source === 'custom' ? 'custom' : 'random';
      if (!modalState.draft.customText) modalState.draft.customText = plainNumber(state.target.value);
      modalState.error = '';
      renderModal(actionEl.dataset.source === 'custom' ? 'custom-value-input' : 'source-random');
    } else if (action === 'clear-bits') clearBits();
    else if (action === 'new-target') newRandomTarget();
    else if (action === 'check-float') checkFloatAnswer();
    else if (action === 'toggle-float-answer') toggleFloatAnswer();
    else if (action === 'draft-op') applyDraftOperation(actionEl.dataset.op);
    else if (action === 'backfill-result') backfillDraft();
  }

  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.matches('[data-modal-backdrop]')) {
      closeModal();
      return;
    }
    const bitCell = target.closest('.fp-bit');
    if (bitCell) {
      cycleBit(bitCell);
      return;
    }
    const actionEl = target.closest('[data-action]');
    if (actionEl) handleAction(actionEl, event);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modalState) {
      closeModal();
      event.preventDefault();
      return;
    }
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (handleBitKeydown(event)) return;
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.id === 'decimal-input') {
      event.preventDefault();
      applyDraftOperation(state.draft.lastOp === 'div' ? 'div' : 'mul');
    }
  });

  document.addEventListener('paste', handlePaste);

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.id === 'decimal-input') {
      const cleaned = target.value.replace(/[^0-9.+\-]/g, '');
      if (target.value !== cleaned) target.value = cleaned;
      state.draft.text = cleaned;
      updateDraftResult();
    } else if (target.id === 'custom-value-input') {
      if (!modalState || modalState.type !== 'settings') return;
      const cleaned = target.value.replace(/[^0-9.+\-]/g, '');
      if (target.value !== cleaned) target.value = cleaned;
      modalState.draft.customText = cleaned;
      if (modalState.error) {
        modalState.error = '';
        const errEl = document.getElementById('modal-error');
        if (errEl) errEl.remove();
      }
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
    if (field === 'm') {
      modalState.draft.m = clampInt(value, LIMITS.m.min, LIMITS.m.max, modalState.draft.m);
      const maxX = Math.max(LIMITS.x.min, modalState.draft.m - 2);
      if (modalState.draft.x > maxX) modalState.draft.x = maxX;
      modalState.error = '';
      renderModal('modal-m');
    } else if (field === 'x') {
      const maxX = Math.max(LIMITS.x.min, modalState.draft.m - 2);
      modalState.draft.x = clampInt(value, LIMITS.x.min, maxX, modalState.draft.x);
      modalState.error = '';
      renderModal('modal-x');
    }
  });

  saveState();
  renderApp();

  /* Exposed for console checks / automated tests */
  window.FloatLab = Object.freeze({
    defaults: { ...DEFAULT_SETTINGS },
    limits: { ...LIMITS },
    formatInfo: (settings) => formatInfo(normalizeSettings(settings)),
    encodeDecimal: (value, settings) => encodeDecimal(Number(value), normalizeSettings(settings)),
    generateRandomTarget: (settings) => generateRandomTarget(normalizeSettings(settings))
  });
})();

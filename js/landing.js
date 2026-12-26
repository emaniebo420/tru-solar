(function () {
  'use strict';

  const { CONFIG, compute, formatPeso } = window.TruSolar;
  const $ = (sel, root = document) => root.querySelector(sel);
  const STORAGE_KEY = 'trusolar_proposal';
  const CONTACT_EMAIL = 'trusolarmanila@gmail.com';

  /* ── Mobile navigation ─────────────────────────────────────────── */
  function initNav() {
    const toggle = $('#nav-toggle');
    const nav = $('#site-nav');
    if (!toggle || !nav) return;

    const setOpen = (open) => {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Menu');
    };

    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
    nav.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener('click', (e) => {
      if (nav.classList.contains('is-open') && !nav.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
    window.matchMedia('(min-width: 821px)').addEventListener('change', () => setOpen(false));
  }

  /* ── Saved calculator run (shared with calculator.js) ──────────── */
  function loadSavedInput() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      const input = saved && saved.v === 2 && saved.input;
      if (!input) return null;
      // A custom panel count only holds for the panel size it was chosen with.
      return input.panelWatts === CONFIG.PANEL_WATTS ? input : { ...input, panels: null };
    } catch (e) {
      return null;
    }
  }

  /* ── Example estimate (hero panel) ─────────────────────────────── */
  const EXAMPLE = { type: 'residential', bill: 7500, project: 'Roof', roofType: 'Metal' };

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  }

  function initExample() {
    const range = document.getElementById('bill-range');
    if (!range) return;
    const pIn = document.getElementById('bill-panels');
    const bIn = document.getElementById('bill-battery');
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    let panels = null;   // null = recommended for the chosen bill
    let battery = 0;

    setText('bill-note', `Estimate for a residential metal roof at Meralco's ${CONFIG.RATE_PERIOD} rate of ₱${CONFIG.RATE_PER_KWH.toFixed(2)} per kWh. A site visit is needed for a quotation.`);

    const update = () => {
      const bill = Number(range.value);
      const r = compute({ ...EXAMPLE, bill, panels, batteryKwh: battery });
      if (!r) return;
      const pct = ((bill - range.min) / (range.max - range.min)) * 100;
      range.style.setProperty('--fill', pct + '%');
      range.setAttribute('aria-valuetext', formatPeso(bill) + ' per month');
      pIn.value = r.panels;
      bIn.value = battery;
      setText('bill-now', formatPeso(bill));
      setText('bill-after', formatPeso(r.futureBill));
      setText('bill-save', formatPeso(r.monthlySavings));
      setText('bill-kwp', `${r.kwp.toFixed(2)} kWp, ${r.panels} panels`);
      setText('bill-cost', formatPeso(r.cost.total));
      setText('bill-payback', r.paybackYears.toFixed(1) + ' years');
    };
    const setPanels = (v) => { if (Number.isFinite(v)) { panels = clamp(Math.round(v), 1, 200); update(); } };
    const setBattery = (v) => { if (Number.isFinite(v)) { battery = clamp(Math.round(v * 2) / 2, 0, 60); update(); } };

    range.addEventListener('input', () => { panels = null; update(); });
    document.getElementById('bill-panels-minus').addEventListener('click', () => setPanels(Number(pIn.value) - 1));
    document.getElementById('bill-panels-plus').addEventListener('click', () => setPanels(Number(pIn.value) + 1));
    pIn.addEventListener('change', () => setPanels(Number(pIn.value)));
    document.getElementById('bill-battery-minus').addEventListener('click', () => setBattery(Number(bIn.value) - 0.5));
    document.getElementById('bill-battery-plus').addEventListener('click', () => setBattery(Number(bIn.value) + 0.5));
    bIn.addEventListener('change', () => setBattery(Number(bIn.value)));
    update();
  }

  /* ── Savings over time: section appears only after a calculator run ─ */
  function initRoi() {
    const input = loadSavedInput();
    const r = input && compute(input);
    if (!r) return;

    const net = (years) => r.annualSavings * years - r.cost.total;
    [5, 10, 25].forEach((years) => {
      const el = document.getElementById('roi-' + years);
      const value = net(years);
      el.textContent = formatPeso(value);
      el.classList.toggle('is-negative', value < 0);
    });

    [5, 25].forEach((years) => {
      const withSolar = r.cost.total + r.futureBill * 12 * years;
      const without = r.bill * 12 * years;
      const max = Math.max(withSolar, without);
      const bars = [
        ['bw' + years, withSolar, 'With solar: '],
        ['bwo' + years, without, 'Without solar: '],
      ];
      bars.forEach(([id, value, label]) => {
        const bar = document.getElementById(id);
        bar.style.width = Math.max(18, (value / max) * 100) + '%';
        bar.textContent = label + formatPeso(value);
      });
    });

    $('#roi').hidden = false;
  }

  /* ── Contact form ──────────────────────────────────────────────── */
  function initContactForm() {
    const form = $('#contact-form');
    if (!form) return;
    const success = $('#form-success');
    const fields = {
      name: { input: $('#f-name'), error: $('#err-name') },
      phone: { input: $('#f-phone'), error: $('#err-phone') },
    };

    const setInvalid = (key, invalid) => {
      const { input, error } = fields[key];
      input.setAttribute('aria-invalid', String(invalid));
      error.hidden = !invalid;
    };

    Object.keys(fields).forEach((key) => {
      fields[key].input.addEventListener('input', () => setInvalid(key, false));
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      const trimmed = (v) => (v || '').trim();

      const invalid = { name: !trimmed(data.name), phone: !trimmed(data.phone) };
      Object.keys(invalid).forEach((key) => setInvalid(key, invalid[key]));
      const firstBad = Object.keys(invalid).find((key) => invalid[key]);
      if (firstBad) { fields[firstBad].input.focus(); return; }

      const lines = [
        `Name: ${trimmed(data.name)}`,
        `Phone: ${trimmed(data.phone)}`,
        trimmed(data.email) && `Email: ${trimmed(data.email)}`,
        trimmed(data.location) && `Location: ${trimmed(data.location)}`,
        data.type && `Type of inquiry: ${data.type}`,
        trimmed(data.message) && `\nMessage:\n${trimmed(data.message)}`,
      ].filter(Boolean);

      const subject = `Solar inquiry from ${trimmed(data.name)}`;
      const href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;

      form.hidden = true;
      success.hidden = false;
      success.focus();
      window.location.href = href;
    });

    $('#form-reset').addEventListener('click', () => {
      success.hidden = true;
      form.hidden = false;
      fields.name.input.focus();
    });

    prefillFromCalculator(form);
  }

  /** When arriving from "Request a site visit", carry the proposal over so the visitor does not retype it. */
  function prefillFromCalculator(form) {
    if (new URLSearchParams(window.location.search).get('from') !== 'calculator') return;
    const input = loadSavedInput();
    const r = input && compute(input);
    if (!r) return;

    const set = (id, value) => { const el = document.getElementById(id); if (el && !el.value) el.value = value; };
    if (input.address) set('f-location', input.address);
    set('f-type', r.type === 'commercial' ? 'Commercial installation' : 'Residential installation');
    set('f-message', [
      'I used the online calculator and would like a site assessment.',
      `Monthly bill: ${formatPeso(r.bill)}`,
      `Project: ${r.project}${r.roofType ? ' (' + r.roofType + ' roof)' : ''}`,
      `Estimated system: ${r.kwp.toFixed(2)} kWp, ${r.panels} panels`,
    ].join('\n'));
  }

  /* ── Installation list ─────────────────────────────────────────── */
  // Every row is in the HTML; without JavaScript the full table stays visible.
  function initInstalls() {
    const table = $('#installs');
    const toggle = $('#installs-toggle');
    if (!table || !toggle) return;
    const total = table.tBodies[0].rows.length;

    const setOpen = (open) => {
      table.classList.toggle('is-collapsed', !open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.textContent = open ? 'Show fewer' : `Show all ${total} installations`;
    };

    toggle.hidden = false;
    setOpen(false);
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      setOpen(open);
      if (!open) toggle.scrollIntoView({ block: 'center' });
    });
  }

  /* ── Footer year ───────────────────────────────────────────────── */
  function initYear() {
    const el = $('#copy-year');
    if (el) el.textContent = String(new Date().getFullYear());
  }

  document.addEventListener('DOMContentLoaded', () => {
    initNav();
    initExample();
    initRoi();
    initContactForm();
    initInstalls();
    initYear();
  });
})();

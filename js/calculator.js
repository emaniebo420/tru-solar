(function () {
  'use strict';

  const { CONFIG, compute, formatPeso, billToDailyKwh, dailyKwhToBill } = window.TruSolar;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const STORAGE_KEY = 'trusolar_proposal';
  const TOTAL_STEPS = 5;

  /* ── State ─────────────────────────────────────────────────────── */
  const state = {
    step: 1,
    type: null,        // residential | commercial
    bill: null,        // PHP per month
    dailyKwh: null,
    project: null,     // Roof | Ground | Canopy
    roofType: null,    // Metal | Shingles | Tiles | Flatroof
    address: '',
    graphMode: 'day',
    inputMode: 'bill', // bill | kwh
    batteryKwh: 0,
    panels: null,      // null = recommended
    customKey: null,
  };

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function wireCustomize() {
    const pIn = $('#panelsInput'), bIn = $('#batteryInput');
    const setPanels = (v) => { if (Number.isFinite(v)) { state.panels = clamp(Math.round(v), 1, 200); buildProposal(); } };
    const setBattery = (v) => { if (Number.isFinite(v)) { state.batteryKwh = clamp(Math.round(v * 2) / 2, 0, 60); buildProposal(); } };
    $('#panelsMinus').addEventListener('click', () => setPanels(Number(pIn.value) - 1));
    $('#panelsPlus').addEventListener('click', () => setPanels(Number(pIn.value) + 1));
    pIn.addEventListener('change', () => setPanels(Number(pIn.value)));
    $('#batteryMinus').addEventListener('click', () => setBattery(Number(bIn.value) - 0.5));
    $('#batteryPlus').addEventListener('click', () => setBattery(Number(bIn.value) + 0.5));
    bIn.addEventListener('change', () => setBattery(Number(bIn.value)));
    $('#customReset').addEventListener('click', () => { state.panels = null; state.batteryKwh = 0; buildProposal(); });
  }
  document.addEventListener('DOMContentLoaded', wireCustomize);

  /* ── Elements ──────────────────────────────────────────────────── */
  const el = {
    back: $('#btnBack'), next: $('#btnNext'), book: $('#btnBook'),
    progress: $('#progressHeader'), progressBar: $('#progressBar'), progressFill: $('#progressFill'),
    stepLabel: $('#stepLabel'),
    bill: $('#billInput'), kwh: $('#kwhInput'), addr: $('#addrInput'),
    billErr: $('#billErr'), kwhErr: $('#kwhErr'),
    modal: $('#roofModal'), roofConfirm: $('#roofConfirm'), roofHint: $('#roofHint'),
    roofSummary: $('#roofSummary'), canvas: $('#usageChart'),
  };

  function canProceed() {
    switch (state.step) {
      case 1: return !!state.type;
      case 2: return !!(state.bill || state.dailyKwh);
      case 3: return !!state.project && (state.project !== 'Roof' || !!state.roofType);
      default: return true;
    }
  }

  /* ── Rendering ─────────────────────────────────────────────────── */
  function render({ moveFocus = true } = {}) {
    for (let i = 1; i <= TOTAL_STEPS; i++) {
      $('#step' + i).hidden = i !== state.step;
      $('#vis' + i).classList.toggle('is-active', i === state.step);
    }

    const pct = Math.round((state.step / TOTAL_STEPS) * 100);
    el.progress.hidden = !(state.step > 1 && state.step < TOTAL_STEPS);
    el.stepLabel.textContent = `Step ${state.step} of ${TOTAL_STEPS}`;
    el.progressFill.style.width = pct + '%';
    el.progressBar.setAttribute('aria-valuenow', String(pct));

    const final = state.step === TOTAL_STEPS;
    el.back.hidden = state.step === 1;
    el.next.hidden = final;
    el.book.hidden = !final;
    el.next.disabled = !canProceed();

    if (moveFocus) {
      const heading = $(`#step${state.step} .w-title`);
      if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: false }); }
    }
    if (state.step === 2) drawGraph();
    // Load Google Maps only when the visitor reaches the address step.
    if (state.step === 4 && !$('#mapFrame').dataset.loaded) showMap(state.address);
  }

  function showMap(address) {
    const frame = $('#mapFrame');
    frame.dataset.loaded = 'true';
    frame.src = `https://www.google.com/maps?q=${encodeURIComponent(address.trim() || 'Philippines')}&output=embed`;
  }

  /* ── Navigation ────────────────────────────────────────────────── */
  function goNext() {
    if (!canProceed()) {
      if (state.step === 3 && state.project === 'Roof' && !state.roofType) openRoofModal();
      return;
    }
    if (state.step >= TOTAL_STEPS) return;
    state.step += 1;
    if (state.step === TOTAL_STEPS) buildProposal();
    render();
  }

  function goBack() {
    if (state.step > 1) { state.step -= 1; render(); }
  }

  /* ── Generic single-choice button groups ───────────────────────── */
  function choose(buttons, active) {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === active)));
  }

  /* Step 1 */
  $$('[data-type]').forEach((btn) => btn.addEventListener('click', () => {
    state.type = btn.dataset.type;
    choose($$('[data-type]'), btn);
    render({ moveFocus: false });
  }));

  /* Step 2 */
  function showInputMode(mode) {
    state.inputMode = mode;
    $('#bill-mode').hidden = mode !== 'bill';
    $('#kwh-mode').hidden = mode !== 'kwh';
    (mode === 'bill' ? el.bill : el.kwh).focus();
  }
  $$('[data-toggle-mode]').forEach((b) => b.addEventListener('click', () => showInputMode(state.inputMode === 'bill' ? 'kwh' : 'bill')));

  function setInvalid(input, errorEl, invalid) {
    input.setAttribute('aria-invalid', String(invalid));
    errorEl.hidden = !invalid;
  }

  el.bill.addEventListener('input', () => {
    const v = parseFloat(el.bill.value);
    const valid = v > 0 && v <= CONFIG.MAX_BILL;
    state.bill = valid ? v : null;
    state.dailyKwh = valid ? billToDailyKwh(v) : null;
    setInvalid(el.bill, el.billErr, el.bill.value !== '' && !valid);
    drawGraph();
    render({ moveFocus: false });
  });

  el.kwh.addEventListener('input', () => {
    const v = parseFloat(el.kwh.value);
    const valid = v > 0 && v <= CONFIG.MAX_DAILY_KWH;
    state.dailyKwh = valid ? v : null;
    state.bill = valid ? dailyKwhToBill(v) : null;
    setInvalid(el.kwh, el.kwhErr, el.kwh.value !== '' && !valid);
    drawGraph();
    render({ moveFocus: false });
  });

  [el.bill, el.kwh, el.addr].forEach((input) => input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); goNext(); }
  }));

  /* Usage graph */
  const GRAPH_PROFILES = {
    day:    [4, 4, 4.5, 5, 12, 13, 12, 12, 12, 4, 4.5, 4.5],
    night:  [8, 10, 11, 8, 3, 2, 2, 2, 3, 8, 12, 14],
    '24h':  [6, 7, 7, 6, 8, 9, 9, 9, 8, 8, 9, 8],
    custom: [4, 3, 4, 6, 10, 11, 9, 10, 11, 9, 7, 6],
  };
  const HOURS = ['12AM', '2AM', '4AM', '6AM', '8AM', '10AM', '12PM', '2PM', '4PM', '6PM', '8PM', '10PM'];

  $$('[data-mode]').forEach((btn) => btn.addEventListener('click', () => {
    state.graphMode = btn.dataset.mode;
    $$('[data-mode]').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    drawGraph();
  }));

  function drawGraph() {
    const canvas = el.canvas;
    if (!canvas || !canvas.offsetWidth) return;
    const dpr = window.devicePixelRatio || 1;
    const W = canvas.offsetWidth;
    const H = canvas.offsetHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const base = GRAPH_PROFILES[state.graphMode];
    const daily = state.dailyKwh || 20;
    const sum = base.reduce((a, b) => a + b, 0);
    const data = base.map((v) => (v / sum) * daily);
    const pad = { t: 16, r: 16, b: 32, l: 56 };
    const cW = W - pad.l - pad.r;
    const cH = H - pad.t - pad.b;
    const axisMax = Math.max(...data) * 1.3;
    const font = '11px Inter, system-ui, sans-serif';

    ctx.font = font;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
      const v = (axisMax * i) / 5;
      const y = pad.t + cH - (v / axisMax) * cH;
      ctx.strokeStyle = '#E3E6EE';
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(pad.l + cW, y); ctx.stroke();
      ctx.fillStyle = '#6B7280'; ctx.textAlign = 'right';
      ctx.fillText(v.toFixed(1) + ' kWh', pad.l - 8, y + 4);
    }

    ctx.textAlign = 'center'; ctx.fillStyle = '#6B7280';
    const every = W < 480 ? 2 : 1;
    HOURS.forEach((h, i) => {
      if (i % every === 0) ctx.fillText(h, pad.l + (i / (HOURS.length - 1)) * cW, H - 8);
    });

    const pts = data.map((v, i) => ({ x: pad.l + (i / (data.length - 1)) * cW, y: pad.t + cH - (v / axisMax) * cH }));

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pad.t + cH);
    pts.forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.lineTo(pts[pts.length - 1].x, pad.t + cH);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + cH);
    grad.addColorStop(0, 'rgba(27,45,107,.28)');
    grad.addColorStop(1, 'rgba(27,45,107,.02)');
    ctx.fillStyle = grad; ctx.fill();

    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = '#1B2D6B'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.stroke();

    pts.forEach((p) => {
      ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.strokeStyle = '#F0B429'; ctx.lineWidth = 2.5; ctx.stroke();
    });

    canvas.setAttribute('aria-label',
      `Estimated usage by time of day, about ${daily.toFixed(1)} kilowatt-hours in total per day. Illustrative shape.`);
  }

  /* Assumption list and yield table, read from the model so they cannot drift */
  function renderAssumptions() {
    const pct = (n) => Math.round(n * 100) + '%';
    const perKwp = Object.values(CONFIG.COST_PER_KWP).reduce((a, b) => a + b, 0) * (1 + CONFIG.VAT);
    setText('asRate', `₱${CONFIG.RATE_PER_KWH.toFixed(2)} per kWh (Meralco, ${CONFIG.RATE_PERIOD})`);
    setText('asSun', `${CONFIG.PEAK_SUN_HOURS} peak sun hours a day`);
    setText('asLoss', pct(1 - CONFIG.SYSTEM_DERATE));
    setText('asPanel', `${CONFIG.PANEL_WATTS} W`);
    setText('panelSize', `${CONFIG.PANEL_WATTS} W`);
    setText('asOffset', `${pct(CONFIG.OFFSET_BY_TYPE.residential)} for homes, ${pct(CONFIG.OFFSET_BY_TYPE.commercial)} for businesses, rounded up to whole panels`);
    setText('asSavings', `${pct(CONFIG.SAVINGS_REALIZATION)} of the covered amount`);
    setText('asPrice', `About ${formatPeso(perKwp)} per kWp, with VAT`);
    setText('asBattery', `${formatPeso(CONFIG.BATTERY_PER_KWH)} per kWh, before VAT`);

    const roof = CONFIG.YIELD_BY_ROOF;
    const rows = [
      ['Roof:Metal', 'Metal roof', roof.Metal],
      ['Roof:Shingles', 'Shingle roof', roof.Shingles],
      ['Roof:Flatroof', 'Flat roof', roof.Flatroof],
      ['Roof:Tiles', 'Tile roof', roof.Tiles],
      ['Ground', 'Ground mount', CONFIG.YIELD_BY_PROJECT.Ground],
      ['Canopy', 'Canopy', CONFIG.YIELD_BY_PROJECT.Canopy],
    ];
    $('#yieldRows').replaceChildren(...rows.map(([key, label, value]) => {
      const tr = document.createElement('tr');
      tr.dataset.yield = key;
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = label;
      const td = document.createElement('td');
      td.textContent = pct(value);
      tr.append(th, td);
      return tr;
    }));
  }

  /* Step 3 */
  $$('[data-project]').forEach((btn) => btn.addEventListener('click', () => {
    state.project = btn.dataset.project;
    if (state.project !== 'Roof') state.roofType = null;
    choose($$('[data-project]'), btn);
    updateProjectLabels();
    render({ moveFocus: false });
    if (state.project === 'Roof') openRoofModal();
  }));

  function updateProjectLabels() {
    const isRoof = state.project === 'Roof';
    let summary = '';
    if (isRoof) {
      summary = state.roofType
        ? `${state.roofType === 'Flatroof' ? 'Flat' : state.roofType} roof selected.`
        : 'Roof type not selected. Select Roof again to choose it.';
    }
    el.roofSummary.hidden = !summary;
    el.roofSummary.textContent = summary;

    const selected = isRoof ? `Roof:${state.roofType}` : state.project;
    $$('#yieldRows tr').forEach((tr) => tr.classList.toggle('is-selected', tr.dataset.yield === selected));
  }

  /* Roof dialog (native <dialog>: focus trap, Esc and backdrop handled by the browser) */
  let pendingRoof = null;

  function openRoofModal() {
    pendingRoof = state.roofType;
    $$('.modal__opt').forEach((o) => o.setAttribute('aria-pressed', String(o.dataset.roof === pendingRoof)));
    el.roofConfirm.disabled = !pendingRoof;
    el.roofHint.hidden = !!pendingRoof;
    if (typeof el.modal.showModal === 'function') el.modal.showModal(); else el.modal.setAttribute('open', '');
  }
  function closeRoofModal() {
    if (typeof el.modal.close === 'function') el.modal.close(); else el.modal.removeAttribute('open');
  }

  $$('.modal__opt').forEach((btn) => btn.addEventListener('click', () => {
    pendingRoof = btn.dataset.roof;
    $$('.modal__opt').forEach((o) => o.setAttribute('aria-pressed', String(o === btn)));
    el.roofConfirm.disabled = false;
    el.roofHint.hidden = true;
  }));
  $('#roofClose').addEventListener('click', closeRoofModal);
  el.modal.addEventListener('close', updateProjectLabels);
  el.modal.addEventListener('click', (e) => { if (e.target === el.modal) closeRoofModal(); });
  el.roofConfirm.addEventListener('click', () => {
    state.roofType = pendingRoof;
    closeRoofModal();
    updateProjectLabels();
    render({ moveFocus: false });
    el.next.focus();
  });

  /* Step 4 */
  let mapTimer = null;
  el.addr.addEventListener('input', () => {
    state.address = el.addr.value;
    render({ moveFocus: false });
    clearTimeout(mapTimer);
    mapTimer = setTimeout(() => showMap(state.address), 600);
  });

  /* ── Step 5: proposal ──────────────────────────────────────────── */
  function setText(id, text) { document.getElementById(id).textContent = text; }

  function buildProposal() {
    const r = compute({ type: state.type, bill: state.bill, dailyKwh: state.dailyKwh, project: state.project, roofType: state.roofType, batteryKwh: state.batteryKwh });
    if (!r) return;
    const key = [state.type, state.bill, state.dailyKwh, state.project, state.roofType].join('|');
    if (state.customKey !== key) { state.customKey = key; state.panels = null; state.batteryKwh = 0; }
    const base = compute({ type: state.type, bill: state.bill, dailyKwh: state.dailyKwh, project: state.project, roofType: state.roofType });
    state.recPanels = base.recommendedPanels;
    const r2 = compute({ type: state.type, bill: state.bill, dailyKwh: state.dailyKwh, project: state.project, roofType: state.roofType, panels: state.panels, batteryKwh: state.batteryKwh });
    Object.assign(r, r2);
    const pIn = $('#panelsInput'), bIn = $('#batteryInput');
    pIn.value = r.panels; bIn.value = state.batteryKwh;
    const note = $('#customNote');
    const needFull = Math.ceil(r.dailyKwh / (r.productionKwh / r.panels));
    note.textContent = r.panels > needFull
      ? `Panels beyond ${needFull} would produce more than you use, so they add cost but no bill savings here.`
      : `Recommended: ${base.recommendedPanels} panels. Battery adds backup, not extra savings, so payback gets longer.`;
    const pct = Math.round(r.offset * 100);
    const billPct = Math.round((r.monthlySavings / r.bill) * 100);

    $('#barCurrent').style.height = '100%';
    $('#barFuture').style.height = (100 - billPct) + '%';
    $('#barSaved').style.height = billPct + '%';
    setText('lblCurrent', formatPeso(r.bill));
    setText('lblFuture', formatPeso(r.futureBill));

    setText('esUsage', r.dailyKwh.toFixed(1) + ' kWh');
    setText('esProd', r.productionKwh.toFixed(1) + ' kWh');
    setText('esImport', r.importKwh.toFixed(1) + ' kWh');
    setText('esShare', pct + '%');
    $('#energyFill').style.width = pct + '%';

    setText('specKwp', r.kwp.toFixed(2) + ' kWp');
    setText('specPanels', r.panels + ' panels');
    setText('sumCost', formatPeso(r.cost.total));
    setText('accMonthly', formatPeso(r.monthlySavings));
    setText('accPayback', r.paybackYears.toFixed(1) + ' years');
    setText('accLifetime', formatPeso(r.lifetimeSavings));

    setText('pSolar', formatPeso(r.cost.panels));
    setText('pInverter', formatPeso(r.cost.inverter));
    setText('pInstall', formatPeso(r.cost.install));
    const batRow = document.getElementById('rowBattery');
    if (batRow) { batRow.hidden = !r.batteryKwh; setText('pBattery', formatPeso(r.cost.battery)); }
    setText('pVat', formatPeso(r.cost.vat));
    setText('pTotal', formatPeso(r.cost.total));

    // Inputs only; the homepage recomputes from the same model so numbers can never drift apart.
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        v: 2,
        input: { type: state.type, bill: state.bill, dailyKwh: state.dailyKwh, project: state.project, roofType: state.roofType, address: state.address.trim(), panels: state.panels, panelWatts: CONFIG.PANEL_WATTS, batteryKwh: state.batteryKwh },
      }));
    } catch (e) { /* storage unavailable (private mode / quota): homepage projection simply stays hidden */ }
  }

  /* Accordions */
  $$('.acc__head').forEach((head) => head.addEventListener('click', () => {
    const open = head.getAttribute('aria-expanded') !== 'true';
    head.setAttribute('aria-expanded', String(open));
    document.getElementById(head.getAttribute('aria-controls')).hidden = !open;
  }));

  /* Footer actions */
  el.next.addEventListener('click', goNext);
  el.back.addEventListener('click', goBack);
  el.book.addEventListener('click', () => { window.location.href = 'index.html?from=calculator#contact'; });

  window.addEventListener('resize', () => { if (state.step === 2) drawGraph(); });

  renderAssumptions();
  render({ moveFocus: false });
})();

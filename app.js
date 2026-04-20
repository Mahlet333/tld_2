// ── NYU Color Palette constants ──────────────────────────────────────────
const NYU = {
  violet:   '#57068C',
  teal:     '#007a6d',
  magenta:  '#c4005e',
  blue:     '#3a8fad',
  yellow:   '#b8960c',
  dimBg:    '#f7f7f8',
  dimText:  '#8a8aaa'
};

// ── State ────────────────────────────────────────────────────────────────
const state = {
  selectedFamily:      'all',
  selectedDemographic: 'all',
  selectedEngagement:  'all',
  weekRange:           [1, 16],
  selectedCell:        null,
  selectedViolin:      null,
  searchQuery:         ''
};

// ── Helpers ───────────────────────────────────────────────────────────────
const tooltip = d3.select('#tooltip');

function showTooltip(html, event) {
  tooltip.classed('visible', true).html(html);
  positionTooltip(event);
}
function positionTooltip(event) {
  const tt = tooltip.node();
  const w = tt.offsetWidth, h = tt.offsetHeight;
  let x = event.clientX + 14, y = event.clientY - 10;
  if (x + w > window.innerWidth  - 10) x = event.clientX - w - 14;
  if (y + h > window.innerHeight - 10) y = event.clientY - h - 10;
  tooltip.style('left', x + 'px').style('top', y + 'px');
}
function hideTooltip() { tooltip.classed('visible', false); }

function engagementColor(l) {
  if (l === 'High Engagement')     return NYU.teal;
  if (l === 'Moderate Engagement') return NYU.blue;
  return NYU.magenta;
}
function demoColor(d) {
  if (d === 'Emirati')           return NYU.teal;
  if (d === 'South Asian expat') return NYU.magenta;
  return NYU.blue;
}

function filteredData() {
  return ALL_DATA.filter(d => {
    const fOk  = state.selectedFamily === 'all' || d.family_id === state.selectedFamily;
    const dOk  = state.selectedDemographic === 'all' || d.demographic === state.selectedDemographic;
    const wOk  = d.week >= state.weekRange[0] && d.week <= state.weekRange[1];
    const eOk  = state.selectedEngagement === 'all' || d.engagement_label === state.selectedEngagement;
    const sOk  = !state.searchQuery || d.family_id.toLowerCase().includes(state.searchQuery.toLowerCase());
    return fOk && dOk && wOk && eOk && sOk;
  });
}

function dims(id) {
  const el = document.getElementById(id);
  const r  = el.getBoundingClientRect();
  return {
    w: r.width  || el.offsetWidth  || 400,
    h: r.height || el.offsetHeight || 300
  };
}

// ── Live Stats Update ────────────────────────────────────────────────────
function updateStats() {
  const data = filteredData();
  if (!data.length) return;

  // Header pills
  const avgHRV  = d3.mean(data, d => d.hrv_mean);
  const avgSync = d3.mean(data, d => d.sync_score);
  const flagged = data.filter(d => d.annotation_flag).length;

  document.getElementById('pill-sessions').textContent = data.length;
  document.getElementById('pill-hrv').textContent      = avgHRV ? avgHRV.toFixed(1) : '—';
  document.getElementById('pill-sync').textContent     = avgSync ? avgSync.toFixed(3) : '—';
  document.getElementById('pill-flagged').textContent  = flagged;

  // Stats bar
  const high = data.filter(d => d.engagement_label === 'High Engagement').length;
  const mod  = data.filter(d => d.engagement_label === 'Moderate Engagement').length;
  const low  = data.filter(d => d.engagement_label === 'Low Engagement').length;
  const n    = data.length;

  document.getElementById('sb-high').textContent  = `${high} (${Math.round(high/n*100)}%)`;
  document.getElementById('sb-mod').textContent   = `${mod} (${Math.round(mod/n*100)}%)`;
  document.getElementById('sb-low').textContent   = `${low} (${Math.round(low/n*100)}%)`;
  document.getElementById('sb-flag').textContent  = `${flagged} (${Math.round(flagged/n*100)}%)`;

  // HRV trend: compare first half vs second half of week range
  const [w1, w2] = state.weekRange;
  const mid = Math.floor((w1 + w2) / 2);
  const firstHalf  = data.filter(d => d.week <= mid);
  const secondHalf = data.filter(d => d.week >  mid);
  const trend = firstHalf.length && secondHalf.length
    ? d3.mean(secondHalf, d => d.hrv_mean) - d3.mean(firstHalf, d => d.hrv_mean)
    : 0;
  const trendEl = document.getElementById('sb-trend');
  trendEl.textContent = trend >= 0
    ? `↑ +${trend.toFixed(1)} ms`
    : `↓ ${trend.toFixed(1)} ms`;
  trendEl.className = 'stat-value ' + (trend >= 0 ? '' : 'alert');

  // Visible families
  const famVisible = new Set(data.map(d => d.family_id)).size;
  document.getElementById('sb-fams').textContent = `${famVisible} / 12`;
}

// ── Panel A: HRV ─────────────────────────────────────────────────────────
const mA = { top: 22, right: 18, bottom: 38, left: 50 };
let svgA, gA, xA, yA, lineGenA, areaGenA, iWa, iHa;

function buildPanelA() {
  const { w, h } = dims('panel-a-body');
  iWa = w - mA.left - mA.right;
  iHa = h - mA.top  - mA.bottom;

  d3.select('#panel-a-body').select('svg.chart-svg').remove();

  svgA = d3.select('#panel-a-body').append('svg')
    .attr('class', 'chart-svg')
    .attr('width', w).attr('height', h);

  gA = svgA.append('g').attr('transform', `translate(${mA.left},${mA.top})`);

  xA = d3.scaleLinear().domain([1, 16]).range([0, iWa]);
  yA = d3.scaleLinear().domain([35, 95]).range([iHa, 0]);

  gA.append('g').attr('class', 'a-grid');
  gA.append('g').attr('class', 'a-bglines');
  gA.append('g').attr('class', 'a-band');
  gA.append('g').attr('class', 'a-line');
  gA.append('g').attr('class', 'a-dots');
  gA.append('g').attr('class', 'axis a-xaxis').attr('transform', `translate(0,${iHa})`);
  gA.append('g').attr('class', 'axis a-yaxis');

  gA.append('text').attr('x', iWa/2).attr('y', iHa+32)
    .attr('text-anchor','middle').attr('fill', NYU.dimText).attr('font-size', 9)
    .attr('font-family','var(--font)').attr('font-weight', 700).text('Session Week');
  gA.append('text').attr('transform','rotate(-90)').attr('x',-iHa/2).attr('y',-40)
    .attr('text-anchor','middle').attr('fill', NYU.dimText).attr('font-size', 9)
    .attr('font-family','var(--font)').attr('font-weight', 700).text('Heart Rate Variability (ms)');

  lineGenA = d3.line().x(d=>xA(d.week)).y(d=>yA(d.hrv_mean)).curve(d3.curveBasis);
  areaGenA = d3.area().x(d=>xA(d.week)).y0(d=>yA(d.hrv_lower)).y1(d=>yA(d.hrv_upper)).curve(d3.curveBasis);

  updatePanelA();
  positionAnnotationBox();
}

function updatePanelA() {
  if (!gA) return;
  const data = filteredData();
  const [w1, w2] = state.weekRange;
  const weeks = d3.range(w1, w2 + 1);

  xA.domain([w1, w2]);

  // grid
  gA.select('.a-grid').selectAll('line').data(yA.ticks(6))
    .join('line')
    .attr('x1',0).attr('x2',iWa)
    .attr('y1',d=>yA(d)).attr('y2',d=>yA(d))
    .attr('stroke','#e2e2e6').attr('stroke-width',0.5);

  gA.select('.a-xaxis').call(
    d3.axisBottom(xA)
      .tickValues(weeks.filter((w,i) => i%2===0 || weeks.length<=5))
      .tickSize(4).tickFormat(d=>`W${d}`)
  );
  gA.select('.a-yaxis').call(d3.axisLeft(yA).ticks(6).tickSize(4));

  const showAll = state.selectedFamily === 'all';
  const visibleFamilies = FAMILIES.filter(f =>
    (state.selectedDemographic === 'all' || FAMILY_DEMOGRAPHICS[f] === state.selectedDemographic) &&
    (!state.searchQuery || f.toLowerCase().includes(state.searchQuery.toLowerCase()))
  );

  // bg faint lines
  gA.select('.a-bglines').selectAll('path').remove();
  if (showAll && visibleFamilies.length > 1) {
    visibleFamilies.forEach(fid => {
      const fd = data.filter(d => d.family_id === fid);
      if (fd.length < 2) return;
      gA.select('.a-bglines').append('path')
        .attr('fill','none').attr('stroke', '#c0bdd0')
        .attr('stroke-width',1).attr('opacity',0.4)
        .attr('d', lineGenA(fd));
    });
  }

  // main data
  let mainData;
  if (showAll) {
    mainData = weeks.map(w => {
      const wd = data.filter(d => d.week === w);
      if (!wd.length) return null;
      return {
        week: w,
        hrv_mean:  d3.mean(wd, d=>d.hrv_mean),
        hrv_lower: d3.mean(wd, d=>d.hrv_lower),
        hrv_upper: d3.mean(wd, d=>d.hrv_upper)
      };
    }).filter(Boolean);
  } else {
    mainData = data.filter(d => d.family_id === state.selectedFamily);
  }

  // band
  gA.select('.a-band').selectAll('path').remove();
  if (mainData.length >= 2) {
    gA.select('.a-band').append('path').datum(mainData)
      .attr('fill', NYU.teal).attr('fill-opacity',0.18).attr('d',areaGenA);
  }

  // line
  gA.select('.a-line').selectAll('path').remove();
  if (mainData.length >= 2) {
    gA.select('.a-line').append('path').datum(mainData)
      .attr('fill','none').attr('stroke', NYU.teal).attr('stroke-width',2.5)
      .attr('d',lineGenA);
  }

  // dots
  gA.select('.a-dots').selectAll('*').remove();
  if (!showAll) {
    mainData.forEach(d => {
      const cx = xA(d.week), cy = yA(d.hrv_mean);
      const isSelected = state.selectedCell &&
        state.selectedCell.family_id === d.family_id &&
        state.selectedCell.week === d.week;

      const handlers = el => {
        el.style('cursor','pointer')
          .on('mouseover', ev => showHRVTip(d, ev))
          .on('mousemove', ev => positionTooltip(ev))
          .on('mouseout',  () => hideTooltip())
          .on('click',     () => selectPoint(d));
      };

      if (d.annotation_flag) {
        const s = 6;
        gA.select('.a-dots').append('path')
          .attr('d',`M${cx},${cy-s} L${cx+s},${cy} L${cx},${cy+s} L${cx-s},${cy}Z`)
          .attr('fill', NYU.magenta).call(handlers);
      } else {
        gA.select('.a-dots').append('circle')
          .attr('cx',cx).attr('cy',cy).attr('r',4)
          .attr('fill', NYU.teal).call(handlers);
      }

      if (isSelected) {
        gA.select('.a-dots').append('circle')
          .attr('cx',cx).attr('cy',cy).attr('r',9)
          .attr('fill','none').attr('stroke', NYU.yellow).attr('stroke-width',2)
          .style('pointer-events','none');
      }
    });
  }
}

function showHRVTip(d, ev) {
  showTooltip(`
    <div class="tt-title">${d.family_id} · Week ${d.week}</div>
    <div class="tt-row"><span class="tt-key">HRV</span><span class="tt-val">${d.hrv_mean} ms</span></div>
    <div class="tt-row"><span class="tt-key">Model range</span><span class="tt-val">${d.hrv_lower}–${d.hrv_upper} ms</span></div>
    <div class="tt-row"><span class="tt-key">Engagement</span><span class="tt-val">${d.engagement_label}</span></div>
    <div class="tt-row"><span class="tt-key">EDA peaks</span><span class="tt-val">${d.eda_peak_count} events</span></div>
    <div class="tt-row"><span class="tt-key">Sync score</span><span class="tt-val">${d.sync_score}</span></div>
    ${d.annotation_flag ? `<div class="tt-flag">⚑ Researcher-flagged session</div>` : ''}
  `, ev);
}

function positionAnnotationBox() {
  const box = document.getElementById('annotation-box');
  if (!box || box.dataset.dismissed === '1') return;
  if (!xA || !yA) return;
  const px = mA.left + xA(4) + 18;
  const py = mA.top  + yA(72) - 10;
  box.style.left    = px + 'px';
  box.style.top     = py + 'px';
  box.style.display = 'block';
  box.style.opacity = '1';
}

// ── Panel B: Violin ───────────────────────────────────────────────────────
const mB = { top: 18, right: 16, bottom: 44, left: 46 };

function epanechnikovKDE(bw, thresholds) {
  return function(sample) {
    return thresholds.map(x => [x, d3.mean(sample, v => {
      const u = (x - v) / bw;
      return Math.abs(u) <= 1 ? 0.75*(1 - u*u)/bw : 0;
    })]);
  };
}

function buildPanelB() {
  const { w, h } = dims('panel-b-body');
  const iW = w - mB.left - mB.right;
  const iH = h - mB.top  - mB.bottom;

  d3.select('#panel-b-body').select('svg.chart-svg').remove();

  const svg = d3.select('#panel-b-body').append('svg')
    .attr('class','chart-svg').attr('width',w).attr('height',h);
  const g = svg.append('g').attr('transform',`translate(${mB.left},${mB.top})`);

  const data  = filteredData();
  const demos = ['Emirati', 'South Asian expat', 'Arab expat'];
  const xB = d3.scaleBand().domain(demos).range([0,iW]).padding(0.2);
  const yB = d3.scaleLinear().domain([0,1]).range([iH,0]);

  // grid
  g.selectAll('.vgrid').data(yB.ticks(5)).enter().append('line')
    .attr('x1',0).attr('x2',iW)
    .attr('y1',d=>yB(d)).attr('y2',d=>yB(d))
    .attr('stroke','#e2e2e6').attr('stroke-width',0.5);

  const xAxis = g.append('g').attr('class','axis').attr('transform',`translate(0,${iH})`)
    .call(d3.axisBottom(xB).tickSize(0));

  xAxis.selectAll('text').style('font-size','9px')
    .each(function(d) {
      const words = d.split(' ');
      if (words.length < 3) return;
      const t = d3.select(this);
      t.text(null);
      t.append('tspan').attr('x',0).attr('dy','0em').text(words.slice(0,2).join(' '));
      t.append('tspan').attr('x',0).attr('dy','1.1em').text(words.slice(2).join(' '));
    });

  g.append('g').attr('class','axis')
    .call(d3.axisLeft(yB).ticks(5).tickSize(3).tickFormat(d=>d.toFixed(1)));

  g.append('text').attr('transform','rotate(-90)')
    .attr('x',-iH/2).attr('y',-36)
    .attr('text-anchor','middle').attr('fill', NYU.dimText).attr('font-size',9)
    .attr('font-family','var(--font)').attr('font-weight',700)
    .text('Caregiver-Child Sync Score');

  const kde = epanechnikovKDE(0.12, d3.range(0, 1.01, 0.025));

  demos.forEach(demo => {
    const vals = data.filter(d => d.demographic === demo).map(d => d.sync_score);
    if (!vals.length) return;

    const density = kde(vals);
    const maxD    = d3.max(density, d=>d[1]) || 1;
    const cx      = xB(demo) + xB.bandwidth()/2;
    const halfBW  = xB.bandwidth()/2;
    const xS      = d3.scaleLinear().domain([0,maxD]).range([0,halfBW]);
    const color   = demoColor(demo);
    const isSelected = state.selectedViolin === demo;
    const isDimmed   = state.selectedViolin && !isSelected;

    const vg = g.append('g').style('opacity', isDimmed ? 0.2 : 1).style('cursor','pointer');

    vg.append('path').datum(density).attr('fill',color).attr('opacity',0.85)
      .attr('d', d3.area().x0(d=>cx-xS(d[1])).x1(d=>cx).y(d=>yB(d[0])).curve(d3.curveBasis));
    vg.append('path').datum(density).attr('fill',color).attr('opacity',0.85)
      .attr('d', d3.area().x0(d=>cx).x1(d=>cx+xS(d[1])).y(d=>yB(d[0])).curve(d3.curveBasis));

    const med  = d3.median(vals);
    const mean = d3.mean(vals);
    const hw   = xS(maxD * 0.5);

    vg.append('line').attr('x1',cx-hw).attr('x2',cx+hw)
      .attr('y1',yB(med)).attr('y2',yB(med))
      .attr('stroke','white').attr('stroke-width',1.5);
    vg.append('circle').attr('cx',cx).attr('cy',yB(mean)).attr('r',3.5).attr('fill','white');

    // IQR box
    const q1  = d3.quantile(vals.slice().sort(d3.ascending), 0.25);
    const q3  = d3.quantile(vals.slice().sort(d3.ascending), 0.75);
    vg.append('rect')
      .attr('x', cx - hw * 0.5).attr('y', yB(q3))
      .attr('width', hw).attr('height', Math.max(1, yB(q1) - yB(q3)))
      .attr('fill', 'none').attr('stroke', 'rgba(255,255,255,0.4)')
      .attr('stroke-width', 1).attr('rx', 2);

    if (isSelected) {
      vg.append('rect')
        .attr('x',xB(demo)).attr('y',0)
        .attr('width',xB.bandwidth()).attr('height',iH)
        .attr('fill','none').attr('stroke',color).attr('stroke-width',2)
        .attr('stroke-dasharray','4,3').attr('rx',4).style('pointer-events','none');
    }

    const sessions = data.filter(d => d.demographic === demo);
    const highPct  = sessions.length ? Math.round(sessions.filter(d=>d.engagement_label==='High Engagement').length/sessions.length*100) : 0;
    const modPct   = sessions.length ? Math.round(sessions.filter(d=>d.engagement_label==='Moderate Engagement').length/sessions.length*100) : 0;
    const lowPct   = 100-highPct-modPct;

    vg.on('mouseover', ev => {
      showTooltip(`
        <div class="tt-title">${demo}</div>
        <div class="tt-row"><span class="tt-key">Mean sync</span><span class="tt-val">${mean.toFixed(3)}</span></div>
        <div class="tt-row"><span class="tt-key">Median</span><span class="tt-val">${med.toFixed(3)}</span></div>
        <div class="tt-row"><span class="tt-key">Q1 / Q3</span><span class="tt-val">${q1.toFixed(3)} / ${q3.toFixed(3)}</span></div>
        <div class="tt-row"><span class="tt-key">Sessions</span><span class="tt-val">${sessions.length}</span></div>
        <div class="tt-row"><span class="tt-key">High engagement</span><span class="tt-val">${highPct}%</span></div>
        <div class="tt-row"><span class="tt-key">Moderate</span><span class="tt-val">${modPct}%</span></div>
        <div class="tt-row"><span class="tt-key">Low</span><span class="tt-val">${lowPct}%</span></div>
      `, ev);
    })
    .on('mousemove', ev => positionTooltip(ev))
    .on('mouseout',  () => hideTooltip())
    .on('click', () => {
      if (state.selectedViolin === demo) {
        state.selectedViolin = null;
        state.selectedDemographic = 'all';
        d3.select('#demo-select').property('value','all');
      } else {
        state.selectedViolin = demo;
        state.selectedDemographic = demo;
        d3.select('#demo-select').property('value',demo);
      }
      buildPanelB(); updatePanelA(); buildPanelC();
      updateStats();
    });
  });

  // Empty state
  if (!data.length) {
    g.append('text').attr('x',iW/2).attr('y',iH/2)
      .attr('text-anchor','middle').attr('fill','#b0aac0')
      .attr('font-size',12).attr('font-family','var(--font)')
      .text('No data matches current filters');
  }
}

// ── Panel C: Heatmap ──────────────────────────────────────────────────────
const mC = { top: 14, right: 10, bottom: 32, left: 46 };

function buildPanelC() {
  const { w, h } = dims('panel-c-body');
  d3.select('#panel-c-body').select('svg.chart-svg').remove();

  const families = FAMILIES.filter(f =>
    (state.selectedDemographic === 'all' || FAMILY_DEMOGRAPHICS[f] === state.selectedDemographic) &&
    (!state.searchQuery || f.toLowerCase().includes(state.searchQuery.toLowerCase()))
  );
  const weeks = d3.range(state.weekRange[0], state.weekRange[1]+1);
  const iW = w - mC.left - mC.right;
  const iH = h - mC.top  - mC.bottom;

  const svg = d3.select('#panel-c-body').append('svg')
    .attr('class','chart-svg').attr('width',w).attr('height',h);
  const g = svg.append('g').attr('transform',`translate(${mC.left},${mC.top})`);

  const xC = d3.scaleBand().domain(weeks).range([0,iW]).padding(0.06);
  const yC = d3.scaleBand().domain(families).range([0,iH]).padding(0.06);

  g.append('g').attr('class','axis').attr('transform',`translate(0,${iH})`)
    .call(d3.axisBottom(xC).tickSize(0).tickFormat(d=>`W${d}`))
    .selectAll('text').style('font-size','8px');

  g.append('g').attr('class','axis')
    .call(d3.axisLeft(yC).tickSize(0))
    .selectAll('text').style('font-size','9px').style('cursor','pointer')
    .attr('fill', d => FAMILY_DEMOGRAPHICS[d] ? demoColor(FAMILY_DEMOGRAPHICS[d]) : '#fff')
    .on('click', (ev,fid) => {
      state.selectedFamily = state.selectedFamily===fid ? 'all' : fid;
      d3.select('#family-select').property('value',state.selectedFamily);
      updatePanelA(); buildPanelC(); updateStats();
    });

  const lookup = {};
  ALL_DATA.forEach(d => { lookup[`${d.family_id}-${d.week}`]=d; });

  // Filter for engagement selection
  families.forEach(fid => {
    weeks.forEach(w => {
      const d = lookup[`${fid}-${w}`];
      const passEngagement = !d || state.selectedEngagement === 'all' || d.engagement_label === state.selectedEngagement;
      const isSelected = state.selectedCell &&
        state.selectedCell.family_id===fid && state.selectedCell.week===w;
      const isFamDimmed = state.selectedFamily!=='all' && state.selectedFamily!==fid;

      const cg = g.append('g');

      cg.append('rect')
        .attr('x',xC(w)).attr('y',yC(fid))
        .attr('width',xC.bandwidth()).attr('height',yC.bandwidth())
        .attr('rx',2)
        .attr('fill', d && passEngagement ? engagementColor(d.engagement_label) : '#ededf1')
        .attr('stroke', isSelected ? NYU.yellow : '#0a0012')
        .attr('stroke-width', isSelected ? 2 : 0.7)
        .attr('opacity', isFamDimmed ? 0.15 : (d && !passEngagement ? 0.12 : 1))
        .style('cursor', d ? 'pointer' : 'default')
        .on('mouseover', ev => {
          if (!d) return;
          showTooltip(`
            <div class="tt-title">${fid} · Week ${w}</div>
            <div class="tt-row"><span class="tt-key">Engagement</span><span class="tt-val">${d.engagement_label}</span></div>
            <div class="tt-row"><span class="tt-key">Sync score</span><span class="tt-val">${d.sync_score}</span></div>
            <div class="tt-row"><span class="tt-key">HRV</span><span class="tt-val">${d.hrv_mean} ms</span></div>
            <div class="tt-row"><span class="tt-key">EDA peaks</span><span class="tt-val">${d.eda_peak_count}</span></div>
            <div class="tt-row"><span class="tt-key">Demographic</span><span class="tt-val">${d.demographic}</span></div>
            ${d.annotation_flag ? `<div class="tt-flag">⚑ Researcher-flagged session</div>` : ''}
          `, ev);
        })
        .on('mousemove', ev => positionTooltip(ev))
        .on('mouseout',  () => hideTooltip())
        .on('click',     () => { if (d) selectPoint(d); });

      if (d && d.annotation_flag) {
        cg.append('circle')
          .attr('cx', xC(w)+xC.bandwidth()-4)
          .attr('cy', yC(fid)+4)
          .attr('r',2.5).attr('fill','white')
          .style('pointer-events','none');
      }
    });
  });

  if (!families.length) {
    g.append('text').attr('x',iW/2).attr('y',iH/2)
      .attr('text-anchor','middle').attr('fill','#b0aac0')
      .attr('font-size',11).attr('font-family','var(--font)')
      .text('No families match current filters');
  }
}

// ── Row 3: Detail ─────────────────────────────────────────────────────────
function selectPoint(d) {
  state.selectedCell   = { family_id: d.family_id, week: d.week };
  state.selectedFamily = d.family_id;
  d3.select('#family-select').property('value', d.family_id);

  document.getElementById('detail-row').classList.add('open');

  const above = d.hrv_mean > d.running_mean ? 'above' : d.hrv_mean < d.running_mean ? 'below' : 'at';
  const engDelta = d.week > 1
    ? (() => {
        const prev = ALL_DATA.find(x => x.family_id===d.family_id && x.week===d.week-1);
        if (!prev) return '';
        const diff = (d.sync_score - prev.sync_score).toFixed(3);
        return `<p>Sync change from W${d.week-1}: <span class="dn-value">${diff >= 0 ? '+' : ''}${diff}</span></p>`;
      })()
    : '';

  document.getElementById('detail-narrative').innerHTML = `
    <p style="margin-bottom:5px"><strong style="color:#fff">Family ${d.family_id} · Week ${d.week}</strong>
    <span style="margin-left:8px;font-size:9px;color:${demoColor(d.demographic)};font-weight:700">${d.demographic}</span></p>
    <p>HRV: <span class="dn-value">${d.hrv_mean} ms</span> — ${above} family running avg <span class="dn-value">${d.running_mean} ms</span></p>
    <p>Sync: <span class="dn-value">${d.sync_score}</span> — <span class="dn-value">${d.engagement_label}</span></p>
    <p>EDA peaks: <span class="dn-value">${d.eda_peak_count}</span> arousal events · CI: <span class="dn-value">${d.hrv_lower}–${d.hrv_upper} ms</span></p>
    ${engDelta}
    ${d.annotation_flag ? `<p class="dn-flag">⚑ Researcher note: Session flagged for a notable event.</p>` : ''}
  `;

  drawMiniHRV(d);
  drawEngageDots(d);
  updatePanelA();
  buildPanelC();
  state.selectedViolin = d.demographic;
  buildPanelB();
  updateStats();
}

function drawMiniHRV(sel) {
  const cont = document.getElementById('detail-hrv');
  d3.select(cont).select('svg').remove();
  const { w, h } = dims('detail-hrv');
  const m = {top:8,right:8,bottom:22,left:36};
  const iW=w-m.left-m.right, iH=h-m.top-m.bottom;

  const svg = d3.select(cont).append('svg').attr('width',w).attr('height',h);
  const g = svg.append('g').attr('transform',`translate(${m.left},${m.top})`);

  const fd = ALL_DATA.filter(d=>d.family_id===sel.family_id);
  const x  = d3.scaleLinear().domain([1,16]).range([0,iW]);
  const y  = d3.scaleLinear()
    .domain([d3.min(fd,d=>d.hrv_lower)-4, d3.max(fd,d=>d.hrv_upper)+4])
    .range([iH,0]);

  g.append('g').attr('transform',`translate(0,${iH})`).attr('class','axis')
    .call(d3.axisBottom(x).tickValues([1,4,8,12,16]).tickSize(3).tickFormat(d=>`W${d}`));
  g.append('g').attr('class','axis').call(d3.axisLeft(y).ticks(4).tickSize(3));

  g.append('path').datum(fd)
    .attr('fill', NYU.teal).attr('fill-opacity',0.18)
    .attr('d',d3.area().x(d=>x(d.week)).y0(d=>y(d.hrv_lower)).y1(d=>y(d.hrv_upper)).curve(d3.curveBasis));
  g.append('path').datum(fd)
    .attr('fill','none').attr('stroke', NYU.teal).attr('stroke-width',2)
    .attr('d',d3.line().x(d=>x(d.week)).y(d=>y(d.hrv_mean)).curve(d3.curveBasis));

  // Running mean line
  g.append('path').datum(fd)
    .attr('fill','none').attr('stroke', NYU.yellow).attr('stroke-width',1)
    .attr('stroke-dasharray','3,3')
    .attr('d',d3.line().x(d=>x(d.week)).y(d=>y(d.running_mean)).curve(d3.curveBasis));

  const sw = fd.find(d=>d.week===sel.week);
  if (sw) g.append('circle').attr('cx',x(sw.week)).attr('cy',y(sw.hrv_mean)).attr('r',6).attr('fill', NYU.magenta);
}

function drawEngageDots(sel) {
  const cont = document.getElementById('detail-engagement');
  d3.select(cont).select('svg').remove();
  const { w, h } = dims('detail-engagement');
  const m = {top:8,right:8,bottom:22,left:38};
  const iW=w-m.left-m.right, iH=h-m.top-m.bottom;

  const svg = d3.select(cont).append('svg').attr('width',w).attr('height',h);
  const g = svg.append('g').attr('transform',`translate(${m.left},${m.top})`);

  const fd = ALL_DATA.filter(d=>d.family_id===sel.family_id);
  const x  = d3.scaleLinear().domain([1,16]).range([0,iW]);
  const y  = d3.scaleLinear().domain([0,1]).range([iH,0]);

  g.append('g').attr('transform',`translate(0,${iH})`).attr('class','axis')
    .call(d3.axisBottom(x).tickValues([1,4,8,12,16]).tickSize(3).tickFormat(d=>`W${d}`));
  g.append('g').attr('class','axis')
    .call(d3.axisLeft(y).ticks(4).tickSize(3).tickFormat(d=>d.toFixed(1)));

  g.append('text').attr('transform','rotate(-90)')
    .attr('x',-iH/2).attr('y',-30)
    .attr('text-anchor','middle').attr('fill', NYU.dimText).attr('font-size',8)
    .attr('font-family','var(--font)').attr('font-weight',700).text('Sync score');

  // Trend line
  const lineGen = d3.line().x(d=>x(d.week)).y(d=>y(d.sync_score)).curve(d3.curveMonotoneX);
  g.append('path').datum(fd)
    .attr('fill','none').attr('stroke','rgba(244,236,81,0.3)').attr('stroke-width',1.5)
    .attr('d', lineGen);

  fd.forEach(d => {
    const isSel = d.week===sel.week;
    const cg = g.append('g').style('cursor','pointer')
      .on('mouseover', ev => showHRVTip(d, ev))
      .on('mousemove', ev => positionTooltip(ev))
      .on('mouseout',  () => hideTooltip())
      .on('click',     () => selectPoint(d));

    cg.append('circle')
      .attr('cx',x(d.week)).attr('cy',y(d.sync_score))
      .attr('r', isSel ? 7 : 4)
      .attr('fill', engagementColor(d.engagement_label))
      .attr('stroke', isSel ? NYU.yellow : 'none')
      .attr('stroke-width', isSel ? 2 : 0);
  });
}

// ── CSV Export ────────────────────────────────────────────────────────────
function exportCSV() {
  const data = filteredData();
  const cols = ['family_id','week','demographic','hrv_mean','hrv_lower','hrv_upper',
                 'eda_peak_count','sync_score','engagement_label','annotation_flag','running_mean'];
  const rows = [cols.join(',')];
  data.forEach(d => {
    rows.push(cols.map(c => JSON.stringify(d[c])).join(','));
  });
  const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `coregulation_export_W${state.weekRange[0]}-W${state.weekRange[1]}.csv`;
  a.click();
}

// ── Controls ──────────────────────────────────────────────────────────────
function wireControls() {
  d3.select('#family-select').on('change', function() {
    state.selectedFamily = this.value;
    state.selectedCell   = null;
    updatePanelA(); buildPanelC(); updateStats();
  });

  d3.select('#demo-select').on('change', function() {
    state.selectedDemographic = this.value;
    state.selectedViolin = this.value === 'all' ? null : this.value;
    state.selectedCell   = null;
    updatePanelA(); buildPanelB(); buildPanelC(); updateStats();
  });

  d3.select('#engage-select').on('change', function() {
    state.selectedEngagement = this.value;
    state.selectedCell = null;
    updatePanelA(); buildPanelB(); buildPanelC(); updateStats();
  });

  const s1    = document.getElementById('week-start');
  const s2    = document.getElementById('week-end');
  const fill  = document.getElementById('range-fill');
  const label = document.getElementById('range-label');

  function syncSlider() {
    let v1=+s1.value, v2=+s2.value;
    if (v1>v2) [v1,v2]=[v2,v1];
    state.weekRange=[v1,v2];
    label.textContent=`W${v1}–W${v2}`;
    const p1=(v1-1)/15*100, p2=(v2-1)/15*100;
    fill.style.left=p1+'%'; fill.style.width=(p2-p1)+'%';
    updatePanelA(); buildPanelB(); buildPanelC(); updateStats();
  }
  s1.addEventListener('input', syncSlider);
  s2.addEventListener('input', syncSlider);
  syncSlider();

  document.getElementById('ann-dismiss').addEventListener('click', () => {
    const box = document.getElementById('annotation-box');
    box.style.opacity = '0';
    setTimeout(() => box.style.display='none', 300);
    box.dataset.dismissed = '1';
  });

  document.getElementById('detail-close').addEventListener('click', () => {
    document.getElementById('detail-row').classList.remove('open');
    state.selectedCell   = null;
    state.selectedFamily = 'all';
    d3.select('#family-select').property('value','all');
    updatePanelA(); buildPanelC(); updateStats();
  });

  // Search
  document.getElementById('search-input').addEventListener('input', function() {
    state.searchQuery = this.value.trim();
    state.selectedFamily = 'all';
    d3.select('#family-select').property('value','all');
    updatePanelA(); buildPanelB(); buildPanelC(); updateStats();
  });

  // Export
  document.getElementById('export-btn').addEventListener('click', exportCSV);

  // Keyboard shortcuts
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') {
      document.getElementById('detail-row').classList.remove('open');
      state.selectedCell   = null;
      state.selectedFamily = 'all';
      state.selectedViolin = null;
      state.selectedDemographic = 'all';
      state.selectedEngagement  = 'all';
      state.searchQuery = '';
      d3.select('#family-select').property('value','all');
      d3.select('#demo-select').property('value','all');
      d3.select('#engage-select').property('value','all');
      document.getElementById('search-input').value = '';
      updatePanelA(); buildPanelB(); buildPanelC(); updateStats();
    }
  });
}

// ── Init ──────────────────────────────────────────────────────────────────
function init() {
  wireControls();
  requestAnimationFrame(() => requestAnimationFrame(() => {
    buildPanelA();
    buildPanelB();
    buildPanelC();
    updateStats();
  }));

  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => {
      buildPanelA(); buildPanelB(); buildPanelC();
    }, 150);
  });
}

document.addEventListener('DOMContentLoaded', init);

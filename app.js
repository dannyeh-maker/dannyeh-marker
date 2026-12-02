/* =========================================================
   偉哥的保單健檢工作室 V3.0｜互動控制、SVG 圖表、What-If 模擬、
   LINE 直式 PNG 摘要圖產生器與雙版本 A4 報表
   依賴：engine.js
   ========================================================= */

let state = loadState();
let latestPngDataUrl = "";
let latestPngBlob = null;

function isLineInAppBrowser() {
  return /Line\//i.test(navigator.userAgent || "");
}

function isIOSDevice() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}

function openInExternalBrowser() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set("openExternalBrowser", "1");
    window.location.href = url.toString();
  } catch {
    window.location.href = "https://dannyeh-wealth.vercel.app/?openExternalBrowser=1";
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    const badge = document.getElementById("saveBadge");
    if (badge) {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, "0");
      const mm = String(now.getMinutes()).padStart(2, "0");
      badge.textContent = `● 已自動儲存 (${hh}:${mm})`;
    }
  } catch {
    // 略過瀏覽器儲存限制
  }
}

// =========================================================
// 手寫 Inline SVG 圖表（甜甜圈、單/雙層雷達、What-If 雷達、退休折線）
// =========================================================
function buildDonutSVG(slices, totalValue, centerLabel, centerValueText) {
  const size = 210;
  const cx = size / 2;
  const cy = size / 2;
  const r = 72;
  const circ = 2 * Math.PI * r;

  let offset = 0;
  const validSlices = slices.filter((s) => s.value > 0);
  let circlesHtml = "";

  if (totalValue <= 0 || validSlices.length === 0) {
    circlesHtml = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e8e0ce" stroke-width="24" />`;
  } else {
    validSlices.forEach((item) => {
      const len = (item.value / totalValue) * circ;
      circlesHtml += `
        <circle
          cx="${cx}" cy="${cy}" r="${r}"
          fill="none"
          stroke="${item.color}"
          stroke-width="24"
          stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}"
          transform="rotate(-90 ${cx} ${cy})"
        />`;
      offset += len;
    });
  }

  return `
    <svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${escapeHtml(centerLabel)}">
      ${circlesHtml}
      <text x="${cx}" y="${cy - 6}" text-anchor="middle" font-size="12" fill="#4e6359">${escapeHtml(centerLabel)}</text>
      <text x="${cx}" y="${cy + 18}" text-anchor="middle" font-size="20" font-weight="700" fill="#16382b">${escapeHtml(centerValueText)}</text>
    </svg>
  `;
}

function buildRadarSVG(radarItems, mode = "dual", displayWidth = 340) {
  const vbW = 384;
  const vbH = 290;
  const cx = vbW / 2;
  const cy = vbH / 2 + 8;
  const maxR = 84;
  const count = radarItems.length;

  const pointAt = (index, ratio) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    return {
      x: cx + maxR * ratio * Math.cos(angle),
      y: cy + maxR * ratio * Math.sin(angle)
    };
  };

  let gridHtml = "";
  for (let ring = 1; ring <= 5; ring++) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const pt = pointAt(i, ring / 5);
      pts.push(`${pt.x.toFixed(1)},${pt.y.toFixed(1)}`);
    }
    gridHtml += `<polygon points="${pts.join(" ")}" fill="none" stroke="#e4dccb" stroke-width="1" />`;
  }

  let axisHtml = "";
  const currentPts = [];
  const intentPts = [];
  const afterPts = [];
  let hasAnyIntent = false;

  radarItems.forEach((item, i) => {
    const outer = pointAt(i, 1);
    let anchor = "middle";
    let labelRatio = 1.26;
    if (i === 1) { anchor = "start"; labelRatio = 1.16; }
    else if (i === 4) { anchor = "end"; labelRatio = 1.16; }
    else if (i === 0) { labelRatio = 1.24; }
    const labelPos = pointAt(i, labelRatio);

    axisHtml += `<line x1="${cx}" y1="${cy}" x2="${outer.x.toFixed(1)}" y2="${outer.y.toFixed(1)}" stroke="#e4dccb" stroke-width="1" />`;
    axisHtml += `<text x="${labelPos.x.toFixed(1)}" y="${(labelPos.y + 4).toFixed(1)}" text-anchor="${anchor}" font-size="13" font-weight="600" fill="#1a2f26">${escapeHtml(item.label)}</text>`;

    currentPts.push(pointAt(i, Math.max(0.08, (item.currentScore || 0) / 5)));
    if (item.intentScore !== null && item.intentScore !== undefined) {
      hasAnyIntent = true;
      intentPts.push(pointAt(i, Math.max(0.08, item.intentScore / 5)));
    } else {
      intentPts.push(pointAt(i, 0.08));
    }
    afterPts.push(pointAt(i, Math.max(0.08, (item.afterScore ?? item.currentScore ?? 0) / 5)));
  });

  let layersHtml = "";

  if (mode === "whatif") {
    // 調整前（灰虛線）vs 調整後（森林深綠實線）
    const beforeStr = currentPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const afterStr = afterPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
    const afterDots = afterPts
      .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.0" fill="#16382b" stroke="#fff" stroke-width="1.4" />`)
      .join("");
    layersHtml += `
      <polygon points="${beforeStr}" fill="rgba(127, 145, 136, 0.14)" stroke="#7f9188" stroke-width="1.8" stroke-dasharray="5 3" />
      <polygon points="${afterStr}" fill="rgba(31, 106, 75, 0.22)" stroke="#16382b" stroke-width="2.4" />
      ${afterDots}
    `;
  } else {
    if ((mode === "intent" || mode === "dual") && hasAnyIntent) {
      const ptsStr = intentPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
      const dots = intentPts
        .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.6" fill="#d68a32" stroke="#fff" stroke-width="1.3" />`)
        .join("");
      layersHtml += `
        <polygon points="${ptsStr}" fill="rgba(214, 138, 50, 0.16)" stroke="#d68a32" stroke-width="2" stroke-dasharray="5 3" />
        ${dots}
      `;
    }
    if (mode === "dual") {
      const ptsStr = currentPts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
      const dots = currentPts
        .map((p) => `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.2" fill="#16382b" stroke="#fff" stroke-width="1.5" />`)
        .join("");
      layersHtml += `
        <polygon points="${ptsStr}" fill="rgba(22, 56, 43, 0.2)" stroke="#16382b" stroke-width="2.2" />
        ${dots}
      `;
    }
  }

  return `
    <svg viewBox="0 0 ${vbW} ${vbH}" width="${displayWidth}" style="max-width:100%; height:auto;" role="img" aria-label="五維度雷達圖">
      ${gridHtml}
      ${axisHtml}
      ${layersHtml}
    </svg>
  `;
}

function buildRetirementCurveSVG(ret, displayWidth = 440) {
  const vbW = 440;
  const vbH = 220;
  const padL = 56;
  const padR = 20;
  const padT = 22;
  const padB = 34;
  const plotW = vbW - padL - padR;
  const plotH = vbH - padT - padB;

  const curve = ret.curve || [];
  const maxVal = Math.max(ret.totalRetireNeed || 100, ...curve.map((c) => c.withSip), 100) * 1.1;

  const xOf = (idx) => padL + (curve.length > 1 ? (idx / (curve.length - 1)) * plotW : 0);
  const yOf = (val) => padT + plotH - (val / maxVal) * plotH;

  let gridHtml = "";
  [0, 0.5, 1].forEach((ratio) => {
    const val = maxVal * ratio;
    const y = yOf(val);
    gridHtml += `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${vbW - padR}" y2="${y.toFixed(1)}" stroke="#ece6d8" stroke-width="1" />`;
    gridHtml += `<text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" font-size="10" fill="#4e6359">${fmtWan(val)}萬</text>`;
  });

  const targetY = yOf(ret.totalRetireNeed);
  const targetLine = `
    <line x1="${padL}" y1="${targetY.toFixed(1)}" x2="${vbW - padR}" y2="${targetY.toFixed(1)}" stroke="#b44646" stroke-width="1.3" stroke-dasharray="4 3" />
    <text x="${vbW - padR}" y="${(targetY - 5).toFixed(1)}" text-anchor="end" font-size="10" font-weight="700" fill="#b44646">目標 ${fmtWan(ret.totalRetireNeed)} 萬</text>
  `;

  const existingPath = curve.map((c, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(c.existing).toFixed(1)}`).join(" ");
  const withSipPath = curve.map((c, i) => `${i === 0 ? "M" : "L"}${xOf(i).toFixed(1)},${yOf(c.withSip).toFixed(1)}`).join(" ");
  const areaPath = curve.length
    ? `${withSipPath} L${xOf(curve.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L${padL},${(padT + plotH).toFixed(1)} Z`
    : "";

  const midIdx = Math.floor((curve.length - 1) / 2);
  const xTicks = [0, midIdx, curve.length - 1]
    .filter((v, i, arr) => curve[v] && arr.indexOf(v) === i)
    .map((idx) => `<text x="${xOf(idx).toFixed(1)}" y="${vbH - 10}" text-anchor="middle" font-size="11" fill="#4e6359">${curve[idx].age} 歲</text>`)
    .join("");

  return `
    <svg viewBox="0 0 ${vbW} ${vbH}" width="${displayWidth}" style="max-width:100%; height:auto;" role="img" aria-label="退休金複利成長軌跡圖">
      ${gridHtml}
      ${areaPath ? `<path d="${areaPath}" fill="rgba(22, 56, 43, 0.09)" />` : ""}
      ${existingPath ? `<path d="${existingPath}" fill="none" stroke="#b8944f" stroke-width="2" stroke-dasharray="5 3" />` : ""}
      ${withSipPath ? `<path d="${withSipPath}" fill="none" stroke="#16382b" stroke-width="2.5" />` : ""}
      ${targetLine}
      ${xTicks}
    </svg>
  `;
}

// =========================================================
// 表單與動態清單渲染
// =========================================================
function hydrateStaticInputs() {
  const fm = state.familyMeta;
  document.getElementById("familyName").value = fm.familyName;
  document.getElementById("monthlyExpense").value = fm.monthlyExpense;
  document.getElementById("emergencyFund").value = fm.emergencyFund;
  document.getElementById("responsibilityYears").value = fm.responsibilityYears;

  Object.entries(state.rules).forEach(([k, v]) => {
    const el = document.getElementById(`rule_${k}`);
    if (el) el.value = v;
  });

  Object.entries(state.whatIf).forEach(([k, v]) => {
    const el = document.getElementById(`wi_${k}`);
    if (el) el.value = v;
  });

  Object.entries(state.retirement).forEach(([k, v]) => {
    const el = document.getElementById(`ret_${k}`);
    if (el) el.value = v;
  });

  const adv = state.advisor;
  document.getElementById("advisorName").value = adv.advisorName;
  document.getElementById("advisorContact").value = adv.advisorContact || "";
  document.getElementById("reportDate").value = adv.reportDate || getTodayISO();
  document.getElementById("advisorNotes").value = adv.advisorNotes;
  document.getElementById("nextSteps").value = adv.nextSteps;
}

function renderIntentQuestions() {
  const wrap = document.getElementById("intentQuestionsWrap");
  const choices = [
    { key: "high", label: "很重視" },
    { key: "mid",  label: "可以考慮" },
    { key: "low",  label: "暫不考慮" },
    { key: "na",   label: "不適用" }
  ];

  wrap.innerHTML = INTENT_DIMENSIONS.map((dim, idx) => {
    const qHtml = dim.questions
      .map((q) => {
        const current = state.intent[q.id] || "";
        const btns = choices
          .map((c) => `
            <button type="button" class="choice-btn"
              data-qid="${q.id}" data-choice="${c.key}"
              aria-pressed="${current === c.key ? "true" : "false"}">
              ${c.label}
            </button>
          `)
          .join("");
        return `
          <div class="intent-q-row">
            <div class="intent-q-text">${escapeHtml(q.text)}</div>
            <div class="choice-group">${btns}</div>
          </div>
        `;
      })
      .join("");

    return `
      <div class="intent-group">
        <div class="intent-group-head">
          <span class="intent-group-title">${idx + 1}/5 ${escapeHtml(dim.title)}</span>
          <span class="intent-group-score" id="intentDimScore_${dim.key}">尚未評分</span>
        </div>
        ${qHtml}
      </div>
    `;
  }).join("");
}

function renderMemberList() {
  const container = document.getElementById("memberList");
  const canDelete = state.members.length > 1;

  container.innerHTML = state.members
    .map((m, idx) => {
      const roleOpts = Object.entries(MEMBER_ROLES)
        .map(([k, label]) => `<option value="${k}" ${m.role === k ? "selected" : ""}>${label}</option>`)
        .join("");

      return `
        <div class="member-card" data-member-id="${escapeHtml(m.id)}">
          <div class="member-card-head">
            <span class="policy-tag">成員 #${idx + 1}</span>
            ${canDelete ? `<button type="button" class="btn btn-danger-ghost btn-sm" data-remove-member="${escapeHtml(m.id)}">刪除</button>` : ""}
          </div>
          <div class="form-grid">
            <label class="field">
              <span>姓名／稱謂</span>
              <input type="text" data-mfield="name" value="${escapeHtml(m.name)}" placeholder="例如：本人" />
            </label>
            <label class="field">
              <span>角色</span>
              <select data-mfield="role">${roleOpts}</select>
            </label>
            <label class="field">
              <span>年齡（歲）</span>
              <input type="number" min="0" max="100" step="1" data-mfield="age" value="${num(m.age)}" />
            </label>
            <label class="field">
              <span>個人年收（萬）</span>
              <input type="number" min="0" step="5" data-mfield="annualIncome" value="${num(m.annualIncome)}" />
            </label>
          </div>
          <div class="member-meta" id="memberSummary_${escapeHtml(m.id)}"></div>
        </div>
      `;
    })
    .join("");
}

function renderNetWorthLists() {
  const assetList = document.getElementById("assetList");
  assetList.innerHTML = state.assets.length
    ? state.assets
        .map((a) => {
          const opts = Object.entries(ASSET_CATEGORIES)
            .map(([k, meta]) => `<option value="${k}" ${a.category === k ? "selected" : ""}>${meta.label}</option>`)
            .join("");
          return `
            <div class="inline-row" data-asset-id="${escapeHtml(a.id)}">
              <label class="field"><span>資產項目</span><input type="text" data-afield="name" value="${escapeHtml(a.name)}" placeholder="例如：台股 ETF" /></label>
              <label class="field"><span>分類</span><select data-afield="category">${opts}</select></label>
              <label class="field"><span>金額（萬）</span><input type="number" min="0" step="5" data-afield="value" value="${num(a.value)}" /></label>
              <button type="button" class="btn btn-danger-ghost btn-sm" data-remove-asset="${escapeHtml(a.id)}">刪除</button>
            </div>
          `;
        })
        .join("")
    : `<div class="notice warn">目前尚未輸入資產項目，請點右上角「＋ 新增資產」。</div>`;

  const liabList = document.getElementById("liabilityList");
  liabList.innerHTML = state.liabilities.length
    ? state.liabilities
        .map((l) => {
          const opts = Object.entries(LIABILITY_CATEGORIES)
            .map(([k, label]) => `<option value="${k}" ${l.category === k ? "selected" : ""}>${label}</option>`)
            .join("");
          return `
            <div class="inline-row" data-liab-id="${escapeHtml(l.id)}">
              <label class="field"><span>負債項目</span><input type="text" data-lfield="name" value="${escapeHtml(l.name)}" placeholder="例如：房屋貸款" /></label>
              <label class="field"><span>分類</span><select data-lfield="category">${opts}</select></label>
              <label class="field"><span>餘額（萬）</span><input type="number" min="0" step="5" data-lfield="value" value="${num(l.value)}" /></label>
              <button type="button" class="btn btn-danger-ghost btn-sm" data-remove-liab="${escapeHtml(l.id)}">刪除</button>
            </div>
          `;
        })
        .join("")
    : `<div class="notice warn">目前無負債紀錄（若有房貸或信貸，請點「＋ 新增負債」以連動壽險額度）。</div>`;
}

function renderMemberTabs() {
  const polFilter = state.ui.policyFilterMember || "all";
  const polTabs = [
    `<button type="button" class="pill-tab ${polFilter === "all" ? "active" : ""}" data-policy-filter="all">全部成員（${state.policies.length} 張）</button>`,
    ...state.members.map((m) => {
      const cnt = state.policies.filter((p) => p.memberId === m.id).length;
      return `<button type="button" class="pill-tab ${polFilter === m.id ? "active" : ""}" data-policy-filter="${escapeHtml(m.id)}">${escapeHtml(m.name || "未命名")}（${cnt}）</button>`;
    })
  ];
  document.getElementById("policyFilterTabs").innerHTML = polTabs.join("");

  const anaTarget = state.ui.analysisTargetMember || "all";
  const anaTabs = [
    `<button type="button" class="pill-tab ${anaTarget === "all" ? "active" : ""}" data-analysis-target="all">全家庭彙總</button>`,
    ...state.members.map((m) => `
      <button type="button" class="pill-tab ${anaTarget === m.id ? "active" : ""}" data-analysis-target="${escapeHtml(m.id)}">
        ${escapeHtml(m.name || "未命名")}（${(MEMBER_ROLES[m.role] || "").split("（")[0]}）
      </button>
    `)
  ];
  document.getElementById("analysisMemberTabs").innerHTML = anaTabs.join("");
}

function renderPolicyList() {
  const container = document.getElementById("policyList");
  const filterId = state.ui.policyFilterMember || "all";
  const visible = filterId === "all"
    ? state.policies
    : state.policies.filter((p) => p.memberId === filterId);

  if (visible.length === 0) {
    container.innerHTML = `<div class="notice warn">此篩選條件下尚無保單，請點擊右上角「＋ 新增保單項目」。</div>`;
    return;
  }

  container.innerHTML = visible
    .map((pol, idx) => {
      const memberOpts = state.members
        .map((m) => `<option value="${escapeHtml(m.id)}" ${pol.memberId === m.id ? "selected" : ""}>${escapeHtml(m.name || "未命名")}</option>`)
        .join("");

      const catOpts = Object.entries(POLICY_CATEGORIES)
        .map(([k, meta]) => `<option value="${k}" ${pol.category === k ? "selected" : ""}>${meta.label}</option>`)
        .join("");

      const catMeta = POLICY_CATEGORIES[pol.category] || POLICY_CATEGORIES.life;

      return `
        <div class="policy-card" data-id="${escapeHtml(pol.id)}">
          <div class="policy-card-head">
            <span class="policy-tag">保單 #${idx + 1}</span>
            <button type="button" class="btn btn-danger-ghost btn-sm" data-remove-policy="${escapeHtml(pol.id)}">刪除</button>
          </div>
          <div class="policy-grid">
            <label class="field">
              <span>被保險人</span>
              <select data-field="memberId">${memberOpts}</select>
            </label>
            <label class="field">
              <span>保單名稱</span>
              <input type="text" data-field="name" value="${escapeHtml(pol.name)}" placeholder="例如：重大傷病附約" />
            </label>
            <label class="field">
              <span>保險公司</span>
              <input type="text" data-field="company" value="${escapeHtml(pol.company)}" placeholder="例如：範例人壽" />
            </label>
            <label class="field">
              <span>保障類別</span>
              <select data-field="category">${catOpts}</select>
            </label>
            <label class="field">
              <span data-cov-label>${catMeta.covLabel}</span>
              <input type="number" min="0" step="${catMeta.step}" data-field="coverage" value="${num(pol.coverage)}" />
            </label>
            <label class="field">
              <span>年繳保費（萬／年）</span>
              <input type="number" min="0" step="0.1" data-field="premium" value="${num(pol.premium)}" />
            </label>
          </div>
        </div>
      `;
    })
    .join("");
}

// =========================================================
// 所有計算指標、SVG 圖表與 What-If 對比即時更新
// =========================================================
function renderComputed() {
  const m = computeAll(state);

  // 1. 頂部 KPI
  document.getElementById("kpiIncome").textContent = `${fmtWan(m.totalFamilyIncome)} 萬`;
  document.getElementById("kpiIncomeNote").textContent = `共 ${state.members.length} 位成員 · 年支出 ${fmtWan(m.annualExp)} 萬`;

  document.getElementById("kpiPremium").textContent = `${fmtWan(m.totalFamilyPremium, 1)} 萬`;
  const capPct = num(state.rules.premiumCapPct) || 10;
  const premNote = document.getElementById("kpiPremiumRatio");
  premNote.textContent = `佔年收 ${m.premiumRatio.toFixed(1)}%（建議 ≤ ${capPct}%）`;
  premNote.className = `stat-note ${m.premiumRatio <= capPct ? "is-good" : m.premiumRatio <= capPct + 5 ? "is-warn" : "is-bad"}`;

  document.getElementById("kpiNetWorth").textContent = `${fmtWan(m.netWorth.netWorth)} 萬`;
  const debtNote = document.getElementById("kpiDebtRatio");
  debtNote.textContent = `總資產 ${fmtWan(m.netWorth.totalAssets)} 萬 · 負債比 ${m.netWorth.debtRatio.toFixed(1)}%`;
  debtNote.className = `stat-note ${m.netWorth.debtRatio <= 45 ? "is-good" : m.netWorth.debtRatio <= 65 ? "is-warn" : "is-bad"}`;

  document.getElementById("kpiScore").textContent = `${m.healthScore} / 100`;
  const scNote = document.getElementById("kpiScoreNote");
  scNote.textContent = `${m.activeLabel}（待補 ${m.gapCount} 項）`;
  scNote.className = `stat-note ${m.healthScore >= 80 ? "is-good" : m.healthScore >= 60 ? "is-warn" : "is-bad"}`;

  document.getElementById("kpiRetire").textContent = `${m.retirement.fundedPct.toFixed(0)}%`;
  const retNote = document.getElementById("kpiRetireNote");
  retNote.textContent = m.retirement.gap > 0
    ? `每月需提撥 ${fmtWan(m.retirement.monthlySIP, 1)} 萬`
    : "現有儲備已達標";
  retNote.className = `stat-note ${m.retirement.fundedPct >= 70 ? "is-good" : m.retirement.fundedPct >= 35 ? "is-warn" : "is-bad"}`;

  // 2. 心意問卷分數與預覽雷達
  document.getElementById("intentProgressPill").textContent =
    `已作答 ${m.intentResult.answeredCount} ／ ${m.intentResult.totalQuestions} 題`;

  m.intentResult.dims.forEach((d) => {
    const el = document.getElementById(`intentDimScore_${d.key}`);
    if (el) el.textContent = d.score !== null ? `重視度 ${d.score.toFixed(1)} ／ 5.0` : "尚未評估";
  });

  document.getElementById("intentRadarWrap").innerHTML = buildRadarSVG(m.radar, "intent", 300);
  document.getElementById("intentBarsWrap").innerHTML = m.intentResult.dims
    .map((d) => {
      const pct = d.score !== null ? (d.score / 5) * 100 : 0;
      return `
        <div>
          <div class="score-row-head">
            <span>${escapeHtml(d.short)}</span>
            <strong>${d.score !== null ? `${d.score.toFixed(1)} ／ 5.0` : "未評估"}</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%; background:#d68a32;"></div>
          </div>
        </div>
      `;
    })
    .join("");

  // 3. 成員卡片摘要與家庭基準
  m.memberAnalyses.forEach((ma) => {
    const el = document.getElementById(`memberSummary_${ma.member.id}`);
    if (el) {
      el.textContent = `現有保單 ${ma.policyCount} 張 · 年繳 ${fmtWan(ma.memberPremium, 1)} 萬 · 建議壽險 ${fmtWan(ma.gaps[0].target)} 萬`;
    }
  });

  const annualSurplus = m.totalFamilyIncome - m.annualExp - m.totalFamilyPremium;
  document.getElementById("profileBenchmark").innerHTML = `
    <div class="bench-item">
      <div class="bench-label">建議全家庭年保費上限（${capPct}%）</div>
      <div class="bench-val">${fmtWan(m.suggestedPremiumCap, 1)} 萬／年</div>
      <div class="bench-sub">目前合計 ${fmtWan(m.totalFamilyPremium, 1)} 萬（${m.premiumRatio.toFixed(1)}%）</div>
    </div>
    <div class="bench-item">
      <div class="bench-label">連動負債總額（來自資產負債表）</div>
      <div class="bench-val">${fmtWan(m.netWorth.totalLiabilities)} 萬</div>
      <div class="bench-sub">已自動依收入佔比分攤至經濟支柱壽險</div>
    </div>
    <div class="bench-item">
      <div class="bench-label">扣除生活費與保費後家庭年結餘</div>
      <div class="bench-val">${fmtWan(annualSurplus, 1)} 萬／年</div>
      <div class="bench-sub">緊急預備金目前可支撐 ${m.emergencyMonths.toFixed(1)} 個月</div>
    </div>
  `;

  // 4. 家庭資產負債
  document.getElementById("netWorthStrip").innerHTML = `
    <div class="bench-item">
      <div class="bench-label">家庭總資產</div>
      <div class="bench-val">${fmtWan(m.netWorth.totalAssets)} 萬</div>
      <div class="bench-sub">共 ${state.assets.length} 項資產</div>
    </div>
    <div class="bench-item">
      <div class="bench-label">家庭總負債</div>
      <div class="bench-val">${fmtWan(m.netWorth.totalLiabilities)} 萬</div>
      <div class="bench-sub">負債比 ${m.netWorth.debtRatio.toFixed(1)}%</div>
    </div>
    <div class="bench-item">
      <div class="bench-label">家庭淨資產（資產－負債）</div>
      <div class="bench-val" style="color:${m.netWorth.netWorth >= 0 ? "#1f6a4b" : "#b44646"}">${fmtWan(m.netWorth.netWorth)} 萬</div>
      <div class="bench-sub">${m.netWorth.netWorth >= 0 ? "淨值為正，資產結構穩健" : "負債大於資產，需注意槓桿風險"}</div>
    </div>
  `;

  const assetSlices = Object.entries(ASSET_CATEGORIES).map(([k, meta]) => ({
    label: meta.label,
    color: meta.color,
    value: m.netWorth.byAssetCategory[k] || 0
  }));
  document.getElementById("assetDonutWrap").innerHTML = buildDonutSVG(
    assetSlices, m.netWorth.totalAssets, "家庭總資產", `${fmtWan(m.netWorth.totalAssets)} 萬`
  );
  document.getElementById("assetLegend").innerHTML = assetSlices
    .map((s) => {
      const pct = m.netWorth.totalAssets > 0 ? ((s.value / m.netWorth.totalAssets) * 100).toFixed(1) : "0.0";
      return `
        <div class="legend-row">
          <div class="legend-left"><span class="swatch" style="background:${s.color}"></span><span>${s.label}</span></div>
          <div><strong>${fmtWan(s.value)} 萬</strong> <small style="color:#4e6359">(${pct}%)</small></div>
        </div>
      `;
    })
    .join("");

  // 5. 保單保費結構甜甜圈圖（支援 9 大類別＋正確單位顯示）
  const filterId = state.ui.policyFilterMember || "all";
  const filteredMember = m.memberAnalyses.find((ma) => ma.member.id === filterId);
  const donutByCat = filteredMember ? filteredMember.byCategory : m.familyByCategory;
  const donutTotal = filteredMember ? filteredMember.memberPremium : m.totalFamilyPremium;
  document.getElementById("donutTitle").textContent = filteredMember
    ? `${filteredMember.member.name}｜年繳保費結構`
    : "全家庭｜年繳保費結構分佈";

  const premSlices = Object.entries(POLICY_CATEGORIES).map(([k, meta]) => ({
    key: k,
    label: meta.label,
    color: meta.color,
    value: donutByCat[k]?.premium || 0,
    coverage: donutByCat[k]?.coverage || 0
  }));

  document.getElementById("donutChartWrap").innerHTML = buildDonutSVG(
    premSlices, donutTotal, "年繳總保費", `${fmtWan(donutTotal, 1)} 萬`
  );
  document.getElementById("donutLegend").innerHTML = premSlices
    .map((s) => {
      const pct = donutTotal > 0 ? ((s.value / donutTotal) * 100).toFixed(1) : "0.0";
      return `
        <div class="legend-row">
          <div class="legend-left"><span class="swatch" style="background:${s.color}"></span><span>${s.label}</span></div>
          <div><strong>${fmtWan(s.value, 1)} 萬</strong> <small style="color:#4e6359">(${pct}% · ${fmtCoverageValue(s.coverage, s.key)})</small></div>
        </div>
      `;
    })
    .join("");

  // 6. 雙層雷達圖、8 大核心保障長條對照、四象限
  document.getElementById("radarChartWrap").innerHTML = buildRadarSVG(m.radar, "dual", 340);
  document.getElementById("radarScoresList").innerHTML = m.radar
    .map((r) => `
      <div>
        <div class="score-row-head">
          <span>${escapeHtml(r.label)}</span>
          <span>
            <strong>現況 ${r.currentScore.toFixed(1)}</strong>
            <small style="color:#b86b15; margin-left:6px;">心意 ${r.intentScore !== null ? r.intentScore.toFixed(1) : "未評"}</small>
          </span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width:${(r.currentScore / 5) * 100}%"></div>
        </div>
      </div>
    `)
    .join("");

  document.getElementById("gapPanelTitle").textContent = `${m.activeLabel}｜8 大核心保障對照`;
  document.getElementById("gapBarsList").innerHTML = m.activeGaps
    .map((g) => {
      const maxVal = Math.max(g.actual, g.target, 1);
      const actualPct = (g.actual / maxVal) * 100;
      const targetPct = (g.target / maxVal) * 100;
      const pillClass = g.status === "good" ? "pill-good" : g.status === "warn" ? "pill-warn" : "pill-bad";
      const badgeLabel = g.shortfall > 0 ? `${g.statusText} · 缺 ${fmtCoverageValue(g.shortfall, g.key)}` : g.statusText;
      return `
        <div class="gap-item">
          <div class="gap-head">
            <span class="gap-title">${escapeHtml(g.title)}</span>
            <span class="pill ${pillClass}">${badgeLabel}</span>
          </div>
          <div style="font-size:11px; color:#4e6359; margin-bottom:4px;">${escapeHtml(g.note)}</div>
          <div class="dual-bar-row">
            <span>現有額度</span>
            <div class="dual-track"><div class="dual-fill-navy" style="width:${actualPct.toFixed(1)}%"></div></div>
            <span class="dual-num">${fmtCoverageValue(g.actual, g.key)}</span>
          </div>
          <div class="dual-bar-row">
            <span>建議額度</span>
            <div class="dual-track"><div class="dual-fill-gold" style="width:${targetPct.toFixed(1)}%"></div></div>
            <span class="dual-num">${fmtCoverageValue(g.target, g.key)}</span>
          </div>
        </div>
      `;
    })
    .join("");

  const qDefs = [
    { key: "priority", cls: "q-priority", title: "優先規劃（高重視 × 保障不足）", sub: "客戶很在意且目前有缺口，建議列為第一階段行動" },
    { key: "warn",     cls: "q-warn",     title: "風險提醒（低重視 × 保障不足）", sub: "客戶暫未察覺但存在實質風險，顧問應主動說明" },
    { key: "maintain", cls: "q-maintain", title: "確認與維護（高重視 × 保障充足）", sub: "現況已符合客戶期待，定期檢視保單條款即可" },
    { key: "observe",  cls: "q-observe",  title: "持續觀察（低重視 × 保障充足）", sub: "目前無急迫調整需求，隨人生階段再行追蹤" }
  ];
  document.getElementById("quadrantGrid").innerHTML = qDefs
    .map((qd) => {
      const items = m.quadrants[qd.key] || [];
      const chips = items.length
        ? `<div class="quadrant-tags">${items.map((it) => `<span class="q-chip">${escapeHtml(it.label)}（現況 ${it.currentScore} / 心意 ${it.intentScore ?? "-"}）</span>`).join("")}</div>`
        : `<div class="q-empty">目前無落在此象限的項目</div>`;
      return `
        <div class="quadrant-box ${qd.cls}">
          <div class="quadrant-head"><span class="quadrant-title">${qd.title}</span></div>
          <div class="quadrant-sub">${qd.sub}</div>
          ${chips}
        </div>
      `;
    })
    .join("");

  // 7. What-If 調整前 vs 調整後模擬結果
  const wi = m.whatIfResult;
  const diffBadge = wi.scoreDiff > 0
    ? `<span class="whatif-diff-badge">+${wi.scoreDiff} 分提升</span>`
    : `<span class="whatif-diff-badge neutral">${wi.active ? "分數持平" : "尚未輸入模擬"}</span>`;
  const gapDiffText = wi.beforeGapCount - wi.afterGapCount > 0
    ? `減少 ${wi.beforeGapCount - wi.afterGapCount} 項缺口`
    : (wi.active ? "持續補強中" : "點左上角一鍵帶入");

  document.getElementById("whatIfResultWrap").innerHTML = `
    <div class="whatif-kpi-grid">
      <div class="whatif-kpi">
        <small>綜合保障評分</small>
        <strong>${wi.beforeScore} → ${wi.afterScore}</strong>
        ${diffBadge}
      </div>
      <div class="whatif-kpi">
        <small>保費佔年收比</small>
        <strong>${wi.beforePremiumRatio.toFixed(1)}% → ${wi.afterPremiumRatio.toFixed(1)}%</strong>
        <span class="whatif-diff-badge neutral">+${fmtWan(wi.addedPremium, 1)} 萬／年</span>
      </div>
      <div class="whatif-kpi">
        <small>待補強項目</small>
        <strong>${wi.beforeGapCount} 項 → ${wi.afterGapCount} 項</strong>
        <span class="whatif-diff-badge ${wi.beforeGapCount > wi.afterGapCount ? "" : "neutral"}">${gapDiffText}</span>
      </div>
    </div>
    <div class="bar-legend" style="justify-content:center; margin-bottom:2px;">
      <span><i class="dot" style="background:#7f9188"></i>調整前（灰虛線）</span>
      <span><i class="dot dot-navy"></i>調整後（深綠實線）</span>
    </div>
    <div class="chart-wrap">${buildRadarSVG(wi.simRadar, "whatif", 300)}</div>
  `;

  document.getElementById("autoAdviceList").innerHTML = m.advices
    .map((a) => `
      <div class="advice-item ${a.level}">
        <strong>${escapeHtml(a.title)}</strong>
        <div>${escapeHtml(a.text)}</div>
      </div>
    `)
    .join("");

  // 8. 退休試算
  const ret = m.retirement;
  document.getElementById("retireChartWrap").innerHTML = buildRetirementCurveSVG(ret, 440);
  document.getElementById("retireStatsGrid").innerHTML = `
    <div class="retire-stat">
      <small>${ret.retireAge} 歲時每月生活費（含通膨）</small>
      <strong>${fmtWan(ret.futureMonthlyNeed, 1)} 萬／月</strong>
    </div>
    <div class="retire-stat">
      <small>退休 ${ret.yearsInRetire} 年總資金需求（扣年金）</small>
      <strong>${fmtWan(ret.totalRetireNeed)} 萬</strong>
    </div>
    <div class="retire-stat">
      <small>現有投資 ${ret.yearsToRetire} 年後複利預估</small>
      <strong>${fmtWan(ret.projectedExisting)} 萬（達 ${ret.fundedPct.toFixed(0)}%）</strong>
    </div>
    <div class="retire-stat highlight">
      <small>為補足缺口（${fmtWan(ret.gap)} 萬）每月建議投入</small>
      <strong>${ret.gap > 0 ? `${fmtWan(ret.monthlySIP, 1)} 萬／月` : "已達標，無須加碼"}</strong>
    </div>
  `;
}

// =========================================================
// 一鍵生成 LINE 直式 PNG 健檢摘要圖（純前端 Canvas，零外部套件）
// =========================================================
function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 2) {
  let line = "";
  let linesDrawn = 0;
  for (let i = 0; i < text.length; i++) {
    const testLine = line + text[i];
    if (ctx.measureText(testLine).width > maxWidth && line.length > 0) {
      linesDrawn += 1;
      if (linesDrawn >= maxLines) {
        ctx.fillText(line.slice(0, -1) + "…", x, y);
        return y + lineHeight;
      }
      ctx.fillText(line, x, y);
      line = text[i];
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, y);
    y += lineHeight;
  }
  return y;
}

function openLinePngModal() {
  const m = computeAll(state);
  const a = state.advisor;
  const W = 900;
  const H = 1520;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const font = '"Noto Sans TC", "Microsoft JhengHei", system-ui, sans-serif';

  // 背景暖米白
  ctx.fillStyle = "#f5f4ef";
  ctx.fillRect(0, 0, W, H);

  // 頂部森林深綠橫幅
  const grad = ctx.createLinearGradient(0, 0, W, 240);
  grad.addColorStop(0, "#16382b");
  grad.addColorStop(1, "#235340");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, 238);

  // 左上角「偉哥」暖金印章
  const goldGrad = ctx.createLinearGradient(54, 48, 140, 134);
  goldGrad.addColorStop(0, "#c8a35d");
  goldGrad.addColorStop(1, "#947335");
  ctx.fillStyle = goldGrad;
  roundRectPath(ctx, 54, 48, 86, 86, 18);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = `700 28px ${font}`;
  ctx.textAlign = "center";
  ctx.fillText("偉哥", 97, 102);

  // 橫幅標題文字
  ctx.textAlign = "left";
  ctx.fillStyle = "#dfcca0";
  ctx.font = `600 22px ${font}`;
  ctx.fillText("偉哥的保單健檢工作室 · 專屬健檢摘要卡", 162, 78);

  ctx.fillStyle = "#ffffff";
  ctx.font = `700 40px ${font}`;
  ctx.fillText(`${state.familyMeta.familyName || "客戶"}｜財務保障體檢`, 162, 130);

  ctx.fillStyle = "rgba(255,255,255,0.82)";
  ctx.font = `500 22px ${font}`;
  ctx.fillText(`檢視對象：${m.activeLabel}　｜　日期：${a.reportDate || getTodayISO()}`, 54, 198);

  // 分數主卡
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#e3dfd0";
  ctx.lineWidth = 2;
  roundRectPath(ctx, 44, 266, W - 88, 186, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#4e6359";
  ctx.font = `600 24px ${font}`;
  ctx.fillText("綜合保障健康評分", 80, 322);

  ctx.fillStyle = "#16382b";
  ctx.font = `800 72px ${font}`;
  ctx.fillText(`${m.healthScore}`, 80, 404);
  ctx.fillStyle = "#7f9188";
  ctx.font = `600 28px ${font}`;
  ctx.fillText("/ 100 分", 190, 400);

  // 右側顯示待補項目或 What-If 模擬成果
  const wi = m.whatIfResult;
  if (wi.active && wi.scoreDiff > 0) {
    ctx.fillStyle = "#eaf6f0";
    roundRectPath(ctx, 430, 300, 390, 118, 16);
    ctx.fill();
    ctx.fillStyle = "#1f6a4b";
    ctx.font = `700 24px ${font}`;
    ctx.fillText("✨ 模擬補強方案效果", 458, 344);
    ctx.font = `800 34px ${font}`;
    ctx.fillText(`提升至 ${wi.afterScore} 分（+${wi.scoreDiff} 分）`, 458, 394);
  } else {
    ctx.fillStyle = m.gapCount === 0 ? "#eaf6f0" : "#fff9ed";
    roundRectPath(ctx, 430, 300, 390, 118, 16);
    ctx.fill();
    ctx.fillStyle = m.gapCount === 0 ? "#1f6a4b" : "#996a1f";
    ctx.font = `700 24px ${font}`;
    ctx.fillText("8 大核心保障診斷", 458, 344);
    ctx.font = `800 32px ${font}`;
    ctx.fillText(m.gapCount === 0 ? "全數已達建議基準" : `發現 ${m.gapCount} 項待補強缺口`, 458, 394);
  }

  // 4 格核心 KPI
  const kpis = [
    { label: "家庭總年收", value: `${fmtWan(m.totalFamilyIncome)} 萬` },
    { label: "年繳保費佔比", value: `${fmtWan(m.totalFamilyPremium, 1)} 萬 (${m.premiumRatio.toFixed(1)}%)` },
    { label: "家庭淨資產", value: `${fmtWan(m.netWorth.netWorth)} 萬` },
    { label: "退休準備進度", value: `${m.retirement.fundedPct.toFixed(0)}% (月補 ${fmtWan(m.retirement.monthlySIP, 1)} 萬)` }
  ];
  kpis.forEach((k, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 44 + col * 416;
    const y = 476 + row * 110;
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#e3dfd0";
    ctx.lineWidth = 2;
    roundRectPath(ctx, x, y, 396, 94, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#4e6359";
    ctx.font = `600 20px ${font}`;
    ctx.fillText(k.label, x + 24, y + 36);
    ctx.fillStyle = "#16382b";
    ctx.font = `700 27px ${font}`;
    ctx.fillText(k.value, x + 24, y + 74);
  });

  // 中段：五維度雙層雷達圖卡片
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#e3dfd0";
  roundRectPath(ctx, 44, 712, W - 88, 360, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#16382b";
  ctx.font = `700 26px ${font}`;
  ctx.fillText("五維度保障雷達（深綠：現況 ／ 橘虛線：心意）", 76, 758);

  const rcx = W / 2;
  const rcy = 918;
  const rMax = 112;
  const ptAt = (idx, ratio) => {
    const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / 5;
    return { x: rcx + rMax * ratio * Math.cos(ang), y: rcy + rMax * ratio * Math.sin(ang) };
  };

  // 網格
  for (let ring = 1; ring <= 5; ring++) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const pt = ptAt(i, ring / 5);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.strokeStyle = "#e4dccb";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // 軸線與標籤
  m.radar.forEach((item, i) => {
    const outer = ptAt(i, 1);
    ctx.beginPath();
    ctx.moveTo(rcx, rcy);
    ctx.lineTo(outer.x, outer.y);
    ctx.strokeStyle = "#e4dccb";
    ctx.stroke();

    let align = "center";
    let lr = 1.24;
    if (i === 1) { align = "left"; lr = 1.15; }
    else if (i === 4) { align = "right"; lr = 1.15; }
    const lp = ptAt(i, lr);
    ctx.textAlign = align;
    ctx.fillStyle = "#1a2f26";
    ctx.font = `700 22px ${font}`;
    ctx.fillText(`${item.label} ${item.currentScore.toFixed(1)}`, lp.x, lp.y + 8);
  });

  // 心意多邊形
  ctx.save();
  ctx.beginPath();
  m.radar.forEach((item, i) => {
    const pt = ptAt(i, Math.max(0.1, (item.intentScore ?? 0) / 5));
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(214, 138, 50, 0.16)";
  ctx.fill();
  ctx.setLineDash([8, 5]);
  ctx.strokeStyle = "#d68a32";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // 現況多邊形
  ctx.beginPath();
  m.radar.forEach((item, i) => {
    const pt = ptAt(i, Math.max(0.1, item.currentScore / 5));
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.closePath();
  ctx.fillStyle = "rgba(22, 56, 43, 0.22)";
  ctx.fill();
  ctx.strokeStyle = "#16382b";
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // 重點優先建議（取前 3 條）
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#e3dfd0";
  ctx.lineWidth = 2;
  roundRectPath(ctx, 44, 1094, W - 88, 248, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#16382b";
  ctx.font = `700 26px ${font}`;
  ctx.fillText("健檢重點提醒", 76, 1140);

  const topAdvices = m.advices.slice(0, 3);
  let curY = 1184;
  topAdvices.forEach((adv, idx) => {
    ctx.fillStyle = adv.level === "bad" ? "#b44646" : adv.level === "warn" ? "#996a1f" : "#1f6a4b";
    ctx.font = `700 21px ${font}`;
    curY = drawWrappedText(ctx, `${idx + 1}. ${adv.title}`, 76, curY, W - 152, 28, 1);
    ctx.fillStyle = "#4e6359";
    ctx.font = `500 18px ${font}`;
    curY = drawWrappedText(ctx, adv.text, 98, curY, W - 174, 24, 1) + 8;
  });

  // 底部偉哥聯絡名片條
  ctx.fillStyle = "#16382b";
  roundRectPath(ctx, 44, 1366, W - 88, 114, 20);
  ctx.fill();
  ctx.fillStyle = "#dfcca0";
  ctx.font = `700 24px ${font}`;
  ctx.fillText(`偉哥的保單健檢工作室 ｜ 專屬顧問：${a.advisorName || "葉俊偉"}`, 76, 1412);
  ctx.fillStyle = "#ffffff";
  ctx.font = `600 22px ${font}`;
  ctx.fillText(a.advisorContact || "電話：0933-399-256 ｜ LINE ID：dannyeh0807", 76, 1454);

  latestPngDataUrl = canvas.toDataURL("image/png");
  latestPngBlob = null;
  if (canvas.toBlob) {
    canvas.toBlob((blob) => { latestPngBlob = blob; }, "image/png");
  }
  document.getElementById("pngCardPreviewImg").src = latestPngDataUrl;

  const inLine = isLineInAppBrowser();
  const tipEl = document.getElementById("cardModalTip");
  const extBtn = document.getElementById("modalOpenExternalBtn");
  const dlBtn = document.getElementById("downloadPngBtn");
  if (inLine) {
    if (tipEl) {
      tipEl.innerHTML = "<strong>LINE 內建瀏覽器提示：</strong>LINE 系統限制直接下載檔案。請點「<strong>用外部瀏覽器下載 ↗</strong>」切至 Chrome／Safari 一鍵存圖，或直接對下方圖片<strong>截圖／長按儲存</strong>。";
    }
    if (extBtn) extBtn.hidden = false;
    if (dlBtn) dlBtn.textContent = "分享圖片";
  } else {
    if (tipEl) {
      tipEl.innerHTML = "點下方按鈕可直接下載 PNG；使用手機瀏覽時，也可直接<strong>長按下方圖片儲存相簿</strong>並傳送至 LINE 聊天室。";
    }
    if (extBtn) extBtn.hidden = true;
    if (dlBtn) dlBtn.textContent = "下載／分享 PNG";
  }

  document.getElementById("cardModal").hidden = false;
  document.body.style.overflow = "hidden";
}

function closeLinePngModal() {
  document.getElementById("cardModal").hidden = true;
  document.body.style.overflow = "";
}

// =========================================================
// 雙版本 A4 報表產生器
// =========================================================
function openReportPreview(mode = "full") {
  const m = computeAll(state);
  const a = state.advisor;
  const isFull = mode === "full";
  document.getElementById("reportToolbarTitle").textContent = isFull
    ? "A4 完整專業健檢報表預覽"
    : "A4 客戶決策精簡摘要預覽";

  const memberSummaryRows = m.memberAnalyses
    .map((ma) => {
      const g = {};
      ma.gaps.forEach((item) => { g[item.key] = item; });
      return `
        <tr>
          <td><strong>${escapeHtml(ma.member.name)}</strong><br><small>${MEMBER_ROLES[ma.member.role] || ""}</small></td>
          <td>${num(ma.member.age)} 歲</td>
          <td>${fmtWan(ma.memberPremium, 1)} 萬</td>
          <td>${fmtWan(g.life.actual)} / ${fmtWan(g.life.target)}萬</td>
          <td>${fmtWan(g.medical.actual)}萬 · ${fmtWan(g.medical_daily.actual)}元/日</td>
          <td>重疾 ${fmtWan(g.ci.actual)} · 癌 ${fmtWan(g.cancer.actual)}萬</td>
          <td>意外 ${fmtWan(g.accident.actual)} · 實支 ${fmtWan(g.accident_med.actual)}萬</td>
          <td>${fmtWan(g.disability.actual)} / ${fmtWan(g.disability.target)}萬</td>
        </tr>
      `;
    })
    .join("");

  const gapRows = m.activeGaps
    .map((g) => `
      <tr>
        <td>${escapeHtml(g.title)}</td>
        <td>${fmtCoverageValue(g.actual, g.key)}</td>
        <td>${fmtCoverageValue(g.target, g.key)}</td>
        <td>${g.shortfall > 0 ? `缺 ${fmtCoverageValue(g.shortfall, g.key)}` : "已達標"}</td>
        <td>${g.statusText}</td>
      </tr>
    `)
    .join("");

  const policyRows = state.policies.length
    ? state.policies
        .map((pol) => {
          const owner = state.members.find((x) => x.id === pol.memberId)?.name || "-";
          return `
            <tr>
              <td>${escapeHtml(owner)}</td>
              <td>${escapeHtml(pol.name || "未命名")}</td>
              <td>${escapeHtml(pol.company || "-")}</td>
              <td>${POLICY_CATEGORIES[pol.category]?.label || pol.category}</td>
              <td>${fmtCoverageValue(pol.coverage, pol.category)}</td>
              <td>${fmtWan(pol.premium, 1)} 萬</td>
            </tr>
          `;
        })
        .join("")
    : `<tr><td colspan="6">尚未輸入保單資料</td></tr>`;

  const priorityList = m.quadrants.priority.length
    ? m.quadrants.priority.map((x) => x.label).join("、")
    : "無緊急高缺口項目";
  const warnList = m.quadrants.warn.length
    ? m.quadrants.warn.map((x) => x.label).join("、")
    : "無";

  const wi = m.whatIfResult;
  const whatIfReportSection = wi.active
    ? `
      <div class="rpt-section">
        <h3>補強方案試算對比（調整前 vs 調整後）</h3>
        <div class="rpt-kpi-row">
          <div class="rpt-kpi"><small>保障健康評分</small><strong>${wi.beforeScore} → ${wi.afterScore} 分 (+${wi.scoreDiff})</strong></div>
          <div class="rpt-kpi"><small>年繳保費變化</small><strong>+${fmtWan(wi.addedPremium, 1)} 萬／年</strong></div>
          <div class="rpt-kpi"><small>保費佔年收比</small><strong>${wi.beforePremiumRatio.toFixed(1)}% → ${wi.afterPremiumRatio.toFixed(1)}%</strong></div>
          <div class="rpt-kpi"><small>待補強項目數</small><strong>${wi.beforeGapCount} 項 → ${wi.afterGapCount} 項</strong></div>
        </div>
      </div>
    `
    : "";

  const fullExtraSections = isFull
    ? `
      ${whatIfReportSection}
      <div class="rpt-section">
        <h3>三、全家庭各成員保障對照總表</h3>
        <div class="rpt-table-wrap">
          <table class="rpt-table">
            <thead>
              <tr><th>成員</th><th>年齡</th><th>年保費</th><th>壽險（現/建）</th><th>醫療實支／日額</th><th>重疾／癌症</th><th>意外／實支</th><th>失能（現/建）</th></tr>
            </thead>
            <tbody>${memberSummaryRows}</tbody>
          </table>
        </div>
      </div>

      <div class="rpt-section">
        <h3>四、家庭資產負債表與退休準備推估</h3>
        <div class="rpt-kpi-row" style="margin-bottom:10px;">
          <div class="rpt-kpi"><small>家庭總資產</small><strong>${fmtWan(m.netWorth.totalAssets)} 萬</strong></div>
          <div class="rpt-kpi"><small>家庭總負債（負債比）</small><strong>${fmtWan(m.netWorth.totalLiabilities)} 萬 (${m.netWorth.debtRatio.toFixed(1)}%)</strong></div>
          <div class="rpt-kpi"><small>家庭淨資產</small><strong>${fmtWan(m.netWorth.netWorth)} 萬</strong></div>
          <div class="rpt-kpi"><small>退休目標 ／ 缺口</small><strong>${fmtWan(m.retirement.totalRetireNeed)} ／ ${fmtWan(m.retirement.gap)} 萬</strong></div>
        </div>
        <div style="text-align:center;">${buildRetirementCurveSVG(m.retirement, 420)}</div>
      </div>

      <div class="rpt-section">
        <h3>五、既有保單明細清單</h3>
        <div class="rpt-table-wrap">
          <table class="rpt-table">
            <thead>
              <tr><th>被保險人</th><th>保單名稱</th><th>保險公司</th><th>分類</th><th>保額／日額</th><th>年繳保費</th></tr>
            </thead>
            <tbody>${policyRows}</tbody>
          </table>
        </div>
      </div>
    `
    : `
      ${whatIfReportSection}
      <div class="rpt-section">
        <h3>三、資產淨值與退休規劃摘要</h3>
        <div class="rpt-table-wrap">
          <table class="rpt-table">
            <tbody>
              <tr><th>家庭總資產／總負債／淨值</th><td>${fmtWan(m.netWorth.totalAssets)} 萬 ／ ${fmtWan(m.netWorth.totalLiabilities)} 萬 ／ <strong>${fmtWan(m.netWorth.netWorth)} 萬</strong>（負債比 ${m.netWorth.debtRatio.toFixed(1)}%）</td></tr>
              <tr><th>退休準備試算（目標 ${m.retirement.retireAge} 歲）</th><td>退休總需求 ${fmtWan(m.retirement.totalRetireNeed)} 萬，現有儲備預估 ${fmtWan(m.retirement.projectedExisting)} 萬，建議每月定期定額 <strong>${fmtWan(m.retirement.monthlySIP, 1)} 萬</strong></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

  document.getElementById("reportSheet").innerHTML = `
    <div class="rpt-head">
      <div>
        <div class="rpt-kicker">偉哥的保單健檢工作室 · ${isFull ? "完整專業健檢報告" : "客戶決策精簡摘要"}</div>
        <h2 class="rpt-title">${escapeHtml(state.familyMeta.familyName || "家庭")}｜${isFull ? "保單與理財健檢完整報告" : "保單與財務決策精簡摘要"}</h2>
      </div>
      <div class="rpt-meta">
        <div>健檢日期：${escapeHtml(a.reportDate || getTodayISO())}</div>
        <div>專屬顧問：${escapeHtml(a.advisorName || "葉俊偉")}</div>
        <div>檢視範圍：${escapeHtml(m.activeLabel)}（共 ${state.members.length} 人）</div>
      </div>
    </div>

    <div class="rpt-section">
      <h3>一、全家庭核心財務指標</h3>
      <div class="rpt-kpi-row">
        <div class="rpt-kpi"><small>家庭總年收入</small><strong>${fmtWan(m.totalFamilyIncome)} 萬</strong></div>
        <div class="rpt-kpi"><small>家庭年繳保費（佔比）</small><strong>${fmtWan(m.totalFamilyPremium, 1)} 萬 (${m.premiumRatio.toFixed(1)}%)</strong></div>
        <div class="rpt-kpi"><small>家庭淨資產</small><strong>${fmtWan(m.netWorth.netWorth)} 萬</strong></div>
        <div class="rpt-kpi"><small>綜合保障分數</small><strong>${m.healthScore} / 100</strong></div>
      </div>
    </div>

    <div class="rpt-section">
      <h3>二、心意 × 現況雙層雷達與 8 大保障缺口（${escapeHtml(m.activeLabel)}）</h3>
      <div class="rpt-radar-grid">
        <div style="text-align:center;">${buildRadarSVG(m.radar, "dual", 260)}</div>
        <div style="min-width:0;">
          <div class="rpt-table-wrap" style="margin-bottom:8px;">
            <table class="rpt-table">
              <thead><tr><th>保障項目</th><th>現有</th><th>建議</th><th>差額</th><th>判定</th></tr></thead>
              <tbody>${gapRows}</tbody>
            </table>
          </div>
          <div style="font-size:12px; color:#4e6359;">
            <strong>四象限優先排序：</strong>優先補強【${escapeHtml(priorityList)}】｜風險提醒【${escapeHtml(warnList)}】
          </div>
        </div>
      </div>
    </div>

    ${fullExtraSections}

    <div class="rpt-section">
      <h3>${isFull ? "六" : "四"}、顧問專業建議與下一步行動</h3>
      <div class="rpt-note-box"><strong>【顧問建議】</strong>\n${escapeHtml(a.advisorNotes || "（尚未填寫）")}\n\n<strong>【客戶下一步待辦】</strong>\n${escapeHtml(a.nextSteps || "（尚未填寫）")}</div>
    </div>

    <div class="rpt-footer-contact">
      <strong>偉哥的保單健檢工作室｜專屬顧問：${escapeHtml(a.advisorName || "葉俊偉")}</strong>
      <span>${escapeHtml(a.advisorContact || "電話：0933-399-256 ｜ LINE ID：dannyeh0807")}</span>
    </div>
  `;

  document.getElementById("printReport").hidden = false;
  document.body.style.overflow = "hidden";
}

function closeReportPreview() {
  document.getElementById("printReport").hidden = true;
  document.body.style.overflow = "";
}

// =========================================================
// 事件監聽初始化
// =========================================================
function bindEvents() {
  // 家庭共用收支
  ["familyName", "monthlyExpense", "emergencyFund", "responsibilityYears"].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener("input", () => {
      state.familyMeta[id] = el.type === "number" ? num(el.value) : el.value;
      saveState();
      renderComputed();
    });
  });

  // 顧問自訂公式參數
  Object.keys(state.rules).forEach((k) => {
    const el = document.getElementById(`rule_${k}`);
    if (!el) return;
    el.addEventListener("input", () => {
      state.rules[k] = num(el.value);
      saveState();
      renderComputed();
    });
  });

  // What-If 模擬輸入框
  Object.keys(state.whatIf).forEach((k) => {
    const el = document.getElementById(`wi_${k}`);
    if (!el) return;
    el.addEventListener("input", () => {
      state.whatIf[k] = num(el.value);
      saveState();
      renderComputed();
    });
  });

  // 一鍵帶入目前缺口試算（並依台灣常見定期險參考費率推估新增年繳保費）
  document.getElementById("autoFillWhatIfBtn").addEventListener("click", () => {
    const m = computeAll(state);
    const next = createEmptyWhatIf();
    let estPrem = 0;

    m.activeGaps.forEach((g) => {
      next[g.key] = g.shortfall;
      if (g.key === "life") estPrem += (g.shortfall / 100) * 0.25;
      else if (g.key === "medical") estPrem += (g.shortfall / 10) * 0.45;
      else if (g.key === "medical_daily") estPrem += (g.shortfall / 1000) * 0.28;
      else if (g.key === "ci") estPrem += (g.shortfall / 100) * 0.65;
      else if (g.key === "cancer") estPrem += (g.shortfall / 100) * 0.45;
      else if (g.key === "accident") estPrem += (g.shortfall / 100) * 0.12;
      else if (g.key === "accident_med") estPrem += (g.shortfall / 5) * 0.15;
      else if (g.key === "disability") estPrem += (g.shortfall / 100) * 0.45;
    });

    next.addedPremium = round1(estPrem);
    state.whatIf = next;
    saveState();
    hydrateStaticInputs();
    renderComputed();
  });

  document.getElementById("clearWhatIfBtn").addEventListener("click", () => {
    state.whatIf = createEmptyWhatIf();
    saveState();
    hydrateStaticInputs();
    renderComputed();
  });

  // 退休金試算參數
  Object.keys(state.retirement).forEach((k) => {
    const el = document.getElementById(`ret_${k}`);
    if (!el) return;
    el.addEventListener("input", () => {
      state.retirement[k] = num(el.value);
      saveState();
      renderComputed();
    });
  });

  // 顧問備註
  ["advisorName", "advisorContact", "reportDate", "advisorNotes", "nextSteps"].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener("input", () => {
      state.advisor[id] = el.value;
      saveState();
    });
  });

  // 心意問卷點擊切換
  document.getElementById("intentQuestionsWrap").addEventListener("click", (e) => {
    const btn = e.target.closest(".choice-btn");
    if (!btn) return;
    state.intent[btn.dataset.qid] = btn.dataset.choice;
    btn.closest(".choice-group").querySelectorAll(".choice-btn").forEach((b) => {
      b.setAttribute("aria-pressed", b === btn ? "true" : "false");
    });
    saveState();
    renderComputed();
  });

  // 成員新增／編輯／刪除
  document.getElementById("addMemberBtn").addEventListener("click", () => {
    state.members.push({
      id: `m_${Date.now()}`,
      name: `新成員 ${state.members.length + 1}`,
      role: "child",
      age: 10,
      annualIncome: 0
    });
    saveState();
    renderMemberList();
    renderMemberTabs();
    renderPolicyList();
    renderComputed();
  });

  const memberList = document.getElementById("memberList");
  memberList.addEventListener("input", (e) => {
    const card = e.target.closest(".member-card");
    const field = e.target.dataset.mfield;
    if (!card || !field) return;
    const mem = state.members.find((x) => x.id === card.dataset.memberId);
    if (!mem) return;
    mem[field] = e.target.type === "number" ? num(e.target.value) : e.target.value;
    saveState();
    if (field === "name" || field === "role") {
      renderMemberTabs();
      renderPolicyList();
    }
    renderComputed();
  });

  memberList.addEventListener("click", (e) => {
    const removeId = e.target.dataset.removeMember;
    if (!removeId || state.members.length <= 1) return;
    state.members = state.members.filter((x) => x.id !== removeId);
    const fallbackId = state.members[0].id;
    state.policies.forEach((p) => { if (p.memberId === removeId) p.memberId = fallbackId; });
    if (state.ui.policyFilterMember === removeId) state.ui.policyFilterMember = "all";
    if (state.ui.analysisTargetMember === removeId) state.ui.analysisTargetMember = "all";
    saveState();
    renderMemberList();
    renderMemberTabs();
    renderPolicyList();
    renderComputed();
  });

  // 資產與負債
  document.getElementById("addAssetBtn").addEventListener("click", () => {
    state.assets.push({ id: `a_${Date.now()}`, name: "", category: "stocks", value: 50 });
    saveState();
    renderNetWorthLists();
    renderComputed();
  });

  document.getElementById("addLiabilityBtn").addEventListener("click", () => {
    state.liabilities.push({ id: `l_${Date.now()}`, name: "", category: "loan", value: 30 });
    saveState();
    renderNetWorthLists();
    renderComputed();
  });

  document.getElementById("assetList").addEventListener("input", (e) => {
    const row = e.target.closest("[data-asset-id]");
    const f = e.target.dataset.afield;
    if (!row || !f) return;
    const item = state.assets.find((x) => x.id === row.dataset.assetId);
    if (!item) return;
    item[f] = e.target.type === "number" ? num(e.target.value) : e.target.value;
    saveState();
    renderComputed();
  });

  document.getElementById("assetList").addEventListener("click", (e) => {
    const id = e.target.dataset.removeAsset;
    if (!id) return;
    state.assets = state.assets.filter((x) => x.id !== id);
    saveState();
    renderNetWorthLists();
    renderComputed();
  });

  document.getElementById("liabilityList").addEventListener("input", (e) => {
    const row = e.target.closest("[data-liab-id]");
    const f = e.target.dataset.lfield;
    if (!row || !f) return;
    const item = state.liabilities.find((x) => x.id === row.dataset.liabId);
    if (!item) return;
    item[f] = e.target.type === "number" ? num(e.target.value) : e.target.value;
    saveState();
    renderComputed();
  });

  document.getElementById("liabilityList").addEventListener("click", (e) => {
    const id = e.target.dataset.removeLiab;
    if (!id) return;
    state.liabilities = state.liabilities.filter((x) => x.id !== id);
    saveState();
    renderNetWorthLists();
    renderComputed();
  });

  // 保單篩選與動態單位更新
  document.getElementById("policyFilterTabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-policy-filter]");
    if (!btn) return;
    state.ui.policyFilterMember = btn.dataset.policyFilter;
    saveState();
    renderMemberTabs();
    renderPolicyList();
    renderComputed();
  });

  document.getElementById("addPolicyBtn").addEventListener("click", () => {
    const defaultMember = state.ui.policyFilterMember !== "all"
      ? state.ui.policyFilterMember
      : state.members[0]?.id || "m1";
    state.policies.push({
      id: `p_${Date.now()}`,
      memberId: defaultMember,
      name: "",
      company: "",
      category: "ci",
      coverage: 100,
      premium: 1.0,
      termType: "定期"
    });
    saveState();
    renderMemberTabs();
    renderPolicyList();
    renderComputed();
  });

  const policyList = document.getElementById("policyList");
  policyList.addEventListener("input", (e) => {
    const card = e.target.closest(".policy-card");
    const field = e.target.dataset.field;
    if (!card || !field) return;
    const pol = state.policies.find((x) => x.id === card.dataset.id);
    if (!pol) return;
    pol[field] = e.target.type === "number" ? num(e.target.value) : e.target.value;
    saveState();
    if (field === "memberId") renderMemberTabs();
    if (field === "category") {
      // 切換險種時即時更新保額欄位的中文標籤與單位步進值（例如醫療日額切為 元／日）
      const meta = POLICY_CATEGORIES[pol.category] || POLICY_CATEGORIES.life;
      const lbl = card.querySelector("[data-cov-label]");
      const inp = card.querySelector('input[data-field="coverage"]');
      if (lbl) lbl.textContent = meta.covLabel;
      if (inp) inp.step = meta.step;
    }
    renderComputed();
  });

  policyList.addEventListener("click", (e) => {
    const id = e.target.dataset.removePolicy;
    if (!id) return;
    state.policies = state.policies.filter((x) => x.id !== id);
    saveState();
    renderMemberTabs();
    renderPolicyList();
    renderComputed();
  });

  // 切換健檢對象
  document.getElementById("analysisMemberTabs").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-analysis-target]");
    if (!btn) return;
    state.ui.analysisTargetMember = btn.dataset.analysisTarget;
    saveState();
    renderMemberTabs();
    renderComputed();
  });

  // 側邊欄導覽與捲動連動
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.target)?.scrollIntoView({ behavior: "smooth" });
    });
  });

  document.querySelectorAll("[data-jump]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById(btn.dataset.jump)?.scrollIntoView({ behavior: "smooth" });
    });
  });

  const sections = ["dashboard", "intent", "profile", "networth", "coverage", "analysis", "retirement", "export"]
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  window.addEventListener("scroll", () => {
    const scrollPos = window.scrollY + 150;
    let currentId = sections[0]?.id;
    sections.forEach((sec) => { if (sec.offsetTop <= scrollPos) currentId = sec.id; });
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.target === currentId);
    });
  }, { passive: true });

  // 雙版本 A4 報表預覽與列印
  ["sidebarPrintBtn", "topPrintBtn", "heroPrintBtn", "openFullReportBtn"].forEach((id) => {
    document.getElementById(id).addEventListener("click", () => openReportPreview("full"));
  });
  document.getElementById("openBriefReportBtn").addEventListener("click", () => openReportPreview("brief"));
  document.getElementById("closeReportBtn").addEventListener("click", closeReportPreview);
  document.getElementById("doPrintBtn").addEventListener("click", () => window.print());

  // LINE 內建瀏覽器自動偵測與一鍵跳外部瀏覽器
  if (isLineInAppBrowser()) {
    const banner = document.getElementById("lineBrowserBanner");
    if (banner) banner.hidden = false;
  }
  document.getElementById("openExternalBtn")?.addEventListener("click", openInExternalBrowser);
  document.getElementById("modalOpenExternalBtn")?.addEventListener("click", openInExternalBrowser);

  // LINE 直式 PNG 摘要圖視窗
  ["sidebarPngBtn", "topPngBtn", "openPngCardBtn"].forEach((id) => {
    document.getElementById(id).addEventListener("click", openLinePngModal);
  });
  document.getElementById("closeCardModalBtn").addEventListener("click", closeLinePngModal);
  document.getElementById("closeCardModalBtn2").addEventListener("click", closeLinePngModal);
  document.getElementById("cardModal").addEventListener("click", (e) => {
    if (e.target.id === "cardModal") closeLinePngModal();
  });
  document.getElementById("downloadPngBtn").addEventListener("click", async () => {
    if (!latestPngDataUrl) return;
    const filename = `偉哥保單健檢摘要卡_${state.familyMeta.familyName || "客戶"}_${getTodayISO()}.png`;

    // 優先在 LINE 內建瀏覽器或 iOS 上嘗試呼叫系統原生「分享／儲存圖片」選單
    if ((isLineInAppBrowser() || isIOSDevice()) && navigator.share && latestPngBlob) {
      try {
        const file = new File([latestPngBlob], filename, { type: "image/png" });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: "偉哥的保單健檢工作室｜健檢摘要卡"
          });
          return;
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }

    // LINE 內建瀏覽器會封鎖 <a download>，改引導一鍵切換至 Chrome／Safari
    if (isLineInAppBrowser()) {
      if (confirm("LINE 內建瀏覽器不支援直接下載檔案。\n\n要立即切換用 Chrome／Safari 開啟來下載高解析圖片嗎？（您的資料會自動保留）")) {
        openInExternalBrowser();
      }
      return;
    }

    const link = document.createElement("a");
    link.href = latestPngDataUrl;
    link.download = filename;
    link.click();
  });

  // 下載／匯入 JSON 備份
  const exportJson = () => {
    if (isLineInAppBrowser()) {
      if (confirm("LINE 內建瀏覽器不支援下載檔案。\n\n要立即切換用 Chrome／Safari 開啟來下載備份檔嗎？")) {
        openInExternalBrowser();
      }
      return;
    }
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `偉哥保單健檢_${state.familyMeta.familyName || "客戶"}_${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  document.getElementById("downloadJsonBtn").addEventListener("click", exportJson);
  document.getElementById("topExportBtn").addEventListener("click", exportJson);

  document.getElementById("importJsonInput").addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
        state = loadState();
        renderAll();
        alert("備份檔已成功匯入！");
      } catch {
        alert("檔案格式錯誤，請確認匯入的是本系統下載的 JSON 備份檔。");
      }
      e.target.value = "";
    };
    reader.readAsText(file);
  });

  // 重設資料
  document.getElementById("resetDataBtn").addEventListener("click", () => {
    if (!confirm("確定要重設為 V3.0 三口之家範例資料嗎？")) return;
    state = createDefaultState();
    saveState();
    renderAll();
  });
}

function renderAll() {
  hydrateStaticInputs();
  renderIntentQuestions();
  renderMemberList();
  renderNetWorthLists();
  renderMemberTabs();
  renderPolicyList();
  renderComputed();
}

// 啟動 V3.0 應用程式
renderAll();
bindEvents();

/* =========================================================
   偉哥的保單健檢工作室 V3.0｜核心計算引擎（純邏輯，無 DOM 依賴）
   涵蓋：9 大台灣實務險種（含醫療日額／意外實支／重大傷病／癌症）、
        多成員保障公式、自訂規則參數、15 題心意探索、
        家庭資產負債淨值、退休金試算、四象限與 What-If 補強模擬
   ========================================================= */

const STORAGE_KEY = "insurance_health_check_v3";
const LEGACY_V2_KEY = "insurance_health_check_v2";
const LEGACY_V1_KEY = "insurance_health_check_v1";

// 9 大保障類別定義（含單位與甜甜圈圖配色：森林深綠 × 暖金和諧色系）
const POLICY_CATEGORIES = {
  life:          { label: "壽險保障",       unit: "萬",     covLabel: "主要保額（萬）",       step: 50,  color: "#16382b" },
  medical:       { label: "醫療實支實付",   unit: "萬",     covLabel: "雜費額度（萬）",       step: 5,   color: "#2c6b53" },
  medical_daily: { label: "醫療日額",       unit: "元／日", covLabel: "住院日額（元／日）",   step: 500, color: "#4d9174" },
  ci:            { label: "重大傷病險",     unit: "萬",     covLabel: "重大傷病一次金（萬）", step: 10,  color: "#b8944f" },
  cancer:        { label: "癌症險",         unit: "萬",     covLabel: "癌症一次金（萬）",     step: 10,  color: "#c97a40" },
  accident:      { label: "意外險",         unit: "萬",     covLabel: "意外身故／失能（萬）", step: 50,  color: "#3f7d8c" },
  accident_med:  { label: "意外實支實付",   unit: "萬",     covLabel: "意外醫療限額（萬）",   step: 1,   color: "#5f98a6" },
  disability:    { label: "失能／長照",     unit: "萬",     covLabel: "失能／長照一次金（萬）", step: 20, color: "#d68a32" },
  savings:       { label: "儲蓄／投資型",   unit: "萬",     covLabel: "保額／現金價值（萬）", step: 10,  color: "#7f9188" }
};

const CORE_GAP_KEYS = [
  "life", "medical", "medical_daily", "ci", "cancer", "accident", "accident_med", "disability"
];

const MEMBER_ROLES = {
  self:   "本人（主要經濟支柱）",
  spouse: "配偶",
  child:  "子女",
  parent: "父母／長輩"
};

const ASSET_CATEGORIES = {
  cash:         { label: "活存／定存現金", color: "#16382b" },
  stocks:       { label: "股票／ETF",      color: "#2c6b53" },
  funds:        { label: "基金／債券",     color: "#3f7d8c" },
  realestate:   { label: "不動產（市價）", color: "#b8944f" },
  insurance_cv: { label: "保單現金價值",   color: "#d68a32" },
  other:        { label: "其他資產",       color: "#7f9188" }
};

const LIABILITY_CATEGORIES = {
  mortgage: "房屋貸款",
  loan:     "信貸／車貸",
  other:    "其他負債"
};

// 5 大維度 × 3 題 = 15 題「客戶需求與心意探索」問卷
const INTENT_DIMENSIONS = [
  {
    key: "emergency",
    title: "現金安全與預備金",
    short: "緊急預備金",
    questions: [
      { id: "q_em1", text: "若突然面臨轉職、停業或收入中斷，我希望手邊有至少半年的生活安全墊。" },
      { id: "q_em2", text: "發生突發大額支出（如家中修繕、家人急用）時，不想被迫賣掉投資或解約保單。" },
      { id: "q_em3", text: "我重視日常收支結餘的穩定性，希望先顧好現金流再追求高報酬。" }
    ]
  },
  {
    key: "premium",
    title: "保費效率與預算控管",
    short: "保費負擔度",
    questions: [
      { id: "q_pr1", text: "我希望把家庭年繳保費控制在合理比例（例如年收 10% 左右），不造成生活壓力。" },
      { id: "q_pr2", text: "比起把錢全鎖在長年期儲蓄險，我更在意每一元保費能否換到足夠的保障槓桿。" },
      { id: "q_pr3", text: "我想定期檢視既有保單，避免重複投保或買到不符合現階段需求的險種。" }
    ]
  },
  {
    key: "life",
    title: "家庭責任與壽險保障",
    short: "壽險責任",
    questions: [
      { id: "q_lf1", text: "若家中經濟支柱發生萬一，我希望能留足資金清償房貸，不讓家人背負債務。" },
      { id: "q_lf2", text: "我希望確保配偶與子女在未來 10～15 年的生活費與教育費不會中斷。" },
      { id: "q_lf3", text: "我認為在家庭責任高峰期，善用低保費、高保額的定期壽險是很重要的。" }
    ]
  },
  {
    key: "medci",
    title: "醫療品質與重大傷病",
    short: "醫療與重疾",
    questions: [
      { id: "q_md1", text: "若生病住院或需自費新式醫材、標靶藥物，我希望不必為了醫療費妥協治療品質。" },
      { id: "q_md2", text: "萬一罹患癌症或重大傷病，我希望有一筆即時一次金能安心休養、彌補停工收入。" },
      { id: "q_md3", text: "我希望每位家人的住院日額、實支實付與重疾防護都能定期跟上最新醫療通膨。" }
    ]
  },
  {
    key: "accdis",
    title: "意外失能與長照防護",
    short: "意外與失能",
    questions: [
      { id: "q_ad1", text: "我擔心意外事故導致醫療花費或無法繼續原本工作，希望意外身故與實支實付充足。" },
      { id: "q_ad2", text: "若未來因疾病或老化需要長期照顧，我不希望龐大的看護費拖垮伴侶或子女。" },
      { id: "q_ad3", text: "對我而言，「走不了、需要人照顧」的長期風險比短期住院更需要提早轉嫁。" }
    ]
  }
];

const INTENT_CHOICE_SCORES = {
  high: 5.0,
  mid:  3.5,
  low:  1.5,
  na:   null
};

function getTodayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function num(val) {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function fmtWan(val, decimals = 0) {
  return Number(val || 0).toLocaleString("zh-TW", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function fmtCoverageValue(val, categoryKey) {
  const unit = POLICY_CATEGORIES[categoryKey]?.unit || "萬";
  if (categoryKey === "medical_daily") {
    return `${fmtWan(val, 0)} ${unit}`;
  }
  const hasDecimal = Math.abs(val - Math.round(val)) > 0.01;
  return `${fmtWan(val, hasDecimal ? 1 : 0)} ${unit}`;
}

function createEmptyWhatIf() {
  return {
    life: 0,
    medical: 0,
    medical_daily: 0,
    ci: 0,
    cancer: 0,
    accident: 0,
    accident_med: 0,
    disability: 0,
    addedPremium: 0
  };
}

// =========================================================
// V3.0 預設範例資料
// =========================================================
function createDefaultState() {
  return {
    version: 3,
    familyMeta: {
      familyName: "陳先生家庭",
      monthlyExpense: 6.5,
      emergencyFund: 45,
      responsibilityYears: 15
    },
    rules: {
      premiumCapPct: 10,
      emergencyMonths: 6,
      lifeIncomeMult: 8,
      medicalTarget: 30,         // 醫療實支雜費（萬）
      medicalDailyTarget: 3000,  // 住院日額（元／日）
      ciIncomeMult: 1,           // 重大傷病年收倍數（最低 100 萬）
      cancerIncomeMult: 1,       // 癌症險一次金年收倍數（最低 100 萬）
      accidentIncomeMult: 5,     // 意外身故年收倍數（最低 300 萬）
      accidentMedTarget: 5,      // 意外實支實付（萬）
      disabilityTarget: 200      // 失能／長照一次金基準（萬）
    },
    members: [
      { id: "m1", name: "陳小明", role: "self",   age: 35, annualIncome: 120 },
      { id: "m2", name: "林小美", role: "spouse", age: 33, annualIncome: 80  },
      { id: "m3", name: "陳小寶", role: "child",  age: 5,  annualIncome: 0   }
    ],
    intent: {
      q_em1: "high", q_em2: "mid",  q_em3: "high",
      q_pr1: "high", q_pr2: "high", q_pr3: "mid",
      q_lf1: "high", q_lf2: "high", q_lf3: "high",
      q_md1: "high", q_md2: "high", q_md3: "mid",
      q_ad1: "mid",  q_ad2: "high", q_ad3: "high"
    },
    assets: [
      { id: "a1", name: "銀行活存與緊急預備金", category: "cash",         value: 65   },
      { id: "a2", name: "台美股 ETF 定期定額",  category: "stocks",       value: 180  },
      { id: "a3", name: "自住住宅（市價估算）", category: "realestate",   value: 1600 },
      { id: "a4", name: "美元儲蓄險保單價值",   category: "insurance_cv", value: 90   }
    ],
    liabilities: [
      { id: "l1", name: "自住房屋貸款餘額", category: "mortgage", value: 800 },
      { id: "l2", name: "汽車分期貸款",     category: "loan",     value: 45  }
    ],
    policies: [
      { id: "p1",  memberId: "m1", name: "安心終身壽險（主約）",   company: "範例人壽", category: "life",          coverage: 300,  premium: 3.2, termType: "終身" },
      { id: "p2",  memberId: "m1", name: "住院醫療實支實付",       company: "範例人壽", category: "medical",       coverage: 20,   premium: 1.4, termType: "定期" },
      { id: "p2b", memberId: "m1", name: "住院醫療日額附約",       company: "範例人壽", category: "medical_daily", coverage: 2000, premium: 0.6, termType: "定期" },
      { id: "p3",  memberId: "m1", name: "一年期重大傷病險",       company: "安心產壽", category: "ci",            coverage: 100,  premium: 1.0, termType: "定期" },
      { id: "p4",  memberId: "m1", name: "產險意外傷害專案",       company: "平安產險", category: "accident",      coverage: 300,  premium: 0.4, termType: "定期" },
      { id: "p4b", memberId: "m1", name: "意外醫療實支附約",       company: "平安產險", category: "accident_med",  coverage: 5,    premium: 0.2, termType: "定期" },
      { id: "p5",  memberId: "m2", name: "配偶實支實付專案",       company: "穩健人壽", category: "medical",       coverage: 25,   premium: 1.8, termType: "定期" },
      { id: "p6",  memberId: "m2", name: "配偶一次金癌症險",       company: "穩健人壽", category: "cancer",        coverage: 100,  premium: 0.9, termType: "定期" },
      { id: "p7",  memberId: "m2", name: "六年滿期美元儲蓄險",     company: "穩健人壽", category: "savings",       coverage: 150,  premium: 6.0, termType: "終身" },
      { id: "p8",  memberId: "m3", name: "新生兒罐頭實支實付",     company: "安心產壽", category: "medical",       coverage: 30,   premium: 1.2, termType: "定期" },
      { id: "p9",  memberId: "m3", name: "兒童重大傷病與日額",     company: "平安產險", category: "ci",            coverage: 100,  premium: 0.8, termType: "定期" }
    ],
    retirement: {
      currentAge: 35,
      retireAge: 65,
      lifeExpectancy: 85,
      monthlyNeedToday: 6.0,
      pensionMonthly: 3.0,
      currentSavings: 180,
      annualReturnPct: 6.0,
      inflationPct: 2.0
    },
    whatIf: createEmptyWhatIf(),
    ui: {
      policyFilterMember: "all",
      analysisTargetMember: "all"
    },
    advisor: {
      advisorName: "葉俊偉",
      advisorContact: "電話：0933-399-256 ｜ LINE ID：dannyeh0807",
      reportDate: getTodayISO(),
      advisorNotes: "1. 家庭主要經濟支柱（陳小明、林小美）壽險與失能保障缺口較大，建議優先以定期壽險覆蓋房貸與育兒責任期。\n2. 建議補足「重大傷病險」、「癌症一次金」與「意外實支實付」，並檢視住院日額是否符合雙人／單人房補貼需求。\n3. 退休投資尚有 30 年複利期，建議運用收支結餘啟動定期定額 ETF，提早消弭退休金缺口。",
      nextSteps: "下週整理兩位大人的舊保單條款與勞保試算明細，並比較「調整前 vs 調整後」補強方案。"
    }
  };
}

// 兼容讀取 V3，並自動無痛升級 V2 / V1 舊資料
function loadState() {
  const def = createDefaultState();
  try {
    const rawV3 = localStorage.getItem(STORAGE_KEY);
    const rawV2 = !rawV3 ? localStorage.getItem(LEGACY_V2_KEY) : null;
    const raw = rawV3 || rawV2;

    if (raw) {
      const p = JSON.parse(raw);
      const mergedAdvisor = { ...def.advisor, ...(p.advisor || {}) };
      if (!mergedAdvisor.advisorName || mergedAdvisor.advisorName === "王理財顧問") {
        mergedAdvisor.advisorName = def.advisor.advisorName;
      }
      if (!mergedAdvisor.advisorContact) {
        mergedAdvisor.advisorContact = def.advisor.advisorContact;
      }
      return {
        ...def,
        ...p,
        version: 3,
        familyMeta: { ...def.familyMeta, ...(p.familyMeta || {}) },
        rules:      { ...def.rules,      ...(p.rules || {}) },
        members:    Array.isArray(p.members) && p.members.length ? p.members : def.members,
        intent:     { ...def.intent,     ...(p.intent || {}) },
        assets:     Array.isArray(p.assets) ? p.assets : def.assets,
        liabilities:Array.isArray(p.liabilities) ? p.liabilities : def.liabilities,
        policies:   Array.isArray(p.policies) ? p.policies : def.policies,
        retirement: { ...def.retirement, ...(p.retirement || {}) },
        whatIf:     { ...createEmptyWhatIf(), ...(p.whatIf || {}) },
        ui:         { ...def.ui,         ...(p.ui || {}) },
        advisor:    mergedAdvisor
      };
    }

    const rawV1 = localStorage.getItem(LEGACY_V1_KEY);
    if (rawV1) {
      const v1 = JSON.parse(rawV1);
      const prof = v1.profile || {};
      const m1 = {
        id: "m1",
        name: prof.clientName || "本人",
        role: "self",
        age: num(prof.clientAge) || 35,
        annualIncome: num(prof.annualIncome) || 120
      };
      return {
        ...def,
        familyMeta: {
          familyName: `${m1.name}家庭`,
          monthlyExpense: num(prof.monthlyExpense) || 5,
          emergencyFund: num(prof.emergencyFund) || 35,
          responsibilityYears: num(prof.responsibilityYears) || 15
        },
        members: [m1],
        liabilities: num(prof.totalDebt) > 0
          ? [{ id: "l1", name: "房貸與負債（自 V1 匯入）", category: "mortgage", value: num(prof.totalDebt) }]
          : [],
        policies: (v1.policies || []).map((pol) => ({ ...pol, memberId: "m1", termType: "定期" })),
        retirement: { ...def.retirement, currentAge: m1.age },
        advisor: { ...def.advisor, ...(v1.advisor || {}) }
      };
    }
  } catch {
    // 讀取失敗時回退預設範例
  }
  return def;
}

// =========================================================
// 1. 心意探索問卷分數計算
// =========================================================
function computeIntentScores(intentMap) {
  let answeredCount = 0;
  const totalQuestions = INTENT_DIMENSIONS.reduce((s, d) => s + d.questions.length, 0);

  const dims = INTENT_DIMENSIONS.map((dim) => {
    const vals = [];
    dim.questions.forEach((q) => {
      const choice = intentMap?.[q.id];
      if (choice && choice in INTENT_CHOICE_SCORES) {
        answeredCount += 1;
        const sc = INTENT_CHOICE_SCORES[choice];
        if (sc !== null) vals.push(sc);
      }
    });
    const avg = vals.length > 0 ? round1(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    return {
      key: dim.key,
      title: dim.title,
      short: dim.short,
      score: avg,
      answered: dim.questions.filter((q) => Boolean(intentMap?.[q.id])).length,
      total: dim.questions.length
    };
  });

  return { answeredCount, totalQuestions, dims };
}

// =========================================================
// 2. 家庭資產負債表計算
// =========================================================
function computeNetWorth(assets, liabilities) {
  const byAssetCategory = {};
  Object.keys(ASSET_CATEGORIES).forEach((k) => { byAssetCategory[k] = 0; });

  let totalAssets = 0;
  (assets || []).forEach((a) => {
    const v = num(a.value);
    const cat = ASSET_CATEGORIES[a.category] ? a.category : "other";
    byAssetCategory[cat] += v;
    totalAssets += v;
  });

  let totalLiabilities = 0;
  (liabilities || []).forEach((l) => {
    totalLiabilities += num(l.value);
  });

  const netWorth = totalAssets - totalLiabilities;
  const debtRatio = totalAssets > 0 ? (totalLiabilities / totalAssets) * 100 : 0;

  return { totalAssets, totalLiabilities, netWorth, debtRatio, byAssetCategory };
}

// =========================================================
// 3. 單一成員 8 大核心保障缺口引擎
// =========================================================
function decorateGap(g) {
  const ratio = g.target > 0 ? Math.min(1, g.actual / g.target) : 1;
  const shortfall = Math.max(0, g.target - g.actual);
  let status = "good";
  let statusText = "已達標";
  if (ratio < 0.5) {
    status = "bad";
    statusText = "優先補強";
  } else if (ratio < 0.95) {
    status = "warn";
    statusText = "建議補強";
  }
  return { ...g, ratio, shortfall, status, statusText };
}

function computeMemberAnalysis(member, state, netWorth, totalFamilyIncome) {
  const r = state.rules;
  const fm = state.familyMeta;
  const memberPolicies = state.policies.filter((p) => p.memberId === member.id);

  const byCategory = {};
  Object.keys(POLICY_CATEGORIES).forEach((k) => {
    byCategory[k] = { coverage: 0, premium: 0 };
  });

  let memberPremium = 0;
  memberPolicies.forEach((p) => {
    const cat = POLICY_CATEGORIES[p.category] ? p.category : "life";
    byCategory[cat].coverage += num(p.coverage);
    byCategory[cat].premium += num(p.premium);
    memberPremium += num(p.premium);
  });

  const inc = num(member.annualIncome);
  const age = num(member.age);
  const hasDependents = state.members.length > 1;
  const incomeShare = totalFamilyIncome > 0 && inc > 0 ? inc / totalFamilyIncome : 0;
  const totalDebt = netWorth.totalLiabilities;
  const annualExp = num(fm.monthlyExpense) * 12;
  const respYears = Math.max(1, num(fm.responsibilityYears));

  let targetLife = 0;
  let lifeNote = "";
  const targetMedical = num(r.medicalTarget) || 30;
  const targetMedicalDaily = num(r.medicalDailyTarget) || 3000;
  const targetAccidentMed = num(r.accidentMedTarget) || 5;
  let targetCI = 100;
  let ciNote = "";
  let targetCancer = 100;
  let cancerNote = "";
  let targetAccident = 200;
  let accNote = "";
  let targetDisability = num(r.disabilityTarget) || 200;
  let disNote = `基準 ${fmtWan(targetDisability)} 萬起`;

  if (member.role === "child") {
    targetLife = age < 15 ? 69 : 100;
    lifeNote = age < 15 ? "未滿 15 歲法定喪葬費上限參考 69 萬" : "青少年基礎身故保障參考";
    targetCI = 100;
    ciNote = "兒童重大傷病一次金基準 100 萬";
    targetCancer = 100;
    cancerNote = "兒童癌症一次金基準 100 萬";
    targetAccident = 200;
    accNote = "著重兒童意外失能與燒燙傷防護";
    targetDisability = Math.min(200, num(r.disabilityTarget) || 200);
    disNote = "兒童長期失能風險防護";
  } else if (member.role === "parent") {
    targetLife = 100;
    lifeNote = "長輩身後預備金參考";
    targetCI = 100;
    ciNote = "重大傷病基礎一次金 100 萬";
    targetCancer = 100;
    cancerNote = "癌症基礎一次金 100 萬";
    targetAccident = 200;
    accNote = "長輩跌倒與意外骨折防護";
    targetDisability = Math.max(200, num(r.disabilityTarget) || 200);
    disNote = "高齡長照／失能準備重點";
  } else {
    const assignedDebt = Math.round(totalDebt * incomeShare);
    const assignedLiving = hasDependents ? Math.round(annualExp * respYears * 0.5 * incomeShare) : 0;
    const formulaNeed = assignedDebt + assignedLiving;
    const multFloor = inc > 0 ? Math.round(inc * (num(r.lifeIncomeMult) || 8) * 0.5) : 150;
    targetLife = Math.max(formulaNeed, multFloor, 150);
    lifeNote = inc > 0
      ? `按收入佔比 ${(incomeShare * 100).toFixed(0)}% 分攤負債 ${fmtWan(assignedDebt)} 萬＋家庭責任`
      : "家務責任替代成本基礎保障";

    const ciMult = num(r.ciIncomeMult) || 1;
    targetCI = Math.max(100, Math.round(inc * ciMult));
    ciNote = inc > 0 ? `年收入 × ${ciMult} 倍（最低 100 萬）` : "建議重大傷病一次金 100 萬";

    const canMult = num(r.cancerIncomeMult) || 1;
    targetCancer = Math.max(100, Math.round(inc * canMult));
    cancerNote = inc > 0 ? `年收入 × ${canMult} 倍（最低 100 萬）` : "建議癌症一次金 100 萬";

    const accMult = num(r.accidentIncomeMult) || 5;
    targetAccident = Math.max(300, Math.round(inc * accMult));
    accNote = inc > 0 ? `年收入 × ${accMult} 倍（最低 300 萬）` : "成人基礎意外保障 300 萬";

    targetDisability = Math.max(num(r.disabilityTarget) || 200, Math.round(inc * 2));
    disNote = `基準 ${fmtWan(num(r.disabilityTarget) || 200)} 萬或 2 倍年收`;
  }

  const gaps = [
    { key: "life",          title: "壽險保障",           actual: byCategory.life.coverage,          target: targetLife,         note: lifeNote },
    { key: "medical",       title: "醫療實支實付（雜費）", actual: byCategory.medical.coverage,       target: targetMedical,      note: `建議雜費額度 ${fmtWan(targetMedical)} 萬以上` },
    { key: "medical_daily", title: "醫療日額（住院日額）", actual: byCategory.medical_daily.coverage, target: targetMedicalDaily, note: `補貼雙人／單人房與薪資損失（建議 ${fmtWan(targetMedicalDaily)} 元／日）` },
    { key: "ci",            title: "重大傷病險（一次金）", actual: byCategory.ci.coverage,            target: targetCI,           note: ciNote },
    { key: "cancer",        title: "癌症險（一次金）",     actual: byCategory.cancer.coverage,        target: targetCancer,       note: cancerNote },
    { key: "accident",      title: "意外身故與失能",      actual: byCategory.accident.coverage,      target: targetAccident,     note: accNote },
    { key: "accident_med",  title: "意外實支實付",        actual: byCategory.accident_med.coverage,  target: targetAccidentMed,  note: `門診與骨折自費醫材（建議 ${fmtWan(targetAccidentMed)} 萬以上）` },
    { key: "disability",    title: "失能／長照一次金",    actual: byCategory.disability.coverage,    target: targetDisability,   note: disNote }
  ].map(decorateGap);

  return {
    member,
    byCategory,
    memberPremium,
    gaps,
    policyCount: memberPolicies.length
  };
}

// =========================================================
// 4. 退休金複利與缺口試算引擎
// =========================================================
function computeRetirement(ret) {
  const currentAge = num(ret.currentAge) || 35;
  const retireAge = Math.max(currentAge + 1, num(ret.retireAge) || 65);
  const lifeExp = Math.max(retireAge + 1, num(ret.lifeExpectancy) || 85);
  const yearsToRetire = retireAge - currentAge;
  const yearsInRetire = lifeExp - retireAge;

  const monthlyNeedToday = num(ret.monthlyNeedToday);
  const pensionMonthly = num(ret.pensionMonthly);
  const currentSavings = num(ret.currentSavings);
  const returnRate = num(ret.annualReturnPct) / 100;
  const inflationRate = num(ret.inflationPct) / 100;

  const inflationFactor = Math.pow(1 + inflationRate, yearsToRetire);
  const futureMonthlyNeed = monthlyNeedToday * inflationFactor;
  const futureMonthlyGap = Math.max(0, futureMonthlyNeed - pensionMonthly);
  const totalRetireNeed = futureMonthlyGap * 12 * yearsInRetire;
  const projectedExisting = currentSavings * Math.pow(1 + returnRate, yearsToRetire);
  const gap = Math.max(0, totalRetireNeed - projectedExisting);

  const months = yearsToRetire * 12;
  const monthlyR = returnRate / 12;
  let monthlySIP = 0;
  if (gap > 0 && months > 0) {
    monthlySIP = monthlyR > 0
      ? (gap * monthlyR) / (Math.pow(1 + monthlyR, months) - 1)
      : gap / months;
  }

  const fundedPct = totalRetireNeed > 0 ? Math.min(100, (projectedExisting / totalRetireNeed) * 100) : 100;

  const curve = [];
  for (let y = 0; y <= yearsToRetire; y++) {
    const age = currentAge + y;
    const existingVal = currentSavings * Math.pow(1 + returnRate, y);
    const m = y * 12;
    const sipVal = monthlySIP > 0
      ? (monthlyR > 0 ? monthlySIP * ((Math.pow(1 + monthlyR, m) - 1) / monthlyR) : monthlySIP * m)
      : 0;
    curve.push({ age, existing: existingVal, withSip: existingVal + sipVal });
  }

  return {
    currentAge, retireAge, lifeExp, yearsToRetire, yearsInRetire,
    futureMonthlyNeed, futureMonthlyGap, totalRetireNeed, projectedExisting,
    gap, monthlySIP, fundedPct, curve
  };
}

// 計算 5 維度現況分數（共用給「調整前」與「What-If 調整後」）
function calcRadarScoresFromGaps(gapsList, emergencyMonths, premiumRatio, totalPremium, rules) {
  const targetMonths = num(rules.emergencyMonths) || 6;
  const capPct = num(rules.premiumCapPct) || 10;

  const scoreEmergency = Math.min(5, (emergencyMonths / targetMonths) * 5);

  let scorePremium = 5;
  if (totalPremium === 0) scorePremium = 2;
  else if (premiumRatio <= capPct) scorePremium = 5;
  else if (premiumRatio <= capPct + 3) scorePremium = 4;
  else if (premiumRatio <= capPct + 8) scorePremium = 2.8;
  else scorePremium = 1.6;

  const byKey = {};
  gapsList.forEach((g) => { byKey[g.key] = g; });

  const scoreLife = (byKey.life?.ratio ?? 0) * 5;
  const scoreMedCI = (
    ((byKey.medical?.ratio ?? 0) +
     (byKey.medical_daily?.ratio ?? 0) +
     (byKey.ci?.ratio ?? 0) +
     (byKey.cancer?.ratio ?? 0)) / 4
  ) * 5;
  const scoreAccDis = (
    ((byKey.accident?.ratio ?? 0) +
     (byKey.accident_med?.ratio ?? 0) +
     (byKey.disability?.ratio ?? 0)) / 3
  ) * 5;

  const scores = [
    round1(scoreEmergency),
    round1(scorePremium),
    round1(scoreLife),
    round1(scoreMedCI),
    round1(scoreAccDis)
  ];
  const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
  return { scores, healthScore: Math.round((avg / 5) * 100) };
}

// =========================================================
// 5. 全系統彙總計算（含 What-If 調整前後對比）
// =========================================================
function computeAll(state) {
  const fm = state.familyMeta;
  const r = state.rules;
  const netWorth = computeNetWorth(state.assets, state.liabilities);
  const intentResult = computeIntentScores(state.intent);
  const retirement = computeRetirement(state.retirement);

  const totalFamilyIncome = state.members.reduce((sum, m) => sum + num(m.annualIncome), 0);
  const monthlyExp = num(fm.monthlyExpense);
  const annualExp = monthlyExp * 12;
  const emergencyFund = num(fm.emergencyFund);
  const emergencyMonths = monthlyExp > 0 ? emergencyFund / monthlyExp : 0;

  const memberAnalyses = state.members.map((m) =>
    computeMemberAnalysis(m, state, netWorth, totalFamilyIncome)
  );

  const familyByCategory = {};
  Object.keys(POLICY_CATEGORIES).forEach((k) => {
    familyByCategory[k] = { coverage: 0, premium: 0 };
  });

  let totalFamilyPremium = 0;
  state.policies.forEach((p) => {
    const cat = POLICY_CATEGORIES[p.category] ? p.category : "life";
    familyByCategory[cat].coverage += num(p.coverage);
    familyByCategory[cat].premium += num(p.premium);
    totalFamilyPremium += num(p.premium);
  });

  const premiumRatio = totalFamilyIncome > 0 ? (totalFamilyPremium / totalFamilyIncome) * 100 : 0;
  const capPct = num(r.premiumCapPct) || 10;
  const suggestedPremiumCap = totalFamilyIncome * (capPct / 100);

  // 全家庭 8 大保障彙總
  const familyGaps = CORE_GAP_KEYS.map((key, idx) => {
    const actual = memberAnalyses.reduce((s, ma) => s + ma.gaps[idx].actual, 0);
    const target = memberAnalyses.reduce((s, ma) => s + ma.gaps[idx].target, 0);
    const title = memberAnalyses[0]?.gaps[idx]?.title || key;
    return decorateGap({
      key,
      title: `${title}（全家庭合計）`,
      actual,
      target,
      note: `共 ${state.members.length} 位家庭成員加總對照`
    });
  });

  const selectedId = state.ui?.analysisTargetMember || "all";
  const activeMemberAnalysis = memberAnalyses.find((ma) => ma.member.id === selectedId) || null;
  const activeGaps = activeMemberAnalysis ? activeMemberAnalysis.gaps : familyGaps;
  const activeLabel = activeMemberAnalysis
    ? `${activeMemberAnalysis.member.name}（${MEMBER_ROLES[activeMemberAnalysis.member.role] || ""}）`
    : "全家庭彙總";

  // 調整前評分
  const baseEval = calcRadarScoresFromGaps(activeGaps, emergencyMonths, premiumRatio, totalFamilyPremium, r);
  const currentScores = baseEval.scores;
  const healthScore = baseEval.healthScore;
  const gapCount = activeGaps.filter((g) => g.status !== "good").length;

  const radar = intentResult.dims.map((dim, idx) => ({
    key: dim.key,
    label: dim.short,
    title: dim.title,
    currentScore: currentScores[idx],
    intentScore: dim.score
  }));

  // What-If 調整後模擬計算
  const wi = { ...createEmptyWhatIf(), ...(state.whatIf || {}) };
  const hasWhatIf = CORE_GAP_KEYS.some((k) => num(wi[k]) > 0) || num(wi.addedPremium) > 0;
  const simGaps = activeGaps.map((g) => decorateGap({
    ...g,
    actual: g.actual + num(wi[g.key])
  }));
  const simTotalPremium = totalFamilyPremium + num(wi.addedPremium);
  const simPremiumRatio = totalFamilyIncome > 0 ? (simTotalPremium / totalFamilyIncome) * 100 : 0;
  const simEval = calcRadarScoresFromGaps(simGaps, emergencyMonths, simPremiumRatio, simTotalPremium, r);
  const simGapCount = simGaps.filter((g) => g.status !== "good").length;

  const simRadar = radar.map((item, idx) => ({
    ...item,
    afterScore: simEval.scores[idx]
  }));

  const whatIfResult = {
    active: hasWhatIf,
    addedPremium: num(wi.addedPremium),
    beforeScore: healthScore,
    afterScore: simEval.healthScore,
    scoreDiff: simEval.healthScore - healthScore,
    beforePremium: totalFamilyPremium,
    afterPremium: simTotalPremium,
    beforePremiumRatio: premiumRatio,
    afterPremiumRatio: simPremiumRatio,
    beforeGapCount: gapCount,
    afterGapCount: simGapCount,
    simGaps,
    simRadar
  };

  // 2×2 四象限
  const quadrants = { priority: [], warn: [], maintain: [], observe: [] };
  radar.forEach((item) => {
    const highIntent = item.intentScore !== null ? item.intentScore >= 3.0 : false;
    const needsWork = item.currentScore < 3.5;
    if (highIntent && needsWork) quadrants.priority.push(item);
    else if (!highIntent && needsWork) quadrants.warn.push(item);
    else if (highIntent && !needsWork) quadrants.maintain.push(item);
    else quadrants.observe.push(item);
  });

  // 自動診斷建議
  const advices = [];
  const targetMonths = num(r.emergencyMonths) || 6;
  if (emergencyMonths < targetMonths) {
    const need = Math.max(0, monthlyExp * targetMonths - emergencyFund);
    advices.push({
      level: emergencyMonths < 3 ? "bad" : "warn",
      title: `緊急預備金僅支撐 ${emergencyMonths.toFixed(1)} 個月（目標 ${targetMonths} 個月）`,
      text: `建議至少備妥 ${fmtWan(monthlyExp * targetMonths)} 萬活存，目前尚建議補足 ${fmtWan(need)} 萬。`
    });
  } else {
    advices.push({
      level: "good",
      title: `家庭緊急預備金充足（${emergencyMonths.toFixed(1)} 個月）`,
      text: "安全墊已達設定目標，面對突發狀況能維持穩健現金流。"
    });
  }

  if (totalFamilyIncome > 0 && premiumRatio > capPct + 2) {
    advices.push({
      level: premiumRatio > capPct + 6 ? "bad" : "warn",
      title: `家庭年繳保費佔比 ${premiumRatio.toFixed(1)}%（高於設定上限 ${capPct}%）`,
      text: `建議總保費控制在 ${fmtWan(suggestedPremiumCap, 1)} 萬內，可檢視儲蓄型保單佔比是否排擠純保障預算。`
    });
  } else if (totalFamilyPremium > 0) {
    advices.push({
      level: "good",
      title: `家庭保費負擔健康（佔總年收 ${premiumRatio.toFixed(1)}%）`,
      text: `落於自訂 ${capPct}% 上限區間內，具備良好的收支彈性。`
    });
  }

  if (netWorth.debtRatio > 60) {
    advices.push({
      level: "warn",
      title: `家庭負債比偏高（${netWorth.debtRatio.toFixed(1)}%）`,
      text: `總負債 ${fmtWan(netWorth.totalLiabilities)} 萬佔總資產比例較高，務必確認經濟支柱的定期壽險與失能保障能覆蓋還款責任。`
    });
  }

  activeGaps.forEach((g) => {
    if (g.status === "bad") {
      advices.push({
        level: "bad",
        title: `【${activeLabel}】${g.title}：缺口 ${fmtCoverageValue(g.shortfall, g.key)}`,
        text: `現有 ${fmtCoverageValue(g.actual, g.key)}，建議 ${fmtCoverageValue(g.target, g.key)}（${g.note}），列為優先補強項目。`
      });
    } else if (g.status === "warn") {
      advices.push({
        level: "warn",
        title: `【${activeLabel}】${g.title}：尚缺 ${fmtCoverageValue(g.shortfall, g.key)}`,
        text: `現有 ${fmtCoverageValue(g.actual, g.key)}，距離建議 ${fmtCoverageValue(g.target, g.key)} 仍有一段空間。`
      });
    }
  });

  if (retirement.gap > 0) {
    advices.push({
      level: retirement.fundedPct < 40 ? "warn" : "good",
      title: `退休金缺口約 ${fmtWan(retirement.gap)} 萬（目前已備齊 ${retirement.fundedPct.toFixed(0)}%）`,
      text: `以年化報酬 ${state.retirement.annualReturnPct}% 推估，從現在起每月定期定額 ${fmtWan(retirement.monthlySIP, 1)} 萬，即可在 ${retirement.retireAge} 歲補足目標。`
    });
  } else {
    advices.push({
      level: "good",
      title: "退休金儲備進度超前達標",
      text: `依目前資產與報酬率假設，於 ${retirement.retireAge} 歲時已可覆蓋預估退休支出。`
    });
  }

  return {
    totalFamilyIncome, monthlyExp, annualExp, emergencyFund, emergencyMonths,
    totalFamilyPremium, premiumRatio, suggestedPremiumCap,
    familyByCategory, memberAnalyses, familyGaps,
    activeLabel, activeMemberAnalysis, activeGaps,
    radar, quadrants, healthScore, gapCount,
    whatIfResult, netWorth, intentResult, retirement, advices
  };
}

// engine/util.js
function safeString(v) {
  if (v === null || v === void 0) return "";
  return String(v);
}
function num(v) {
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
}
function round(x, dec) {
  const f = 10 ** (dec || 0);
  return Math.round((Number(x) || 0) * f) / f;
}
function yes(v, dflt) {
  const s = v === void 0 || v === null || v === "" ? dflt : v;
  return String(s).trim().toLowerCase() === "yes";
}
function isNum(v) {
  if (v === "" || v === null || v === void 0) return false;
  return !Number.isNaN(Number(v));
}
function normName(s) {
  return safeString(s).replace(/\s+/g, " ").trim().toLowerCase();
}
var BASES = ["PCT_OF_GROSS", "PCT_OF_CTC", "PCT_OF_BASIC", "FIXED", "BALANCE"];
var MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
];
function runId(month, year) {
  const m = Number(month);
  return "RUN-" + year + "-" + (m < 10 ? "0" + m : String(m));
}
function parseRunId(id) {
  const m = /^RUN-(\d{4})-(\d{2})$/.exec(safeString(id));
  return m ? { year: Number(m[1]), month: Number(m[2]) } : { year: 0, month: 0 };
}
function periodLabel(month, year) {
  const m = Number(month);
  return (m >= 1 && m <= 12 ? MONTH_NAMES[m - 1] : "?") + " " + year;
}
function daysInMonth(month, year) {
  return new Date(Number(year), Number(month), 0).getDate();
}
var DENOMINATORS = [30, 31, 28, 29];
function denominatorFor(month, year, chosen) {
  if (chosen === void 0 || chosen === null || chosen === "") {
    return { days: daysInMonth(month, year), error: "" };
  }
  const n = Number(chosen);
  if (!DENOMINATORS.includes(n)) {
    return { days: 0, error: 'Days in month must be 30, 31, 28 or 29 (got "' + chosen + '").' };
  }
  return { days: n, error: "" };
}
function dateKey(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(safeString(iso).slice(0, 10));
  if (!m) return null;
  return Number(m[1]) * 1e4 + Number(m[2]) * 100 + Number(m[3]);
}
function monthBounds(year, month) {
  const last = daysInMonth(month, year);
  return {
    first: year * 1e4 + month * 100 + 1,
    last: year * 1e4 + month * 100 + last,
    days: last
  };
}
function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(safeString(iso).slice(0, 10));
  if (!m) return safeString(iso);
  const mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return m[3] + "-" + mon[Number(m[2]) - 1] + "-" + m[1];
}
function slipTitle(period, withYtd) {
  return (withYtd ? "Salary Slip with Year-to-Date" : "Salary Slip") + " \u2014 " + period;
}
function payslipFileName(employeeId, name, run) {
  const ym = typeof run === "string" ? parseRunId(run) : run;
  const clean = safeString(name).replace(/[\\/:*?"<>|#%]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  const mm = ym.month < 10 ? "0" + ym.month : String(ym.month);
  return safeString(employeeId) + " " + clean + " " + ym.year + "-" + mm + ".pdf";
}
function folderPathFor(run, period) {
  const ym = typeof run === "string" ? parseRunId(run) : run;
  const mm = ym.month < 10 ? "0" + ym.month : String(ym.month);
  const monthName = safeString(period).split(" ")[0] || MONTH_NAMES[(ym.month || 1) - 1];
  return "Payslips/" + ym.year + "-" + mm + " " + monthName;
}
function shardOf(employeeId, shards) {
  const n = Math.max(1, Number(shards) || 1);
  let h = 2166136261;
  const s = safeString(employeeId);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % n;
}
function sessionMinutes(value) {
  if (value === "" || value === null || value === void 0) return 60;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return 60;
  if (n > 720) return 720;
  return Math.floor(n);
}
function formatMoney(n) {
  let v = Math.round(Number(n) || 0);
  const neg = v < 0;
  let s = String(Math.abs(v));
  let last3 = s.slice(-3);
  let rest = s.slice(0, -3);
  if (rest) last3 = "," + last3;
  rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return (neg ? "-" : "") + rest + last3;
}
function maskAccount(a) {
  const s = safeString(a).replace(/\s+/g, "");
  if (s.length <= 4) return s;
  return "X".repeat(s.length - 4) + s.slice(-4);
}
var ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen"
];
var TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function twoDigits(x) {
  return x < 20 ? ONES[x] : TENS[Math.floor(x / 10)] + (x % 10 ? " " + ONES[x % 10] : "");
}
function threeDigits(x) {
  const h = Math.floor(x / 100);
  const r = x % 100;
  return (h ? ONES[h] + " Hundred" + (r ? " " : "") : "") + (r ? twoDigits(r) : "");
}
function amountInWords(amount) {
  let n = Math.round(Math.abs(Number(amount) || 0));
  if (n === 0) return "Rupees Zero Only";
  const parts = [];
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thou = Math.floor(n / 1e3);
  n %= 1e3;
  if (crore) {
    const words = crore > 99 ? amountInWords(crore).replace(/^Rupees |\sOnly$/g, "") : twoDigits(crore);
    parts.push(words + " Crore");
  }
  if (lakh) parts.push(twoDigits(lakh) + " Lakh");
  if (thou) parts.push(twoDigits(thou) + " Thousand");
  if (n) parts.push(threeDigits(n));
  return "Rupees " + parts.join(" ") + " Only";
}
function reserveAllowance(sent, requested, cap) {
  const room = Math.max(0, num(cap) - num(sent));
  return Math.min(Math.max(0, num(requested)), room);
}

// engine/compute.js
function ptForWage(wage, slabs) {
  const list = slabs || [];
  for (let i = 0; i < list.length; i++) {
    const from = num(list[i].from);
    const to = list[i].to === null || list[i].to === void 0 || list[i].to === "" ? Infinity : num(list[i].to);
    if (wage >= from && wage <= to) return num(list[i].amount);
  }
  return 0;
}
function buildEarnings(struct, ctc, pool, pfBaseCode) {
  const byCode = {};
  struct.forEach((r) => {
    if (r.basis === "PCT_OF_CTC") byCode[r.code] = num(r.value) / 100 * ctc;
    else if (r.basis === "FIXED") byCode[r.code] = num(r.value);
  });
  struct.forEach((r) => {
    if (r.basis === "PCT_OF_GROSS") byCode[r.code] = num(r.value) / 100 * pool;
  });
  const basic = pfBaseCode && byCode[pfBaseCode] !== void 0 ? byCode[pfBaseCode] : 0;
  struct.forEach((r) => {
    if (r.basis === "PCT_OF_BASIC") byCode[r.code] = num(r.value) / 100 * basic;
  });
  let nonBal = 0;
  let balCode = null;
  struct.forEach((r) => {
    if (r.basis === "BALANCE") balCode = r.code;
    else nonBal += byCode[r.code] || 0;
  });
  if (balCode) byCode[balCode] = pool - nonBal;
  let gross = 0;
  struct.forEach((r) => {
    gross += byCode[r.code] || 0;
  });
  return { byCode, gross, basic: byCode[pfBaseCode] || 0 };
}
function structureOrderErrors(struct, pfBaseCode) {
  const errors = [];
  const base = String(pfBaseCode || "").toUpperCase().trim();
  if (!base) return errors;
  let baseRow = null;
  const pctOfBasic = [];
  (struct || []).forEach((r) => {
    if (r.series === "C") return;
    if (String(r.code).toUpperCase() === base) baseRow = r;
    if (r.basis === "PCT_OF_BASIC") pctOfBasic.push(r.code);
  });
  if (!baseRow || !pctOfBasic.length) return errors;
  if (baseRow.basis === "PCT_OF_BASIC") {
    errors.push("Basic head " + base + " is set as PCT_OF_BASIC \u2014 a percentage of itself. Set Basic as PCT_OF_GROSS, PCT_OF_CTC or FIXED.");
  } else if (baseRow.basis === "BALANCE") {
    errors.push("Basic head " + base + " is the BALANCE head, but " + pctOfBasic.join(", ") + " are a percentage of Basic. The balance depends on them and they depend on it \u2014 this cannot be computed. Make another head the BALANCE.");
  }
  return errors;
}
function computeStructureCore(input, cfg) {
  const warnings = [];
  let errors = [];
  const ctc = num(input.ctc);
  const st = cfg.statutory || {};
  const dec = num(st.ROUND_DECIMALS);
  const names = cfg.headNames || {};
  const allRows = cfg.structure || [];
  const struct = allRows.filter((r) => r.series !== "C");
  const benRows = allRows.filter((r) => r.series === "C");
  const includesER = yes(st.CTC_INCLUDES_EMPLOYER_CONTRIB, "No");
  const pfBaseCode = String(st.PF_BASE_CODE || "").toUpperCase();
  const pfApplicable = yes(st.PF_APPLICABLE, "Yes");
  const esicApplicable = yes(st.ESIC_APPLICABLE, "Yes");
  const ptApplicable = yes(st.PT_APPLICABLE, "No");
  const pfOn = pfApplicable && !!input.pfEligible;
  const esicFlag = esicApplicable && !!input.esicEligible;
  const ceiling = num(st.PF_BASIC_CEILING || st.PF_WAGE_CEILING);
  const esLimit = num(st.ESIC_GROSS_LIMIT || st.ESIC_WAGE_THRESHOLD);
  const pfEeRate = num(st.PF_EMPLOYEE_RATE);
  const pfErRate = num(st.PF_EMPLOYER_RATE);
  const esEeRate = num(st.ESIC_EMPLOYEE_RATE);
  const esErRate = num(st.ESIC_EMPLOYER_RATE);
  const balRows = struct.filter((r) => r.basis === "BALANCE");
  if (balRows.length !== 1) {
    errors.push("Pay structure needs exactly one BALANCE row; found " + balRows.length + ".");
  }
  errors = errors.concat(structureOrderErrors(struct, pfBaseCode));
  if (ctc <= 0) {
    errors.push("CTC is " + ctc + '. A zero, blank or non-numeric CTC on the employee master cannot produce a payslip. (A value typed as "30,000" reads as 0.)');
  }
  function pfWageOf(basic2) {
    return ceiling > 0 ? Math.min(basic2, ceiling) : basic2;
  }
  const benefits = benRows.map((r) => {
    let amt = 0;
    if (r.basis === "FIXED") amt = num(r.value);
    else if (r.basis === "PCT_OF_CTC") amt = num(r.value) / 100 * ctc;
    else errors.push("Benefit " + r.code + " has Basis " + r.basis + ". Benefits may only be FIXED or PCT_OF_CTC.");
    return { code: r.code, name: r.name || names[r.code] || r.code, amount: round(amt, dec), benefit: true };
  });
  let totalBen = 0;
  benefits.forEach((b) => {
    totalBen += b.amount;
  });
  const ctcForPay = ctc - totalBen;
  let employerPF = 0;
  let built = null;
  for (let i = 0; i < 15; i++) {
    const pool = includesER ? ctcForPay - employerPF : ctcForPay;
    built = buildEarnings(struct, ctc, pool, pfBaseCode);
    const newPF = pfOn ? pfErRate / 100 * pfWageOf(built.basic) : 0;
    const done = Math.abs(newPF - employerPF) < 0.5;
    employerPF = newPF;
    if (done) break;
  }
  let grossForGate = 0;
  struct.forEach((r) => {
    grossForGate += round(built.byCode[r.code] || 0, dec);
  });
  const esicApplies = esicFlag && (esLimit > 0 ? grossForGate < esLimit : true);
  let employerES = 0;
  if (esicApplies) {
    for (let j = 0; j < 15; j++) {
      const pool2 = includesER ? ctcForPay - employerPF - employerES : ctcForPay;
      built = buildEarnings(struct, ctc, pool2, pfBaseCode);
      const nPF = pfOn ? pfErRate / 100 * pfWageOf(built.basic) : 0;
      const nES = esErRate / 100 * built.gross;
      const ok2 = Math.abs(nPF - employerPF) < 0.5 && Math.abs(nES - employerES) < 0.5;
      employerPF = nPF;
      employerES = nES;
      if (ok2) break;
    }
  }
  let gross = 0;
  struct.forEach((r) => {
    gross += round(built.byCode[r.code] || 0, dec);
  });
  const basic = round(built.basic, dec);
  const pfEmp = pfOn ? pfEeRate / 100 * pfWageOf(basic) : 0;
  const esEmp = esicApplies ? esEeRate / 100 * gross : 0;
  const ptWage = String(st.PT_BASE || "GROSS").toUpperCase() === "BASIC" ? basic : gross;
  const pt = ptApplicable ? ptForWage(ptWage, cfg.ptSlabs || []) : 0;
  if (pfApplicable && !input.pfEligible && ceiling > 0 && basic <= ceiling) {
    warnings.push("PF not deducted, but Basic " + round(basic, 0) + " is within the PF limit \u2014 confirm this is intentional.");
  }
  if (esicApplicable && !input.esicEligible && esLimit > 0 && grossForGate < esLimit) {
    warnings.push("ESIC not deducted, but gross " + round(grossForGate, 0) + " is below the ESIC limit \u2014 confirm this is intentional.");
  }
  if (esicFlag && !esicApplies && esLimit > 0) {
    warnings.push("Gross " + round(grossForGate, 0) + " is at or above the ESIC limit " + esLimit + " \u2014 ESIC not applicable.");
  }
  if (ptApplicable && !(cfg.ptSlabs || []).length) {
    warnings.push("PT is switched on but PT slabs are empty \u2014 PT computed as 0.");
  }
  function nm(code, fb) {
    return names[code] || fb;
  }
  const earnings = struct.map((r) => ({
    code: r.code,
    name: r.name || nm(r.code, r.code),
    amount: round(built.byCode[r.code] || 0, dec)
  }));
  earnings.forEach((e) => {
    if (e.amount < 0) {
      errors.push("Earning head " + e.code + " (" + e.name + ") computes NEGATIVE (" + e.amount + "). The fixed heads exceed the CTC \u2014 check the structure against this salary.");
    }
  });
  const deductions = [
    { code: st.PF_EMPLOYEE_CODE, name: nm(st.PF_EMPLOYEE_CODE, "PF Employee"), amount: round(pfEmp, dec) },
    { code: st.ESIC_EMPLOYEE_CODE, name: nm(st.ESIC_EMPLOYEE_CODE, "ESIC Employee"), amount: round(esEmp, dec) },
    { code: st.PT_CODE, name: nm(st.PT_CODE, "Professional Tax"), amount: round(pt, dec) }
  ];
  const employerContrib = [
    { code: st.PF_EMPLOYER_CODE, name: nm(st.PF_EMPLOYER_CODE, "PF Employer"), amount: round(employerPF, dec) },
    { code: st.ESIC_EMPLOYER_CODE, name: nm(st.ESIC_EMPLOYER_CODE, "ESIC Employer"), amount: round(employerES, dec) }
  ].concat(benefits.map((b) => ({ code: b.code, name: b.name, amount: b.amount, benefit: true })));
  if (totalBen >= ctc && ctc > 0) {
    errors.push("Benefits (" + round(totalBen, 0) + ") use up the whole CTC (" + round(ctc, 0) + ").");
  }
  let grossEarnings = 0;
  earnings.forEach((e) => {
    grossEarnings += e.amount;
  });
  let totalDed = 0;
  deductions.forEach((d) => {
    totalDed += d.amount;
  });
  let totalEr = 0;
  employerContrib.forEach((c) => {
    totalEr += c.amount;
  });
  if (grossEarnings - totalDed < 0) {
    errors.push("Net pay is negative (" + round(grossEarnings - totalDed, dec) + "). Deductions exceed gross earnings.");
  }
  if (includesER && Math.abs(grossEarnings + totalEr - ctc) > 2) {
    warnings.push("Computed CTC " + round(grossEarnings + totalEr, 0) + " differs from input CTC " + round(ctc, 0) + ". Check the structure rules.");
  }
  return {
    earnings,
    deductions,
    employerContrib,
    totals: {
      grossEarnings: round(grossEarnings, dec),
      totalDeductions: round(totalDed, dec),
      netPay: round(grossEarnings - totalDed, dec),
      employerCost: round(totalEr, dec),
      ctc: round(grossEarnings + totalEr, dec)
    },
    flags: {
      pfOn,
      esicApplies,
      ptApplicable,
      fullGross: round(grossForGate, dec),
      fullBasic: round(basic, dec)
    },
    errors,
    warnings
  };
}
function prorateCore(input, cfg, payableDays, totalDays, hold) {
  const st = cfg.statutory || {};
  const dec = num(st.ROUND_DECIMALS);
  const full = computeStructureCore(input, cfg);
  const warnings = full.warnings.slice();
  const errors = full.errors.slice();
  let td = num(totalDays);
  if (td <= 0) {
    errors.push("Total days for the month is " + totalDays + ". Cannot prorate.");
    td = 30;
  }
  let pd = num(payableDays);
  if (pd < 0) pd = 0;
  if (pd > td) {
    warnings.push("Payable days " + pd + " exceeds " + td + " \u2014 capped.");
    pd = td;
  }
  const factor = pd / td;
  const pfBaseCode = String(st.PF_BASE_CODE || "").toUpperCase();
  const names = cfg.headNames || {};
  function nm(code, fb) {
    return names[code] || fb;
  }
  const earnings = full.earnings.map((e) => ({
    code: e.code,
    name: e.name,
    amount: round(e.amount * factor, dec)
  }));
  let gross = 0;
  let earnedBasic = 0;
  earnings.forEach((e) => {
    gross += e.amount;
    if (e.code === pfBaseCode) earnedBasic = e.amount;
  });
  const ceiling = num(st.PF_BASIC_CEILING || st.PF_WAGE_CEILING);
  const effCeiling = yes(st.PF_CEILING_PRORATE, "No") ? ceiling * factor : ceiling;
  const pfWage = effCeiling > 0 ? Math.min(earnedBasic, effCeiling) : earnedBasic;
  const pfEmp = full.flags.pfOn ? num(st.PF_EMPLOYEE_RATE) / 100 * pfWage : 0;
  const pfEr = full.flags.pfOn ? num(st.PF_EMPLOYER_RATE) / 100 * pfWage : 0;
  const esEmp = full.flags.esicApplies ? num(st.ESIC_EMPLOYEE_RATE) / 100 * gross : 0;
  const esEr = full.flags.esicApplies ? num(st.ESIC_EMPLOYER_RATE) / 100 * gross : 0;
  let pt = 0;
  if (full.flags.ptApplicable && pd > 0) {
    const ptWage = String(st.PT_BASE || "GROSS").toUpperCase() === "BASIC" ? full.flags.fullBasic : full.flags.fullGross;
    pt = ptForWage(ptWage, cfg.ptSlabs || []);
  }
  const deductions = [
    { code: st.PF_EMPLOYEE_CODE, name: nm(st.PF_EMPLOYEE_CODE, "PF Employee"), amount: round(pfEmp, dec) },
    { code: st.ESIC_EMPLOYEE_CODE, name: nm(st.ESIC_EMPLOYEE_CODE, "ESIC Employee"), amount: round(esEmp, dec) },
    { code: st.PT_CODE, name: nm(st.PT_CODE, "Professional Tax"), amount: round(pt, dec) }
  ];
  const benefits = full.employerContrib.filter((c) => c.benefit).map((b) => ({
    code: b.code,
    name: b.name,
    amount: round(b.amount * factor, dec),
    benefit: true
  }));
  const employerContrib = [
    { code: st.PF_EMPLOYER_CODE, name: nm(st.PF_EMPLOYER_CODE, "PF Employer"), amount: round(pfEr, dec) },
    { code: st.ESIC_EMPLOYER_CODE, name: nm(st.ESIC_EMPLOYER_CODE, "ESIC Employer"), amount: round(esEr, dec) }
  ].concat(benefits);
  let totalDed = 0;
  deductions.forEach((d) => {
    totalDed += d.amount;
  });
  let totalEr = 0;
  employerContrib.forEach((c) => {
    totalEr += c.amount;
  });
  let h = num(hold);
  if (h < 0) h = 0;
  const net = round(gross - totalDed, dec);
  if (h > net) {
    warnings.push("Hold " + h + " exceeds net " + net + " \u2014 hold capped to net.");
    h = Math.max(0, net);
  }
  return {
    earnings,
    deductions,
    employerContrib,
    totals: {
      payableDays: pd,
      totalDays: td,
      grossEarnings: round(gross, dec),
      totalDeductions: round(totalDed, dec),
      hold: round(h, dec),
      netPay: net,
      netPayable: round(net - h, dec),
      employerCost: round(totalEr, dec)
    },
    flags: full.flags,
    errors,
    warnings
  };
}
function validateStructureRows(rows, headByCode, st) {
  const errors = [];
  const warnings = [];
  rows = rows || [];
  if (!rows.length) {
    errors.push("has no rows.");
    return { errors, warnings };
  }
  const seen = {};
  let balCount = 0;
  const earnRows = [];
  const statutoryEr = [
    safeString(st.PF_EMPLOYER_CODE).toUpperCase(),
    safeString(st.ESIC_EMPLOYER_CODE).toUpperCase()
  ];
  rows.forEach((r) => {
    const code = safeString(r.code).toUpperCase();
    const basis = safeString(r.basis).toUpperCase();
    if (seen[code]) errors.push("lists " + code + " twice \u2014 it would be counted twice.");
    seen[code] = true;
    const head = headByCode[code];
    if (!head) {
      errors.push("uses " + code + ", which is not in the Pay Head Master.");
      return;
    }
    if (!head.active) errors.push("uses " + code + ' ("' + head.name + '"), which is DEACTIVATED.');
    if (!BASES.includes(basis)) errors.push(code + ' has an unknown Basis "' + r.basis + '".');
    if (basis !== "BALANCE") {
      if (!isNum(r.value)) {
        errors.push(code + ' has a non-numeric Value "' + r.value + '". (A percentage must be 40, not "40%".)');
      } else if (Number(r.value) < 0) {
        errors.push(code + " has a negative Value.");
      } else if (basis.indexOf("PCT_") === 0 && Number(r.value) > 100) {
        warnings.push(code + " percentage is " + r.value + " \u2014 above 100.");
      }
    }
    if (head.series === "E") {
      earnRows.push({ code, basis, series: "E" });
      if (basis === "BALANCE") balCount++;
    } else if (head.series === "C") {
      if (statutoryEr.includes(code)) {
        errors.push(code + " is the statutory employer PF/ESIC head \u2014 it is computed automatically and cannot be a benefit row.");
      } else if (basis !== "FIXED" && basis !== "PCT_OF_CTC") {
        errors.push("benefit " + code + " must be FIXED or PCT_OF_CTC (it is part of CTC only).");
      }
    } else {
      errors.push(code + " is a D-series deduction. Deductions do not belong in a compensation structure.");
    }
  });
  if (balCount !== 1) errors.push("must have exactly one BALANCE earning; found " + balCount + ".");
  const pfBase = safeString(st.PF_BASE_CODE).toUpperCase().trim();
  if (pfBase) {
    const hasBase = earnRows.some((r) => r.code === pfBase);
    if (!hasBase) {
      errors.push("has no " + pfBase + " row (PF_BASE_CODE, the Basic). PF and every PCT_OF_BASIC head would be zero.");
    } else {
      structureOrderErrors(earnRows, pfBase).forEach((m) => errors.push(m));
    }
  }
  return { errors, warnings };
}
function validateConfig(bundle) {
  const errors = [];
  const warnings = [];
  const heads = bundle.heads || [];
  if (!heads.length) errors.push("Pay Head Master is empty. Create the pay heads first.");
  const seenCode = {};
  const seenName = {};
  const headByCode = {};
  heads.forEach((h) => {
    if (seenCode[h.code]) {
      errors.push("Duplicate pay-head code " + h.code + ' ("' + seenCode[h.code] + '" and "' + h.name + '"). A code must mean exactly one thing.');
    } else seenCode[h.code] = h.name;
    const n = normName(h.name);
    if (seenName[n]) {
      errors.push('Duplicate pay-head name "' + h.name + '" (' + seenName[n] + " and " + h.code + ").");
    } else seenName[n] = h.code;
    headByCode[h.code] = h;
  });
  const st = bundle.statutory || {};
  const byStructure = bundle.structures || {};
  const codes = Object.keys(byStructure);
  if (!codes.length) errors.push("Pay structure has no rows.");
  const defCode = bundle.defaultStructure || "STD";
  if (codes.length && !byStructure[defCode]) {
    errors.push("The default structure " + defCode + " has no rows.");
  }
  codes.forEach((code) => {
    const v = validateStructureRows(byStructure[code], headByCode, st);
    v.errors.forEach((m) => errors.push("Structure " + code + ": " + m));
    v.warnings.forEach((m) => warnings.push("Structure " + code + ": " + m));
  });
  const numericKeys = [
    "PF_EMPLOYEE_RATE",
    "PF_EMPLOYER_RATE",
    "PF_BASIC_CEILING",
    "ESIC_EMPLOYEE_RATE",
    "ESIC_EMPLOYER_RATE",
    "ESIC_GROSS_LIMIT",
    "ROUND_DECIMALS"
  ];
  numericKeys.forEach((k) => {
    if (st[k] === void 0 || st[k] === "") errors.push("Statutory setting " + k + " is missing.");
    else if (!isNum(st[k])) {
      errors.push("Statutory " + k + ' = "' + st[k] + '" is not a number. A rate must be 12, never "12%" \u2014 otherwise it silently becomes zero.');
    }
  });
  if (yes(st.PF_APPLICABLE, "Yes") && !isNum(st.EPS_EMPLOYER_RATE)) {
    warnings.push("EPS_EMPLOYER_RATE is missing or not a number \u2014 the PF ECR file needs it (8.33 is the placeholder).");
  }
  const codeKeys = ["PF_EMPLOYEE_CODE", "PF_EMPLOYER_CODE", "ESIC_EMPLOYEE_CODE", "ESIC_EMPLOYER_CODE"];
  if (yes(st.PT_APPLICABLE, "No")) codeKeys.push("PT_CODE");
  codeKeys.forEach((k) => {
    const c = safeString(st[k]).toUpperCase().trim();
    if (!c) {
      errors.push("Statutory " + k + " is blank.");
      return;
    }
    if (!headByCode[c]) {
      errors.push("Statutory " + k + " = " + c + " does not exist in the Pay Head Master.");
      return;
    }
    if (!headByCode[c].active) errors.push("Statutory " + k + " = " + c + " is deactivated.");
    const wantSeries = k.indexOf("EMPLOYER") >= 0 ? "C" : "D";
    if (headByCode[c].series !== wantSeries) {
      errors.push("Statutory " + k + " = " + c + " is a " + headByCode[c].series + "-series head; it must be " + wantSeries + "-series.");
    }
  });
  const pfBase = safeString(st.PF_BASE_CODE).toUpperCase().trim();
  if (!pfBase) errors.push("PF_BASE_CODE is blank \u2014 PF and every percent-of-Basic head would compute as zero.");
  const slabs = (bundle.ptSlabs || []).slice().sort((a, b) => num(a.from) - num(b.from));
  if (yes(st.PT_APPLICABLE, "No")) {
    if (!slabs.length) errors.push("PT is on but there are no PT slabs \u2014 PT would compute as zero.");
    else {
      for (let i = 0; i < slabs.length; i++) {
        const s = slabs[i];
        if (s.to !== null && s.to !== "" && s.to !== void 0 && num(s.to) < num(s.from)) {
          errors.push("PT slab " + s.from + "-" + s.to + " is inverted.");
        }
        if (i > 0) {
          const prev = slabs[i - 1];
          const prevOpen = prev.to === null || prev.to === "" || prev.to === void 0;
          if (prevOpen) errors.push("PT slab starting " + prev.from + " is open-ended but is not the last slab.");
          else if (num(s.from) > num(prev.to) + 1) errors.push("PT slab gap between " + prev.to + " and " + s.from + ".");
          else if (num(s.from) <= num(prev.to)) errors.push("PT slabs overlap at " + s.from + ".");
        }
      }
    }
  }
  if (!yes(st.PF_APPLICABLE, "Yes")) warnings.push("PF is off for the whole establishment.");
  if (!yes(st.ESIC_APPLICABLE, "Yes")) warnings.push("ESIC is off for the whole establishment.");
  return { ok: errors.length === 0, errors, warnings, info: { payHeads: heads.length, structures: codes.length, ptSlabs: slabs.length } };
}
function nextHeadCode(series, existingCodes) {
  let n = 0;
  const p = String(series || "E").toUpperCase();
  (existingCodes || []).forEach((c) => {
    if (String(c).toUpperCase().startsWith(p)) {
      const k = parseInt(String(c).slice(p.length), 10);
      if (k > n) n = k;
    }
  });
  return p + (n + 1);
}
function slipLines(lines) {
  return (lines || []).filter((l) => {
    if (l.series === "C" || l.benefit) return false;
    if (l.onPayslip === false || l.onPayslip === 0) return false;
    return true;
  });
}

// engine/extras.js
var MAX_MISC_AMOUNT = 1e7;
function applyZeroDays(r, items, cfg) {
  const out = structuredClone(r);
  const heads = {};
  (cfg && cfg.heads || []).forEach((h) => {
    heads[h.code] = h;
  });
  (items || []).forEach((it) => {
    const h = heads[it.code];
    if (!h) return;
    const line = { code: h.code, name: h.name, amount: 0, misc: true };
    if (h.series === "E") out.earnings.push(line);
    else if (h.series === "D") out.deductions.push(line);
  });
  out.earnings.forEach((e) => {
    e.amount = 0;
  });
  out.deductions.forEach((d) => {
    d.amount = 0;
  });
  out.employerContrib.forEach((c) => {
    c.amount = 0;
  });
  out.totals.grossEarnings = 0;
  out.totals.totalDeductions = 0;
  out.totals.netPay = 0;
  out.totals.hold = 0;
  out.totals.netPayable = 0;
  out.totals.employerCost = 0;
  out.totals.payableDays = 0;
  out.errors = (out.errors || []).filter((e) => !/negative/i.test(e));
  return out;
}
function applyExtras(r, items, cfg, rawHold) {
  if (!items || !items.length) {
    if (r && r.totals && num(r.totals.payableDays) === 0) return applyZeroDays(r, [], cfg);
    return r;
  }
  if (r && r.totals && num(r.totals.payableDays) === 0) return applyZeroDays(r, items, cfg);
  const dec = num((cfg.statutory || {}).ROUND_DECIMALS);
  const heads = {};
  (cfg.heads || []).forEach((h) => {
    heads[h.code] = h;
  });
  const out = structuredClone(r);
  items.forEach((it) => {
    const h = heads[it.code];
    const amt = round(Number(it.amount) || 0, dec);
    if (!amt) return;
    if (!h) {
      out.errors.push("Miscellaneous item " + it.code + " is not a pay head.");
      return;
    }
    const line = { code: h.code, name: h.name, amount: amt, misc: true };
    if (h.series === "E") out.earnings.push(line);
    else if (h.series === "D") out.deductions.push(line);
    else out.errors.push("Miscellaneous item " + it.code + " is a " + h.series + "-series head; only E or D may be entered monthly.");
  });
  let gross = 0;
  let ded = 0;
  out.earnings.forEach((e) => {
    gross += e.amount;
  });
  out.deductions.forEach((d) => {
    ded += d.amount;
  });
  const net = round(gross - ded, dec);
  let hold = num(rawHold === void 0 ? out.totals.hold : rawHold);
  if (hold < 0) hold = 0;
  if (net < 0) {
    out.errors.push("Net pay is negative (" + net + ") after miscellaneous deductions.");
    hold = 0;
  } else if (hold > net) hold = net;
  out.totals.grossEarnings = round(gross, dec);
  out.totals.totalDeductions = round(ded, dec);
  out.totals.netPay = net;
  out.totals.hold = round(hold, dec);
  out.totals.netPayable = round(net - hold, dec);
  return out;
}
function parsePaste(text) {
  const lines = String(text || "").replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lines.length < 2) return { layout: "", rows: [], error: "Paste the header row and at least one data row." };
  const sep = lines[0].indexOf("	") > -1 ? "	" : ",";
  function cells(l) {
    const out = [];
    let cur = "";
    let q = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (ch === '"') {
        q = !q;
        continue;
      }
      if (ch === sep && !q) {
        out.push(cur.trim());
        cur = "";
        continue;
      }
      cur += ch;
    }
    out.push(cur.trim());
    return out;
  }
  const head = cells(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, " "));
  function col(names) {
    for (let i = 0; i < head.length; i++) if (names.includes(head[i])) return i;
    return -1;
  }
  const cId = col(["employee id", "emp id", "employee code"]);
  if (cId === -1) return { layout: "", rows: [], error: 'The first row must contain an "Employee ID" column.' };
  const cPay = col(["payable days", "payable"]);
  const cHold = col(["hold", "hold amount"]);
  const cCode = col(["code", "pay head code", "head code"]);
  const cAmt = col(["amount"]);
  const cName = col(["name", "employee name", "name (as per pan)"]);
  const layout = cCode > -1 && cAmt > -1 ? "misc" : cPay > -1 ? "attendance" : "";
  if (!layout) {
    return { layout: "", rows: [], error: 'Could not tell the layout. Attendance needs "Payable Days"; miscellaneous needs "Code" and "Amount".' };
  }
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const c = cells(lines[i]);
    const row = { line: i + 1, employeeId: (c[cId] || "").toUpperCase(), name: cName > -1 ? c[cName] || "" : "" };
    if (layout === "attendance") {
      row.payableDays = c[cPay] === void 0 ? "" : String(c[cPay]).replace(/,/g, "");
      row.hold = cHold > -1 && c[cHold] !== void 0 && c[cHold] !== "" ? String(c[cHold]).replace(/,/g, "") : null;
    } else {
      row.code = (c[cCode] || "").toUpperCase();
      row.amount = (c[cAmt] || "").replace(/,/g, "");
    }
    rows.push(row);
  }
  return { layout, rows, error: "" };
}
function validatePaste(parsed, lines, current, miscHeads, cap) {
  const byId = {};
  const changes = [];
  const errors = [];
  const seen = {};
  lines.forEach((l) => {
    byId[l.employeeId] = l;
  });
  parsed.rows.forEach((r) => {
    const where = "Row " + r.line + " (" + (r.employeeId || "no ID") + "): ";
    const l = byId[r.employeeId];
    if (!r.employeeId) {
      errors.push(where + "Employee ID is blank.");
      return;
    }
    if (!l) {
      errors.push(where + "not in this payroll month.");
      return;
    }
    if (parsed.layout === "attendance") {
      if (seen[r.employeeId]) {
        errors.push(where + "appears twice.");
        return;
      }
      seen[r.employeeId] = true;
      const pd = Number(r.payableDays);
      if (r.payableDays === "" || Number.isNaN(pd) || pd < 0) {
        errors.push(where + 'Payable Days "' + r.payableDays + '" is not a number.');
        return;
      }
      if (pd > cap) {
        errors.push(where + "Payable Days " + pd + " is more than " + cap + " (days in month).");
        return;
      }
      let hold = l.hold;
      if (r.hold !== null) {
        hold = Number(r.hold);
        if (Number.isNaN(hold) || hold < 0) {
          errors.push(where + 'Hold "' + r.hold + '" is not a number.');
          return;
        }
      }
      if (pd !== l.payableDays || hold !== l.hold) {
        changes.push({
          employeeId: r.employeeId,
          name: l.name,
          field: "attendance",
          from: l.payableDays + " days / hold " + l.hold,
          to: pd + " days / hold " + hold,
          payableDays: pd,
          hold
        });
      }
    } else {
      const key = r.employeeId + "|" + r.code;
      if (seen[key]) {
        errors.push(where + r.code + " appears twice for this employee.");
        return;
      }
      seen[key] = true;
      if (!miscHeads[r.code]) {
        errors.push(where + 'Code "' + r.code + '" is not an active Miscellaneous earning or deduction.');
        return;
      }
      const amt = Number(r.amount);
      if (r.amount === "" || Number.isNaN(amt) || amt < 0) {
        errors.push(where + 'Amount "' + r.amount + '" is not a number.');
        return;
      }
      if (amt > MAX_MISC_AMOUNT) {
        errors.push(where + "Amount " + amt + " looks too large.");
        return;
      }
      let was = 0;
      (current[r.employeeId] || []).forEach((it) => {
        if (it.code === r.code) was = it.amount;
      });
      if (amt !== was) {
        changes.push({
          employeeId: r.employeeId,
          name: l.name,
          field: r.code + " " + miscHeads[r.code].name,
          from: was,
          to: amt,
          code: r.code,
          amount: amt
        });
      }
    }
  });
  return { changes, errors };
}
function cleanExtras(items, miscHeads) {
  const clean = [];
  const errors = [];
  const seen = {};
  (items || []).forEach((it) => {
    const code = safeString(it.code).toUpperCase();
    const amt = safeString(it.amount) === "" ? 0 : Number(it.amount);
    if (!code) return;
    if (seen[code]) {
      errors.push(code + " entered twice.");
      return;
    }
    seen[code] = true;
    if (!miscHeads[code]) {
      errors.push(code + " is not an active Miscellaneous earning or deduction.");
      return;
    }
    if (Number.isNaN(amt) || amt < 0) {
      errors.push(code + ": amount must be a number of 0 or more.");
      return;
    }
    if (amt > MAX_MISC_AMOUNT) {
      errors.push(code + ": amount looks too large.");
      return;
    }
    if (amt > 0) clean.push({ code, amount: amt });
  });
  return { clean, errors };
}

// engine/eligibility.js
function inclusionReason(emp, year, month, exited) {
  if (exited) return "exited";
  const doj = dateKey(emp.dateOfJoining || emp.doj || "");
  if (doj == null) return "no-doj";
  const bounds = monthBounds(Number(year), Number(month));
  if (doj > bounds.last) return "joined-after-month";
  const dol = dateKey(emp.dateOfLeaving || emp.dol || "");
  if (dol != null && dol < bounds.first) return "left-before-month";
  return "";
}
function joinWarning(dojIso, month, year, payableDays, totalDays) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(safeString(dojIso).slice(0, 10));
  if (!m || !(month >= 1 && month <= 12)) return "";
  const key = Number(m[1]) * 1e4 + Number(m[2]) * 100 + Number(m[3]);
  const first = year * 1e4 + month * 100 + 1;
  const last = year * 1e4 + month * 100 + daysInMonth(month, year);
  const shown = m[3] + "-" + MONTH_NAMES[Number(m[2]) - 1].slice(0, 3) + "-" + m[1];
  if (key > last) {
    return "Joined on " + shown + ", after this month ends \u2014 not paid for this month.";
  }
  if (key > first && Number(payableDays) >= Number(totalDays)) {
    return "Joined on " + shown + ", during this month \u2014 enter the actual payable days (now the full month).";
  }
  return "";
}
function masterOptions(masters, kind, current) {
  const cur = safeString(current);
  return (masters || []).filter((m) => m.kind === kind).filter((m) => m.active || m.name === cur).map((m) => ({
    name: m.name,
    kind: m.kind,
    attribute: m.attribute || "",
    active: !!m.active,
    label: m.active ? m.name : m.name + " (no longer in the list)",
    offerForNew: !!m.active
  }));
}
function mastersForNew(masters, kind) {
  return masterOptions(masters, kind, "").filter((m) => m.offerForNew);
}

// engine/employees.js
function looksLikeEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(safeString(s));
}
function looksLikePan(s) {
  return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(safeString(s).toUpperCase());
}
function looksLikeAadhaar(s) {
  return /^[0-9]{12}$/.test(safeString(s).replace(/\s+/g, ""));
}
function looksLikeMobile(s) {
  return /^[6-9][0-9]{9}$/.test(safeString(s).replace(/\s+/g, ""));
}
function looksLikeIfsc(s) {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(safeString(s).toUpperCase());
}
function parseIso(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(safeString(s).slice(0, 10));
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.getUTCFullYear() !== Number(m[1]) || d.getUTCMonth() !== Number(m[2]) - 1 || d.getUTCDate() !== Number(m[3])) return null;
  return d;
}
function yearsBetween(from, to) {
  let y = to.getUTCFullYear() - from.getUTCFullYear();
  const md = to.getUTCMonth() - from.getUTCMonth();
  if (md < 0 || md === 0 && to.getUTCDate() < from.getUTCDate()) y--;
  return y;
}
function validateEmployee(rec, ctx) {
  const errors = [];
  const warnings = [];
  ctx = ctx || {};
  const masters = ctx.masters || [];
  const existingId = safeString(rec.employeeId || ctx.existingId).toUpperCase();
  const mandatory = [
    ["name", "Name"],
    ["designation", "Designation"],
    ["department", "Department"],
    ["workLocation", "Work Location"],
    ["leaveScheme", "Leave Scheme"],
    ["dateOfJoining", "Date of Joining"],
    ["empStatus", "Emp Status"],
    ["dateOfBirth", "Date of Birth"],
    ["mobile", "Mobile Number 1"],
    ["structureCode", "Compensation Structure"]
  ];
  mandatory.forEach(([k, label]) => {
    if (!safeString(rec[k]).trim()) errors.push(label + " is required.");
  });
  const sc = safeString(rec.structureCode).toUpperCase();
  if (sc) {
    const known = (ctx.structures || []).find((s) => s.code === sc);
    const current = safeString(ctx.currentStructure).toUpperCase();
    if (!known) errors.push("Compensation Structure " + sc + " does not exist.");
    else if (!known.active && sc !== current) errors.push("Compensation Structure " + sc + " is inactive and cannot be newly assigned.");
  }
  function masterActive(kind, value) {
    const v = safeString(value);
    if (!v) return;
    const row = masters.find((m) => m.kind === kind && m.name === v);
    if (!row) errors.push(v + " is not a " + kind.toLowerCase().replace(/_/g, " ") + " in the masters.");
    else if (!row.active && v !== safeString(ctx.current && ctx.current[kind])) {
      errors.push(v + " is inactive and cannot be chosen for a new record.");
    }
  }
  masterActive("DEPARTMENT", rec.department);
  masterActive("DESIGNATION", rec.designation);
  masterActive("WORK_LOCATION", rec.workLocation);
  masterActive("LEAVE_SCHEME", rec.leaveScheme);
  masterActive("EMP_STATUS", rec.empStatus);
  if (safeString(rec.mobile) && !looksLikeMobile(rec.mobile)) {
    warnings.push("Mobile Number 1 does not look like a 10-digit Indian mobile.");
  }
  if (safeString(rec.email) && !looksLikeEmail(rec.email)) errors.push("Email is not a valid address.");
  if (safeString(rec.pan) && !looksLikePan(rec.pan)) {
    errors.push("PAN must be 5 letters, 4 digits, 1 letter \u2014 for example ABCDE1234F.");
  }
  if (safeString(rec.aadhaar) && !looksLikeAadhaar(rec.aadhaar)) errors.push("Aadhaar must be 12 digits.");
  if (safeString(rec.ifsc) && !looksLikeIfsc(rec.ifsc)) {
    warnings.push("IFSC does not match the usual format (4 letters, 0, then 6 characters).");
  }
  const dob = safeString(rec.dateOfBirth) ? parseIso(rec.dateOfBirth) : null;
  const doj = safeString(rec.dateOfJoining) ? parseIso(rec.dateOfJoining) : null;
  const doc = safeString(rec.dateOfConfirmation) ? parseIso(rec.dateOfConfirmation) : null;
  const dol = safeString(rec.dateOfLeaving) ? parseIso(rec.dateOfLeaving) : null;
  if (safeString(rec.dateOfBirth) && !dob) errors.push("Date of Birth is not a valid date.");
  if (safeString(rec.dateOfJoining) && !doj) errors.push("Date of Joining is not a valid date.");
  if (safeString(rec.dateOfConfirmation) && !doc) errors.push("Date of Confirmation is not a valid date.");
  if (safeString(rec.dateOfLeaving) && !dol) errors.push("Date of Leaving is not a valid date.");
  if (dob && doj) {
    const age = yearsBetween(dob, doj);
    if (age < 18) errors.push("Employee would be under 18 on the date of joining.");
    if (age > 70) warnings.push("Employee would be over 70 on the date of joining. Check the dates.");
  }
  if (doc && doj && doc < doj) errors.push("Date of Confirmation cannot be before Date of Joining.");
  if (dol && doj && dol < doj) errors.push("Date of Leaving cannot be before Date of Joining.");
  const statusRow = masters.find((m) => m.kind === "EMP_STATUS" && m.name === safeString(rec.empStatus));
  const exited = statusRow && String(statusRow.attribute).toUpperCase() === "EXITED";
  if (exited && !safeString(rec.dateOfLeaving)) {
    errors.push('Status "' + rec.empStatus + '" means the employee has left. Date of Leaving is required.');
  }
  if (!exited && safeString(rec.dateOfLeaving)) {
    errors.push('Date of Leaving is filled but the status "' + rec.empStatus + '" is still active.');
  }
  if (exited && !safeString(rec.reasonForLeaving)) warnings.push("Reason for Leaving is blank.");
  const mgr = safeString(rec.reportingManager).toUpperCase();
  if (mgr) {
    if (existingId && mgr === existingId) errors.push("An employee cannot report to themselves.");
    const others = ctx.others || [];
    if (!others.some((o) => safeString(o.employeeId).toUpperCase() === mgr)) {
      errors.push("Reporting Manager " + mgr + " is not an existing employee.");
    }
  }
  const panIn = safeString(rec.pan).toUpperCase();
  const aadIn = safeString(rec.aadhaar).replace(/\D/g, "");
  (ctx.others || []).forEach((o) => {
    if (existingId && safeString(o.employeeId).toUpperCase() === existingId) return;
    if (panIn && safeString(o.pan).toUpperCase() === panIn) {
      errors.push("PAN " + panIn + " already belongs to " + (o.name || o.employeeId) + " (" + o.employeeId + ").");
    }
    if (aadIn && safeString(o.aadhaar).replace(/\D/g, "") === aadIn) {
      errors.push("Aadhaar already belongs to " + (o.name || o.employeeId) + " (" + o.employeeId + ").");
    }
  });
  if (rec.ctc !== void 0 && rec.ctc !== "" && Number.isNaN(Number(rec.ctc))) {
    errors.push("CTC must be a number.");
  } else if (Number(rec.ctc) < 0) errors.push("CTC cannot be negative.");
  return { errors, warnings };
}

// engine/payroll.js
function computeEmployeeMonth({
  employee,
  cfg,
  payableDays,
  totalDays,
  hold,
  extras,
  year,
  month,
  exited
}) {
  const emp = employee || {};
  const reason = inclusionReason(
    { dateOfJoining: emp.dateOfJoining || emp.doj, dateOfLeaving: emp.dateOfLeaving || emp.dol },
    year,
    month,
    !!exited
  );
  let pd = payableDays;
  let h = hold;
  if (reason === "joined-after-month" || reason === "exited" || reason === "left-before-month" || reason === "no-doj") {
    pd = 0;
    h = 0;
  }
  const input = {
    ctc: num(emp.ctc),
    pfEligible: !!(emp.pfEligible ?? emp.pf_eligible),
    esicEligible: !!(emp.esicEligible ?? emp.esic_eligible)
  };
  let result = prorateCore(input, cfg, pd, totalDays, h);
  if (num(result.totals.payableDays) === 0) result = applyZeroDays(result, extras, cfg);
  else result = applyExtras(result, extras, cfg, h);
  const jw = joinWarning(emp.dateOfJoining || emp.doj, month, year, result.totals.payableDays, totalDays);
  if (jw && !result.warnings.includes(jw)) result.warnings.push(jw);
  if (reason === "joined-after-month") {
    result.excluded = true;
    result.exclusion = reason;
  }
  result.structure = emp.structureCode || emp.structure || "";
  return result;
}
function buildSlip(opts) {
  const period = opts.period || periodLabel(opts.month, opts.year);
  const emp = opts.employee || {};
  const earnings = slipLines(opts.earnings || []);
  const deductions = slipLines((opts.deductions || []).filter((d) => d.amount || d.misc));
  const totals = opts.totals || {};
  const ytd = opts.ytd || null;
  return {
    period,
    title: slipTitle(period, !!ytd),
    netLabel: "Net Pay for " + period,
    status: opts.status || "Draft",
    frozen: opts.status === "Finalized",
    draft: opts.status !== "Finalized",
    company: opts.company || {},
    employee: {
      employeeId: emp.employeeId || emp.employee_id || "",
      name: emp.name || "",
      designation: emp.designation || "",
      department: emp.department || "",
      dateOfJoining: formatDate(emp.dateOfJoining || emp.doj || ""),
      location: emp.location || emp.workLocation || emp.work_location || "",
      pan: emp.pan || "",
      uan: emp.uan || "",
      esicIp: emp.esicIp || emp.esic_ip || "",
      bankName: emp.bankName || emp.bank_name || "",
      accountMasked: maskAccount(emp.accountNo || emp.account_no || "")
    },
    totalDays: totals.totalDays,
    payableDays: totals.payableDays,
    earnings,
    deductions,
    totals: {
      grossEarnings: num(totals.grossEarnings),
      totalDeductions: num(totals.totalDeductions),
      netPay: num(totals.netPay),
      hold: num(totals.hold),
      netPayable: num(totals.netPayable)
    },
    money: {
      gross: formatMoney(totals.grossEarnings),
      deductions: formatMoney(totals.totalDeductions),
      netPayable: formatMoney(totals.netPayable)
    },
    words: amountInWords(totals.netPayable),
    ytd
  };
}

// engine/ytd.js
function fyFor(year, month, fyStartMonth) {
  const s = Number(fyStartMonth) || 4;
  const startYear = month >= s ? year : year - 1;
  const endYear = s === 1 ? startYear : startYear + 1;
  return {
    startYear,
    startMonth: s,
    label: "FY " + startYear + (endYear !== startYear ? "-" + String(endYear).slice(-2) : "")
  };
}
function priorRunIds(year, month, fyStartMonth) {
  const fy = fyFor(year, month, fyStartMonth);
  const out = [];
  let y = fy.startYear;
  let m = fy.startMonth;
  while (y < year || y === year && m < month) {
    out.push(runId(m, y));
    m++;
    if (m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}
function sumYtd(regRows, sumRows, current, fy) {
  const byCode = {};
  let gross = 0;
  let ded = 0;
  let net = 0;
  let first = "";
  (regRows || []).forEach((r) => {
    if (r.series !== "E" && r.series !== "D") return;
    byCode[r.code] = (byCode[r.code] || 0) + (Number(r.amount) || 0);
  });
  (sumRows || []).forEach((r) => {
    gross += Number(r.gross) || 0;
    ded += Number(r.deductions) || 0;
    net += Number(r.netPayable) || 0;
    if (!first && r.period) first = r.period;
  });
  (current.earnings || []).forEach((x) => {
    byCode[x.code] = (byCode[x.code] || 0) + x.amount;
  });
  (current.deductions || []).forEach((x) => {
    byCode[x.code] = (byCode[x.code] || 0) + x.amount;
  });
  gross += current.totals.grossEarnings;
  ded += current.totals.totalDeductions;
  net += current.totals.netPayable;
  if (!first) first = current.period;
  return {
    byCode,
    gross,
    deductions: ded,
    net,
    label: fy.label + " (" + first + " to " + current.period + ")",
    from: first,
    note: "YTD counts only months processed in this system, from " + first + "."
  };
}

// engine/synthetic.js
var FIRST = [
  "Aarav",
  "Vivaan",
  "Aditya",
  "Vihaan",
  "Arjun",
  "Sai",
  "Reyansh",
  "Ayaan",
  "Krishna",
  "Ishaan",
  "Ananya",
  "Diya",
  "Myra",
  "Aadhya",
  "Anika",
  "Navya",
  "Sara",
  "Kiara",
  "Priya",
  "Kavya",
  "Rohan",
  "Kabir",
  "Dev",
  "Neil",
  "Yash",
  "Aryan",
  "Kunal",
  "Harsh",
  "Omkar",
  "Tarun",
  "Meera",
  "Nisha",
  "Pooja",
  "Ritika",
  "Sneha",
  "Tanvi",
  "Isha",
  "Lavanya",
  "Bhavna",
  "Chitra"
];
var LAST = [
  "Sharma",
  "Verma",
  "Iyer",
  "Nair",
  "Reddy",
  "Patel",
  "Joshi",
  "Kapoor",
  "Das",
  "Rao",
  "Mehta",
  "Chopra",
  "Gill",
  "Bose",
  "Kulkarni",
  "Deshmukh",
  "Shetty",
  "Pillai",
  "Banerjee",
  "Naidu"
];
var DEPARTMENTS = ["Management", "Accounts & Finance", "Sales & Marketing", "Operations", "Production", "Stores & Purchase", "HR & Admin", "IT", "Logistics", "Quality"];
var DESIGNATIONS = ["Manager", "Assistant Manager", "Senior Executive", "Executive", "Officer", "Assistant", "Technician", "Trainee"];
var LOCATIONS = ["Head Office", "Branch Office", "Plant", "Site", "Warehouse", "Depot"];
var BANKS = ["State Bank of India", "Bank of Baroda", "HDFC Bank", "ICICI Bank", "Axis Bank"];
var CTCS = [11500, 13e3, 14e3, 15e3, 16e3, 17e3, 18e3, 19e3, 2e4, 22e3, 24e3, 28e3, 3e4, 35e3, 4e4, 6e4, 9e4];
function pan(n) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const digits = String(n % 1e4).padStart(4, "0");
  let x = Math.floor(n / 1e4);
  let chars = "";
  for (let i = 0; i < 5; i++) {
    chars += A[x % 26];
    x = Math.floor(x / 26);
  }
  return chars + digits + A[n % 26];
}
function padId(n, prefix, width) {
  return prefix + "-" + String(n).padStart(width, "0");
}
function buildSyntheticEmployee(n, opts = {}) {
  const prefix = opts.prefix || "DRM";
  const width = opts.pad || 3;
  const first = FIRST[(n - 1) % FIRST.length];
  const last = LAST[Math.floor((n - 1) / FIRST.length) % LAST.length];
  const disambiguator = n > FIRST.length * LAST.length ? " " + n : "";
  const ctc = CTCS[(n - 1) % CTCS.length];
  const doj = opts.dateOfJoining || "2024-04-01";
  const year = 1975 + n % 25;
  const dobMonth = String(n % 12 + 1).padStart(2, "0");
  const dobDay = String(n % 27 + 1).padStart(2, "0");
  const exited = opts.forceExited || opts.mixStatuses && n % 47 === 0;
  return {
    employeeId: padId(n, prefix, width),
    name: first + " " + last + disambiguator,
    designation: DESIGNATIONS[(n - 1) % DESIGNATIONS.length],
    department: (opts.departments || DEPARTMENTS)[(n - 1) % (opts.departments || DEPARTMENTS).length],
    workLocation: LOCATIONS[(n - 1) % LOCATIONS.length],
    leaveScheme: String(n % 9 + 1),
    empStatus: exited ? "Resigned" : "Confirmed",
    dateOfJoining: doj,
    dateOfBirth: year + "-" + dobMonth + "-" + dobDay,
    dateOfLeaving: exited ? "2024-01-15" : "",
    reasonForLeaving: exited ? "Synthetic exit" : "",
    mobile: "9" + String(1e8 + n % 9e8).slice(-9),
    email: "emp" + n + "@example.com",
    pan: pan(n),
    aadhaar: ("0000" + String(1e7 + n).slice(-8)).slice(0, 12),
    gender: n % 2 === 0 ? "Female" : "Male",
    ctc,
    pfEligible: ctc < 5e4,
    esicEligible: ctc <= 22e3,
    structureCode: opts.structureCode || "STD",
    uan: String(1e11 + n),
    esicIp: ctc <= 22e3 ? String(2e9 + n) : "",
    bankName: BANKS[(n - 1) % BANKS.length],
    accountNo: String(1e11 + n * 17),
    ifsc: "SBIN0001234",
    reportingManager: ""
  };
}

// engine/runner.js
var JOB_TOKEN_TTL_MS = 30 * 60 * 1e3;
var MAX_ITEM_ATTEMPTS = 3;
function tokenExpiresAt(fromIso) {
  const start = Date.parse(fromIso);
  const base = Number.isNaN(start) ? Date.now() : start;
  return new Date(base + JOB_TOKEN_TTL_MS).toISOString();
}
function jobAccess(job, now) {
  if (!job) return { ok: false, reason: "missing" };
  if (!job.token_hash) return { ok: false, reason: "invalidated" };
  if (job.status === "done" || job.finished_at) return { ok: false, reason: "finished" };
  if (job.token_expires_at && job.token_expires_at <= now) return { ok: false, reason: "expired" };
  return { ok: true };
}
function relaySecretAllowed(job, now) {
  return jobAccess(job, now).ok;
}
function attemptsExhausted(item, max = MAX_ITEM_ATTEMPTS) {
  if (!item || item.status !== "failed") return false;
  return Number(item.attempts) >= max;
}
function shouldQueueItem(row, { sendEmail } = {}) {
  if (!row || !row.exists) return true;
  if (row.status === "emailed" && !row.stale) return false;
  if (!sendEmail && row.driveFileId) return false;
  return true;
}
function planJobQueue(rows, { sendEmail } = {}) {
  const queued = [];
  const skipped = [];
  for (const row of rows || []) {
    if (shouldQueueItem(row, { sendEmail })) queued.push(row);
    else skipped.push(row);
  }
  const dispatch = queued.length > 0;
  let message = "";
  if (!dispatch) {
    message = sendEmail ? "Nothing to do \u2014 slips were already emailed." : "Nothing to upload \u2014 every slip in this run already has a Drive file.";
  }
  return { queued, skipped, dispatch, message };
}
function jobItemsAuth({ hasSession, jobTokenActive }) {
  if (hasSession || jobTokenActive) return { ok: true };
  return { ok: false, status: 401, message: "Sign in or provide the job token." };
}

// engine/pipeline.js
var RELAY_CONCURRENCY = 22;
function slotsToStart(pending, inflight, cap = RELAY_CONCURRENCY) {
  const room = Math.max(0, Number(cap) - Math.max(0, Number(inflight) || 0));
  return Math.min(Math.max(0, Number(pending) || 0), room);
}
function chainTransport(hasSelfBinding) {
  return hasSelfBinding ? "SELF" : "missing";
}
function runningJobToReuse(jobs) {
  for (const job of jobs || []) {
    if (job && job.status === "running" && job.jobId) return job.jobId;
  }
  return "";
}
var SLIPS_PER_INVOCATION = 1;
function canStartEmail(generate) {
  const g = generate || {};
  return g.total > 0 && g.uploaded === g.total && !g.pending && !g.working && !g.failed;
}
function shouldQueuePdf(row) {
  if (!row || !row.exists) return true;
  if (row.driveFileId && (row.status === "uploaded" || row.status === "emailed")) return false;
  if (row.status === "working") return false;
  return true;
}
function shouldQueueEmail(row, generate) {
  if (!canStartEmail(generate)) return false;
  if (!row || !row.driveFileId) return false;
  if (!row.exists) return true;
  if (row.status === "emailed" || row.status === "sent") return false;
  if (row.status === "pending" || row.status === "working") return false;
  return row.status === "failed" || row.status === "email_deferred" || row.status === "deferred";
}
function emailRecipient({ mode, testEmail, employeeEmail }) {
  if (mode === "production") return employeeEmail || "";
  return testEmail || "";
}
function allowance(sent, limit, requested) {
  const room = Math.max(0, Number(limit) - Number(sent || 0));
  return Math.min(Math.max(0, Number(requested) || 0), room);
}
function isQuotaError(message) {
  return /quota|rate|limit|too many|user-rate|429|daily/i.test(String(message || ""));
}
function nextUtcDay(nowIso3) {
  const d = new Date(nowIso3);
  if (Number.isNaN(d.getTime())) return "";
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1)).toISOString();
}
function utcDay(nowIso3) {
  const d = new Date(nowIso3);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

// engine/d1budget.js
var WRITE_LIMIT_MESSAGE = "Free database daily write limit reached; resets 05:30 IST";
var COUNTER_BATCH = 10;
function isD1WriteLimit(err) {
  const msg = String(err && err.message != null ? err.message : err || "");
  return /daily row write limit/i.test(msg);
}
function shouldWriteSetting(current, next) {
  if (current == null) return true;
  return String(current) !== String(next);
}
function cronActions(s) {
  const actions = [];
  if ((s.stuckRetry || 0) > 0) actions.push("reset-stuck");
  if ((s.stuckExhausted || 0) > 0) actions.push("fail-stuck");
  if ((s.deferredDue || 0) > 0) actions.push("resume-deferred");
  if ((s.reopenJobs || 0) > 0) actions.push("reopen-jobs");
  const hot = (s.hot || 0) > 0;
  if ((s.inflight || 0) > (s.freshWorking || 0) && !hot) actions.push("reconcile-inflight");
  if (!hot && !(s.freshWorking > 0) && (s.dailySent || 0) > (s.emailedToday || 0)) actions.push("refund-daily");
  return actions;
}

// engine/sqlbatch.js
var D1_MAX_VARS = 100;
var JOB_ITEM_ROW = "(?, ?, ?, ?, 'pending', 0, '', ?, ?, ?, '')";
var JOB_ITEM_PARAMS = (JOB_ITEM_ROW.match(/\?/g) || []).length;
function chunkWidth(paramsPerRow, maxVars = D1_MAX_VARS) {
  const params = Math.max(1, Number(paramsPerRow) || 1);
  return Math.max(1, Math.floor(maxVars / params));
}
function jobItemInserts(rows, maxVars = D1_MAX_VARS) {
  const list = rows || [];
  const width = chunkWidth(JOB_ITEM_PARAMS, maxVars);
  const statements = [];
  for (let i = 0; i < list.length; i += width) {
    const chunk = list.slice(i, i + width);
    const binds = [];
    for (const row of chunk) {
      binds.push(row.jobId, row.runId, row.employeeId, row.kind, row.driveFileId || "", row.ts, row.ts);
    }
    if (binds.length > maxVars) {
      throw new Error("D1_ERROR: too many SQL variables");
    }
    statements.push({
      sql: `INSERT OR IGNORE INTO job_items (
        job_id, run_id, employee_id, kind, status, attempts, last_error, drive_file_id, created_at, updated_at, deferred_until
      ) VALUES ${chunk.map(() => JOB_ITEM_ROW).join(", ")}`,
      binds
    });
  }
  return statements;
}

// engine/csv.js
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = "";
  let q = false;
  const s = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cur);
      cur = "";
    } else if (ch === "\n") {
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else if (ch !== "\r") cur += ch;
  }
  if (cur.length || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => String(c).trim() !== ""));
}
function toIsoDate(s) {
  const t = safeString(s).trim();
  if (!t) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(t);
  if (!m) return "";
  return m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0");
}
function parseYes(v) {
  const s = safeString(v).trim().toLowerCase();
  return s === "yes" || s === "y" || s === "1" || s === "true";
}
var IMPORT_HEADERS = [
  "name",
  "designation",
  "department",
  "work_location",
  "leave_scheme",
  "emp_status",
  "date_of_joining",
  "date_of_birth",
  "mobile",
  "email",
  "pan",
  "aadhaar",
  "ctc",
  "pf_eligible",
  "esic_eligible",
  "structure_code",
  "gender",
  "uan",
  "esic_ip",
  "bank_name",
  "account_no",
  "ifsc",
  "date_of_leaving",
  "reason_for_leaving"
];
function csvObjects(text) {
  const rows = parseCsv(text);
  if (!rows.length) return { headers: [], records: [], error: "The file is empty." };
  const headers = rows[0].map((h) => safeString(h).trim().toLowerCase().replace(/\s+/g, "_"));
  if (headers.includes("employee_id") || headers.includes("employeeid")) {
    const filled = rows.slice(1).some((r) => {
      const i = headers.indexOf("employee_id") >= 0 ? headers.indexOf("employee_id") : headers.indexOf("employeeid");
      return safeString(r[i]).trim();
    });
    if (filled) return { headers, records: [], error: "Employee ID is filled by the system. Leave that column out." };
  }
  const records = rows.slice(1).map((r, idx) => {
    const o = { _line: idx + 2 };
    headers.forEach((h, i) => {
      o[h] = safeString(r[i]).trim();
    });
    return o;
  });
  return { headers, records, error: "" };
}
function recordToEmployee(rec) {
  return {
    name: rec.name || rec["name_(as_per_pan)"] || "",
    designation: rec.designation || "",
    department: rec.department || "",
    workLocation: rec.work_location || rec.worklocation || "",
    leaveScheme: rec.leave_scheme || rec.leavescheme || "",
    empStatus: rec.emp_status || rec.empstatus || rec.status || "",
    dateOfJoining: toIsoDate(rec.date_of_joining || rec.doj || ""),
    dateOfBirth: toIsoDate(rec.date_of_birth || rec.dob || ""),
    dateOfConfirmation: toIsoDate(rec.date_of_confirmation || ""),
    dateOfLeaving: toIsoDate(rec.date_of_leaving || ""),
    reasonForLeaving: rec.reason_for_leaving || "",
    mobile: rec.mobile || rec.mobile_number_1 || "",
    email: rec.email || "",
    pan: (rec.pan || rec.pan_number || "").toUpperCase(),
    aadhaar: (rec.aadhaar || rec.aadhar || rec.aadhar_number || "").replace(/\s+/g, ""),
    gender: rec.gender || "",
    ctc: rec.ctc === "" || rec.ctc === void 0 ? 0 : Number(String(rec.ctc).replace(/,/g, "")),
    pfEligible: parseYes(rec.pf_eligible || rec.pf || ""),
    esicEligible: parseYes(rec.esic_eligible || rec.esic || ""),
    structureCode: (rec.structure_code || rec.structure || "STD").toUpperCase(),
    uan: rec.uan || "",
    esicIp: rec.esic_ip || rec.esic_ip_no || "",
    bankName: rec.bank_name || rec.bank || "",
    accountNo: rec.account_no || rec.account || "",
    ifsc: (rec.ifsc || rec.ifsc_code || "").toUpperCase(),
    reportingManager: (rec.reporting_manager || "").toUpperCase()
  };
}

// worker/src/pipeline.js
var PUBLIC_ORIGIN = "https://dream-payroll.rdk-payroll.workers.dev";
var TEST_EMAIL_DEFAULT = "office.corporatecentral@gmail.com";
function nowIso() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function bad(status, message) {
  const e = new Error(message);
  e.status = status;
  return e;
}
async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  let s = "";
  for (const b of new Uint8Array(buf)) s += b.toString(16).padStart(2, "0");
  return s;
}
function safeEqual(a, b) {
  const aa = String(a);
  const bb = String(b);
  let d = aa.length ^ bb.length;
  const n = Math.max(aa.length, bb.length);
  for (let i = 0; i < n; i++) d |= (aa.charCodeAt(i) || 0) ^ (bb.charCodeAt(i) || 0);
  return d === 0;
}
async function setting(db, key, dflt = "") {
  const row = await db.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first();
  return row ? row.value : dflt;
}
var schemaReady = false;
async function ensurePipelineSchema(db) {
  if (schemaReady) return;
  const tables = await db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('pipeline_slots', 'email_daily')"
  ).all();
  const have = new Set((tables.results || []).map((r) => r.name));
  if (!have.has("pipeline_slots")) {
    await db.prepare(`CREATE TABLE pipeline_slots (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      inflight INTEGER NOT NULL DEFAULT 0
    )`).run();
  }
  const slot = await db.prepare("SELECT id FROM pipeline_slots WHERE id = 1").first();
  if (!slot) await db.prepare("INSERT INTO pipeline_slots (id, inflight) VALUES (1, 0)").run();
  if (!have.has("email_daily")) {
    await db.prepare(`CREATE TABLE email_daily (
      day TEXT PRIMARY KEY,
      sent INTEGER NOT NULL DEFAULT 0
    )`).run();
  }
  const limitRow = await db.prepare("SELECT key FROM settings WHERE key = 'EMAIL_DAILY_LIMIT'").first();
  if (!limitRow) {
    await db.prepare("INSERT INTO settings (key, value) VALUES ('EMAIL_DAILY_LIMIT', '500')").run();
  }
  const cols = await db.prepare("PRAGMA table_info(job_items)").all();
  const names = new Set((cols.results || []).map((c) => c.name));
  if (!names.has("deferred_until")) {
    await db.prepare("ALTER TABLE job_items ADD COLUMN deferred_until TEXT NOT NULL DEFAULT ''").run();
  }
  const jobCols = await db.prepare("PRAGMA table_info(jobs)").all();
  const jobNames = new Set((jobCols.results || []).map((c) => c.name));
  if (!jobNames.has("worker_origin")) {
    await db.prepare("ALTER TABLE jobs ADD COLUMN worker_origin TEXT NOT NULL DEFAULT ''").run();
  }
  if (!jobNames.has("folder_id")) {
    await db.prepare("ALTER TABLE jobs ADD COLUMN folder_id TEXT NOT NULL DEFAULT ''").run();
  }
  const slotCols = await db.prepare("PRAGMA table_info(pipeline_slots)").all();
  const slotNames = new Set((slotCols.results || []).map((c) => c.name));
  if (!slotNames.has("chain_failures")) {
    await db.prepare("ALTER TABLE pipeline_slots ADD COLUMN chain_failures INTEGER NOT NULL DEFAULT 0").run();
  }
  const statusIndex = await db.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_job_items_job'"
  ).first();
  if (statusIndex) await db.prepare("DROP INDEX idx_job_items_job").run();
  schemaReady = true;
}
async function pumpHeader(env, jobId) {
  if (!env.SESSION_SECRET) throw bad(503, "SESSION_SECRET is not configured.");
  return sha256("pump:" + jobId + ":" + env.SESSION_SECRET);
}
function originOf(request, env) {
  if (request) return new URL(request.url).origin;
  return env.WORKER_PUBLIC_URL || PUBLIC_ORIGIN;
}
async function acquire(db) {
  const res = await db.prepare(
    "UPDATE pipeline_slots SET inflight = inflight + 1 WHERE id = 1 AND inflight < ?"
  ).bind(RELAY_CONCURRENCY).run();
  return !!res.meta?.changes;
}
async function release(db) {
  await db.prepare("UPDATE pipeline_slots SET inflight = MAX(0, inflight - 1) WHERE id = 1 AND inflight > 0").run();
}
async function payslipStatus(db, runId2) {
  await ensurePipelineSchema(db);
  const lines = await db.prepare("SELECT COUNT(*) AS n FROM run_lines WHERE run_id = ?").bind(runId2).first();
  const pdf = await db.prepare(`SELECT status, COUNT(*) AS n FROM job_items
    WHERE run_id = ? AND kind = 'payslip' GROUP BY status`).bind(runId2).all();
  const mail = await db.prepare(`SELECT status, COUNT(*) AS n FROM job_items
    WHERE run_id = ? AND kind = 'email' GROUP BY status`).bind(runId2).all();
  const files = await db.prepare(`SELECT COUNT(*) AS n FROM job_items
    WHERE run_id = ? AND kind = 'payslip' AND drive_file_id != ''`).bind(runId2).first();
  const count = (rows, status) => {
    const hit = (rows.results || []).find((r) => r.status === status);
    return hit ? Number(hit.n) : 0;
  };
  const generate = {
    total: Number(lines?.n) || 0,
    uploaded: Number(files?.n) || 0,
    pending: count(pdf, "pending"),
    working: count(pdf, "working"),
    failed: count(pdf, "failed")
  };
  const email = {
    queued: count(mail, "pending") + count(mail, "working"),
    sent: count(mail, "emailed"),
    failed: count(mail, "failed"),
    deferred: count(mail, "email_deferred")
  };
  return {
    generate,
    email,
    canEmail: canStartEmail(generate),
    message: generate.total ? generate.uploaded + " of " + generate.total + " uploaded" + (canStartEmail(generate) ? ". All " + generate.total + " payslips generated." : "") : "No employees in this month.",
    confirmed: canStartEmail(generate) ? "All " + generate.total + " payslips generated" : "",
    chainFailures: Number((await db.prepare("SELECT chain_failures FROM pipeline_slots WHERE id = 1").first())?.chain_failures) || 0
  };
}
async function companyFor(db) {
  const c = await db.prepare("SELECT * FROM company WHERE id = 1").first();
  return {
    name: c?.name || "",
    address: c?.address || "",
    phone: c?.phone || "",
    email: c?.email || "",
    pan: c?.pan || "",
    tan: c?.tan || "",
    gstin: c?.gstin || "",
    pfCode: c?.pf_code || "",
    esicCode: c?.esic_code || ""
  };
}
async function ensureFolder(env, folderPath) {
  if (!env.RELAY_URL || !env.RELAY_SECRET) return "";
  try {
    const res = await fetch(env.RELAY_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: env.RELAY_SECRET, action: "ensureFolder", folderPath })
    });
    const data = await res.json().catch(() => ({}));
    return data && data.ok && data.folderId ? String(data.folderId) : "";
  } catch {
    return "";
  }
}
async function insertJob(db, { runId: runId2, kind, sendEmail, origin, folderId }) {
  const ts = nowIso();
  const jobId = "JOB-" + Date.now().toString(36) + "-" + Math.random().toString(16).slice(2, 10);
  await db.prepare(`INSERT INTO jobs (
    job_id, run_id, kind, status, token_hash, send_email, limit_n, test_override, shards, with_ytd,
    dispatch_error, token_expires_at, finished_at, folder_id, worker_origin, created_at, updated_at
  ) VALUES (?, ?, ?, 'running', '', ?, NULL, '', 0, 0, '', '', '', ?, ?, ?, ?)`).bind(
    jobId,
    runId2,
    kind,
    sendEmail ? 1 : 0,
    folderId || "",
    origin || "",
    ts,
    ts
  ).run();
  return jobId;
}
async function insertItemRows(db, rows) {
  const statements = jobItemInserts(rows);
  if (!statements.length) return;
  await db.batch(statements.map((s) => db.prepare(s.sql).bind(...s.binds)));
}
async function openJob(db, spec) {
  const rows = await db.prepare(
    `SELECT job_id, status FROM jobs WHERE run_id = ? AND kind = ? ORDER BY created_at DESC`
  ).bind(spec.runId, spec.kind).all();
  const reuse = runningJobToReuse((rows.results || []).map((r) => ({ jobId: r.job_id, status: r.status })));
  if (reuse) {
    await db.prepare(`UPDATE jobs SET
        folder_id = CASE WHEN folder_id = '' AND ? != '' THEN ? ELSE folder_id END,
        worker_origin = CASE WHEN worker_origin = '' AND ? != '' THEN ? ELSE worker_origin END,
        updated_at = ?
      WHERE job_id = ? AND status = 'running' AND (folder_id = '' OR worker_origin = '')`).bind(
      spec.folderId || "",
      spec.folderId || "",
      spec.origin || "",
      spec.origin || "",
      nowIso(),
      reuse
    ).run();
    return reuse;
  }
  return insertJob(db, spec);
}
async function backfillOpenJobs(db) {
  const jobs = await db.prepare(
    `SELECT job_id, run_id, kind FROM jobs WHERE status = 'running' ORDER BY created_at DESC`
  ).all();
  const seen = /* @__PURE__ */ new Set();
  const ts = nowIso();
  for (const job of jobs.results || []) {
    const key = job.run_id + "\n" + job.kind;
    if (seen.has(key)) continue;
    seen.add(key);
    const lines = await db.prepare("SELECT employee_id FROM run_lines WHERE run_id = ? ORDER BY employee_id").bind(job.run_id).all();
    const have = await db.prepare("SELECT employee_id FROM job_items WHERE run_id = ? AND kind = ?").bind(job.run_id, job.kind).all();
    const got = new Set((have.results || []).map((r) => r.employee_id));
    const missing = [];
    if (job.kind === "email") {
      const pdfs = await db.prepare(
        `SELECT employee_id, drive_file_id FROM job_items WHERE run_id = ? AND kind = 'payslip' AND drive_file_id != ''`
      ).bind(job.run_id).all();
      const fileOf = {};
      (pdfs.results || []).forEach((r) => {
        fileOf[r.employee_id] = r.drive_file_id;
      });
      for (const line of lines.results || []) {
        if (got.has(line.employee_id) || !fileOf[line.employee_id]) continue;
        missing.push({
          jobId: job.job_id,
          runId: job.run_id,
          employeeId: line.employee_id,
          kind: "email",
          driveFileId: fileOf[line.employee_id],
          ts
        });
      }
    } else {
      for (const line of lines.results || []) {
        if (got.has(line.employee_id)) continue;
        missing.push({
          jobId: job.job_id,
          runId: job.run_id,
          employeeId: line.employee_id,
          kind: job.kind || "payslip",
          driveFileId: "",
          ts
        });
      }
    }
    if (missing.length) await insertItemRows(db, missing);
  }
}
async function startGenerate(env, ctx, request, runId2) {
  const db = env.DB;
  await ensurePipelineSchema(db);
  const run = await db.prepare("SELECT * FROM runs WHERE run_id = ?").bind(runId2).first();
  if (!run) throw bad(404, "Run not found.");
  if (run.status !== "Finalized") throw bad(400, "Payslips are made only from a finalized month.");
  const lines = await db.prepare("SELECT employee_id FROM run_lines WHERE run_id = ? ORDER BY employee_id").bind(runId2).all();
  const existing = await db.prepare(`SELECT employee_id, status, drive_file_id FROM job_items
    WHERE run_id = ? AND kind = 'payslip'`).bind(runId2).all();
  const have = {};
  (existing.results || []).forEach((r) => {
    have[r.employee_id] = r;
  });
  const folderPath = folderPathFor(runId2, run.period);
  const folderId = await ensureFolder(env, folderPath);
  const origin = originOf(request, env);
  const jobId = await openJob(db, { runId: runId2, kind: "payslip", sendEmail: false, origin, folderId });
  const ts = nowIso();
  const inserts = [];
  const updates = [];
  let queued = 0;
  for (const line of lines.results || []) {
    const prev = have[line.employee_id];
    const row = {
      exists: !!prev,
      status: prev ? prev.status : "",
      driveFileId: prev ? prev.drive_file_id || "" : ""
    };
    if (!shouldQueuePdf(row)) continue;
    queued++;
    if (!prev) inserts.push({ jobId, runId: runId2, employeeId: line.employee_id, kind: "payslip", driveFileId: "", ts });
    else {
      updates.push(db.prepare(`UPDATE job_items SET job_id = ?, status = 'pending', attempts = 0, last_error = '', updated_at = ?
        WHERE run_id = ? AND employee_id = ? AND kind = 'payslip' AND status != 'pending'`).bind(jobId, ts, runId2, line.employee_id));
    }
  }
  await insertItemRows(db, inserts);
  if (updates.length) {
    for (let i = 0; i < updates.length; i += 40) await db.batch(updates.slice(i, i + 40));
  }
  if (!queued) {
    const busy = await db.prepare(`SELECT COUNT(*) AS n FROM job_items
      WHERE run_id = ? AND kind = 'payslip' AND status IN ('pending', 'working', 'failed') AND attempts < 3`).bind(runId2).first();
    if (!Number(busy?.n)) {
      await db.prepare(`UPDATE jobs SET status = 'done', finished_at = ?, updated_at = ? WHERE job_id = ? AND status != 'done'`).bind(ts, ts, jobId).run();
    }
    const status2 = await payslipStatus(db, runId2);
    return { ok: true, jobId, queued: 0, dispatched: false, status: status2, message: status2.confirmed || "Nothing to upload \u2014 every slip in this run already has a Drive file." };
  }
  const started = await kick(env, ctx, jobId);
  const status = await payslipStatus(db, runId2);
  return { ok: true, jobId, queued, started, folderId, status, message: "Generating " + queued + " payslip" + (queued === 1 ? "" : "s") + " on Cloudflare." };
}
async function retryGenerate(env, ctx, request, runId2) {
  const db = env.DB;
  await ensurePipelineSchema(db);
  const ts = nowIso();
  await db.prepare(`UPDATE job_items SET status = 'pending', attempts = 0, updated_at = ?
    WHERE run_id = ? AND kind = 'payslip' AND status = 'failed'`).bind(ts, runId2).run();
  const job = await db.prepare(`SELECT job_id FROM jobs
    WHERE run_id = ? AND kind = 'payslip' ORDER BY created_at DESC LIMIT 1`).bind(runId2).first();
  if (!job) return startGenerate(env, ctx, request, runId2);
  const started = await kick(env, ctx, job.job_id);
  return { ok: true, jobId: job.job_id, started, status: await payslipStatus(db, runId2), message: "Retrying failed payslips." };
}
async function startEmail(env, ctx, request, runId2) {
  const db = env.DB;
  await ensurePipelineSchema(db);
  const status = await payslipStatus(db, runId2);
  if (!canStartEmail(status.generate)) {
    throw bad(400, "Send by email is available only after every payslip has been generated.");
  }
  const mode = await setting(db, "EMAIL_MODE", "test") === "production" ? "production" : "test";
  const lines = await db.prepare("SELECT employee_id, email FROM run_lines WHERE run_id = ?").bind(runId2).all();
  const pdfs = await db.prepare(`SELECT employee_id, drive_file_id, status FROM job_items
    WHERE run_id = ? AND kind = 'payslip'`).bind(runId2).all();
  const fileOf = {};
  (pdfs.results || []).forEach((r) => {
    if (r.drive_file_id) fileOf[r.employee_id] = r.drive_file_id;
  });
  const existing = await db.prepare(`SELECT employee_id, status, drive_file_id FROM job_items
    WHERE run_id = ? AND kind = 'email'`).bind(runId2).all();
  const have = {};
  (existing.results || []).forEach((r) => {
    have[r.employee_id] = r;
  });
  const origin = originOf(request, env);
  const jobId = await openJob(db, { runId: runId2, kind: "email", sendEmail: true, origin, folderId: "" });
  const ts = nowIso();
  const inserts = [];
  const updates = [];
  let queued = 0;
  for (const line of lines.results || []) {
    const prev = have[line.employee_id];
    const row = {
      exists: !!prev,
      status: prev ? prev.status : "",
      driveFileId: fileOf[line.employee_id] || prev && prev.drive_file_id || ""
    };
    if (!shouldQueueEmail(row, status.generate)) continue;
    if (mode === "production" && !line.email) continue;
    queued++;
    if (!prev) inserts.push({ jobId, runId: runId2, employeeId: line.employee_id, kind: "email", driveFileId: row.driveFileId, ts });
    else {
      updates.push(db.prepare(`UPDATE job_items SET job_id = ?, status = 'pending', attempts = 0, last_error = '', drive_file_id = ?, updated_at = ?, deferred_until = ''
        WHERE run_id = ? AND employee_id = ? AND kind = 'email' AND status != 'pending'`).bind(jobId, row.driveFileId, ts, runId2, line.employee_id));
    }
  }
  await insertItemRows(db, inserts);
  if (updates.length) {
    for (let i = 0; i < updates.length; i += 40) await db.batch(updates.slice(i, i + 40));
  }
  if (!queued) {
    const busy = await db.prepare(`SELECT COUNT(*) AS n FROM job_items
      WHERE run_id = ? AND kind = 'email' AND status IN ('pending', 'working', 'failed', 'email_deferred') AND attempts < 3`).bind(runId2).first();
    if (!Number(busy?.n)) {
      await db.prepare(`UPDATE jobs SET status = 'done', finished_at = ?, updated_at = ? WHERE job_id = ? AND status != 'done'`).bind(ts, ts, jobId).run();
    }
    return { ok: true, jobId, queued: 0, status: await payslipStatus(db, runId2), message: "Nothing to send \u2014 these slips were already emailed." };
  }
  const started = await kick(env, ctx, jobId);
  return {
    ok: true,
    jobId,
    queued,
    started,
    mode,
    message: mode === "production" ? "Queuing " + queued + " email" + (queued === 1 ? "" : "s") + "." : "Test mode: queuing " + queued + " email" + (queued === 1 ? "" : "s") + " to the test inbox."
  };
}
async function retryEmail(env, ctx, request, runId2) {
  const db = env.DB;
  await ensurePipelineSchema(db);
  const status = await payslipStatus(db, runId2);
  if (!canStartEmail(status.generate)) throw bad(400, "Generation is not complete.");
  const ts = nowIso();
  await db.prepare(`UPDATE job_items SET status = 'pending', attempts = 0, updated_at = ?, deferred_until = ''
    WHERE run_id = ? AND kind = 'email' AND status = 'failed'`).bind(ts, runId2).run();
  const job = await db.prepare(`SELECT job_id FROM jobs WHERE run_id = ? AND kind = 'email' ORDER BY created_at DESC LIMIT 1`).bind(runId2).first();
  if (!job) return startEmail(env, ctx, request, runId2);
  const started = await kick(env, ctx, job.job_id);
  return { ok: true, jobId: job.job_id, started, message: "Retrying failed emails." };
}
async function noteChainFailure(env, jobId, message) {
  const text = String(message || "chain failed").slice(0, 300);
  console.error("payslip chain failed", jobId, text);
  try {
    await env.DB.prepare("UPDATE pipeline_slots SET chain_failures = chain_failures + 1 WHERE id = 1").run();
  } catch (err) {
    console.error("could not count chain failure", jobId, String(err && err.message || err));
  }
}
var PUMP_URL = "https://dream-payroll/api/internal/pump";
async function dispatchPump(env, jobId, body) {
  if (chainTransport(!!(env.SELF && env.SELF.fetch)) !== "SELF") {
    await noteChainFailure(env, jobId, "SELF service binding is not configured");
    return false;
  }
  try {
    const token = await pumpHeader(env, jobId);
    const res = await env.SELF.fetch(PUMP_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-pump-token": token },
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const detail = await res.text();
      await noteChainFailure(env, jobId, "HTTP " + res.status + " " + detail.slice(0, 180));
      return false;
    }
    return true;
  } catch (err) {
    await noteChainFailure(env, jobId, String(err && err.message || err));
    return false;
  }
}
async function kick(env, ctx, jobId) {
  const db = env.DB;
  if (chainTransport(!!(env.SELF && env.SELF.fetch)) !== "SELF") {
    await noteChainFailure(env, jobId, "SELF service binding is not configured");
    return 0;
  }
  const pending = await db.prepare(`SELECT COUNT(*) AS n FROM job_items
    WHERE job_id = ? AND status IN ('pending', 'failed') AND attempts < 3`).bind(jobId).first();
  const slots = await db.prepare("SELECT inflight FROM pipeline_slots WHERE id = 1").first();
  const n = slotsToStart(Number(pending?.n) || 0, Number(slots?.inflight) || 0, RELAY_CONCURRENCY);
  if (!n || !ctx) return 0;
  const bodies = Array.from({ length: n }, () => ({ jobId }));
  const run = Promise.all(bodies.map((body) => dispatchPump(env, jobId, body)));
  ctx.waitUntil(run.then(() => {
  }));
  return n;
}
async function claim(db, jobId) {
  const ts = nowIso();
  return db.prepare(`UPDATE job_items SET status = 'working', attempts = attempts + 1, updated_at = ?
    WHERE id = (
      SELECT id FROM job_items
      WHERE job_id = ? AND status IN ('pending', 'failed') AND attempts < 3
      ORDER BY employee_id LIMIT 1
    ) RETURNING id, employee_id, run_id, kind, attempts, drive_file_id`).bind(ts, jobId).first();
}
async function countStatus(db, jobId, sql) {
  const row = await db.prepare(sql).bind(jobId).first();
  return Number(row?.n) || 0;
}
async function hasMore(db, jobId) {
  return await countStatus(db, jobId, `SELECT COUNT(*) AS n FROM job_items
    WHERE job_id = ? AND status IN ('pending', 'failed') AND attempts < 3`) > 0;
}
async function stillOpen(db, jobId) {
  return await countStatus(db, jobId, `SELECT COUNT(*) AS n FROM job_items
    WHERE job_id = ? AND (
      status = 'working'
      OR status = 'email_deferred'
      OR (status IN ('pending', 'failed') AND attempts < 3)
    )`) > 0;
}
async function mark(db, id, status, extra) {
  const ts = nowIso();
  await db.prepare(`UPDATE job_items SET status = ?, last_error = ?, drive_file_id = COALESCE(NULLIF(?, ''), drive_file_id),
    deferred_until = ?, updated_at = ? WHERE id = ? AND status != ?`).bind(
    status,
    extra.error || "",
    extra.driveFileId || "",
    extra.deferredUntil || "",
    ts,
    id,
    status
  ).run();
}
async function renderOne(env, job, item) {
  const db = env.DB;
  const run = await db.prepare("SELECT * FROM runs WHERE run_id = ?").bind(item.run_id).first();
  const line = await db.prepare("SELECT * FROM run_lines WHERE run_id = ? AND employee_id = ?").bind(item.run_id, item.employee_id).first();
  if (!line || !run) {
    await mark(db, item.id, "failed", { error: "Employee is not in this month." });
    return;
  }
  if (!env.PDF_RENDERER) {
    await mark(db, item.id, "failed", { error: "PDF_RENDERER service binding is not configured." });
    return;
  }
  const snap = JSON.parse(line.snapshot || "{}");
  const company = await companyFor(db);
  const slip2 = buildSlip({
    period: run.period,
    status: "Finalized",
    company,
    employee: {
      employeeId: line.employee_id,
      name: line.name,
      designation: line.designation,
      department: line.department,
      dateOfJoining: line.doj,
      workLocation: line.location,
      pan: line.pan,
      uan: line.uan,
      esicIp: line.esic_ip || "",
      bankName: line.bank_name,
      accountNo: line.account_no
    },
    earnings: snap.earnings || [],
    deductions: snap.deductions || [],
    totals: snap.totals || {}
  });
  const rendered = await env.PDF_RENDERER.fetch("https://dream-payroll-pdf/render", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(slip2)
  });
  if (!rendered.ok) {
    await mark(db, item.id, "failed", { error: "PDF renderer returned " + rendered.status });
    return;
  }
  const bytes = new Uint8Array(await rendered.arrayBuffer());
  let binary = "";
  const chunk = 32768;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  const fileName = payslipFileName(line.employee_id, line.name, run.run_id);
  const folderPath = folderPathFor(run.run_id, run.period);
  if (!env.RELAY_URL || !env.RELAY_SECRET) {
    await mark(db, item.id, "failed", { error: "Relay is not configured." });
    return;
  }
  const up = await fetch(env.RELAY_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      secret: env.RELAY_SECRET,
      action: "upload",
      items: [{ name: fileName, folderId: job.folder_id || "", folderPath, base64: btoa(binary) }]
    })
  });
  const data = await up.json().catch(() => ({}));
  const result = (data.results || [])[0] || {};
  if (result.fileId) {
    await mark(db, item.id, "uploaded", { driveFileId: result.fileId });
    return;
  }
  await mark(db, item.id, "failed", { error: result.error || "Upload failed" });
}
async function grant(db, sql, want, roomSql, roomBinds, limit) {
  const n = Math.max(1, Math.min(want, COUNTER_BATCH));
  let res = await db.prepare(sql).bind(n, ...roomBinds, n, limit).run();
  if (res.meta?.changes) return n;
  const row = await db.prepare(roomSql).bind(...roomBinds).first();
  const room = allowance(row?.sent ?? row?.test_sent, limit, n);
  if (room < 1) return 0;
  res = await db.prepare(sql).bind(room, ...roomBinds, room, limit).run();
  return res.meta?.changes ? room : 0;
}
async function takeDaily(db, budget, limit) {
  if ((budget.dailyLeft || 0) > 0) {
    budget.dailyLeft -= 1;
    return true;
  }
  const day = utcDay(nowIso());
  const existing = await db.prepare("SELECT sent FROM email_daily WHERE day = ?").bind(day).first();
  if (!existing) {
    try {
      await db.prepare("INSERT INTO email_daily (day, sent) VALUES (?, 0)").bind(day).run();
    } catch (err) {
      if (!/UNIQUE/i.test(String(err && err.message || err))) throw err;
    }
  }
  const got = await grant(
    db,
    "UPDATE email_daily SET sent = sent + ? WHERE day = ? AND sent + ? <= ?",
    COUNTER_BATCH,
    "SELECT sent FROM email_daily WHERE day = ?",
    [day],
    limit
  );
  if (!got) return false;
  budget.dailyLeft = got - 1;
  return true;
}
async function takeTest(db, budget, cap) {
  if ((budget.testLeft || 0) > 0) {
    budget.testLeft -= 1;
    return true;
  }
  const got = await grant(
    db,
    "UPDATE email_counter SET test_sent = test_sent + ? WHERE id = 1 AND test_sent + ? <= ?",
    COUNTER_BATCH,
    "SELECT test_sent FROM email_counter WHERE id = 1",
    [],
    cap
  );
  if (!got) return false;
  budget.testLeft = got - 1;
  return true;
}
async function refundLeftovers(db, budget) {
  if ((budget.dailyLeft || 0) > 0) {
    await db.prepare("UPDATE email_daily SET sent = MAX(0, sent - ?) WHERE day = ? AND sent > 0").bind(budget.dailyLeft, utcDay(nowIso())).run();
    budget.dailyLeft = 0;
  }
  if ((budget.testLeft || 0) > 0) {
    await db.prepare("UPDATE email_counter SET test_sent = MAX(0, test_sent - ?) WHERE id = 1 AND test_sent > 0").bind(budget.testLeft).run();
    budget.testLeft = 0;
  }
}
async function deferOpen(db, jobId, error) {
  await db.prepare(`UPDATE job_items SET status = 'email_deferred',
      attempts = CASE WHEN status = 'working' THEN MAX(0, attempts - 1) ELSE attempts END,
      last_error = ?, deferred_until = ?, updated_at = ?
    WHERE job_id = ? AND status IN ('pending', 'working') AND status != 'email_deferred'`).bind(
    error,
    nextUtcDay(nowIso()),
    nowIso(),
    jobId
  ).run();
}
async function failOpen(db, jobId, error) {
  await db.prepare(`UPDATE job_items SET status = 'failed', attempts = 3, last_error = ?, updated_at = ?
    WHERE job_id = ? AND status IN ('pending', 'working') AND status != 'failed'`).bind(
    error,
    nowIso(),
    jobId
  ).run();
}
async function sendOne(env, item, budget) {
  const db = env.DB;
  const line = await db.prepare("SELECT * FROM run_lines WHERE run_id = ? AND employee_id = ?").bind(item.run_id, item.employee_id).first();
  const run = await db.prepare("SELECT period, run_id FROM runs WHERE run_id = ?").bind(item.run_id).first();
  const mode = await setting(db, "EMAIL_MODE", "test") === "production" ? "production" : "test";
  const testEmail = env.TEST_EMAIL || TEST_EMAIL_DEFAULT;
  const to = emailRecipient({ mode, testEmail, employeeEmail: line?.email || "" });
  if (!to) {
    await mark(db, item.id, "failed", { error: "No email address." });
    return "failed";
  }
  const dailyLimit = Number(await setting(db, "EMAIL_DAILY_LIMIT", "500")) || 500;
  if (mode !== "production") {
    const cap = Number(await setting(db, "TEST_EMAIL_CAP", "100"));
    if (!await takeTest(db, budget, cap)) return "stop-test";
  }
  if (!await takeDaily(db, budget, dailyLimit)) {
    if (mode !== "production" && budget.testLeft != null) budget.testLeft += 1;
    return "stop-daily";
  }
  const fileName = payslipFileName(item.employee_id, line?.name || item.employee_id, item.run_id);
  let data = {};
  try {
    const res = await fetch(env.RELAY_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        secret: env.RELAY_SECRET,
        action: "sendFromDrive",
        items: [{
          to,
          subject: "Salary slip " + (run?.period || "") + " \u2014 " + item.employee_id,
          html: "<p>Salary slip for " + (run?.period || "") + " is attached.</p>",
          driveFileId: item.drive_file_id,
          filename: fileName
        }]
      })
    });
    data = await res.json().catch(() => ({}));
  } catch (err) {
    data = { results: [{ ok: false, error: String(err && err.message || err) }] };
  }
  const result = (data.results || [])[0] || { ok: false, error: "Email failed" };
  if (result.ok) {
    await mark(db, item.id, "emailed", { driveFileId: item.drive_file_id });
    return "sent";
  }
  budget.dailyLeft = (budget.dailyLeft || 0) + 1;
  if (mode !== "production") budget.testLeft = (budget.testLeft || 0) + 1;
  if (result.deferred || isQuotaError(result.error)) return "stop-quota";
  await mark(db, item.id, "failed", { error: result.error || "Email failed", driveFileId: item.drive_file_id });
  return "failed";
}
async function processItem(env, job, item, budget) {
  if (item.kind === "email") return sendOne(env, item, budget);
  await renderOne(env, job, item);
  return "rendered";
}
async function pumpRequest(request, env, ctx) {
  await ensurePipelineSchema(env.DB);
  let body = {};
  try {
    body = await request.json();
  } catch {
    throw bad(400, "Invalid JSON");
  }
  const jobId = String(body.jobId || "");
  const header = request.headers.get("x-pump-token") || "";
  if (!jobId || !safeEqual(header, await pumpHeader(env, jobId))) throw bad(401, "Pump token is not valid.");
  const job = await env.DB.prepare("SELECT * FROM jobs WHERE job_id = ?").bind(jobId).first();
  if (!job) return Response.json({ ok: true, idle: true });
  if (job.status === "done" && !await hasMore(env.DB, jobId)) return Response.json({ ok: true, idle: true });
  const held = body.held === true;
  let owns = held;
  if (!held) {
    owns = await acquire(env.DB);
    if (!owns) return Response.json({ ok: true, busy: true });
  }
  const budget = {
    dailyLeft: body.dailyLeft == null ? null : Number(body.dailyLeft),
    testLeft: body.testLeft == null ? null : Number(body.testLeft)
  };
  let more = false;
  try {
    let stop = false;
    for (let n = 0; n < SLIPS_PER_INVOCATION; n++) {
      const item = await claim(env.DB, jobId);
      if (!item) break;
      try {
        const outcome = await processItem(env, job, item, budget);
        if (outcome === "stop-test") {
          await failOpen(env.DB, jobId, "Test email cap reached.");
          stop = true;
        } else if (outcome === "stop-daily") {
          await deferOpen(env.DB, jobId, "Daily send limit reached.");
          stop = true;
        } else if (outcome === "stop-quota") {
          await deferOpen(env.DB, jobId, "Gmail quota");
          stop = true;
        }
      } catch (err) {
        if (isD1WriteLimit(err)) throw err;
        await mark(env.DB, item.id, "failed", { error: String(err && err.message || err).slice(0, 300) });
      }
    }
    more = stop ? false : await hasMore(env.DB, jobId);
    if (!more && !await stillOpen(env.DB, jobId)) {
      const ts = nowIso();
      await env.DB.prepare(`UPDATE jobs SET status = 'done', finished_at = ?, updated_at = ?
        WHERE job_id = ? AND status != 'done'`).bind(ts, ts, jobId).run();
    }
  } finally {
    if (!more) {
      try {
        await refundLeftovers(env.DB, budget);
      } catch (err) {
        if (!isD1WriteLimit(err)) throw err;
      }
      if (owns) {
        try {
          await release(env.DB);
        } catch (err) {
          if (!isD1WriteLimit(err)) throw err;
        }
      }
    }
  }
  if (more && ctx) {
    const next = { jobId, held: true };
    if (job.kind === "email") {
      if (budget.dailyLeft != null) next.dailyLeft = budget.dailyLeft;
      if (budget.testLeft != null) next.testLeft = budget.testLeft;
    }
    ctx.waitUntil(dispatchPump(env, jobId, next).then(async (ok) => {
      if (!ok && owns) {
        try {
          await release(env.DB);
        } catch (err) {
          console.error("slot release after chain failure", jobId, String(err && err.message || err));
        }
      }
    }));
  }
  return Response.json({ ok: true, more });
}
async function resumePipelines(env, ctx) {
  const db = env.DB;
  await ensurePipelineSchema(db);
  await backfillOpenJobs(db);
  const cutoff = new Date(Date.now() - 12e4).toISOString();
  const hotCutoff = new Date(Date.now() - 15e3).toISOString();
  const now = nowIso();
  const day = utcDay(now);
  const counts = await db.prepare(`SELECT
      SUM(CASE WHEN status = 'working' AND updated_at < ? AND attempts < 3 THEN 1 ELSE 0 END) AS stuck_retry,
      SUM(CASE WHEN status = 'working' AND updated_at < ? AND attempts >= 3 THEN 1 ELSE 0 END) AS stuck_exhausted,
      SUM(CASE WHEN status = 'working' AND updated_at >= ? THEN 1 ELSE 0 END) AS fresh_working,
      SUM(CASE WHEN kind = 'email' AND status = 'email_deferred' AND deferred_until != '' AND deferred_until <= ? THEN 1 ELSE 0 END) AS deferred_due,
      SUM(CASE WHEN status IN ('pending', 'failed') AND attempts < 3 THEN 1 ELSE 0 END) AS runnable,
      SUM(CASE WHEN updated_at >= ? THEN 1 ELSE 0 END) AS hot
    FROM job_items`).bind(cutoff, cutoff, cutoff, now, hotCutoff).first();
  const running = await db.prepare("SELECT COUNT(*) AS n FROM jobs WHERE status = 'running'").first();
  const slot = await db.prepare("SELECT inflight FROM pipeline_slots WHERE id = 1").first();
  const daily = await db.prepare("SELECT sent FROM email_daily WHERE day = ?").bind(day).first();
  const runnable = Number(counts?.runnable) || 0;
  const runningN = Number(running?.n) || 0;
  const fresh = Number(counts?.fresh_working) || 0;
  const hot = Number(counts?.hot) || 0;
  let reopenJobs = 0;
  if (runnable > 0) {
    const done = await db.prepare(`SELECT COUNT(*) AS n FROM jobs j WHERE j.status = 'done' AND EXISTS (
        SELECT 1 FROM job_items i WHERE i.job_id = j.job_id AND i.status IN ('pending', 'failed') AND i.attempts < 3
      )`).first();
    reopenJobs = Number(done?.n) || 0;
  }
  let emailedToday = 0;
  if (daily && !hot && !fresh && Number(daily.sent) > 0) {
    const sentRows = await db.prepare(`SELECT COUNT(*) AS n FROM job_items
      WHERE kind = 'email' AND status = 'emailed' AND updated_at >= ?`).bind(day).first();
    emailedToday = Number(sentRows?.n) || 0;
  }
  const actions = new Set(cronActions({
    stuckRetry: Number(counts?.stuck_retry) || 0,
    stuckExhausted: Number(counts?.stuck_exhausted) || 0,
    deferredDue: Number(counts?.deferred_due) || 0,
    reopenJobs,
    running: runningN,
    freshWorking: fresh,
    hot,
    inflight: Number(slot?.inflight) || 0,
    dailySent: Number(daily?.sent) || 0,
    emailedToday
  }));
  if (!actions.size && !runnable) return { ok: true, started: 0, writes: 0 };
  if (actions.has("reset-stuck")) {
    await db.prepare(`UPDATE job_items SET status = 'pending', updated_at = ?
      WHERE status = 'working' AND updated_at < ? AND attempts < 3 AND status != 'pending'`).bind(now, cutoff).run();
  }
  if (actions.has("fail-stuck")) {
    await db.prepare(`UPDATE job_items SET status = 'failed', last_error = 'Timed out.', updated_at = ?
      WHERE status = 'working' AND updated_at < ? AND attempts >= 3 AND status != 'failed'`).bind(now, cutoff).run();
  }
  if (actions.has("resume-deferred")) {
    await db.prepare(`UPDATE job_items SET status = 'pending', updated_at = ?
      WHERE kind = 'email' AND status = 'email_deferred' AND deferred_until != '' AND deferred_until <= ? AND status != 'pending'`).bind(now, now).run();
  }
  if (actions.has("reopen-jobs")) {
    const due = await db.prepare(`SELECT job_id FROM jobs j WHERE j.status = 'done' AND EXISTS (
        SELECT 1 FROM job_items i WHERE i.job_id = j.job_id AND i.status IN ('pending', 'failed') AND i.attempts < 3
      )`).all();
    for (const row of due.results || []) {
      await db.prepare(`UPDATE jobs SET status = 'running', updated_at = ? WHERE job_id = ? AND status != 'running'`).bind(now, row.job_id).run();
    }
  }
  if (actions.has("reconcile-inflight")) {
    await db.prepare("UPDATE pipeline_slots SET inflight = ? WHERE id = 1 AND inflight != ?").bind(fresh, fresh).run();
  }
  if (actions.has("refund-daily")) {
    await db.prepare("UPDATE email_daily SET sent = ? WHERE day = ? AND sent != ?").bind(emailedToday, day, emailedToday).run();
  }
  const jobs = await db.prepare(`SELECT DISTINCT j.job_id FROM jobs j
    JOIN job_items i ON i.job_id = j.job_id
    WHERE j.status = 'running' AND i.status IN ('pending', 'failed') AND i.attempts < 3`).all();
  let started = 0;
  for (const job of jobs.results || []) {
    started += await kick(env, ctx, job.job_id);
  }
  return { ok: true, started, writes: actions.size };
}

// worker/src/app.js
var PBKDF2_ITERS = 1e4;
var CHUNK = 20;
var PRODUCE = "ENABLE PRODUCTION EMAIL";
var DISABLE = "DISABLE PRODUCTION EMAIL";
var TEST_EMAIL_DEFAULT2 = "office.corporatecentral@gmail.com";
var GH_REPO = "officecorporatecentral-pixel/dream-payroll";
var isolate = { marker: "", salt: "", hash: "" };
function bad2(status, message, extra) {
  const e = new Error(message);
  e.status = status;
  e.extra = extra;
  return e;
}
function json(data, status = 200, headers) {
  return Response.json(data, { status, headers });
}
function nowIso2() {
  return (/* @__PURE__ */ new Date()).toISOString();
}
function monthPad(month, year) {
  const m = String(month).padStart(2, "0");
  const last = String(daysInMonth(month, year)).padStart(2, "0");
  return { start: `${year}-${m}-01`, end: `${year}-${m}-${last}` };
}
function cookies(request) {
  const out = {};
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function secureRequest(request) {
  const url = new URL(request.url);
  return url.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
}
function sessionCookie(token, maxAge, secure) {
  const bits = [`dp_session=${token}`, "HttpOnly", "Path=/", "SameSite=Lax", `Max-Age=${maxAge}`];
  if (secure) bits.push("Secure");
  return bits.join("; ");
}
async function readBody(request) {
  const text = await request.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw bad2(400, "Invalid JSON");
  }
}
function safeEqual2(a, b) {
  const aa = String(a);
  const bb = String(b);
  let d = aa.length ^ bb.length;
  const n = Math.max(aa.length, bb.length);
  for (let i = 0; i < n; i++) d |= (aa.charCodeAt(i) || 0) ^ (bb.charCodeAt(i) || 0);
  return d === 0;
}
function bytesToHex(bytes) {
  let s = "";
  for (const b of bytes) s += b.toString(16).padStart(2, "0");
  return s;
}
function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}
async function sha2562(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return bytesToHex(new Uint8Array(buf));
}
async function sessionHash(token, env) {
  if (!env.SESSION_SECRET) throw bad2(503, "SESSION_SECRET is not configured.");
  return sha2562(token + "." + env.SESSION_SECRET);
}
function randomToken() {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return bytesToHex(b);
}
async function pbkdf2Hex(password, saltHex) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: hexToBytes(saltHex), iterations: PBKDF2_ITERS },
    key,
    256
  );
  return bytesToHex(new Uint8Array(bits));
}
var jobSchemaReady = false;
async function ensureJobSchema(db) {
  if (jobSchemaReady) return;
  const info = await db.prepare("PRAGMA table_info(jobs)").all();
  const names = new Set((info.results || []).map((c) => c.name));
  if (!names.has("token_expires_at")) {
    await db.prepare("ALTER TABLE jobs ADD COLUMN token_expires_at TEXT NOT NULL DEFAULT ''").run();
  }
  if (!names.has("finished_at")) {
    await db.prepare("ALTER TABLE jobs ADD COLUMN finished_at TEXT NOT NULL DEFAULT ''").run();
  }
  if (!names.has("folder_id")) {
    await db.prepare("ALTER TABLE jobs ADD COLUMN folder_id TEXT NOT NULL DEFAULT ''").run();
  }
  jobSchemaReady = true;
}
async function setting2(db, key, dflt = "") {
  const row = await db.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first();
  return row ? row.value : dflt;
}
async function putSetting(db, key, value) {
  const next = String(value);
  const row = await db.prepare("SELECT value FROM settings WHERE key = ?").bind(key).first();
  if (!shouldWriteSetting(row ? row.value : null, next)) return;
  await db.prepare(`INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE settings.value != excluded.value`).bind(key, next).run();
}
async function rememberAdmin(env, salt, hash) {
  isolate.marker = await sha2562(env.ADMIN_PASSWORD || "");
  isolate.salt = salt;
  isolate.hash = hash;
}
async function expectedAdminHash(env) {
  const marker = await sha2562(env.ADMIN_PASSWORD || "");
  if (isolate.marker === marker && isolate.hash) return isolate;
  let salt = await setting2(env.DB, "admin_pw_salt", "");
  const stored = await setting2(env.DB, "admin_pw_hash", "");
  if (!salt) {
    salt = randomToken();
    try {
      await putSetting(env.DB, "admin_pw_salt", salt);
    } catch (err) {
      if (!isD1WriteLimit(err)) throw err;
    }
  }
  const hash = await pbkdf2Hex(env.ADMIN_PASSWORD, salt);
  if (shouldWriteSetting(stored || null, hash)) {
    try {
      await putSetting(env.DB, "admin_pw_hash", hash);
    } catch (err) {
      if (!isD1WriteLimit(err)) throw err;
    }
  }
  await rememberAdmin(env, salt, hash);
  return isolate;
}
async function login(request, env) {
  if (!env.ADMIN_PASSWORD) throw bad2(503, "ADMIN_PASSWORD is not configured.");
  const body = await readBody(request);
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");
  const guard = await env.DB.prepare("SELECT fails, locked_until FROM login_guard WHERE id = 1").first();
  if (guard && guard.locked_until && guard.locked_until > nowIso2()) {
    return json({ ok: false, message: "Sign-in failed. Try again in a few minutes." }, 401);
  }
  const admin = await expectedAdminHash(env);
  const actual = await pbkdf2Hex(password, admin.salt);
  const ok = username === "admin" && safeEqual2(actual, admin.hash);
  if (!ok) {
    const fails = (guard ? Number(guard.fails) : 0) + 1;
    const locked = fails >= 5 ? new Date(Date.now() + 15 * 60 * 1e3).toISOString() : "";
    try {
      await env.DB.prepare("UPDATE login_guard SET fails = ?, locked_until = ? WHERE id = 1 AND (fails != ? OR locked_until != ?)").bind(locked ? 0 : fails, locked, locked ? 0 : fails, locked).run();
    } catch (err) {
      if (!isD1WriteLimit(err)) throw err;
    }
    return json({ ok: false, message: "Sign-in failed." }, 401);
  }
  try {
    await env.DB.prepare("UPDATE login_guard SET fails = 0, locked_until = '' WHERE id = 1 AND (fails != 0 OR locked_until != '')").run();
  } catch (err) {
    if (!isD1WriteLimit(err)) throw err;
  }
  const mins = sessionMinutes(await setting2(env.DB, "SESSION_TIMEOUT_MINUTES", "60"));
  const token = randomToken();
  const exp = new Date(Date.now() + mins * 60 * 1e3).toISOString();
  await env.DB.prepare("INSERT INTO sessions (token_hash, created_at, expires_at) VALUES (?, ?, ?)").bind(await sessionHash(token, env), nowIso2(), exp).run();
  const stale = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE expires_at < ?").bind(nowIso2()).first();
  if (Number(stale?.n) > 0) {
    try {
      await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(nowIso2()).run();
    } catch (err) {
      if (!isD1WriteLimit(err)) throw err;
    }
  }
  return json({ ok: true, username: "admin", minutes: mins }, 200, {
    "set-cookie": sessionCookie(token, mins * 60, secureRequest(request))
  });
}
async function logout(request, env) {
  const token = cookies(request).dp_session || "";
  if (token) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sessionHash(token, env)).run();
  return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0, secureRequest(request)) });
}
async function sessionPresent(request, env) {
  try {
    await requireSession(request, env);
    return true;
  } catch (err) {
    if (err.status === 401) return false;
    throw err;
  }
}
async function requireSession(request, env) {
  const token = cookies(request).dp_session || "";
  if (!token) throw bad2(401, "Your session has ended. Sign in again.", { code: "SESSION_EXPIRED" });
  const row = await env.DB.prepare("SELECT expires_at FROM sessions WHERE token_hash = ?").bind(await sessionHash(token, env)).first();
  if (!row || row.expires_at < nowIso2()) {
    throw bad2(401, "Your session has ended. Sign in again.", { code: "SESSION_EXPIRED" });
  }
  return true;
}
function mapEmp(row) {
  if (!row) return null;
  return {
    employeeId: row.employee_id,
    name: row.name,
    designation: row.designation,
    department: row.department,
    workLocation: row.work_location,
    leaveScheme: row.leave_scheme,
    empStatus: row.emp_status,
    exited: String(row.attribute || "") === "EXITED",
    dateOfJoining: row.date_of_joining,
    dateOfBirth: row.date_of_birth,
    dateOfConfirmation: row.date_of_confirmation || "",
    dateOfLeaving: row.date_of_leaving,
    reasonForLeaving: row.reason_for_leaving || "",
    mobile: row.mobile,
    email: row.email,
    pan: row.pan,
    aadhaar: row.aadhaar,
    gender: row.gender || "",
    ctc: row.ctc,
    pfEligible: !!row.pf_eligible,
    esicEligible: !!row.esic_eligible,
    structureCode: row.structure_code,
    uan: row.uan || "",
    esicIp: row.esic_ip || "",
    bankName: row.bank_name || "",
    accountNo: row.account_no || "",
    ifsc: row.ifsc || "",
    reportingManager: row.reporting_manager || ""
  };
}
var EMP_INSERT = `INSERT INTO employees (
  employee_id, name, designation, department, work_location, leave_scheme, emp_status,
  date_of_joining, date_of_birth, date_of_confirmation, date_of_leaving, reason_for_leaving,
  mobile, email, pan, aadhaar, gender, ctc, pf_eligible, esic_eligible, structure_code,
  uan, esic_ip, bank_name, account_no, ifsc, reporting_manager, created_at, updated_at
) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;
function empBinds(id, e, ts, created) {
  return [
    id,
    e.name.trim(),
    e.designation,
    e.department,
    e.workLocation,
    e.leaveScheme,
    e.empStatus,
    e.dateOfJoining,
    e.dateOfBirth,
    e.dateOfConfirmation || "",
    e.dateOfLeaving || "",
    e.reasonForLeaving || "",
    e.mobile,
    e.email || "",
    (e.pan || "").toUpperCase(),
    e.aadhaar || "",
    e.gender || "",
    num(e.ctc),
    e.pfEligible ? 1 : 0,
    e.esicEligible ? 1 : 0,
    (e.structureCode || "STD").toUpperCase(),
    e.uan || "",
    e.esicIp || "",
    e.bankName || "",
    e.accountNo || "",
    (e.ifsc || "").toUpperCase(),
    (e.reportingManager || "").toUpperCase(),
    created || ts,
    ts
  ];
}
async function loadMasters(db) {
  const rows = await db.prepare("SELECT kind, name, attribute, active FROM masters ORDER BY kind, name").all();
  return rows.results.map((r) => ({ kind: r.kind, name: r.name, attribute: r.attribute, active: !!r.active }));
}
async function loadStructures(db) {
  const rows = await db.prepare("SELECT code, name, active FROM structures").all();
  return rows.results.map((r) => ({ code: r.code, name: r.name, active: !!r.active }));
}
async function validateForSave(db, emp, existingId) {
  const masters = await loadMasters(db);
  const structures = await loadStructures(db);
  const others = [];
  const pan2 = String(emp.pan || "").toUpperCase();
  const aadhaar = String(emp.aadhaar || "").replace(/\D/g, "");
  if (pan2) {
    const hit = await db.prepare("SELECT employee_id, name, pan, aadhaar FROM employees WHERE pan = ? AND employee_id != ?").bind(pan2, existingId || "").all();
    others.push(...hit.results.map((r) => ({ employeeId: r.employee_id, name: r.name, pan: r.pan, aadhaar: r.aadhaar })));
  }
  if (aadhaar) {
    const hit = await db.prepare("SELECT employee_id, name, pan, aadhaar FROM employees WHERE aadhaar = ? AND employee_id != ?").bind(aadhaar, existingId || "").all();
    others.push(...hit.results.map((r) => ({ employeeId: r.employee_id, name: r.name, pan: r.pan, aadhaar: r.aadhaar })));
  }
  const mgr = String(emp.reportingManager || "").toUpperCase();
  if (mgr) {
    const m = await db.prepare("SELECT employee_id FROM employees WHERE employee_id = ?").bind(mgr).first();
    if (m) others.push({ employeeId: m.employee_id, pan: "", aadhaar: "" });
  }
  let currentStructure = "";
  const current = {};
  if (existingId) {
    const prev = await db.prepare("SELECT structure_code, department, designation, work_location, leave_scheme, emp_status FROM employees WHERE employee_id = ?").bind(existingId).first();
    if (prev) {
      currentStructure = prev.structure_code;
      current.DEPARTMENT = prev.department;
      current.DESIGNATION = prev.designation;
      current.WORK_LOCATION = prev.work_location;
      current.LEAVE_SCHEME = prev.leave_scheme;
      current.EMP_STATUS = prev.emp_status;
    }
  }
  return validateEmployee({ ...emp, employeeId: existingId || "" }, {
    masters,
    structures,
    others,
    existingId,
    currentStructure,
    current
  });
}
async function allocateIds(db, n) {
  const row = await db.prepare(
    `UPDATE settings SET value = CAST(CAST(value AS INTEGER) + ? AS TEXT) WHERE key = 'EMP_ID_LAST_NUMBER' RETURNING value`
  ).bind(n).first();
  const last = Number(row.value);
  const prefix = await setting2(db, "EMP_ID_PREFIX", "DRM");
  const width = Number(await setting2(db, "EMP_ID_PAD_WIDTH", "3")) || 3;
  const ids = [];
  for (let i = last - n + 1; i <= last; i++) ids.push(prefix + "-" + String(i).padStart(width, "0"));
  return ids;
}
async function loadBundle(db) {
  const [headsR, structR, rowsR, statR, slabR, defR] = await db.batch([
    db.prepare("SELECT code, series, head_type AS headType, name, description, on_payslip AS onPayslip, active, sort_order AS sortOrder FROM pay_heads ORDER BY sort_order, code"),
    db.prepare("SELECT code, name, description, active, is_default AS isDefault FROM structures ORDER BY code"),
    db.prepare("SELECT structure_code AS structureCode, code, basis, value, notes, sort_order AS sortOrder FROM structure_rows ORDER BY sort_order, code"),
    db.prepare("SELECT key, value FROM statutory"),
    db.prepare('SELECT wage_from AS "from", wage_to AS "to", amount FROM pt_slabs ORDER BY sort_order, wage_from'),
    db.prepare("SELECT value FROM settings WHERE key = 'PAY_DEFAULT_STRUCTURE'")
  ]);
  const heads = headsR.results.map((h) => ({
    code: h.code,
    series: h.series,
    headType: h.headType,
    name: h.name,
    description: h.description || "",
    onPayslip: !!h.onPayslip,
    active: !!h.active,
    sortOrder: h.sortOrder
  }));
  const byCode = {};
  const headNames = {};
  heads.forEach((h) => {
    byCode[h.code] = h;
    headNames[h.code] = h.name;
  });
  const byStructure = {};
  rowsR.results.forEach((r) => {
    const head = byCode[r.code] || {};
    (byStructure[r.structureCode] = byStructure[r.structureCode] || []).push({
      code: r.code,
      name: head.name || r.code,
      basis: String(r.basis || "").toUpperCase(),
      value: String(r.basis || "").toUpperCase() === "BALANCE" ? "" : r.value,
      series: head.series || "E",
      notes: r.notes || ""
    });
  });
  const statutory = {};
  statR.results.forEach((r) => {
    statutory[r.key] = r.value;
  });
  const ptSlabs = slabR.results.map((s) => ({ from: s.from, to: s.to, amount: s.amount }));
  return {
    heads,
    byCode,
    headNames,
    byStructure,
    statutory,
    ptSlabs,
    structures: structR.results.map((s) => ({
      code: s.code,
      name: s.name,
      description: s.description || "",
      active: !!s.active,
      isDefault: !!s.isDefault
    })),
    defaultStructure: defR.results[0] && defR.results[0].value || "STD"
  };
}
function bundleForValidate(bundle) {
  return {
    heads: bundle.heads,
    structures: bundle.byStructure,
    statutory: bundle.statutory,
    ptSlabs: bundle.ptSlabs,
    defaultStructure: bundle.defaultStructure
  };
}
function cfgFor(bundle, code) {
  const c = String(code || bundle.defaultStructure || "STD").toUpperCase();
  const rows = bundle.byStructure[c];
  if (!rows || !rows.length) return { cfg: null, code: c, error: 'Compensation structure "' + c + '" has no rows.' };
  return {
    code: c,
    error: "",
    cfg: { structure: rows, statutory: bundle.statutory, ptSlabs: bundle.ptSlabs, headNames: bundle.headNames, heads: bundle.heads }
  };
}
async function companyRow(db) {
  const c = await db.prepare("SELECT * FROM company WHERE id = 1").first();
  return {
    name: c?.name || "",
    address: c?.address || "",
    phone: c?.phone || "",
    email: c?.email || "",
    pan: c?.pan || "",
    tan: c?.tan || "",
    gstin: c?.gstin || "",
    pfCode: c?.pf_code || "",
    esicCode: c?.esic_code || ""
  };
}
var ELIGIBLE = `
  COALESCE(m.attribute, '') != 'EXITED'
  AND e.date_of_joining != ''
  AND e.date_of_joining <= ?
  AND (e.date_of_leaving = '' OR e.date_of_leaving >= ?)
`;
async function summary(db, runId2) {
  const row = await db.prepare(`
    SELECT COUNT(*) AS n,
      COALESCE(SUM(gross), 0) AS gross,
      COALESCE(SUM(deductions), 0) AS deductions,
      COALESCE(SUM(net_payable), 0) AS net_payable,
      COALESCE(SUM(hold), 0) AS hold,
      COALESCE(SUM(employer_cost), 0) AS employer_cost,
      COALESCE(SUM(CASE WHEN errors != '' THEN 1 ELSE 0 END), 0) AS errors
    FROM run_lines WHERE run_id = ?
  `).bind(runId2).first();
  return {
    employees: Number(row.n) || 0,
    gross: Number(row.gross) || 0,
    deductions: Number(row.deductions) || 0,
    netPayable: Number(row.net_payable) || 0,
    hold: Number(row.hold) || 0,
    employerCost: Number(row.employer_cost) || 0,
    errors: Number(row.errors) || 0
  };
}
async function getRun(db, runId2) {
  return db.prepare("SELECT * FROM runs WHERE run_id = ?").bind(runId2).first();
}
function tag(lines, byCode, series) {
  return (lines || []).map((l) => {
    const h = byCode[l.code] || {};
    return {
      ...l,
      series: l.benefit ? "C" : h.series || series,
      onPayslip: h.onPayslip !== void 0 && h.code ? !!h.onPayslip : series !== "C"
    };
  });
}
async function persistLine(db, run, row, result, structureCode) {
  const snap = {
    earnings: tag(result.earnings, {}, "E").map((e) => ({ ...e, series: (run.byCode[e.code] || {}).series || (e.misc ? "E" : "E") })),
    deductions: result.deductions,
    employer: result.employerContrib,
    totals: result.totals,
    warnings: result.warnings,
    errors: result.errors
  };
  snap.earnings = tag(result.earnings, run.byCode, "E");
  snap.deductions = tag(result.deductions, run.byCode, "D");
  snap.employer = tag(result.employerContrib, run.byCode, "C");
  const errors = (result.errors || []).join("; ");
  const warnings = (result.warnings || []).join("; ");
  const totals = result.totals || {};
  const stmts = [
    db.prepare(`INSERT INTO run_lines (
      run_id, employee_id, name, emp_status, ctc, pf_eligible, esic_eligible, structure_code,
      payable_days, hold, gross, deductions, net_pay, net_payable, employer_cost,
      line_status, warnings, errors, snapshot,
      doj, designation, department, location, pan, uan, esic_ip, bank_name, account_no, email
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(run_id, employee_id) DO UPDATE SET
      name=excluded.name, emp_status=excluded.emp_status, ctc=excluded.ctc,
      pf_eligible=excluded.pf_eligible, esic_eligible=excluded.esic_eligible, structure_code=excluded.structure_code,
      payable_days=excluded.payable_days, hold=excluded.hold, gross=excluded.gross, deductions=excluded.deductions,
      net_pay=excluded.net_pay, net_payable=excluded.net_payable, employer_cost=excluded.employer_cost,
      line_status=excluded.line_status, warnings=excluded.warnings, errors=excluded.errors, snapshot=excluded.snapshot,
      doj=excluded.doj, designation=excluded.designation, department=excluded.department, location=excluded.location,
      pan=excluded.pan, uan=excluded.uan, esic_ip=excluded.esic_ip, bank_name=excluded.bank_name,
      account_no=excluded.account_no, email=excluded.email`).bind(
      run.run_id,
      row.employee_id,
      row.name,
      row.emp_status,
      row.ctc,
      row.pf_eligible ? 1 : 0,
      row.esic_eligible ? 1 : 0,
      structureCode,
      totals.payableDays || 0,
      totals.hold || 0,
      totals.grossEarnings || 0,
      totals.totalDeductions || 0,
      totals.netPay || 0,
      totals.netPayable || 0,
      totals.employerCost || 0,
      errors ? "Error" : "Draft",
      warnings,
      errors,
      JSON.stringify(snap),
      row.date_of_joining || "",
      row.designation || "",
      row.department || "",
      row.work_location || "",
      row.pan || "",
      row.uan || "",
      row.esic_ip || "",
      row.bank_name || "",
      row.account_no || "",
      row.email || ""
    ),
    db.prepare("DELETE FROM register WHERE run_id = ? AND employee_id = ?").bind(run.run_id, row.employee_id)
  ];
  const reg = [].concat(snap.earnings.map((l) => ({ ...l, series: "E" }))).concat(snap.deductions.map((l) => ({ ...l, series: l.series || "D" }))).concat(snap.employer.map((l) => ({ ...l, series: "C" })));
  const lines = [...snap.earnings, ...snap.deductions, ...snap.employer];
  for (const l of lines) {
    if (!l.code) continue;
    stmts.push(db.prepare(
      "INSERT INTO register (run_id, employee_id, code, name, series, amount) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(run.run_id, row.employee_id, l.code, l.name || l.code, l.series || "E", num(l.amount)));
  }
  for (let i = 0; i < stmts.length; i += 40) await db.batch(stmts.slice(i, i + 40));
}
async function extrasFor(db, runId2, ids) {
  const map = {};
  if (!ids.length) return map;
  const ph = ids.map(() => "?").join(",");
  const rows = await db.prepare(
    `SELECT employee_id, code, amount FROM run_extras WHERE run_id = ? AND employee_id IN (${ph})`
  ).bind(runId2, ...ids).all();
  rows.results.forEach((r) => {
    (map[r.employee_id] = map[r.employee_id] || []).push({ code: r.code, amount: r.amount });
  });
  return map;
}
async function computeRows(db, run, bundle, rows) {
  const ids = rows.map((r) => r.employee_id);
  const extras = await extrasFor(db, run.run_id, ids);
  for (const row of rows) {
    const sc = cfgFor(bundle, row.structure_code);
    let result;
    if (!sc.cfg) {
      result = {
        earnings: [],
        deductions: [],
        employerContrib: [],
        totals: { payableDays: 0, totalDays: run.total_days, grossEarnings: 0, totalDeductions: 0, hold: 0, netPay: 0, netPayable: 0, employerCost: 0 },
        errors: [sc.error],
        warnings: []
      };
    } else {
      result = computeEmployeeMonth({
        employee: {
          ctc: row.ctc,
          pfEligible: !!row.pf_eligible,
          esicEligible: !!row.esic_eligible,
          dateOfJoining: row.date_of_joining,
          dateOfLeaving: row.date_of_leaving,
          structureCode: sc.code
        },
        cfg: sc.cfg,
        payableDays: row.payable_days === void 0 || row.payable_days === null ? run.total_days : row.payable_days,
        totalDays: run.total_days,
        hold: row.hold || 0,
        extras: extras[row.employee_id] || [],
        year: run.year,
        month: run.month,
        exited: String(row.attribute || "") === "EXITED"
      });
    }
    await persistLine(db, { ...run, byCode: bundle.byCode }, row, result, sc.code);
  }
}
async function handle(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (method === "GET" && path === "/api/health") return json({ ok: true, service: "dream-payroll" });
  if (method === "POST" && path === "/api/login") return login(request, env);
  if (method === "POST" && path === "/api/logout") return logout(request, env);
  const itemsGet = path.match(/^\/api\/jobs\/([^/]+)\/items$/);
  if (itemsGet && method === "GET") {
    const id = decodeURIComponent(itemsGet[1]);
    const hasSession = await sessionPresent(request, env);
    let jobTokenActive = false;
    if (!hasSession) {
      try {
        await requireJob(request, env, id);
        jobTokenActive = true;
      } catch (err) {
        if (err.status !== 401) throw err;
      }
    }
    const auth = jobItemsAuth({ hasSession, jobTokenActive });
    if (!auth.ok) throw bad2(auth.status, auth.message);
    return jobItemsPage(env.DB, id, url);
  }
  if (method === "POST" && path === "/api/internal/pump") return pumpRequest(request, env, ctx);
  const jobMatch = path.match(/^\/api\/jobs\/([^/]+)\/(shard|items|reserve-emails|release-emails|relay|metrics|logs|finish)$/);
  if (jobMatch && !(jobMatch[2] === "items" && method === "GET")) {
    return jobRoute(request, env, decodeURIComponent(jobMatch[1]), jobMatch[2]);
  }
  await requireSession(request, env);
  const db = env.DB;
  if (method === "GET" && path === "/api/me") {
    const company = await companyRow(db);
    const mode = await setting2(db, "EMAIL_MODE", "test") === "production" ? "production" : "test";
    const cap = Number(await setting2(db, "TEST_EMAIL_CAP", "100")) || 100;
    const sent = Number((await db.prepare("SELECT test_sent FROM email_counter WHERE id = 1").first()).test_sent) || 0;
    return json({
      ok: true,
      username: "admin",
      company: company.name,
      emailMode: mode,
      testEmailCap: cap,
      testEmailsSent: sent,
      sessionMinutes: sessionMinutes(await setting2(db, "SESSION_TIMEOUT_MINUTES", "60"))
    });
  }
  if (path === "/api/company" && method === "GET") return json({ ok: true, company: await companyRow(db) });
  if (path === "/api/company" && method === "PUT") return saveCompany(db, await readBody(request));
  if (path === "/api/masters" && method === "GET") {
    const masters = await loadMasters(db);
    const kind = url.searchParams.get("kind") || "";
    const current = url.searchParams.get("current") || "";
    const rows = kind ? masterOptions(masters, kind, current) : masters;
    return json({ ok: true, masters: rows });
  }
  if (path === "/api/masters" && method === "POST") return addMaster(db, await readBody(request));
  if (path === "/api/masters/active" && method === "POST") return setMasterActive(db, await readBody(request));
  if (path === "/api/heads" && method === "GET") {
    const bundle = await loadBundle(db);
    return json({ ok: true, heads: bundle.heads });
  }
  if (path === "/api/heads" && method === "POST") return createHead(db, await readBody(request));
  if (path === "/api/heads/active" && method === "POST") return setHeadActive(db, await readBody(request));
  if (path === "/api/structures" && method === "GET") return json({ ok: true, ...await structuresView(db) });
  if (path === "/api/structures" && method === "POST") return saveStructure(db, await readBody(request));
  if (path === "/api/structures/preview" && method === "POST") return previewStructure(db, await readBody(request));
  if (path === "/api/statutory" && method === "GET") {
    const bundle = await loadBundle(db);
    const v = validateConfig(bundleForValidate(bundle));
    return json({ ok: true, statutory: bundle.statutory, validation: v });
  }
  if (path === "/api/statutory" && method === "PUT") return saveStatutory(db, await readBody(request));
  if (path === "/api/employees/template.csv" && method === "GET") {
    return new Response(IMPORT_HEADERS.join(",") + "\n", {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="employees-template.csv"' }
    });
  }
  if (path === "/api/employees/meta" && method === "GET") return employeeMeta(db, url);
  if (path === "/api/employees/import/preview" && method === "POST") return importPreview(db, await readBody(request));
  if (path === "/api/employees/import" && method === "POST") return importApply(db, await readBody(request));
  if (path === "/api/employees/synthetic" && method === "POST") return synthetic(db, await readBody(request));
  if (path === "/api/employees" && method === "GET") return listEmployees(db, url);
  if (path === "/api/employees" && method === "POST") return createEmployee(db, await readBody(request));
  const empOne = path.match(/^\/api\/employees\/([^/]+)$/);
  if (empOne && method === "GET") return getEmployee(db, decodeURIComponent(empOne[1]));
  if (empOne && method === "PUT") return updateEmployee(db, decodeURIComponent(empOne[1]), await readBody(request));
  if (path === "/api/runs" && method === "GET") return listRuns(db);
  if (path === "/api/runs" && method === "POST") return openRun(db, await readBody(request));
  const runCompute = path.match(/^\/api\/runs\/([^/]+)\/compute$/);
  if (runCompute && method === "POST") return computeChunk(db, decodeURIComponent(runCompute[1]), await readBody(request));
  const runLines = path.match(/^\/api\/runs\/([^/]+)\/lines$/);
  if (runLines && method === "PUT") return saveLines(db, decodeURIComponent(runLines[1]), await readBody(request));
  const runFinal = path.match(/^\/api\/runs\/([^/]+)\/finalize$/);
  if (runFinal && method === "POST") return finalizeRun(db, decodeURIComponent(runFinal[1]));
  const runReopen = path.match(/^\/api\/runs\/([^/]+)\/reopen$/);
  if (runReopen && method === "POST") return reopenRun(db, decodeURIComponent(runReopen[1]), await readBody(request));
  const runSlip = path.match(/^\/api\/runs\/([^/]+)\/slip\/([^/]+)$/);
  if (runSlip && method === "GET") return slip(db, decodeURIComponent(runSlip[1]), decodeURIComponent(runSlip[2]));
  const runPaste = path.match(/^\/api\/runs\/([^/]+)\/paste\/(preview|apply)$/);
  if (runPaste && method === "POST") {
    return paste(db, decodeURIComponent(runPaste[1]), runPaste[2], await readBody(request));
  }
  const runPayslips = path.match(/^\/api\/runs\/([^/]+)\/payslips$/);
  if (runPayslips && method === "GET") return json({ ok: true, ...await payslipStatus(db, decodeURIComponent(runPayslips[1])) });
  if (runPayslips && method === "POST") return json(await startGenerate(env, ctx, request, decodeURIComponent(runPayslips[1])));
  const runPayslipRetry = path.match(/^\/api\/runs\/([^/]+)\/payslips\/retry$/);
  if (runPayslipRetry && method === "POST") return json(await retryGenerate(env, ctx, request, decodeURIComponent(runPayslipRetry[1])));
  const runEmails = path.match(/^\/api\/runs\/([^/]+)\/emails$/);
  if (runEmails && method === "POST") return json(await startEmail(env, ctx, request, decodeURIComponent(runEmails[1])));
  const runEmailRetry = path.match(/^\/api\/runs\/([^/]+)\/emails\/retry$/);
  if (runEmailRetry && method === "POST") return json(await retryEmail(env, ctx, request, decodeURIComponent(runEmailRetry[1])));
  const runJob = path.match(/^\/api\/runs\/([^/]+)\/jobs$/);
  if (runJob && method === "POST") return createJob(request, env, decodeURIComponent(runJob[1]), await readBody(request));
  const runOne = path.match(/^\/api\/runs\/([^/]+)$/);
  if (runOne && method === "GET") return runDetail(db, decodeURIComponent(runOne[1]), url);
  const jobOne = path.match(/^\/api\/jobs\/([^/]+)$/);
  if (jobOne && method === "GET") return jobProgress(db, decodeURIComponent(jobOne[1]));
  const jobItems = path.match(/^\/api\/jobs\/([^/]+)\/items$/);
  if (jobItems && method === "GET") return jobItemsPage(db, decodeURIComponent(jobItems[1]), url);
  const jobCsv = path.match(/^\/api\/jobs\/([^/]+)\/export\.csv$/);
  if (jobCsv && method === "GET") return jobCsvExport(db, decodeURIComponent(jobCsv[1]));
  const jobRetry = path.match(/^\/api\/jobs\/([^/]+)\/retry$/);
  if (jobRetry && method === "POST") return retryJob(request, env, decodeURIComponent(jobRetry[1]));
  if (path === "/api/settings/email" && method === "GET") return emailSettings(env);
  if (path === "/api/settings/email" && method === "PUT") return saveEmailSettings(db, await readBody(request));
  if (path === "/api/settings/session" && method === "PUT") {
    const b = await readBody(request);
    const mins = sessionMinutes(b.minutes);
    await putSetting(db, "SESSION_TIMEOUT_MINUTES", mins);
    return json({ ok: true, minutes: mins });
  }
  return json({ ok: false, message: "Not found" }, 404);
}
async function saveCompany(db, b) {
  const errors = [];
  const name = String(b.name || "").trim();
  const address = String(b.address || "").trim();
  if (!name) errors.push("Company name is required.");
  if (!address) errors.push("Address is required.");
  if (b.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)) errors.push("Email is not a valid address.");
  if (b.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(b.pan).toUpperCase())) errors.push("PAN must look like ABCDE1234F.");
  if (b.tan && !/^[A-Z]{4}[0-9]{5}[A-Z]$/.test(String(b.tan).toUpperCase())) errors.push("TAN must look like ABCD12345E.");
  if (errors.length) return json({ ok: false, message: errors[0], errors }, 400);
  await db.prepare(`UPDATE company SET name=?, address=?, phone=?, email=?, pan=?, tan=?, gstin=?, pf_code=?, esic_code=? WHERE id=1`).bind(
    name,
    address,
    String(b.phone || ""),
    String(b.email || ""),
    String(b.pan || "").toUpperCase(),
    String(b.tan || "").toUpperCase(),
    String(b.gstin || "").toUpperCase(),
    String(b.pfCode || ""),
    String(b.esicCode || "")
  ).run();
  return json({ ok: true, message: "Company details saved.", company: await companyRow(db) });
}
async function addMaster(db, b) {
  const kind = String(b.kind || "").toUpperCase();
  const name = String(b.name || "").replace(/\s+/g, " ").trim();
  if (!kind || !name) return json({ ok: false, message: "Kind and name are required." }, 400);
  const attribute = kind === "EMP_STATUS" ? String(b.attribute || "ACTIVE").toUpperCase() === "EXITED" ? "EXITED" : "ACTIVE" : "";
  try {
    await db.prepare("INSERT INTO masters (kind, name, attribute, active) VALUES (?, ?, ?, 1)").bind(kind, name, attribute).run();
  } catch (err) {
    return json({ ok: false, message: name + " already exists." }, 400);
  }
  return json({ ok: true, message: "Added " + name + "." });
}
async function setMasterActive(db, b) {
  const active = b.active ? 1 : 0;
  const res = await db.prepare("UPDATE masters SET active = ? WHERE kind = ? AND name = ?").bind(active, String(b.kind || ""), String(b.name || "")).run();
  if (!res.meta?.changes) return json({ ok: false, message: "Master not found." }, 404);
  return json({ ok: true, active: !!active });
}
async function createHead(db, b) {
  const bundle = await loadBundle(db);
  const series = String(b.series || "").toUpperCase();
  const name = String(b.name || "").replace(/\s+/g, " ").trim();
  const headType = b.headType === "Miscellaneous" ? "Miscellaneous" : "Fixed";
  if (!["E", "D", "C"].includes(series)) return json({ ok: false, message: "Series must be E, D or C." }, 400);
  if (!name) return json({ ok: false, message: "Name is required." }, 400);
  const norm = normName(name);
  if (bundle.heads.some((h) => normName(h.name) === norm)) {
    return json({ ok: false, message: "A pay head with that name already exists." }, 400);
  }
  const warnings = [];
  bundle.heads.forEach((h) => {
    const n = normName(h.name);
    if (n && (n.includes(norm) || norm.includes(n))) warnings.push("Similar to " + h.code + " " + h.name + ".");
  });
  const code = nextHeadCode(series, bundle.heads.map((h) => h.code));
  const onPayslip = series === "C" ? b.onPayslip ? 1 : 0 : b.onPayslip === false ? 0 : 1;
  await db.prepare(
    "INSERT INTO pay_heads (code, series, head_type, name, description, on_payslip, active, sort_order) VALUES (?, ?, ?, ?, ?, ?, 1, ?)"
  ).bind(code, series, headType, name, String(b.description || "").slice(0, 200), onPayslip, bundle.heads.length + 1).run();
  return json({ ok: true, code, warnings, message: "Created " + code + " " + name + "." });
}
async function setHeadActive(db, b) {
  await db.prepare("UPDATE pay_heads SET active = ? WHERE code = ?").bind(b.active ? 1 : 0, String(b.code || "").toUpperCase()).run();
  return json({ ok: true });
}
async function structuresView(db) {
  const bundle = await loadBundle(db);
  const counts = await db.prepare(`SELECT structure_code AS code, COUNT(*) AS n FROM employees GROUP BY structure_code`).all();
  const use = {};
  counts.results.forEach((r) => {
    use[r.code] = r.n;
  });
  return {
    structures: bundle.structures.map((s) => ({
      ...s,
      employees: use[s.code] || 0,
      rows: bundle.byStructure[s.code] || []
    })),
    heads: bundle.heads.filter((h) => h.series === "E" || h.series === "C" && h.code !== bundle.statutory.PF_EMPLOYER_CODE && h.code !== bundle.statutory.ESIC_EMPLOYER_CODE),
    defaultCode: bundle.defaultStructure
  };
}
async function saveStructure(db, b) {
  const bundle = await loadBundle(db);
  const headByCode = bundle.byCode;
  let code = String(b.code || "").toUpperCase();
  const name = String(b.name || "").replace(/\s+/g, " ").trim();
  const errors = [];
  if (!name) errors.push("Give the structure a name.");
  const dup = bundle.structures.find((s) => s.code !== code && normName(s.name) === normName(name));
  if (dup) errors.push('A structure called "' + dup.name + '" already exists (' + dup.code + ").");
  const rows = (b.rows || []).filter((r) => r.code).map((r) => ({
    code: String(r.code).toUpperCase(),
    basis: String(r.basis || "").toUpperCase(),
    value: String(r.basis || "").toUpperCase() === "BALANCE" ? "" : r.value,
    notes: String(r.notes || "").slice(0, 200),
    name: (headByCode[String(r.code).toUpperCase()] || {}).name || r.code
  }));
  const v = validateStructureRows(rows, headByCode, bundle.statutory);
  v.errors.forEach((m) => errors.push("This structure " + m));
  const active = b.active !== false;
  if (code === bundle.defaultStructure && !active) errors.push("The default structure cannot be deactivated.");
  if (!code) {
    let n = 0;
    bundle.structures.forEach((s) => {
      const m = /^CS(\d+)$/.exec(s.code);
      if (m) n = Math.max(n, Number(m[1]));
    });
    code = "CS" + String(n + 1).padStart(2, "0");
  } else if (!bundle.structures.some((s) => s.code === code)) errors.push("Structure " + code + " not found.");
  if (errors.length) return json({ ok: false, message: errors[0], errors, warnings: v.warnings }, 400);
  const ts = nowIso2();
  await db.batch([
    db.prepare(`INSERT INTO structures (code, name, description, active, is_default) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(code) DO UPDATE SET name=excluded.name, description=excluded.description, active=excluded.active`).bind(code, name, String(b.description || "").slice(0, 200), active ? 1 : 0, code === bundle.defaultStructure ? 1 : 0),
    db.prepare("DELETE FROM structure_rows WHERE structure_code = ?").bind(code)
  ]);
  const inserts = rows.map((r, i) => db.prepare(
    "INSERT INTO structure_rows (structure_code, code, basis, value, notes, sort_order) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(code, r.code, r.basis, r.value === "" ? "" : String(r.value), r.notes, i + 1));
  if (inserts.length) await db.batch(inserts);
  return json({ ok: true, code, warnings: v.warnings, message: "Saved " + name + " (" + code + ")." });
}
async function previewStructure(db, b) {
  const bundle = await loadBundle(db);
  const rows = (b.rows || []).filter((r2) => r2.code).map((r2) => {
    const code = String(r2.code).toUpperCase();
    const head = bundle.byCode[code] || {};
    return {
      code,
      name: head.name || code,
      basis: String(r2.basis || "").toUpperCase(),
      value: String(r2.basis || "").toUpperCase() === "BALANCE" ? "" : r2.value,
      series: head.series || "E"
    };
  });
  const v = validateStructureRows(rows, bundle.byCode, bundle.statutory);
  if (v.errors.length) return json({ ok: false, errors: v.errors }, 400);
  const cfg = { structure: rows, statutory: bundle.statutory, ptSlabs: bundle.ptSlabs, headNames: bundle.headNames, heads: bundle.heads };
  const r = computeStructureCore({ ctc: num(b.ctc), pfEligible: !!b.pfEligible, esicEligible: !!b.esicEligible }, cfg);
  return json({
    ok: !r.errors.length,
    errors: r.errors,
    warnings: r.warnings,
    earnings: r.earnings,
    deductions: r.deductions,
    employer: r.employerContrib,
    totals: r.totals
  });
}
async function saveStatutory(db, b) {
  const values = b.values || b;
  const keys = Object.keys(values);
  const numeric = ["PF_EMPLOYEE_RATE", "PF_EMPLOYER_RATE", "PF_BASIC_CEILING", "ESIC_EMPLOYEE_RATE", "ESIC_EMPLOYER_RATE", "ESIC_GROSS_LIMIT", "ROUND_DECIMALS", "EPS_EMPLOYER_RATE"];
  for (const k of keys) {
    if (numeric.includes(k) && values[k] !== "" && Number.isNaN(Number(values[k]))) {
      return json({ ok: false, message: k + ' must be a number (12, not "12%").' }, 400);
    }
  }
  const stmts = keys.map((k) => db.prepare(
    "INSERT INTO statutory (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).bind(k, String(values[k])));
  if (stmts.length) await db.batch(stmts);
  const bundle = await loadBundle(db);
  const v = validateConfig(bundleForValidate(bundle));
  return json({ ok: v.ok, message: v.ok ? "Statutory settings saved." : "Saved, but payroll setup needs fixing.", validation: v });
}
async function employeeMeta(db, url) {
  const masters = await loadMasters(db);
  const structures = await loadStructures(db);
  const current = {
    DEPARTMENT: url.searchParams.get("department") || "",
    DESIGNATION: url.searchParams.get("designation") || "",
    WORK_LOCATION: url.searchParams.get("location") || "",
    LEAVE_SCHEME: url.searchParams.get("leave") || "",
    EMP_STATUS: url.searchParams.get("status") || ""
  };
  const kinds = ["DEPARTMENT", "DESIGNATION", "WORK_LOCATION", "LEAVE_SCHEME", "EMP_STATUS", "GENDER"];
  const options = {};
  kinds.forEach((k) => {
    options[k] = masterOptions(masters, k, current[k] || "");
  });
  const curStruct = (url.searchParams.get("structure") || "").toUpperCase();
  return json({
    ok: true,
    options,
    forNew: {
      DEPARTMENT: mastersForNew(masters, "DEPARTMENT"),
      DESIGNATION: mastersForNew(masters, "DESIGNATION"),
      WORK_LOCATION: mastersForNew(masters, "WORK_LOCATION"),
      LEAVE_SCHEME: mastersForNew(masters, "LEAVE_SCHEME"),
      EMP_STATUS: mastersForNew(masters, "EMP_STATUS"),
      GENDER: mastersForNew(masters, "GENDER")
    },
    structures: structures.filter((s) => s.active || s.code === curStruct).map((s) => ({
      ...s,
      label: s.active ? s.name : s.name + " (no longer in the list)"
    })),
    defaultStructure: await setting2(db, "PAY_DEFAULT_STRUCTURE", "STD")
  });
}
async function listEmployees(db, url) {
  const q = (url.searchParams.get("q") || "").trim();
  const filter = url.searchParams.get("filter") || "active";
  const page2 = Math.max(1, Number(url.searchParams.get("page") || 1));
  const pageSize = 40;
  const counts = await db.prepare(`
    SELECT
      SUM(CASE WHEN COALESCE(m.attribute,'') != 'EXITED' THEN 1 ELSE 0 END) AS active,
      SUM(CASE WHEN m.attribute = 'EXITED' THEN 1 ELSE 0 END) AS exited,
      COUNT(*) AS total
    FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
  `).first();
  if (q) {
    const exact = await db.prepare(`
      SELECT e.*, COALESCE(m.attribute,'') AS attribute
      FROM employees e LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
      WHERE e.employee_id = ?
    `).bind(q.toUpperCase()).first();
    if (exact) {
      return json({ ok: true, items: [mapEmp(exact)], total: 1, page: 1, pageSize, counts });
    }
  }
  const like = "%" + q.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
  const where = `
    FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    WHERE (
      ? = '' OR e.employee_id LIKE ? ESCAPE '\\' OR e.name LIKE ? ESCAPE '\\'
      OR e.department LIKE ? ESCAPE '\\' OR e.mobile LIKE ? ESCAPE '\\' OR e.pan LIKE ? ESCAPE '\\'
    )
    AND (
      ? = 'all'
      OR (? = 'active' AND COALESCE(m.attribute,'') != 'EXITED')
      OR (? = 'exited' AND m.attribute = 'EXITED')
    )
  `;
  const binds = [q, like, like, like, like, like, filter, filter, filter];
  const totalRow = await db.prepare("SELECT COUNT(*) AS n " + where).bind(...binds).first();
  const rows = await db.prepare(
    "SELECT e.*, COALESCE(m.attribute,'') AS attribute " + where + " ORDER BY e.employee_id LIMIT ? OFFSET ?"
  ).bind(...binds, pageSize, (page2 - 1) * pageSize).all();
  return json({
    ok: true,
    items: rows.results.map(mapEmp),
    total: Number(totalRow.n) || 0,
    page: page2,
    pageSize,
    counts
  });
}
async function getEmployee(db, id) {
  const row = await db.prepare(`
    SELECT e.*, COALESCE(m.attribute,'') AS attribute FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    WHERE e.employee_id = ?
  `).bind(id.toUpperCase()).first();
  if (!row) return json({ ok: false, message: "Employee not found." }, 404);
  return json({ ok: true, employee: mapEmp(row) });
}
async function createEmployee(db, b) {
  const v = await validateForSave(db, b, "");
  if (v.errors.length) return json({ ok: false, message: v.errors[0], errors: v.errors, warnings: v.warnings }, 400);
  const [id] = await allocateIds(db, 1);
  const ts = nowIso2();
  await db.prepare(EMP_INSERT).bind(...empBinds(id, b, ts)).run();
  return json({ ok: true, employeeId: id, warnings: v.warnings, message: "Added " + id + "." });
}
async function updateEmployee(db, id, b) {
  id = id.toUpperCase();
  const prev = await db.prepare("SELECT created_at FROM employees WHERE employee_id = ?").bind(id).first();
  if (!prev) return json({ ok: false, message: "Employee not found." }, 404);
  const v = await validateForSave(db, b, id);
  if (v.errors.length) return json({ ok: false, message: v.errors[0], errors: v.errors, warnings: v.warnings }, 400);
  const ts = nowIso2();
  await db.prepare(`UPDATE employees SET
    name=?, designation=?, department=?, work_location=?, leave_scheme=?, emp_status=?,
    date_of_joining=?, date_of_birth=?, date_of_confirmation=?, date_of_leaving=?, reason_for_leaving=?,
    mobile=?, email=?, pan=?, aadhaar=?, gender=?, ctc=?, pf_eligible=?, esic_eligible=?, structure_code=?,
    uan=?, esic_ip=?, bank_name=?, account_no=?, ifsc=?, reporting_manager=?, updated_at=?
    WHERE employee_id=?`).bind(
    b.name.trim(),
    b.designation,
    b.department,
    b.workLocation,
    b.leaveScheme,
    b.empStatus,
    b.dateOfJoining,
    b.dateOfBirth,
    b.dateOfConfirmation || "",
    b.dateOfLeaving || "",
    b.reasonForLeaving || "",
    b.mobile,
    b.email || "",
    (b.pan || "").toUpperCase(),
    b.aadhaar || "",
    b.gender || "",
    num(b.ctc),
    b.pfEligible ? 1 : 0,
    b.esicEligible ? 1 : 0,
    (b.structureCode || "STD").toUpperCase(),
    b.uan || "",
    b.esicIp || "",
    b.bankName || "",
    b.accountNo || "",
    (b.ifsc || "").toUpperCase(),
    (b.reportingManager || "").toUpperCase(),
    ts,
    id
  ).run();
  return json({ ok: true, employeeId: id, warnings: v.warnings, message: "Saved " + id + "." });
}
async function importPreview(db, b) {
  const parsed = csvObjects(b.csv || "");
  if (parsed.error) return json({ ok: false, message: parsed.error }, 400);
  const slice = parsed.records.slice(0, 300);
  const out = [];
  for (const rec of slice) {
    const emp = recordToEmployee(rec);
    const v = await validateForSave(db, emp, "");
    out.push({ line: rec._line, ok: v.errors.length === 0, errors: v.errors, warnings: v.warnings, name: emp.name });
  }
  const ready = out.filter((r) => r.ok).length;
  return json({
    ok: true,
    rows: out,
    ready,
    blocked: out.length - ready,
    truncated: parsed.records.length > 300,
    message: ready + " ready, " + (out.length - ready) + " with errors."
  });
}
async function importApply(db, b) {
  const parsed = csvObjects(b.csv || "");
  if (parsed.error) return json({ ok: false, message: parsed.error }, 400);
  const start = Number(b.startLine) || 0;
  const pending = [];
  let lastLine = start;
  for (const rec of parsed.records) {
    if (rec._line < start) continue;
    const emp = recordToEmployee(rec);
    const v = await validateForSave(db, emp, "");
    if (v.errors.length) return json({ ok: false, message: "Nothing imported \u2014 row " + rec._line + ": " + v.errors[0], errors: v.errors }, 400);
    pending.push(emp);
    lastLine = rec._line;
    if (pending.length >= 25) break;
  }
  if (!pending.length) return json({ ok: true, inserted: 0, more: false, message: "Nothing to import." });
  const ids = await allocateIds(db, pending.length);
  const ts = nowIso2();
  const stmts = pending.map((emp, i) => db.prepare(EMP_INSERT).bind(...empBinds(ids[i], emp, ts)));
  await db.batch(stmts);
  const more = parsed.records.some((r) => r._line > lastLine);
  return json({
    ok: true,
    inserted: ids.length,
    ids,
    more,
    nextLine: lastLine + 1,
    message: "Imported " + ids.length + " employees: " + ids[0] + (ids.length > 1 ? " to " + ids[ids.length - 1] : "") + "."
  });
}
async function synthetic(db, b) {
  const count = Math.max(0, Math.min(25, Number(b.count) || 0));
  if (!count) return json({ ok: false, message: "count must be 1 to 25 per call." }, 400);
  const masters = await loadMasters(db);
  const departments = masters.filter((m) => m.kind === "DEPARTMENT" && m.active).map((m) => m.name);
  const prefix = await setting2(db, "EMP_ID_PREFIX", "DRM");
  const pad = Number(await setting2(db, "EMP_ID_PAD_WIDTH", "3")) || 3;
  const ids = await allocateIds(db, count);
  const ts = nowIso2();
  const stmts = [];
  ids.forEach((id) => {
    const seq = Number(id.split("-").pop());
    const emp = buildSyntheticEmployee(seq, { prefix, pad, departments, dateOfJoining: b.dateOfJoining || "2024-04-01" });
    stmts.push(db.prepare(EMP_INSERT).bind(...empBinds(id, emp, ts)));
  });
  await db.batch(stmts);
  return json({ ok: true, inserted: ids.length, ids, message: "Added " + ids.length + " synthetic employees." });
}
async function listRuns(db) {
  const rows = await db.prepare("SELECT * FROM runs ORDER BY year DESC, month DESC").all();
  const items = [];
  for (const r of rows.results) {
    const s = await summary(db, r.run_id);
    items.push(publicRun(r, s));
  }
  return json({ ok: true, runs: items });
}
function publicRun(r, s) {
  return {
    runId: r.run_id,
    month: r.month,
    year: r.year,
    period: r.period,
    status: r.status,
    totalDays: r.total_days,
    reopenCount: r.reopen_count,
    reopenedAt: r.reopened_at,
    grossBeforeReopen: r.gross_before_reopen,
    finalizedAt: r.finalized_at,
    generatedAt: r.generated_at,
    employees: s.employees,
    gross: s.gross,
    deductions: s.deductions,
    netPayable: s.netPayable,
    hold: s.hold,
    employerCost: s.employerCost,
    errors: s.errors
  };
}
async function openRun(db, b) {
  const month = Number(b.month);
  const year = Number(b.year);
  if (!(month >= 1 && month <= 12)) return json({ ok: false, message: "Month must be 1-12." }, 400);
  if (!(year >= 2e3 && year <= 2100)) return json({ ok: false, message: "Year looks wrong." }, 400);
  const den = denominatorFor(month, year, b.days === void 0 || b.days === "" ? "" : b.days);
  if (den.error) return json({ ok: false, message: den.error }, 400);
  const bundle = await loadBundle(db);
  const v = validateConfig(bundleForValidate(bundle));
  if (!v.ok) return json({ ok: false, message: "Payroll setup needs fixing.", errors: v.errors, warnings: v.warnings }, 400);
  const id = runId(month, year);
  const existing = await getRun(db, id);
  if (existing && existing.status === "Finalized") {
    return json({ ok: false, message: id + " is finalized. Reopen it before generating again." }, 400);
  }
  const bounds = monthPad(month, year);
  if (existing && b.regenerate) {
    await db.batch([
      db.prepare("DELETE FROM run_lines WHERE run_id = ?").bind(id),
      db.prepare("DELETE FROM register WHERE run_id = ?").bind(id),
      db.prepare("UPDATE runs SET total_days = ?, period = ?, generated_at = ? WHERE run_id = ?").bind(den.days, periodLabel(month, year), nowIso2(), id)
    ]);
  } else if (!existing) {
    await db.prepare(
      "INSERT INTO runs (run_id, month, year, period, status, total_days, reopen_count, reopened_at, generated_at, finalized_at) VALUES (?, ?, ?, ?, 'Draft', ?, 0, '', ?, '')"
    ).bind(id, month, year, periodLabel(month, year), den.days, nowIso2()).run();
  }
  const pending = await db.prepare(`
    SELECT COUNT(*) AS n FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    LEFT JOIN run_lines l ON l.run_id = ? AND l.employee_id = e.employee_id
    WHERE l.employee_id IS NULL AND ${ELIGIBLE}
  `).bind(id, bounds.end, bounds.start).first();
  const s = await summary(db, id);
  return json({
    ok: true,
    runId: id,
    period: periodLabel(month, year),
    totalDays: den.days,
    pending: Number(pending.n) || 0,
    chunk: CHUNK,
    totals: s,
    warnings: v.warnings,
    message: "Generating " + periodLabel(month, year) + " (" + den.days + "-day month)."
  });
}
async function computeChunk(db, runId2, b) {
  const run = await getRun(db, runId2);
  if (!run) return json({ ok: false, message: "Run not found." }, 404);
  if (run.status === "Finalized") return json({ ok: false, message: "This month is finalized." }, 400);
  const limit = Math.max(1, Math.min(CHUNK, Number(b.limit) || CHUNK));
  const bounds = monthPad(run.month, run.year);
  const rows = await db.prepare(`
    SELECT e.*, COALESCE(m.attribute,'') AS attribute
    FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    LEFT JOIN run_lines l ON l.run_id = ? AND l.employee_id = e.employee_id
    WHERE l.employee_id IS NULL AND ${ELIGIBLE}
    ORDER BY e.employee_id LIMIT ?
  `).bind(runId2, bounds.end, bounds.start, limit).all();
  const bundle = await loadBundle(db);
  await computeRows(db, run, bundle, rows.results.map((r) => ({ ...r, payable_days: run.total_days, hold: 0 })));
  const pending = await db.prepare(`
    SELECT COUNT(*) AS n FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    LEFT JOIN run_lines l ON l.run_id = ? AND l.employee_id = e.employee_id
    WHERE l.employee_id IS NULL AND ${ELIGIBLE}
  `).bind(runId2, bounds.end, bounds.start).first();
  const s = await summary(db, runId2);
  const left = Number(pending.n) || 0;
  return json({
    ok: true,
    processed: rows.results.length,
    pending: left,
    done: left === 0,
    totals: s,
    message: left === 0 ? "Generated " + run.period + " (" + run.total_days + "-day month) \u2014 " + s.employees + " employees, gross " + s.gross + "." : "Computed " + rows.results.length + ". " + left + " still to do."
  });
}
async function runDetail(db, runId2, url) {
  const run = await getRun(db, runId2);
  if (!run) return json({ ok: false, message: "Run not found." }, 404);
  const page2 = Math.max(1, Number(url.searchParams.get("page") || 1));
  const pageSize = 25;
  const s = await summary(db, runId2);
  const lines = await db.prepare(`
    SELECT employee_id, name, emp_status, ctc, structure_code, payable_days, hold, gross, deductions,
      net_pay, net_payable, employer_cost, warnings, errors, line_status
    FROM run_lines WHERE run_id = ? ORDER BY employee_id LIMIT ? OFFSET ?
  `).bind(runId2, pageSize, (page2 - 1) * pageSize).all();
  const ids = lines.results.map((l) => l.employee_id);
  const extras = await extrasFor(db, runId2, ids);
  const bundle = await loadBundle(db);
  const miscHeads = bundle.heads.filter((h) => h.active && h.headType === "Miscellaneous" && (h.series === "E" || h.series === "D"));
  return json({
    ok: true,
    run: publicRun(run, s),
    page: page2,
    pageSize,
    total: s.employees,
    miscHeads: miscHeads.map((h) => ({ code: h.code, name: h.name, series: h.series })),
    lines: lines.results.map((l) => ({
      employeeId: l.employee_id,
      name: l.name,
      empStatus: l.emp_status,
      ctc: l.ctc,
      structureCode: l.structure_code,
      payableDays: l.payable_days,
      hold: l.hold,
      gross: l.gross,
      deductions: l.deductions,
      netPay: l.net_pay,
      netPayable: l.net_payable,
      employerCost: l.employer_cost,
      warnings: l.warnings,
      errors: l.errors,
      lineStatus: l.line_status,
      extras: extras[l.employee_id] || []
    }))
  });
}
async function saveLines(db, runId2, b) {
  const run = await getRun(db, runId2);
  if (!run) return json({ ok: false, message: "Run not found." }, 404);
  if (run.status === "Finalized") return json({ ok: false, message: runId2 + " is finalized. It cannot be changed." }, 400);
  const edits = (b.lines || []).slice(0, CHUNK);
  const bundle = await loadBundle(db);
  const miscHeads = {};
  bundle.heads.forEach((h) => {
    if (h.active && h.headType === "Miscellaneous" && (h.series === "E" || h.series === "D")) miscHeads[h.code] = h;
  });
  let capped = false;
  for (const edit of edits) {
    const id = String(edit.employeeId || "").toUpperCase();
    const row = await db.prepare(`
      SELECT e.*, COALESCE(m.attribute,'') AS attribute FROM employees e
      LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
      WHERE e.employee_id = ?
    `).bind(id).first();
    const line = await db.prepare("SELECT payable_days, hold FROM run_lines WHERE run_id = ? AND employee_id = ?").bind(runId2, id).first();
    if (!row || !line) return json({ ok: false, message: id + " is not in this payroll month." }, 400);
    let pd = edit.payableDays === void 0 ? line.payable_days : Number(edit.payableDays);
    let hold = edit.hold === void 0 ? line.hold : Number(edit.hold);
    if (Number.isNaN(pd) || pd < 0) return json({ ok: false, message: id + ": payable days must be a number of 0 or more." }, 400);
    if (pd > run.total_days) {
      pd = run.total_days;
      capped = true;
    }
    if (Number.isNaN(hold) || hold < 0) return json({ ok: false, message: id + ": hold must be a number of 0 or more." }, 400);
    if (edit.extras) {
      const cleaned = cleanExtras(edit.extras, miscHeads);
      if (cleaned.errors.length) return json({ ok: false, message: cleaned.errors[0], errors: cleaned.errors }, 400);
      await db.prepare("DELETE FROM run_extras WHERE run_id = ? AND employee_id = ?").bind(runId2, id).run();
      if (cleaned.clean.length) {
        await db.batch(cleaned.clean.map((c) => db.prepare(
          "INSERT INTO run_extras (run_id, employee_id, code, amount) VALUES (?, ?, ?, ?)"
        ).bind(runId2, id, c.code, c.amount)));
      }
    }
    await computeRows(db, run, bundle, [{ ...row, payable_days: pd, hold }]);
  }
  const s = await summary(db, runId2);
  return json({
    ok: true,
    totals: s,
    message: "Saved " + edits.length + " row" + (edits.length === 1 ? "" : "s") + "." + (capped ? " Payable days were capped at " + run.total_days + "." : "")
  });
}
async function pendingEligible(db, run) {
  const bounds = monthPad(run.month, run.year);
  const row = await db.prepare(`
    SELECT COUNT(*) AS n FROM employees e
    LEFT JOIN masters m ON m.kind = 'EMP_STATUS' AND m.name = e.emp_status
    LEFT JOIN run_lines l ON l.run_id = ? AND l.employee_id = e.employee_id
    WHERE l.employee_id IS NULL AND ${ELIGIBLE}
  `).bind(run.run_id, bounds.end, bounds.start).first();
  return Number(row.n) || 0;
}
async function finalizeRun(db, runId2) {
  const run = await getRun(db, runId2);
  if (!run) return json({ ok: false, message: "Run not found." }, 404);
  if (run.status === "Finalized") return json({ ok: true, message: run.period + " is already finalized." });
  const bundle = await loadBundle(db);
  const v = validateConfig(bundleForValidate(bundle));
  if (!v.ok) return json({ ok: false, message: "Payroll setup needs fixing.", errors: v.errors }, 400);
  const left = await pendingEligible(db, run);
  if (left) return json({ ok: false, message: "Compute has not finished \u2014 " + left + " employee(s) are still pending." }, 400);
  const s = await summary(db, runId2);
  if (s.errors) {
    const badRows = await db.prepare(
      "SELECT employee_id, errors FROM run_lines WHERE run_id = ? AND errors != '' LIMIT 8"
    ).bind(runId2).all();
    return json({
      ok: false,
      message: "Cannot finalize \u2014 " + s.errors + " employee(s) have errors.",
      errors: badRows.results.map((r) => r.employee_id + ": " + r.errors)
    }, 400);
  }
  const ts = nowIso2();
  await db.batch([
    db.prepare("UPDATE runs SET status = 'Finalized', finalized_at = ? WHERE run_id = ?").bind(ts, runId2),
    db.prepare("UPDATE run_lines SET line_status = 'Finalized' WHERE run_id = ?").bind(runId2)
  ]);
  return json({ ok: true, totals: s, message: run.period + " finalized and frozen. " + s.employees + " employees, net payable " + s.netPayable + "." });
}
async function reopenRun(db, runId2, b) {
  if (String(b.phrase || "") !== "REOPEN") return json({ ok: false, message: "Not reopened. Type REOPEN to confirm." }, 400);
  const run = await getRun(db, runId2);
  if (!run) return json({ ok: false, message: "Run not found." }, 404);
  if (run.status !== "Finalized") return json({ ok: false, message: "Only a finalized month can be reopened." }, 400);
  const s = await summary(db, runId2);
  await db.batch([
    db.prepare(`UPDATE runs SET status = 'Draft', reopen_count = reopen_count + 1, reopened_at = ?, gross_before_reopen = ? WHERE run_id = ?`).bind(nowIso2(), s.gross, runId2),
    db.prepare("UPDATE run_lines SET line_status = CASE WHEN errors = '' THEN 'Draft' ELSE 'Error' END WHERE run_id = ?").bind(runId2)
  ]);
  const after = await summary(db, runId2);
  return json({
    ok: true,
    totals: after,
    message: run.period + " is a draft again. Reissue payslips after you finalize. List gross and detail gross both read " + after.gross + "."
  });
}
async function slip(db, runId2, employeeId) {
  const run = await getRun(db, runId2);
  if (!run) return json({ ok: false, message: "Run not found." }, 404);
  const line = await db.prepare("SELECT * FROM run_lines WHERE run_id = ? AND employee_id = ?").bind(runId2, employeeId.toUpperCase()).first();
  if (!line) return json({ ok: false, message: "Employee is not in this month." }, 404);
  const company = await companyRow(db);
  const snap = JSON.parse(line.snapshot || "{}");
  const fyStart = Number(await setting2(db, "FY_START_MONTH", "4")) || 4;
  const priors = priorRunIds(run.year, run.month, fyStart);
  let reg = [];
  let sums = [];
  if (priors.length) {
    const ph = priors.map(() => "?").join(",");
    const fin = await db.prepare(`SELECT run_id, period FROM runs WHERE status = 'Finalized' AND run_id IN (${ph}) ORDER BY run_id`).bind(...priors).all();
    const ids = fin.results.map((r) => r.run_id);
    if (ids.length) {
      const ph2 = ids.map(() => "?").join(",");
      reg = (await db.prepare(`SELECT code, series, amount, run_id FROM register WHERE employee_id = ? AND run_id IN (${ph2})`).bind(line.employee_id, ...ids).all()).results;
      const lineRows = await db.prepare(`SELECT run_id, gross, deductions, net_payable FROM run_lines WHERE employee_id = ? AND run_id IN (${ph2})`).bind(line.employee_id, ...ids).all();
      const periodOf = {};
      fin.results.forEach((r) => {
        periodOf[r.run_id] = r.period;
      });
      sums = lineRows.results.map((r) => ({
        gross: r.gross,
        deductions: r.deductions,
        netPayable: r.net_payable,
        period: periodOf[r.run_id] || ""
      }));
    }
  }
  const current = {
    earnings: snap.earnings || [],
    deductions: snap.deductions || [],
    totals: snap.totals || { grossEarnings: line.gross, totalDeductions: line.deductions, netPayable: line.net_payable },
    period: run.period
  };
  const ytd = sumYtd(reg, sums, current, fyFor(run.year, run.month, fyStart));
  const view = buildSlip({
    period: run.period,
    status: run.status,
    company,
    ytd,
    employee: {
      employeeId: line.employee_id,
      name: line.name,
      designation: line.designation,
      department: line.department,
      dateOfJoining: line.doj,
      workLocation: line.location,
      pan: line.pan,
      uan: line.uan,
      esicIp: line.esic_ip || "",
      bankName: line.bank_name,
      accountNo: line.account_no
    },
    earnings: snap.earnings || [],
    deductions: snap.deductions || [],
    totals: snap.totals || {}
  });
  view.ctc = line.ctc;
  view.empStatus = line.emp_status;
  view.wordsCheck = amountInWords(view.totals.netPayable);
  return json({ ok: true, slip: view });
}
async function paste(db, runId2, mode, b) {
  const run = await getRun(db, runId2);
  if (!run) return json({ ok: false, message: "Run not found." }, 404);
  if (run.status === "Finalized") return json({ ok: false, message: runId2 + " is finalized. It cannot be changed." }, 400);
  const parsed = parsePaste(b.text || "");
  if (parsed.error) return json({ ok: false, message: parsed.error, errors: [parsed.error] }, 400);
  const lines = await db.prepare("SELECT employee_id, name, payable_days, hold FROM run_lines WHERE run_id = ?").bind(runId2).all();
  const lineObjs = lines.results.map((l) => ({ employeeId: l.employee_id, name: l.name, payableDays: l.payable_days, hold: l.hold }));
  const bundle = await loadBundle(db);
  const miscHeads = {};
  bundle.heads.forEach((h) => {
    if (h.active && h.headType === "Miscellaneous" && (h.series === "E" || h.series === "D")) miscHeads[h.code] = h;
  });
  const current = {};
  const ex = await db.prepare("SELECT employee_id, code, amount FROM run_extras WHERE run_id = ?").bind(runId2).all();
  ex.results.forEach((r) => {
    (current[r.employee_id] = current[r.employee_id] || []).push({ code: r.code, amount: r.amount });
  });
  const v = validatePaste(parsed, lineObjs, current, miscHeads, run.total_days);
  if (v.errors.length) return json({ ok: false, message: v.errors[0], errors: v.errors, layout: parsed.layout }, 400);
  if (mode === "preview") return json({ ok: true, layout: parsed.layout, changes: v.changes, errors: [] });
  const slice = v.changes.slice(0, CHUNK);
  if (parsed.layout === "attendance") {
    await saveLines(db, runId2, { lines: slice.map((c) => ({ employeeId: c.employeeId, payableDays: c.payableDays, hold: c.hold })) });
  } else {
    const byEmp = {};
    slice.forEach((c) => {
      (byEmp[c.employeeId] = byEmp[c.employeeId] || []).push(c);
    });
    for (const emp of Object.keys(byEmp)) {
      const merged = (current[emp] || []).map((x) => ({ ...x }));
      byEmp[emp].forEach((c) => {
        const i = merged.findIndex((x) => x.code === c.code);
        if (c.amount > 0) {
          if (i >= 0) merged[i].amount = c.amount;
          else merged.push({ code: c.code, amount: c.amount });
        } else if (i >= 0) merged.splice(i, 1);
      });
      await saveLines(db, runId2, { lines: [{ employeeId: emp, extras: merged }] });
    }
  }
  const s = await summary(db, runId2);
  return json({
    ok: true,
    applied: slice.length,
    remaining: v.changes.length - slice.length,
    totals: s,
    message: "Applied " + slice.length + " change(s)."
  });
}
async function emailSettings(env) {
  const db = env.DB;
  const mode = await setting2(db, "EMAIL_MODE", "test") === "production" ? "production" : "test";
  const cap = Number(await setting2(db, "TEST_EMAIL_CAP", "100"));
  const sent = Number((await db.prepare("SELECT test_sent FROM email_counter WHERE id = 1").first()).test_sent) || 0;
  const dailyLimit = Number(await setting2(db, "EMAIL_DAILY_LIMIT", "500")) || 500;
  return json({
    ok: true,
    mode,
    cap,
    sent,
    dailyLimit,
    testEmail: env.TEST_EMAIL || TEST_EMAIL_DEFAULT2,
    productionPhrase: PRODUCE,
    note: "Test mode replaces every recipient. Production stays off until you type the confirmation phrase. The daily send limit (default 500) is the Gmail account cap, separate from the lifetime test cap."
  });
}
async function saveEmailSettings(db, b) {
  if (b.cap !== void 0) {
    const cap = Math.max(0, Math.min(1e5, Number(b.cap)));
    if (Number.isNaN(cap)) return json({ ok: false, message: "Cap must be a number." }, 400);
    await putSetting(db, "TEST_EMAIL_CAP", cap);
  }
  if (b.dailyLimit !== void 0) {
    const daily = Math.max(1, Math.min(2e3, Number(b.dailyLimit)));
    if (Number.isNaN(daily)) return json({ ok: false, message: "Daily limit must be a number." }, 400);
    await putSetting(db, "EMAIL_DAILY_LIMIT", daily);
  }
  if (b.minutes !== void 0) await putSetting(db, "SESSION_TIMEOUT_MINUTES", sessionMinutes(b.minutes));
  if (b.mode) {
    const mode = b.mode === "production" ? "production" : "test";
    const phrase = String(b.phrase || "");
    if (mode === "production" && phrase !== PRODUCE) {
      return json({ ok: false, message: "Production email stays off. Type " + PRODUCE + " to confirm." }, 400);
    }
    if (mode === "test" && phrase !== DISABLE && phrase !== "") {
      return json({ ok: false, message: "To leave production, type " + DISABLE + "." }, 400);
    }
    if (mode === "test" && await setting2(db, "EMAIL_MODE", "test") === "production" && phrase !== DISABLE) {
      return json({ ok: false, message: "Type " + DISABLE + " to turn production email off." }, 400);
    }
    await putSetting(db, "EMAIL_MODE", mode);
  }
  return json({
    ok: true,
    mode: await setting2(db, "EMAIL_MODE", "test"),
    cap: Number(await setting2(db, "TEST_EMAIL_CAP", "100")),
    dailyLimit: Number(await setting2(db, "EMAIL_DAILY_LIMIT", "500"))
  });
}
async function ensureMonthFolder(env, folderPath) {
  try {
    const res = await fetch(env.RELAY_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret: env.RELAY_SECRET, action: "ensureFolder", folderPath })
    });
    const data = await res.json().catch(() => ({}));
    return data && data.ok && data.folderId ? String(data.folderId) : "";
  } catch (err) {
    return "";
  }
}
async function createJob(request, env, runId2, b) {
  const db = env.DB;
  await ensureJobSchema(db);
  const run = await getRun(db, runId2);
  if (!run) return json({ ok: false, message: "Run not found." }, 404);
  if (run.status !== "Finalized") {
    return json({ ok: false, message: "Payslip files are made only from a finalized month. Finalize the month first." }, 400);
  }
  const limit = b.limit === void 0 || b.limit === null || b.limit === "" ? null : Math.max(1, Number(b.limit));
  const shards = Math.max(1, Math.min(25, Number(b.shards) || 4));
  const sendEmail = !!b.sendEmail;
  const lines = await db.prepare("SELECT employee_id FROM run_lines WHERE run_id = ? ORDER BY employee_id").bind(runId2).all();
  let ids = lines.results.map((r) => r.employee_id);
  if (limit) ids = ids.slice(0, limit);
  const token = randomToken();
  const jobId = "JOB-" + Date.now().toString(36) + "-" + token.slice(0, 8);
  const ts = nowIso2();
  const expires = tokenExpiresAt(ts);
  await db.prepare(`INSERT INTO jobs (
      job_id, run_id, kind, status, token_hash, send_email, limit_n, test_override, shards, with_ytd,
      dispatch_error, token_expires_at, finished_at, created_at, updated_at
    ) VALUES (?, ?, 'payslip', 'running', ?, ?, ?, ?, ?, ?, '', ?, '', ?, ?)`).bind(
    jobId,
    runId2,
    await sha2562(token),
    sendEmail ? 1 : 0,
    limit,
    String(b.testOverride || ""),
    shards,
    b.withYtd ? 1 : 0,
    expires,
    ts,
    ts
  ).run();
  const existing = await db.prepare(
    "SELECT employee_id, status, emailed_at, drive_file_id FROM job_items WHERE run_id = ? AND kind = 'payslip'"
  ).bind(runId2).all();
  const have = {};
  existing.results.forEach((r) => {
    have[r.employee_id] = r;
  });
  const planned = ids.map((id) => {
    const prev = have[id];
    const stale = !!(prev && prev.status === "emailed" && run.finalized_at && prev.emailed_at && prev.emailed_at < run.finalized_at);
    return {
      id,
      exists: !!prev,
      status: prev ? prev.status : "",
      driveFileId: prev ? prev.drive_file_id || "" : "",
      stale,
      prev
    };
  });
  const plan = planJobQueue(planned, { sendEmail });
  const stmts = [];
  for (const row of plan.queued) {
    if (!row.exists) {
      stmts.push(db.prepare(`INSERT INTO job_items (job_id, run_id, employee_id, kind, status, attempts, last_error, drive_file_id, created_at, updated_at)
        VALUES (?, ?, ?, 'payslip', 'pending', 0, '', '', ?, ?)`).bind(jobId, runId2, row.id, ts, ts));
    } else {
      const status = row.stale ? "pending" : row.status === "failed" ? "pending" : row.status;
      const drive = row.stale ? "" : row.driveFileId;
      stmts.push(db.prepare(`UPDATE job_items SET job_id = ?, status = ?, drive_file_id = ?, updated_at = ?, last_error = ''
        WHERE run_id = ? AND employee_id = ? AND kind = 'payslip'`).bind(jobId, status === "emailed" ? "pending" : status, drive, ts, runId2, row.id));
    }
  }
  for (let i = 0; i < stmts.length; i += 40) await db.batch(stmts.slice(i, i + 40));
  const queued = plan.queued.length;
  if (!queued) {
    await db.prepare(`UPDATE jobs SET status = 'done', token_hash = '', finished_at = ?, updated_at = ? WHERE job_id = ?`).bind(ts, ts, jobId).run();
    return json({
      ok: true,
      jobId,
      queued: 0,
      shards,
      dispatched: false,
      dispatchError: "",
      message: plan.message
    });
  }
  let folderId = "";
  if (env.RELAY_URL && env.RELAY_SECRET) {
    folderId = await ensureMonthFolder(env, folderPathFor(runId2, run.period));
    if (folderId) {
      await db.prepare("UPDATE jobs SET folder_id = ? WHERE job_id = ?").bind(folderId, jobId).run();
    }
  }
  const wantGithub = b.dispatcher === "github";
  const dispatch = wantGithub && b.dispatch !== false;
  let dispatched = false;
  let dispatchError = "";
  if (dispatch && env.GH_TOKEN) {
    const workerUrl = new URL(request.url).origin;
    const gh = await fetch("https://api.github.com/repos/" + GH_REPO + "/actions/workflows/payslips.yml/dispatches", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + env.GH_TOKEN,
        Accept: "application/vnd.github+json",
        "User-Agent": "dream-payroll",
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        ref: env.GH_REF || "main",
        inputs: { job_id: jobId, job_token: token, worker_url: workerUrl, shards: String(shards) }
      })
    });
    if (gh.status === 204) dispatched = true;
    else dispatchError = gh.status + " " + (await gh.text()).slice(0, 240);
  } else if (dispatch && !env.GH_TOKEN) {
    dispatchError = "GH_TOKEN is not set, so the workflow was not started.";
  }
  if (dispatchError) {
    await db.prepare("UPDATE jobs SET dispatch_error = ?, updated_at = ? WHERE job_id = ?").bind(dispatchError, nowIso2(), jobId).run();
  }
  const payload = {
    ok: true,
    jobId,
    queued,
    shards,
    dispatched,
    dispatchError,
    message: "Job " + jobId + " queued for " + queued + " employee(s).",
    folderId
  };
  if (!dispatched) payload.runnerToken = token;
  return json(payload);
}
async function jobProgress(db, jobId) {
  const job = await db.prepare("SELECT job_id, run_id, status, send_email, shards, with_ytd, dispatch_error, created_at, updated_at, limit_n FROM jobs WHERE job_id = ?").bind(jobId).first();
  if (!job) return json({ ok: false, message: "Job not found." }, 404);
  const counts = await db.prepare("SELECT status, COUNT(*) AS n FROM job_items WHERE job_id = ? GROUP BY status").bind(jobId).all();
  const runCounts = await db.prepare("SELECT status, COUNT(*) AS n FROM job_items WHERE run_id = ? AND kind = 'payslip' GROUP BY status").bind(job.run_id).all();
  const metrics = await db.prepare("SELECT shard, payload, created_at FROM job_metrics WHERE job_id = ? ORDER BY shard").bind(jobId).all();
  const logs = await db.prepare("SELECT at, shard, message FROM job_logs WHERE job_id = ? ORDER BY id DESC LIMIT 80").bind(jobId).all();
  const map = (rows) => {
    const o = {};
    rows.forEach((r) => {
      o[r.status] = r.n;
    });
    return o;
  };
  return json({
    ok: true,
    job: {
      jobId: job.job_id,
      runId: job.run_id,
      sendEmail: !!job.send_email,
      shards: job.shards,
      withYtd: !!job.with_ytd,
      dispatchError: job.dispatch_error,
      createdAt: job.created_at,
      limit: job.limit_n
    },
    counts: map(counts.results),
    runCounts: map(runCounts.results),
    metrics: metrics.results.map((m) => ({ shard: m.shard, ...JSON.parse(m.payload || "{}"), at: m.created_at })),
    logs: logs.results
  });
}
async function jobItemsPage(db, jobId, url) {
  const job = await db.prepare("SELECT run_id FROM jobs WHERE job_id = ?").bind(jobId).first();
  if (!job) return json({ ok: false, message: "Job not found." }, 404);
  const page2 = Math.max(1, Number(url.searchParams.get("page") || 1));
  const pageSize = 50;
  const total = await db.prepare("SELECT COUNT(*) AS n FROM job_items WHERE run_id = ? AND kind = 'payslip'").bind(job.run_id).first();
  const rows = await db.prepare(`SELECT employee_id, status, attempts, last_error, drive_file_id, updated_at, emailed_at
    FROM job_items WHERE run_id = ? AND kind = 'payslip' ORDER BY employee_id LIMIT ? OFFSET ?`).bind(job.run_id, pageSize, (page2 - 1) * pageSize).all();
  return json({ ok: true, total: Number(total.n) || 0, page: page2, pageSize, items: rows.results });
}
async function jobCsvExport(db, jobId) {
  const job = await db.prepare("SELECT run_id FROM jobs WHERE job_id = ?").bind(jobId).first();
  if (!job) return json({ ok: false, message: "Job not found." }, 404);
  const rows = await db.prepare(`SELECT employee_id, status, attempts, last_error, drive_file_id, updated_at
    FROM job_items WHERE run_id = ? AND kind = 'payslip' ORDER BY employee_id`).bind(job.run_id).all();
  const lines = ["employee_id,status,attempts,last_error,drive_file_id,updated_at"];
  rows.results.forEach((r) => {
    lines.push([r.employee_id, r.status, r.attempts, '"' + String(r.last_error || "").replace(/"/g, '""') + '"', r.drive_file_id, r.updated_at].join(","));
  });
  return new Response(lines.join("\n") + "\n", {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="' + jobId + '-status.csv"' }
  });
}
async function dispatchJob(request, env, job, token, shards) {
  if (!env.GH_TOKEN) return "GH_TOKEN is not set, so the workflow was not started.";
  const gh = await fetch("https://api.github.com/repos/" + GH_REPO + "/actions/workflows/payslips.yml/dispatches", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + env.GH_TOKEN,
      Accept: "application/vnd.github+json",
      "User-Agent": "dream-payroll",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      ref: env.GH_REF || "main",
      inputs: {
        job_id: job.job_id,
        job_token: token,
        worker_url: new URL(request.url).origin,
        shards: String(shards)
      }
    })
  });
  if (gh.status === 204) return "";
  return gh.status + " " + (await gh.text()).slice(0, 240);
}
async function retryJob(request, env, jobId) {
  const db = env.DB;
  await ensureJobSchema(db);
  const job = await db.prepare("SELECT * FROM jobs WHERE job_id = ?").bind(jobId).first();
  if (!job) return json({ ok: false, message: "Job not found." }, 404);
  const token = randomToken();
  const ts = nowIso2();
  await db.prepare(`UPDATE jobs SET token_hash = ?, status = 'running', token_expires_at = ?, finished_at = '', updated_at = ?, dispatch_error = '' WHERE job_id = ?`).bind(await sha2562(token), tokenExpiresAt(ts), ts, jobId).run();
  await db.prepare(`UPDATE job_items SET status = 'pending', attempts = 0, updated_at = ? WHERE job_id = ? AND status = 'failed'`).bind(ts, jobId).run();
  const err = await dispatchJob(request, env, job, token, job.shards);
  if (err) await db.prepare("UPDATE jobs SET dispatch_error = ? WHERE job_id = ?").bind(err, jobId).run();
  const payload = { ok: true, jobId, dispatched: !err, dispatchError: err || "", message: "Retry dispatched for items that are not yet emailed." };
  if (err || !env.GH_TOKEN) payload.runnerToken = token;
  return json(payload);
}
async function requireJob(request, env, jobId, opts = {}) {
  await ensureJobSchema(env.DB);
  const header = request.headers.get("authorization") || "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) throw bad2(401, "Missing job token");
  const job = await env.DB.prepare("SELECT * FROM jobs WHERE job_id = ?").bind(jobId).first();
  if (!job) throw bad2(404, "Job not found");
  const hashOk = !!job.token_hash && safeEqual2(await sha2562(token), job.token_hash);
  if (!hashOk) throw bad2(401, "Job token is not active.");
  const access = jobAccess({ ...job, token_hash: "present" }, nowIso2());
  if (!access.ok && !(opts.allowFinished && access.reason === "finished")) {
    throw bad2(401, "Job token is not active.");
  }
  return job;
}
async function openWorkCount(db, job) {
  const send = !!job.send_email;
  const sql = send ? `SELECT COUNT(*) AS n FROM job_items WHERE job_id = ? AND (
         status IN ('pending', 'pdf_done', 'uploaded', 'email_deferred')
         OR (status = 'failed' AND attempts < ?)
       )` : `SELECT COUNT(*) AS n FROM job_items WHERE job_id = ? AND (
         status IN ('pending', 'pdf_done')
         OR (status = 'failed' AND attempts < ?)
       )`;
  const row = await db.prepare(sql).bind(job.job_id, MAX_ITEM_ATTEMPTS).first();
  return Number(row?.n) || 0;
}
async function finishJob(db, job) {
  if (job.status === "done" || job.finished_at) return json({ ok: true, done: true });
  const open = await openWorkCount(db, job);
  if (open > 0) return json({ ok: true, done: false, open });
  const ts = nowIso2();
  await db.prepare(`UPDATE jobs SET status = 'done', token_hash = '', finished_at = ?, updated_at = ? WHERE job_id = ?`).bind(ts, ts, job.job_id).run();
  return json({ ok: true, done: true });
}
async function jobRoute(request, env, jobId, action) {
  const job = await requireJob(request, env, jobId, { allowFinished: action === "finish" });
  const db = env.DB;
  if (action === "relay" && request.method === "GET") {
    if (!relaySecretAllowed(job, nowIso2())) throw bad2(403, "Relay credentials are only available while the job is running.");
    return json({ ok: true, relayUrl: env.RELAY_URL || "", relaySecret: env.RELAY_SECRET || "" });
  }
  if (action === "finish" && request.method === "POST") return finishJob(db, job);
  if (action === "shard" && request.method === "GET") return shard(env, job, new URL(request.url));
  if (action === "items" && request.method === "POST") return reportItems(db, job, await readBody(request));
  if (action === "reserve-emails" && request.method === "POST") return reserveEmails(env, job, await readBody(request));
  if (action === "release-emails" && request.method === "POST") return releaseEmails(env, job, await readBody(request));
  if (action === "metrics" && request.method === "POST") return saveMetrics(db, job, await readBody(request));
  if (action === "logs" && request.method === "POST") return saveLogs(db, job, await readBody(request));
  return json({ ok: false, message: "Not found" }, 404);
}
async function shard(env, job, url) {
  const db = env.DB;
  const shardNo = Number(url.searchParams.get("shard") || 0);
  const shards = Math.max(1, Number(url.searchParams.get("shards") || job.shards || 1));
  const limit = Math.max(1, Math.min(50, Number(url.searchParams.get("limit") || 40)));
  const run = await getRun(db, job.run_id);
  const skipDeferred = url.searchParams.get("skipDeferred") === "1";
  const statuses = skipDeferred ? ["pending", "failed", "pdf_done", "uploaded"] : ["pending", "failed", "pdf_done", "uploaded", "email_deferred"];
  const ph = statuses.map(() => "?").join(",");
  const rows = await db.prepare(`
    SELECT employee_id, status, drive_file_id, attempts FROM job_items
    WHERE job_id = ? AND status IN (${ph})
      AND NOT (status = 'failed' AND attempts >= ?)
    ORDER BY employee_id
  `).bind(job.job_id, ...statuses, MAX_ITEM_ATTEMPTS).all();
  const mine = rows.results.filter((r) => shardOf(r.employee_id, shards) === shardNo && !attemptsExhausted(r));
  const sendEmail = !!job.send_email;
  const actionable = mine.filter((r) => {
    if (!sendEmail && (r.drive_file_id || r.status === "uploaded" || r.status === "email_deferred")) return false;
    return true;
  }).slice(0, limit);
  if (!actionable.length) return json({ ok: true, items: [], done: true, shard: shardNo, shards });
  const ids = actionable.map((r) => r.employee_id);
  const idPh = ids.map(() => "?").join(",");
  const lines = await db.prepare(`SELECT * FROM run_lines WHERE run_id = ? AND employee_id IN (${idPh})`).bind(job.run_id, ...ids).all();
  const byId = {};
  lines.results.forEach((l) => {
    byId[l.employee_id] = l;
  });
  const company = await companyRow(db);
  const mode = await setting2(db, "EMAIL_MODE", "test") === "production" ? "production" : "test";
  const testEmail = env.TEST_EMAIL || TEST_EMAIL_DEFAULT2;
  const items = actionable.map((item) => {
    const line = byId[item.employee_id];
    const snap = line ? JSON.parse(line.snapshot || "{}") : {};
    const slip2 = line ? buildSlip({
      period: run.period,
      status: "Finalized",
      company,
      employee: {
        employeeId: line.employee_id,
        name: line.name,
        designation: line.designation,
        department: line.department,
        dateOfJoining: line.doj,
        workLocation: line.location,
        pan: line.pan,
        uan: line.uan,
        esicIp: line.esic_ip || "",
        bankName: line.bank_name,
        accountNo: line.account_no
      },
      earnings: snap.earnings || [],
      deductions: snap.deductions || [],
      totals: snap.totals || {}
    }) : null;
    const hasFile = !!item.drive_file_id;
    let emailTo = "";
    if (mode === "test") emailTo = testEmail;
    else emailTo = job.test_override || line && line.email || "";
    return {
      employeeId: item.employee_id,
      status: item.status,
      driveFileId: item.drive_file_id || "",
      action: !sendEmail ? "upload" : hasFile ? "email" : "full",
      fileName: line ? payslipFileName(line.employee_id, line.name, run.run_id) : "",
      folderId: job.folder_id || "",
      folderPath: folderPathFor(run.run_id, run.period),
      emailTo,
      sendEmail,
      subject: "Salary slip " + run.period + " \u2014 " + item.employee_id,
      slip: slip2
    };
  });
  return json({
    ok: true,
    done: false,
    shard: shardNo,
    shards,
    emailMode: mode,
    period: run.period,
    folderId: job.folder_id || "",
    runId: run.run_id,
    sendEmail,
    items
  });
}
var RANK = { pending: 0, failed: 1, pdf_done: 2, uploaded: 3, email_deferred: 3, emailed: 5 };
function allowStatus(from, to) {
  if (from === "emailed") return to === "emailed";
  if (from === to) return true;
  if ((from === "uploaded" || from === "email_deferred") && (to === "pending" || to === "pdf_done")) return false;
  if (to === "emailed" || to === "email_deferred" || to === "failed" || to === "uploaded" || to === "pdf_done" || to === "pending") {
    return (RANK[to] ?? 0) >= (RANK[from] ?? 0) || to === "failed" || from === "failed";
  }
  return false;
}
async function reportItems(db, job, b) {
  const items = (b.items || []).slice(0, 40);
  const ts = nowIso2();
  let accepted = 0;
  for (const it of items) {
    const id = String(it.employeeId || "").toUpperCase();
    const row = await db.prepare("SELECT status, drive_file_id FROM job_items WHERE run_id = ? AND employee_id = ? AND kind = 'payslip'").bind(job.run_id, id).first();
    if (!row) continue;
    const next = String(it.status || "");
    if (!allowStatus(row.status, next)) continue;
    if (row.status === "emailed") continue;
    const drive = it.driveFileId || row.drive_file_id || "";
    await db.prepare(`UPDATE job_items SET status = ?, attempts = attempts + 1, last_error = ?, drive_file_id = ?, updated_at = ?,
      pdf_done_at = CASE WHEN ? = 'pdf_done' THEN ? ELSE pdf_done_at END,
      uploaded_at = CASE WHEN ? IN ('uploaded', 'email_deferred', 'emailed') AND uploaded_at = '' THEN ? ELSE uploaded_at END,
      emailed_at = CASE WHEN ? = 'emailed' THEN ? ELSE emailed_at END
      WHERE run_id = ? AND employee_id = ? AND kind = 'payslip' AND status != 'emailed'`).bind(
      next,
      String(it.lastError || "").slice(0, 500),
      drive,
      ts,
      next,
      ts,
      next,
      ts,
      next,
      ts,
      job.run_id,
      id
    ).run();
    accepted++;
  }
  return json({ ok: true, accepted });
}
async function reserveEmails(env, job, b) {
  if (!job.send_email) return json({ ok: true, allowed: 0, reason: "send_email is off" });
  const mode = await setting2(env.DB, "EMAIL_MODE", "test") === "production" ? "production" : "test";
  const count = Math.max(0, Math.min(50, Number(b.count) || 0));
  if (mode === "production") return json({ ok: true, allowed: count, mode });
  const cap = Number(await setting2(env.DB, "TEST_EMAIL_CAP", "100"));
  const row = await env.DB.prepare("SELECT test_sent FROM email_counter WHERE id = 1").first();
  const allow = reserveAllowance(Number(row.test_sent) || 0, count, cap);
  if (!allow) return json({ ok: true, allowed: 0, mode, cap, sent: Number(row.test_sent) || 0 });
  const res = await env.DB.prepare(
    "UPDATE email_counter SET test_sent = test_sent + ? WHERE id = 1 AND test_sent + ? <= ?"
  ).bind(allow, allow, cap).run();
  if (!res.meta?.changes) return json({ ok: true, allowed: 0, mode, cap });
  return json({ ok: true, allowed: allow, mode, cap });
}
async function releaseEmails(env, job, b) {
  const mode = await setting2(env.DB, "EMAIL_MODE", "test") === "production" ? "production" : "test";
  if (mode !== "test") return json({ ok: true, released: 0 });
  const n = Math.max(0, Math.min(50, Number(b.count) || 0));
  await env.DB.prepare("UPDATE email_counter SET test_sent = MAX(0, test_sent - ?) WHERE id = 1").bind(n).run();
  return json({ ok: true, released: n });
}
async function saveMetrics(db, job, b) {
  const payload = {
    renderMs: num(b.renderMs),
    renderCount: num(b.renderCount),
    uploadMs: num(b.uploadMs),
    uploadCount: num(b.uploadCount),
    emailMs: num(b.emailMs),
    emailCount: num(b.emailCount),
    deferred: num(b.deferred),
    failed: num(b.failed)
  };
  await db.prepare(`INSERT INTO job_metrics (job_id, shard, payload, created_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(job_id, shard) DO UPDATE SET payload = excluded.payload, created_at = excluded.created_at`).bind(job.job_id, Number(b.shard) || 0, JSON.stringify(payload), nowIso2()).run();
  return json({ ok: true });
}
async function saveLogs(db, job, b) {
  const messages = (b.messages || []).slice(0, 20).map((m) => String(m).slice(0, 500));
  if (!messages.length) return json({ ok: true });
  const ts = nowIso2();
  await db.batch(messages.map((m) => db.prepare(
    "INSERT INTO job_logs (job_id, shard, at, message) VALUES (?, ?, ?, ?)"
  ).bind(job.job_id, Number(b.shard) || 0, ts, m)));
  return json({ ok: true });
}

// worker/src/ui.js
function page() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dream Payroll</title>
<style>
:root { --navy:#1f3a5f; --ink:#1c2430; --muted:#5c6775; --line:#d5dbe3; --paper:#f4f6f8; --card:#fff; --bad:#8d1d1d; --ok:#0f6b45; --amber:#8a5a00; }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body { margin:0; font:15px/1.45 "Segoe UI", system-ui, sans-serif; color:var(--ink); background:var(--paper); }
button, input, select, textarea { font:inherit; color:inherit; }
button { cursor:pointer; }
header { display:flex; flex-wrap:wrap; gap:8px 12px; align-items:center; padding:10px 14px; background:var(--navy); color:#fff; }
header .brand { font-weight:700; letter-spacing:.02em; }
header nav { display:flex; flex-wrap:wrap; gap:6px; }
header nav button, header .ghost { background:transparent; color:#fff; border:1px solid rgba(255,255,255,.35); border-radius:999px; padding:6px 10px; }
header nav button.on { background:#fff; color:var(--navy); }
#co { opacity:.85; font-size:13px; }
main { padding:14px; max-width:1100px; margin:0 auto; }
.card { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px; margin-bottom:12px; }
.login-wrap { min-height:100vh; display:grid; place-items:center; padding:18px; }
.login-wrap .card { width:min(420px, 100%); }
h1 { font-size:22px; margin:0 0 8px; }
h2 { font-size:18px; margin:0 0 10px; }
label { display:block; font-size:12px; color:var(--muted); margin:8px 0 3px; }
input, select, textarea { width:100%; padding:8px 10px; border:1px solid var(--line); border-radius:8px; background:#fff; }
textarea { min-height:90px; }
.row { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
@media (max-width:640px) { .row { grid-template-columns:1fr; } header { align-items:flex-start; } }
.btn { background:var(--navy); color:#fff; border:0; border-radius:8px; padding:8px 12px; }
.btn.secondary { background:#e8edf3; color:var(--navy); }
.btn.warn { background:var(--bad); }
.actions { display:flex; flex-wrap:wrap; gap:8px; margin-top:10px; }
.msg { padding:8px 10px; border-radius:8px; margin:8px 0; }
.msg.bad { background:#fdecec; color:var(--bad); }
.msg.ok { background:#e8f6ef; color:var(--ok); }
.msg.amber { background:#fff6e0; color:var(--amber); }
.table-wrap { overflow-x:auto; -webkit-overflow-scrolling:touch; }
table { width:100%; border-collapse:collapse; min-width:640px; }
th, td { text-align:left; padding:7px 8px; border-bottom:1px solid var(--line); vertical-align:top; white-space:nowrap; }
th { font-size:12px; color:var(--muted); font-weight:600; }
td.num, th.num { text-align:right; font-variant-numeric:tabular-nums; }
tr.bad td { background:#fff5f5; }
tr.warn td { background:#fffaf0; }
.chips { display:flex; gap:6px; flex-wrap:wrap; }
.chips button { border:1px solid var(--line); background:#fff; border-radius:999px; padding:5px 10px; }
.chips button.on { background:var(--navy); color:#fff; border-color:var(--navy); }
#toast { position:fixed; bottom:14px; left:50%; transform:translateX(-50%); background:#142033; color:#fff; padding:10px 14px; border-radius:10px; display:none; max-width:min(520px, calc(100% - 24px)); z-index:20; }
#toast.on { display:block; }
.banner { background:#fff6e0; color:#6d4a00; padding:8px 14px; font-size:13px; }
.slip { border:1px solid #333; padding:14px; background:#fff; position:relative; }
.slip h3 { text-align:center; color:var(--navy); margin:8px 0; text-transform:uppercase; letter-spacing:.04em; font-size:14px; }
.slip .net { display:flex; justify-content:space-between; gap:8px; border:1px solid var(--navy); padding:8px 10px; margin-top:8px; }
.draft-mark { position:absolute; inset:30% 0 auto; text-align:center; font-size:42px; color:rgba(180,0,0,.18); transform:rotate(-18deg); font-weight:800; pointer-events:none; }
.file input { padding:6px; }
.hint { color:var(--muted); font-size:13px; }
.pager { display:flex; gap:8px; align-items:center; margin-top:8px; }
</style>
</head>
<body>
<div id="login" class="login-wrap">
  <form class="card" id="login-form">
    <h1>Dream Payroll</h1>
    <p class="hint">Admin sign-in. One password, set as a Worker secret.</p>
    <div id="login-msg"></div>
    <label>Username</label>
    <input name="username" autocomplete="username" value="admin" required>
    <label>Password</label>
    <input name="password" type="password" autocomplete="current-password" required>
    <div class="actions"><button class="btn" type="submit">Sign in</button></div>
  </form>
</div>
<div id="app" hidden>
  <header>
    <div class="brand">Dream Payroll</div>
    <div id="co"></div>
    <nav id="nav"></nav>
    <button class="ghost" id="signout" type="button">Sign out</button>
  </header>
  <div id="banner" class="banner" hidden></div>
  <main id="main"></main>
</div>
<div id="toast" role="status"></div>
<script>
const $ = (s, r=document) => r.querySelector(s);
const state = { view:'employees', dirty:false, month:0, year:0 };
function el(tag, attrs, kids) {
  const n = document.createElement(tag);
  Object.entries(attrs || {}).forEach(([k, v]) => {
    if (v == null) return;
    if (k === 'class') n.className = v;
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v);
  });
  (kids || []).forEach((c) => { if (c != null) n.append(c.nodeType ? c : document.createTextNode(c)); });
  return n;
}
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 4200);
}
function msgBox(kind, text) { return el('div', { class:'msg ' + kind, text }); }
async function api(path, opts) {
  const res = await fetch(path, Object.assign({ credentials:'same-origin', headers:{ 'content-type':'application/json' } }, opts || {}));
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.text();
  if (res.status === 401) {
    $('#app').hidden = true; $('#login').hidden = false;
    const m = (data && data.message) || 'Your session has ended. Sign in again.';
    $('#login-msg').replaceChildren(msgBox('bad', m));
    state.dirty = false;
    throw new Error(m);
  }
  if (!res.ok) {
    const err = new Error((data && data.message) || 'Request failed');
    err.data = data; throw err;
  }
  return data;
}
function guardLeave() {
  if (!state.dirty) return true;
  return confirm('You have unsaved changes. Leave anyway?');
}
function setDirty(form) {
  form.addEventListener('input', () => { state.dirty = true; });
}
$('#login-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const fd = new FormData(ev.target);
  $('#login-msg').replaceChildren();
  try {
    await api('/api/login', { method:'POST', body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') }) });
    $('#login').hidden = true; $('#app').hidden = false;
    await boot();
  } catch (e) { $('#login-msg').replaceChildren(msgBox('bad', e.message)); }
});
$('#signout').addEventListener('click', async () => {
  if (!guardLeave()) return;
  await api('/api/logout', { method:'POST', body:'{}' });
  state.dirty = false; $('#app').hidden = true; $('#login').hidden = false;
});
const NAV = [['employees','Employees'],['payroll','Payroll'],['structures','Structures'],['heads','Pay heads'],['masters','Masters'],['company','Company'],['email','Email']];
function renderNav() {
  $('#nav').replaceChildren(...NAV.map(([id, label]) => el('button', { type:'button', class: state.view===id?'on':'', text: label, onclick: () => { if (!guardLeave()) return; state.dirty=false; state.view=id; show(); } })));
}
async function boot() {
  const me = await api('/api/me');
  $('#co').textContent = me.company || '';
  const b = $('#banner');
  if (me.emailMode !== 'production') {
    b.hidden = false;
    b.textContent = 'Email mode: TEST. Every payslip email goes to the test inbox. Sent ' + me.testEmailsSent + ' of cap ' + me.testEmailCap + '.';
  } else { b.hidden = false; b.textContent = 'Email mode: PRODUCTION. Messages go to real employee addresses.'; }
  const savedM = localStorage.getItem('dp-month');
  const savedY = localStorage.getItem('dp-year');
  const now = new Date();
  state.month = savedM ? Number(savedM) : now.getMonth() + 1;
  state.year = savedY ? Number(savedY) : now.getFullYear();
  renderNav(); show();
}
async function show() {
  renderNav();
  const main = $('#main'); main.replaceChildren(el('p', { class:'hint', text:'Loading\u2026' }));
  try {
    if (state.view === 'employees') await viewEmployees();
    else if (state.view === 'company') await viewCompany();
    else if (state.view === 'masters') await viewMasters();
    else if (state.view === 'heads') await viewHeads();
    else if (state.view === 'structures') await viewStructures();
    else if (state.view === 'payroll') await viewPayroll();
    else if (state.view === 'email') await viewEmail();
    else if (state.view === 'job') await viewJob();
  } catch (e) { if (!$('#app').hidden) main.replaceChildren(msgBox('bad', e.message)); }
}
function field(label, node) { return el('div', {}, [el('label', { text: label }), node]); }
function input(attrs) { return el('input', attrs); }

async function viewCompany() {
  const { company } = await api('/api/company');
  const form = el('form', { class:'card' });
  const keys = [['name','Company name'],['address','Address'],['phone','Phone'],['email','Email'],['pan','PAN'],['tan','TAN'],['gstin','GSTIN'],['pfCode','PF code'],['esicCode','ESIC code']];
  form.append(el('h2', { text:'Company' }));
  keys.forEach(([k, label]) => {
    const i = input({ name:k, value: company[k] || '', required: k==='name'||k==='address' ? 'required' : null });
    if (k === 'address') { const t = el('textarea', { name:k, text: company[k] || '' }); form.append(field(label, t)); }
    else form.append(field(label, i));
  });
  const box = el('div');
  form.append(box, el('div', { class:'actions' }, [el('button', { class:'btn', type:'submit', text:'Save details' })]));
  setDirty(form);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const body = {};
    new FormData(form).forEach((v, k) => { body[k] = v; });
    try {
      const res = await api('/api/company', { method:'PUT', body: JSON.stringify(body) });
      state.dirty = false; toast(res.message); $('#co').textContent = res.company.name; box.replaceChildren(msgBox('ok', res.message));
    } catch (e) { box.replaceChildren(msgBox('bad', (e.data && e.data.errors || [e.message]).join(' '))); }
  });
  $('#main').replaceChildren(form);
}

async function viewMasters() {
  const kind = state.masterKind || 'DEPARTMENT';
  const data = await api('/api/masters?kind=' + encodeURIComponent(kind));
  const wrap = el('div');
  const sel = el('select');
  ['DEPARTMENT','DESIGNATION','WORK_LOCATION','LEAVE_SCHEME','EMP_STATUS','GENDER'].forEach((k) => sel.append(el('option', { value:k, text:k, selected: k===kind ? 'selected' : null })));
  sel.addEventListener('change', () => { state.masterKind = sel.value; viewMasters(); });
  const name = input({ name:'name', placeholder:'New value' });
  const add = el('button', { class:'btn', type:'button', text:'Add', onclick: async () => {
    try { await api('/api/masters', { method:'POST', body: JSON.stringify({ kind, name: name.value, attribute: kind==='EMP_STATUS' ? 'ACTIVE' : '' }) }); toast('Added'); viewMasters(); }
    catch (e) { toast(e.message); }
  }});
  const table = el('table');
  table.append(el('tr', {}, [el('th', { text:'Name' }), el('th', { text:'Active' }), el('th', { text:'' })]));
  data.masters.forEach((m) => {
    const b = el('button', { class:'btn secondary', type:'button', text: m.active ? 'Deactivate' : 'Activate', onclick: async () => {
      await api('/api/masters/active', { method:'POST', body: JSON.stringify({ kind, name: m.name, active: !m.active }) });
      viewMasters();
    }});
    table.append(el('tr', {}, [el('td', { text: m.label || m.name }), el('td', { text: m.active ? 'Yes' : 'No' }), el('td', {}, [b])]));
  });
  wrap.append(el('div', { class:'card' }, [el('h2', { text:'Masters' }), el('p', { class:'hint', text:'Inactive values stay on old records and are not offered when adding an employee.' }), field('List', sel), el('div', { class:'actions' }, [name, add]), el('div', { class:'table-wrap' }, [table])]));
  $('#main').replaceChildren(wrap);
}

async function viewHeads() {
  const data = await api('/api/heads');
  const form = el('form', { class:'card' });
  const series = el('select', { name:'series' });
  ['E','D','C'].forEach((s) => series.append(el('option', { value:s, text:s })));
  const type = el('select', { name:'headType' });
  ['Fixed','Miscellaneous'].forEach((s) => type.append(el('option', { value:s, text:s })));
  const name = input({ name:'name', required:'required' });
  const onSlip = el('input', { type:'checkbox', name:'onPayslip' });
  onSlip.checked = true;
  series.addEventListener('change', () => { if (series.value === 'C') onSlip.checked = false; });
  form.append(el('h2', { text:'New pay head' }), el('div', { class:'row' }, [field('Series', series), field('Type', type)]), field('Name', name), el('label', {}, [onSlip, ' On payslip']));
  form.append(el('div', { class:'actions' }, [el('button', { class:'btn', type:'submit', text:'Save pay head' })]));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const res = await api('/api/heads', { method:'POST', body: JSON.stringify({ series: series.value, headType: type.value, name: name.value, onPayslip: onSlip.checked }) });
      toast(res.message + (res.warnings && res.warnings.length ? ' ' + res.warnings[0] : ''));
      viewHeads();
    } catch (e) { toast(e.message); }
  });
  const table = el('table');
  table.append(el('tr', {}, ['Code','Name','Series','Type','On payslip','Active',''].map((h) => el('th', { text:h }))));
  data.heads.forEach((h) => {
    table.append(el('tr', {}, [
      el('td', { text:h.code }), el('td', { text:h.name }), el('td', { text:h.series }), el('td', { text:h.headType }),
      el('td', { text: h.onPayslip ? 'Yes' : 'No' }), el('td', { text: h.active ? 'Yes' : 'No' }),
      el('td', {}, [el('button', { class:'btn secondary', type:'button', text: h.active?'Deactivate':'Activate', onclick: async () => { await api('/api/heads/active', { method:'POST', body: JSON.stringify({ code:h.code, active:!h.active }) }); viewHeads(); } })])
    ]));
  });
  $('#main').replaceChildren(form, el('div', { class:'card' }, [el('h2', { text:'Pay heads' }), el('p', { class:'hint', text:'Employer (C) heads never print on a salary slip, even if On payslip is ticked.' }), el('div', { class:'table-wrap' }, [table])]));
}

async function viewStructures() {
  const data = await api('/api/structures');
  const box = el('div');
  data.structures.forEach((s) => {
    const card = el('div', { class:'card' });
    card.append(el('h2', { text: s.code + ' \u2014 ' + s.name + (s.isDefault ? ' (default)' : '') + (s.active ? '' : ' inactive') }));
    card.append(el('p', { class:'hint', text: (s.employees || 0) + ' employees \xB7 ' + (s.description || '') }));
    const ul = el('ul');
    (s.rows || []).forEach((r) => ul.append(el('li', { text: r.code + ' ' + r.name + ' \xB7 ' + r.basis + ' ' + (r.value ?? '') })));
    card.append(ul);
    box.append(card);
  });
  const form = el('form', { class:'card' });
  const ctc = input({ name:'ctc', value:'25000' });
  const pf = el('input', { type:'checkbox', name:'pf' }); pf.checked = true;
  const esic = el('input', { type:'checkbox', name:'esic' }); esic.checked = true;
  const out = el('div');
  form.append(el('h2', { text:'Try the standard structure' }), el('div', { class:'row' }, [field('CTC per month', ctc)]), el('label', {}, [pf, ' PF']), el('label', {}, [esic, ' ESIC']));
  form.append(el('div', { class:'actions' }, [el('button', { class:'btn', type:'submit', text:'Calculate' })]), out);
  const std = data.structures.find((s) => s.code === data.defaultCode) || data.structures[0];
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    out.replaceChildren();
    try {
      const res = await api('/api/structures/preview', { method:'POST', body: JSON.stringify({ rows: std.rows, ctc: Number(ctc.value), pfEligible: pf.checked, esicEligible: esic.checked }) });
      const lines = ['Gross ' + res.totals.grossEarnings, 'Deductions ' + res.totals.totalDeductions, 'Net ' + res.totals.netPay, 'Computed CTC ' + res.totals.ctc];
      res.earnings.forEach((e) => lines.push(e.name + ' ' + e.amount));
      (res.warnings || []).forEach((w) => lines.push(w));
      out.replaceChildren(msgBox(res.ok ? 'ok' : 'bad', lines.join(' \xB7 ')));
    } catch (e) { out.replaceChildren(msgBox('bad', e.message)); }
  });
  $('#main').replaceChildren(form, box);
}

let empPage = 1, empFilter = 'active', empQ = '';
async function viewEmployees() {
  const data = await api('/api/employees?q=' + encodeURIComponent(empQ) + '&filter=' + empFilter + '&page=' + empPage);
  const wrap = el('div', { class:'card' });
  const q = input({ value: empQ, placeholder:'Search name, ID, mobile, PAN' });
  q.addEventListener('change', () => { empQ = q.value.trim(); empPage = 1; viewEmployees(); });
  const chips = el('div', { class:'chips' });
  [['active','Active'],['exited','Exited'],['all','All']].forEach(([id, label]) => {
    const n = data.counts ? (id === 'active' ? data.counts.active : id === 'exited' ? data.counts.exited : data.counts.total) : '';
    chips.append(el('button', { type:'button', class: empFilter===id?'on':'', text: label + ' ' + (n ?? ''), onclick: () => { empFilter = id; empPage = 1; viewEmployees(); } }));
  });
  const table = el('table');
  table.append(el('tr', {}, ['ID','Name','Department','Status','CTC'].map((h) => el('th', { text:h }))));
  data.items.forEach((e) => {
    const tr = el('tr');
    tr.append(el('td', { text:e.employeeId }), el('td', { text:e.name }), el('td', { text:e.department }), el('td', { text:e.empStatus }), el('td', { class:'num', text:String(e.ctc) }));
    tr.addEventListener('click', () => employeeForm(e.employeeId));
    table.append(tr);
  });
  const pager = el('div', { class:'pager' }, [
    el('button', { class:'btn secondary', type:'button', text:'Previous', onclick: () => { if (empPage>1) { empPage--; viewEmployees(); } } }),
    el('span', { text:'Page ' + data.page + ' \xB7 ' + data.total + ' shown in this filter' }),
    el('button', { class:'btn secondary', type:'button', text:'Next', onclick: () => { if (empPage * data.pageSize < data.total) { empPage++; viewEmployees(); } } }),
  ]);
  wrap.append(el('h2', { text:'Employees' }), q, chips, el('div', { class:'actions' }, [
    el('button', { class:'btn', type:'button', text:'Add employee', onclick: () => employeeForm(null) }),
    el('button', { class:'btn secondary', type:'button', text:'Import CSV', onclick: () => importView() }),
    el('button', { class:'btn secondary', type:'button', text:'Add synthetic', onclick: () => syntheticView() }),
  ]), el('div', { class:'table-wrap' }, [table]), pager);
  $('#main').replaceChildren(wrap);
}

async function employeeForm(id) {
  const meta = await api('/api/employees/meta' + (id ? '' : ''));
  let emp = { structureCode: meta.defaultStructure, empStatus:'Probation', pfEligible:true, esicEligible:true, ctc:18000 };
  if (id) emp = (await api('/api/employees/' + encodeURIComponent(id))).employee;
  const opts = await api('/api/employees/meta?' + new URLSearchParams({
    department: emp.department || '', designation: emp.designation || '', location: emp.workLocation || '',
    leave: emp.leaveScheme || '', status: emp.empStatus || '', structure: emp.structureCode || '',
  }));
  const form = el('form', { class:'card' });
  form.append(el('h2', { text: id ? id : 'New employee' }), el('p', { class:'hint', text: id ? 'Employee ID does not change.' : 'An ID is issued when you save.' }));
  const fields = {};
  function selectOf(kind, value) {
    const s = el('select', { name: kind });
    const list = id ? opts.options[kind] : opts.forNew[kind];
    list.forEach((m) => {
      const o = el('option', { value: m.name, text: m.label || m.name });
      if (m.name === value) o.selected = true;
      if (m.offerForNew === false && m.name !== value) o.disabled = true;
      s.append(o);
    });
    return s;
  }
  const spec = [
    ['name','Name', emp.name], ['designation','Designation'], ['department','Department'],
    ['workLocation','Work location'], ['leaveScheme','Leave scheme'], ['empStatus','Status'],
    ['dateOfJoining','Date of joining', emp.dateOfJoining], ['dateOfBirth','Date of birth', emp.dateOfBirth],
    ['dateOfLeaving','Date of leaving', emp.dateOfLeaving], ['mobile','Mobile', emp.mobile],
    ['email','Email', emp.email], ['pan','PAN', emp.pan], ['ctc','CTC per month', emp.ctc],
  ];
  const grid = el('div', { class:'row' });
  spec.forEach(([key, label, val]) => {
    let node;
    if (['designation','department','workLocation','leaveScheme','empStatus'].includes(key)) {
      const kind = { designation:'DESIGNATION', department:'DEPARTMENT', workLocation:'WORK_LOCATION', leaveScheme:'LEAVE_SCHEME', empStatus:'EMP_STATUS' }[key];
      node = selectOf(kind, emp[key]);
    } else node = input({ name:key, value: val == null ? '' : String(val), type: key.startsWith('date') ? 'date' : 'text' });
    fields[key] = node;
    grid.append(field(label, node));
  });
  const struct = el('select', { name:'structureCode' });
  opts.structures.forEach((s) => {
    const o = el('option', { value:s.code, text: s.code + ' ' + (s.label || s.name) });
    if (s.code === emp.structureCode) o.selected = true;
    struct.append(o);
  });
  const pf = el('input', { type:'checkbox' }); pf.checked = !!emp.pfEligible;
  const esic = el('input', { type:'checkbox' }); esic.checked = !!emp.esicEligible;
  const box = el('div');
  form.append(grid, field('Structure', struct), el('label', {}, [pf, ' PF eligible']), el('label', {}, [esic, ' ESIC eligible']), box);
  form.append(el('div', { class:'actions' }, [
    el('button', { class:'btn', type:'submit', text:'Save employee' }),
    el('button', { class:'btn secondary', type:'button', text:'Back', onclick: () => { if (guardLeave()) { state.dirty=false; viewEmployees(); } } }),
  ]));
  setDirty(form);
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const body = {
      name: fields.name.value, designation: fields.designation.value, department: fields.department.value,
      workLocation: fields.workLocation.value, leaveScheme: fields.leaveScheme.value, empStatus: fields.empStatus.value,
      dateOfJoining: fields.dateOfJoining.value, dateOfBirth: fields.dateOfBirth.value, dateOfLeaving: fields.dateOfLeaving.value,
      mobile: fields.mobile.value, email: fields.email.value, pan: fields.pan.value, ctc: Number(fields.ctc.value || 0),
      structureCode: struct.value, pfEligible: pf.checked, esicEligible: esic.checked,
      gender: emp.gender || 'Other', aadhaar: emp.aadhaar || '', uan: emp.uan || '', esicIp: emp.esicIp || '',
      bankName: emp.bankName || '', accountNo: emp.accountNo || '', ifsc: emp.ifsc || '',
    };
    try {
      const res = id
        ? await api('/api/employees/' + encodeURIComponent(id), { method:'PUT', body: JSON.stringify(body) })
        : await api('/api/employees', { method:'POST', body: JSON.stringify(body) });
      state.dirty = false;
      toast(res.message);
      viewEmployees();
    } catch (e) {
      const list = (e.data && e.data.errors) || [e.message];
      box.replaceChildren(msgBox('bad', list.join(' ')));
    }
  });
  $('#main').replaceChildren(form);
}

async function syntheticView() {
  const n = input({ type:'number', value:'20', min:'1' });
  const box = el('div');
  const card = el('div', { class:'card' }, [
    el('h2', { text:'Synthetic employees' }),
    el('p', { class:'hint', text:'Invented names, PANs and bank numbers. Nothing here is a real person.' }),
    field('How many', n),
    el('div', { class:'actions' }, [el('button', { class:'btn', type:'button', text:'Create', onclick: async () => {
      let left = Number(n.value) || 0; let made = 0;
      while (left > 0) {
        const take = Math.min(25, left);
        const res = await api('/api/employees/synthetic', { method:'POST', body: JSON.stringify({ count: take }) });
        made += res.inserted; left -= res.inserted;
        box.replaceChildren(msgBox('ok', 'Added ' + made + '\u2026'));
      }
      toast('Added ' + made + ' synthetic employees');
      empPage = 1; viewEmployees();
    } })]),
    box,
  ]);
  $('#main').replaceChildren(card);
}

async function importView() {
  const file = el('input', { type:'file', accept:'.csv,text/csv' });
  const box = el('div');
  let csv = '';
  file.addEventListener('change', async () => { csv = await file.files[0].text(); });
  const card = el('div', { class:'card file' }, [
    el('h2', { text:'Import CSV' }),
    el('p', { class:'hint', text:'Leave Employee ID blank. Dates can be yyyy-mm-dd.' }),
    el('a', { href:'/api/employees/template.csv', text:'Download template' }),
    field('CSV file', file),
    el('div', { class:'actions' }, [
      el('button', { class:'btn secondary', type:'button', text:'Preview', onclick: async () => {
        const res = await api('/api/employees/import/preview', { method:'POST', body: JSON.stringify({ csv }) });
        box.replaceChildren(msgBox(res.blocked ? 'amber' : 'ok', res.message));
      }}),
      el('button', { class:'btn', type:'button', text:'Import', onclick: async () => {
        let startLine = 0, total = 0, more = true;
        while (more) {
          const res = await api('/api/employees/import', { method:'POST', body: JSON.stringify({ csv, startLine }) });
          total += res.inserted; more = !!res.more; startLine = res.nextLine || 0;
          box.replaceChildren(msgBox('ok', 'Imported ' + total + (more ? '\u2026' : '')));
          if (!res.inserted) break;
        }
        toast('Imported ' + total + ' employees');
        viewEmployees();
      }}),
    ]),
    box,
  ]);
  $('#main').replaceChildren(card);
}

async function viewPayroll() {
  const runs = await api('/api/runs');
  const card = el('div', { class:'card' });
  const month = el('select');
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  months.forEach((name, i) => { const o = el('option', { value:String(i+1), text:name }); if (i+1===state.month) o.selected = true; month.append(o); });
  const year = input({ type:'number', value:String(state.year) });
  const days = el('select');
  [30,31,28,29].forEach((d) => days.append(el('option', { value:String(d), text:String(d) })));
  function presetDays() {
    const m = Number(month.value), y = Number(year.value);
    const dim = new Date(y, m, 0).getDate();
    days.value = String([30,31,28,29].includes(dim) ? dim : 30);
  }
  month.addEventListener('change', () => { state.month = Number(month.value); localStorage.setItem('dp-month', state.month); presetDays(); });
  year.addEventListener('change', () => { state.year = Number(year.value); localStorage.setItem('dp-year', state.year); presetDays(); });
  presetDays();
  const err = el('div', { id:'setup-errors' });
  card.append(el('h2', { text:'Monthly payroll' }), el('div', { class:'row' }, [field('Month', month), field('Year', year), field('Days in month', days)]), err);
  card.append(el('div', { class:'actions' }, [el('button', { class:'btn', type:'button', text:'Generate / regenerate', onclick: () => generate(month, year, days, err) })]));
  const list = el('div', { class:'table-wrap' });
  const table = el('table');
  table.append(el('tr', {}, ['Period','Status','Employees','Gross','Net payable',''].map((h) => el('th', { text:h }))));
  runs.runs.forEach((r) => {
    table.append(el('tr', {}, [
      el('td', { text:r.period }), el('td', { text:r.status }), el('td', { class:'num', text:String(r.employees) }),
      el('td', { class:'num', text:String(r.gross) }), el('td', { class:'num', text:String(r.netPayable) }),
      el('td', {}, [el('button', { class:'btn secondary', type:'button', text:'Open', onclick: () => openRun(r.runId) })]),
    ]));
  });
  list.append(table);
  $('#main').replaceChildren(card, el('div', { class:'card' }, [el('h2', { text:'Runs' }), el('p', { class:'hint', text:'Gross on this list is the sum of the month lines, the same figure as the grid.' }), list]));
}

async function generate(month, year, days, err) {
  err.replaceChildren();
  const runs = await api('/api/runs');
  const id = 'RUN-' + year.value + '-' + String(month.value).padStart(2, '0');
  const existing = runs.runs.find((r) => r.runId === id);
  let regenerate = false;
  if (existing && existing.status === 'Finalized') { err.replaceChildren(msgBox('bad', 'This month is finalized. Reopen it before generating again.')); return; }
  if (existing && existing.employees) {
    if (!confirm('Regenerate ' + existing.period + '? Payable days and hold reset. Miscellaneous items are kept.')) return;
    regenerate = true;
  } else if (!confirm('Generate ' + month.options[month.selectedIndex].text + ' ' + year.value + ' on a ' + days.value + '-day month?')) return;
  try {
    const opened = await api('/api/runs', { method:'POST', body: JSON.stringify({ month: Number(month.value), year: Number(year.value), days: Number(days.value), regenerate }) });
    err.replaceChildren();
    let pending = opened.pending, last = opened;
    while (pending > 0) {
      last = await api('/api/runs/' + opened.runId + '/compute', { method:'POST', body:'{}' });
      pending = last.pending;
      toast(last.message);
    }
    toast(last.message || opened.message);
    openRun(opened.runId);
  } catch (e) {
    const errors = (e.data && e.data.errors) || [e.message];
    err.replaceChildren(msgBox('bad', 'Payroll setup needs fixing. ' + errors.join(' ')));
  }
}

async function openRun(runId, page=1) {
  const data = await api('/api/runs/' + encodeURIComponent(runId) + '?page=' + page);
  const run = data.run;
  const card = el('div', { class:'card' });
  card.append(el('h2', { text: run.period + ' \xB7 ' + run.status }));
  card.append(el('p', { text: run.employees + ' employees \xB7 gross ' + run.gross + ' \xB7 deductions ' + run.deductions + ' \xB7 net payable ' + run.netPayable + (run.errors ? ' \xB7 ' + run.errors + ' with errors' : '') }));
  if (run.status !== 'Finalized') {
    card.append(el('p', { class:'hint', text:'Bank, register, PF and ESIC files are made only from a finalized month.' }));
  }
  const edits = new Map();
  const table = el('table');
  table.append(el('tr', {}, ['Employee','Status','CTC','Days','Hold','Gross','Deductions','Net','',''].map((h) => el('th', { text:h }))));
  data.lines.forEach((l) => {
    const days = input({ type:'number', value:String(l.payableDays), step:'0.5', min:'0' });
    const hold = input({ type:'number', value:String(l.hold), min:'0' });
    days.style.width = '80px'; hold.style.width = '90px';
    if (run.status === 'Finalized') { days.disabled = true; hold.disabled = true; }
    const mark = () => edits.set(l.employeeId, { employeeId: l.employeeId, payableDays: Number(days.value), hold: Number(hold.value), extras: l.extras });
    days.addEventListener('input', () => { state.dirty = true; mark(); });
    hold.addEventListener('input', () => { state.dirty = true; mark(); });
    const tr = el('tr', { class: l.errors ? 'bad' : (l.warnings ? 'warn' : '') });
    tr.append(
      el('td', { text: l.name + ' \xB7 ' + l.employeeId }),
      el('td', { text: l.empStatus || '' }),
      el('td', { class:'num', text: String(l.ctc) }),
      el('td', {}, [days]), el('td', {}, [hold]),
      el('td', { class:'num', text:String(l.gross) }),
      el('td', { class:'num', text:String(l.deductions) }),
      el('td', { class:'num', text:String(l.netPayable) }),
      el('td', {}, [el('button', { class:'btn secondary', type:'button', text:'Slip', onclick: () => showSlip(runId, l.employeeId) })]),
      el('td', {}, [el('button', { class:'btn secondary', type:'button', text:'Misc (' + (l.extras||[]).length + ')', onclick: () => miscDialog(runId, l, data.miscHeads) })]),
    );
    if (l.errors || l.warnings) tr.title = l.errors || l.warnings;
    table.append(tr);
  });
  const actions = [];
  let slipPanel = null;
  let sendBtn = null;
  if (run.status !== 'Finalized') {
    actions.push(el('button', { class:'btn', type:'button', text:'Save & recalculate', onclick: async () => {
      if (!edits.size) { toast('Nothing to save.'); return; }
      const res = await api('/api/runs/' + runId + '/lines', { method:'PUT', body: JSON.stringify({ lines: [...edits.values()] }) });
      state.dirty = false; toast(res.message); openRun(runId, page);
    }}));
    actions.push(el('button', { class:'btn', type:'button', text:'Finalize month', onclick: async () => {
      if (!confirm('Finalize ' + run.period + '? Figures freeze.')) return;
      if (!confirm('Finalize now? This is the second confirmation.')) return;
      try { const res = await api('/api/runs/' + runId + '/finalize', { method:'POST', body:'{}' }); toast(res.message); openRun(runId, page); }
      catch (e) { toast(e.message); }
    }}));
  } else {
    actions.push(el('button', { class:'btn warn', type:'button', text:'Reopen', onclick: async () => {
      const phrase = prompt('Type REOPEN to unlock this month.');
      if (phrase == null) return;
      try { const res = await api('/api/runs/' + runId + '/reopen', { method:'POST', body: JSON.stringify({ phrase }) }); toast(res.message); openRun(runId, page); }
      catch (e) { toast(e.message); }
    }}));
    slipPanel = el('div');
    sendBtn = el('button', { class:'btn', type:'button', text:'Send by email', disabled:'disabled' });
    sendBtn.addEventListener('click', async () => {
      try {
        const res = await api('/api/runs/' + runId + '/emails', { method:'POST', body:'{}' });
        toast(res.message);
        pollPayslips(runId, slipPanel, sendBtn);
      } catch (e) { toast(e.message); }
    });
    actions.push(el('button', { class:'btn', type:'button', text:'Generate payslips', onclick: async () => {
      try {
        const res = await api('/api/runs/' + runId + '/payslips', { method:'POST', body:'{}' });
        toast(res.message);
        pollPayslips(runId, slipPanel, sendBtn);
      } catch (e) { toast(e.message); }
    }}));
    actions.push(sendBtn);
    actions.push(el('button', { class:'btn secondary', type:'button', text:'Retry failed', onclick: async () => {
      try {
        const gen = await api('/api/runs/' + runId + '/payslips/retry', { method:'POST', body:'{}' });
        toast(gen.message);
        const mail = await api('/api/runs/' + runId + '/emails/retry', { method:'POST', body:'{}' }).catch((e) => ({ message: e.message }));
        if (mail && mail.message && mail.message !== gen.message) toast(mail.message);
        pollPayslips(runId, slipPanel, sendBtn);
      } catch (e) { toast(e.message); }
    }}));
    actions.push(el('button', { class:'btn secondary', type:'button', text:'GitHub Actions fallback', onclick: () => jobForm(runId) }));
  }
  actions.push(el('button', { class:'btn secondary', type:'button', text:'Back to runs', onclick: () => { if (guardLeave()) { state.dirty=false; viewPayroll(); } } }));
  card.append(el('div', { class:'table-wrap' }, [el('p', { class:'hint', text:'Swipe sideways if a column is off the screen.' }), table]));
  card.append(el('div', { class:'pager' }, [
    el('button', { class:'btn secondary', type:'button', text:'Previous', onclick: () => { if (page>1) openRun(runId, page-1); } }),
    el('span', { text:'Page ' + page }),
    el('button', { class:'btn secondary', type:'button', text:'Next', onclick: () => { if (page * data.pageSize < data.total) openRun(runId, page+1); } }),
  ]));
  card.append(el('div', { class:'actions' }, actions));
  if (slipPanel) {
    card.append(slipPanel);
    pollPayslips(runId, slipPanel, sendBtn);
  }
  $('#main').replaceChildren(card);
}

async function miscDialog(runId, line, heads) {
  if (!heads.length) { alert('No miscellaneous pay heads yet. Create one under Pay heads, type Miscellaneous.'); return; }
  const form = el('form', { class:'card' });
  form.append(el('h2', { text:'Miscellaneous \xB7 ' + line.employeeId }));
  const inputs = {};
  heads.forEach((h) => {
    const cur = (line.extras || []).find((e) => e.code === h.code);
    const i = input({ type:'number', min:'0', value: cur ? String(cur.amount) : '' });
    inputs[h.code] = i;
    form.append(field(h.code + ' ' + h.name, i));
  });
  form.append(el('p', { class:'hint', text:'At 0 payable days these amounts are not paid.' }));
  form.append(el('div', { class:'actions' }, [el('button', { class:'btn', type:'submit', text:'Save items' })]));
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const extras = heads.map((h) => ({ code: h.code, amount: inputs[h.code].value })).filter((x) => x.amount !== '');
    const res = await api('/api/runs/' + runId + '/lines', { method:'PUT', body: JSON.stringify({ lines: [{ employeeId: line.employeeId, extras }] }) });
    toast(res.message); openRun(runId);
  });
  $('#main').replaceChildren(form);
}

async function showSlip(runId, employeeId) {
  const data = await api('/api/runs/' + encodeURIComponent(runId) + '/slip/' + encodeURIComponent(employeeId));
  const s = data.slip;
  const card = el('div', { class:'slip card' });
  if (s.draft) card.append(el('div', { class:'draft-mark', text:'DRAFT' }));
  card.append(el('h2', { text: (s.company && s.company.name) || '', style:'text-align:center;color:#1f3a5f' }));
  card.append(el('p', { class:'hint', text: (s.company && s.company.address) || '', style:'text-align:center' }));
  card.append(el('h3', { text: s.title }));
  const info = el('div', { class:'row' });
  const left = el('div'); const right = el('div');
  [['Employee ID', s.employee.employeeId],['Name', s.employee.name],['Designation', s.employee.designation],['Department', s.employee.department],['Date of joining', s.employee.dateOfJoining],['Location', s.employee.location]].forEach(([k,v]) => left.append(el('div', { text: k + ': ' + (v || '') })));
  [['PAN', s.employee.pan],['UAN', s.employee.uan],['ESIC IP No.', s.employee.esicIp],['Bank', s.employee.bankName],['Account', s.employee.accountMasked],['Paid days', s.payableDays + ' / ' + s.totalDays]].forEach(([k,v]) => right.append(el('div', { text: k + ': ' + (v || '') })));
  info.append(left, right);
  const table = el('table');
  table.append(el('tr', {}, ['Earnings','Amount','Deductions','Amount'].map((h) => el('th', { text:h }))));
  const n = Math.max(s.earnings.length, s.deductions.length, 1);
  for (let i = 0; i < n; i++) {
    const a = s.earnings[i], b = s.deductions[i];
    table.append(el('tr', {}, [el('td', { text: a ? a.name : '' }), el('td', { class:'num', text: a ? String(a.amount) : '' }), el('td', { text: b ? b.name : '' }), el('td', { class:'num', text: b ? String(b.amount) : '' })]));
  }
  table.append(el('tr', {}, [el('td', { text:'Gross earnings' }), el('td', { class:'num', text:String(s.totals.grossEarnings) }), el('td', { text:'Total deductions' }), el('td', { class:'num', text:String(s.totals.totalDeductions) })]));
  card.append(info, el('div', { class:'table-wrap' }, [table]));
  card.append(el('div', { class:'net' }, [el('span', { text: s.netLabel }), el('b', { text: 'Rs ' + s.money.netPayable })]));
  card.append(el('p', { text: s.words }));
  if (s.ytd) card.append(el('p', { class:'hint', text: 'Year-to-date ' + s.ytd.label + ': net pay Rs ' + s.ytd.net + '. ' + (s.ytd.note || '') }));
  card.append(el('div', { class:'actions' }, [el('button', { class:'btn secondary', type:'button', text:'Back', onclick: () => openRun(runId) })]));
  $('#main').replaceChildren(card);
}

let payslipPoll = 0;
async function pollPayslips(runId, panel, sendBtn) {
  clearTimeout(payslipPoll);
  try {
    const s = await api('/api/runs/' + encodeURIComponent(runId) + '/payslips');
    const g = s.generate || {};
    const em = s.email || {};
    const kids = [
      el('p', { text: (g.uploaded || 0) + ' of ' + (g.total || 0) + ' uploaded. Failed ' + (g.failed || 0) + '.' }),
    ];
    if (s.confirmed) kids.push(msgBox('ok', s.confirmed));
    if (s.chainFailures) kids.push(msgBox('bad', 'Chain errors: ' + s.chainFailures + '. The worker log says payslip chain failed. Slots are released so the job can continue.'));
    kids.push(el('p', { class:'hint', text: 'Email: queued ' + (em.queued || 0) + ', sent ' + (em.sent || 0) + ', failed ' + (em.failed || 0) + ', deferred ' + (em.deferred || 0) + '.' }));
    panel.replaceChildren(...kids);
    if (sendBtn) sendBtn.disabled = !s.canEmail;
    const busy = (g.pending || 0) + (g.working || 0) + (em.queued || 0) > 0;
    if (busy) payslipPoll = setTimeout(() => pollPayslips(runId, panel, sendBtn), 2000);
    else if ((em.deferred || 0) > 0) payslipPoll = setTimeout(() => pollPayslips(runId, panel, sendBtn), 30000);
  } catch (e) {
    panel.replaceChildren(el('p', { class:'hint', text: e.message }));
  }
}

async function jobForm(runId) {
  const send = el('input', { type:'checkbox' });
  const limit = input({ type:'number', placeholder:'blank = everyone' });
  const override = input({ placeholder:'ignored while email mode is test' });
  const shards = input({ type:'number', value:'4', min:'1', max:'25' });
  const box = el('div');
  const card = el('div', { class:'card' }, [
    el('h2', { text:'GitHub Actions fallback' }),
    el('p', { class:'hint', text:'Optional. The Generate payslips and Send by email buttons run inside Cloudflare. Use this only if that pipeline is unavailable. In test mode every recipient is replaced and the lifetime cap still applies.' }),
    el('label', {}, [send, ' Send email']),
    field('Limit (optional)', limit),
    field('Recipient override (production only)', override),
    field('Shards (1\u201325)', shards),
    el('div', { class:'actions' }, [el('button', { class:'btn', type:'button', text:'Start job', onclick: async () => {
      const res = await api('/api/runs/' + runId + '/jobs', { method:'POST', body: JSON.stringify({
        sendEmail: send.checked, limit: limit.value ? Number(limit.value) : null,
        testOverride: override.value, shards: Number(shards.value) || 4, dispatch: true, dispatcher: 'github',
      }) });
      toast(res.message);
      if (res.runnerToken) box.replaceChildren(msgBox('amber', 'Workflow was not started (' + (res.dispatchError || 'dispatch skipped') + '). Runner token (copy now): ' + res.runnerToken));
      state.jobId = res.jobId; state.view = 'job'; viewJob();
    } })]),
    box,
  ]);
  $('#main').replaceChildren(card);
}

async function viewJob() {
  if (!state.jobId) { $('#main').replaceChildren(el('div', { class:'card' }, [el('p', { text:'Open a finalized month and start a slip job.' })])); return; }
  const data = await api('/api/jobs/' + encodeURIComponent(state.jobId));
  const items = await api('/api/jobs/' + encodeURIComponent(state.jobId) + '/items');
  const counts = data.runCounts || {};
  const bits = Object.entries(counts).map(([k, v]) => k + ' ' + v).join(' \xB7 ') || 'no items yet';
  const card = el('div', { class:'card' });
  card.append(el('h2', { text:'Slip job ' + state.jobId }));
  card.append(el('p', { text: bits }));
  if (data.job.dispatchError) card.append(msgBox('amber', data.job.dispatchError));
  const metrics = (data.metrics || []).map((m) => 'shard ' + m.shard + ': render ' + m.renderMs + ' ms for ' + m.renderCount + ', upload ' + m.uploadMs + ' ms, email ' + m.emailMs + ' ms').join(' | ');
  if (metrics) card.append(el('p', { class:'hint', text: metrics }));
  const table = el('table');
  table.append(el('tr', {}, ['Employee','Status','Attempts','Drive file','Error'].map((h) => el('th', { text:h }))));
  items.items.forEach((it) => table.append(el('tr', {}, [
    el('td', { text: it.employee_id }), el('td', { text: it.status }), el('td', { text: String(it.attempts) }),
    el('td', { text: it.drive_file_id || '' }), el('td', { text: it.last_error || '' }),
  ])));
  const logs = el('div');
  (data.logs || []).slice(0, 12).forEach((l) => logs.append(el('div', { class:'hint', text: l.at + ' ' + l.message })));
  card.append(el('div', { class:'table-wrap' }, [table]), logs);
  card.append(el('div', { class:'actions' }, [
    el('a', { href:'/api/jobs/' + encodeURIComponent(state.jobId) + '/export.csv', text:'Download CSV' }),
    el('button', { class:'btn secondary', type:'button', text:'Refresh', onclick: () => viewJob() }),
    el('button', { class:'btn', type:'button', text:'Retry failed / pending', onclick: async () => {
      const res = await api('/api/jobs/' + state.jobId + '/retry', { method:'POST', body:'{}' });
      toast(res.message); viewJob();
    }}),
  ]));
  $('#main').replaceChildren(card);
  clearTimeout(viewJob._t);
  viewJob._t = setTimeout(() => { if (state.view === 'job') viewJob(); }, 2500);
}

async function viewEmail() {
  const s = await api('/api/settings/email');
  const mode = el('select');
  [['test','Test'],['production','Production']].forEach(([v, t]) => { const o = el('option', { value:v, text:t }); if (v===s.mode) o.selected = true; mode.append(o); });
  const phrase = input({ placeholder: s.productionPhrase });
  const cap = input({ type:'number', value:String(s.cap) });
  const daily = input({ type:'number', value:String(s.dailyLimit || 500), min:'1', max:'2000' });
  const mins = input({ type:'number', value:'60', min:'1' });
  const me = await api('/api/me');
  mins.value = String(me.sessionMinutes);
  const card = el('form', { class:'card' });
  card.append(el('h2', { text:'Email and session' }));
  card.append(el('p', { text:'Test inbox: ' + s.testEmail + '. Sent ' + s.sent + ' of cap ' + s.cap + '.' }));
  card.append(el('p', { class:'hint', text: s.note }));
  card.append(field('Mode', mode), field('Confirmation phrase', phrase), field('Test email cap (lifetime)', cap), field('Daily send limit', daily), field('Session minutes (1 or more)', mins));
  card.append(el('div', { class:'actions' }, [el('button', { class:'btn', type:'submit', text:'Save' })]));
  card.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try {
      const res = await api('/api/settings/email', { method:'PUT', body: JSON.stringify({ mode: mode.value, phrase: phrase.value, cap: Number(cap.value), dailyLimit: Number(daily.value), minutes: Number(mins.value) }) });
      toast('Saved. Mode is ' + res.mode + '.');
      boot();
    } catch (e) { toast(e.message); }
  });
  $('#main').replaceChildren(card);
}

api('/api/me').then(() => { $('#login').hidden = true; $('#app').hidden = false; boot(); }).catch(() => {});
<\/script>
</body>
</html>`;
}

// worker/src/index.js
function errorBody(err) {
  if (isD1WriteLimit(err)) return { status: 503, message: WRITE_LIMIT_MESSAGE };
  const status = err.status || 500;
  const message = status === 500 ? "Something went wrong." : err.message;
  return { status, message };
}
var index_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      return new Response(page(), {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff"
        }
      });
    }
    if (request.method === "GET" && url.pathname === "/favicon.ico") {
      return new Response(null, { status: 204 });
    }
    try {
      return await handle(request, env, ctx);
    } catch (err) {
      const mapped = errorBody(err);
      const body = { ok: false, message: mapped.message };
      if (err.extra) Object.assign(body, err.extra);
      if (mapped.status === 500) console.error(err.stack || err.message);
      return Response.json(body, { status: mapped.status });
    }
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(resumePipelines(env, ctx).catch((err) => {
      if (!isD1WriteLimit(err)) console.error(err && err.stack || err);
    }));
  }
};
export {
  index_default as default
};

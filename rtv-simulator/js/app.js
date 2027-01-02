(function () {
  "use strict";

  const {
    DEFAULT_COURSES,
    CATEGORY_META,
    TOTAL_REQUIRED_HOURS,
    STORAGE_KEY,
    YEAR_NAMES,
    PRESET_PLAN,
    UNI_ELEC_CATEGORIES = ["uni_elec_a", "uni_elec_b", "uni_elec_c"],
    UNI_ELEC_TOTAL_HOURS = 12,
    UNI_ELEC_TOTAL_COURSES = 4,
    UNI_ELEC_MIN_PER_BUNDLE = 1,
    UNI_ELEC_MAX_PER_BUNDLE = 2,
  } = window.RTV_DATA;

  const DEFAULT_SUMMER_ENABLED = { 1: true, 2: true, 3: true, 4: false, 5: false };
  const FIXED_CAPPED_CATEGORIES = ["col_elec", "dept_elec"];
  const LEGACY_UNI_ELEC_CODES = new Set(["UNI-E1", "UNI-E2", "UNI-E3", "UNI-E4"]);

  const PLACEMENT_RULES = {
    "HUM 121": { key: "arabic",   label: "اللغة العربية",    remedial: "AL 099" },
    "HUM 120": { key: "english",  label: "اللغة الإنجليزية", remedial: "EL 099" },
    "SCI 108": { key: "computer", label: "مهارات الحاسوب",   remedial: "COMP 099" },
  };

  let state = {
    darkMode: false,
    lightDefaultV2: true,
    calcDefaultV1: true,
    maxYears: 4,
    summerEnabled: { ...DEFAULT_SUMMER_ENABLED },
    terms: {},
    priorCompleted: [],
    placementPassed: { arabic: false, english: false, computer: false },
    onlineOverrides: {},
    regularCap: 18,
    summerCap: 9,
    strictCap: true,
    activeTermId: "Y1S1",
    targetGradTermId: "Y4S2",
    startTermId: "Y1S1",
  };

  let draggedInfo = null;

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isUniElec(category) {
    return UNI_ELEC_CATEGORIES.includes(category);
  }

  function matchesQuery(course, rawQuery) {
    if (!rawQuery) return true;
    const norm = (s) =>
      String(s || "")
        .toLowerCase()
        .replace(/[إأآٱ]/g, "ا")
        .replace(/\s+/g, " ")
        .trim();
    const q = norm(rawQuery);
    if (!q) return true;
    if (norm(course.code).includes(q) || norm(course.name).includes(q)) return true;
    if (Array.isArray(course.equiv) && course.equiv.some((eq) => norm(eq).includes(q))) return true;
    return false;
  }

  function getCourse(code) {
    const base = DEFAULT_COURSES.find((c) => c.code === code);
    if (!base) return null;
    const hasOnlineOverride = Object.prototype.hasOwnProperty.call(state.onlineOverrides, code);
    const isOnline = hasOnlineOverride ? !!state.onlineOverrides[code] : !!base.isOnline;
    return { ...base, isOnline, hasOnlineOverride };
  }

  function isCourseOnlineForTerm(course, term) {
    if (!course) return false;
    if (course.hasOnlineOverride) return !!course.isOnline;
    if (course.onlineInSummer && term && term.type === "summer") return true;
    return !!course.isOnline;
  }

  function getModalityBadgeHtml(course, term, compact = false) {
    const onlineHere = isCourseOnlineForTerm(course, term);
    const pad = compact ? "text-[9px] px-1.5 py-0.5" : "text-[10px] px-1.5 py-0.5";

    if (course.onlineInSummer && !course.hasOnlineOverride) {
      if (term && term.type === "summer") {
        return `<span class="${pad} font-bold rounded badge-online">${compact ? "أونلاين" : "أونلاين (بالصيفي)"}</span>`;
      }
      return `<span class="${pad} font-bold rounded badge-neutral">${compact ? "وجاهي" : "وجاهي (أونلاين صيفاً)"}</span>`;
    }

    if (onlineHere) {
      return `<span class="${pad} font-bold rounded badge-online">أونلاين</span>`;
    }
    return "";
  }

  function getAllCourses() {
    return DEFAULT_COURSES.map((c) => getCourse(c.code));
  }

  function makeTermId(year, type) {
    if (type === "S1") return `Y${year}S1`;
    if (type === "S2") return `Y${year}S2`;
    return `Y${year}SU`;
  }

  function getOrderedTerms() {
    const list = [];
    for (let y = 1; y <= state.maxYears; y++) {
      list.push({ id: makeTermId(y, "S1"), year: y, type: "regular", sub: "S1", label: `${YEAR_NAMES[y]} – الفصل الأول` });
      list.push({ id: makeTermId(y, "S2"), year: y, type: "regular", sub: "S2", label: `${YEAR_NAMES[y]} – الفصل الثاني` });
      if (state.summerEnabled[y]) {
        list.push({ id: makeTermId(y, "SU"), year: y, type: "summer", sub: "SU", label: `${YEAR_NAMES[y]} – الفصل الصيفي` });
      }
    }
    return list;
  }

  function ensureTermArrays() {
    for (let y = 1; y <= 5; y++) {
      for (const sub of ["S1", "S2", "SU"]) {
        const id = makeTermId(y, sub);
        if (!Array.isArray(state.terms[id])) state.terms[id] = [];
      }
    }
  }

  function scrubLegacyCodes() {
    const isValid = (code) => !!getCourse(code);
    state.priorCompleted = state.priorCompleted.filter(isValid);
    for (const tid of Object.keys(state.terms)) {
      if (Array.isArray(state.terms[tid])) {
        state.terms[tid] = state.terms[tid].filter(isValid);
      }
    }
    for (const code of Object.keys(state.onlineOverrides)) {
      if (LEGACY_UNI_ELEC_CODES.has(code) || !isValid(code)) {
        delete state.onlineOverrides[code];
      }
    }
  }

  function getExemptRemedialCodes() {
    const exempt = new Set();
    for (const info of Object.values(PLACEMENT_RULES)) {
      if (state.placementPassed && state.placementPassed[info.key]) {
        exempt.add(info.remedial);
      }
    }
    return exempt;
  }

  function applyPlacementExemption() {
    const exempt = getExemptRemedialCodes();
    if (exempt.size === 0) return;
    state.priorCompleted = state.priorCompleted.filter((c) => !exempt.has(c));
    for (const tid of Object.keys(state.terms)) {
      if (Array.isArray(state.terms[tid])) {
        state.terms[tid] = state.terms[tid].filter((c) => !exempt.has(c));
      }
    }
  }

  function isPlacementOrRemedialSatisfied(code, targetTermId = null) {
    const rule = PLACEMENT_RULES[code];
    if (!rule) return true;
    if (state.placementPassed && state.placementPassed[rule.key]) return true;
    if (state.priorCompleted.includes(rule.remedial)) return true;

    if (targetTermId) {
      const ordered = getOrderedTerms();
      const targetIdx = ordered.findIndex((t) => t.id === targetTermId);
      const remLoc = getCourseLocation(rule.remedial);
      if (remLoc && remLoc.type === "term" && remLoc.index < targetIdx) return true;
    }
    return false;
  }

  function getTermById(id) {
    return getOrderedTerms().find((t) => t.id === id) || null;
  }

  function getCourseLocation(code) {
    if (state.priorCompleted.includes(code)) return { type: "prior", termId: null };
    const ordered = getOrderedTerms();
    for (let i = 0; i < ordered.length; i++) {
      const tid = ordered[i].id;
      if ((state.terms[tid] || []).includes(code)) {
        return { type: "term", termId: tid, index: i };
      }
    }
    return null;
  }

  function getTermHours(termId) {
    return (state.terms[termId] || []).reduce((sum, code) => {
      const c = getCourse(code);
      return sum + (c ? c.hours : 0);
    }, 0);
  }

  function getPriorCompletedHours() {
    return state.priorCompleted.reduce((sum, code) => {
      const c = getCourse(code);
      return sum + (c ? c.hours : 0);
    }, 0);
  }

  function getPriorHoursBeforeTerm(termId) {
    const ordered = getOrderedTerms();
    const idx = ordered.findIndex((t) => t.id === termId);
    let hours = getPriorCompletedHours();
    if (idx <= 0) return hours;
    for (let i = 0; i < idx; i++) {
      hours += getTermHours(ordered[i].id);
    }
    return hours;
  }

  function getCapForTerm(term) {
    return term.type === "summer" ? state.summerCap : state.regularCap;
  }

  function getCoursesUnlockedBy(code) {
    return getAllCourses()
      .filter((c) => c.prereqs.includes(code))
      .map((c) => c.code);
  }

  function getAllUsedCodes() {
    const set = new Set(state.priorCompleted);
    for (const t of getOrderedTerms()) {
      for (const c of state.terms[t.id] || []) set.add(c);
    }
    return set;
  }

  function countUsedInCategory(category, excludeCode = null) {
    const used = getAllUsedCodes();
    let count = 0;
    for (const code of used) {
      if (code === excludeCode) continue;
      const c = getCourse(code);
      if (c && c.category === category) count++;
    }
    return count;
  }

  function getUniElecCounts(excludeCode = null) {
    const counts = {};
    for (const cat of UNI_ELEC_CATEGORIES) {
      counts[cat] = countUsedInCategory(cat, excludeCode);
    }
    return counts;
  }

  function checkUniElecPlacement(targetCategory, excludeCode = null) {
    const counts = getUniElecCounts(excludeCode);
    const totalUsed = UNI_ELEC_CATEGORIES.reduce((s, cat) => s + counts[cat], 0);
    if (totalUsed >= UNI_ELEC_TOTAL_COURSES) {
      return {
        ok: false,
        reason: `اكتملت متطلبات الجامعة الاختيارية (${UNI_ELEC_TOTAL_COURSES} مساقات / ${UNI_ELEC_TOTAL_HOURS} ساعة موزعة على الحزم الثلاث).`,
      };
    }

    const targetCount = counts[targetCategory] || 0;
    if (targetCount >= UNI_ELEC_MAX_PER_BUNDLE) {
      return {
        ok: false,
        reason: "الحد الأقصى في الحزمة الواحدة مساقان (6 ساعات)، ليبقى مساق واحد على الأقل لكل من الحزمتين الأخريين.",
      };
    }

    const nextTargetCount = targetCount + 1;
    if (nextTargetCount >= UNI_ELEC_MAX_PER_BUNDLE) {
      const otherBundlesAtMax = UNI_ELEC_CATEGORIES.filter(
        (cat) => cat !== targetCategory && (counts[cat] || 0) >= UNI_ELEC_MAX_PER_BUNDLE
      ).length;
      if (otherBundlesAtMax > 0) {
        return {
          ok: false,
          reason: "يُسمح بحزمة واحدة فقط أن تصل إلى 6 ساعات (مساقين)؛ الحزم الأخرى حدها مساق واحد (3 ساعات).",
        };
      }
    }

    const projectedMinNeeded = UNI_ELEC_CATEGORIES.reduce((sum, cat) => {
      const c = cat === targetCategory ? nextTargetCount : counts[cat];
      return sum + Math.max(UNI_ELEC_MIN_PER_BUNDLE, c);
    }, 0);

    if (projectedMinNeeded > UNI_ELEC_TOTAL_COURSES) {
      return {
        ok: false,
        reason: "سبق واخترت مساقاً إضافياً (6 ساعات) في حزمة أخرى؛ يجب أخذ مساق واحد على الأقل من كل حزمة من الحزم الثلاث.",
      };
    }

    return { ok: true, reason: "" };
  }

  function getRemainingCourses() {
    const used = getAllUsedCodes();
    const exemptRemedials = getExemptRemedialCodes();
    return getAllCourses().filter((c) => !used.has(c.code) && !exemptRemedials.has(c.code));
  }

  function fixUiLayout() {
    const totalEl = document.getElementById("totalHoursText");
    const splitEl = document.getElementById("totalSplitText");
    if (totalEl && totalEl.parentElement) {
      const wrap = totalEl.parentElement;
      const hasOtherSections =
        (splitEl && wrap.contains(splitEl)) ||
        !!wrap.querySelector("h1, h2, h3, select, #barCompleted");

      if (!hasOtherSections) {
        const cls = totalEl.className || "text-emerald-500 font-extrabold";
        const currentVal = totalEl.textContent || "0";
        const hasWordHour = (wrap.textContent || "").includes("ساعة");
        const pctEl = wrap.querySelector("#totalPctBadge");

        wrap.setAttribute("dir", "rtl");
        wrap.style.display = "inline-flex";
        wrap.style.alignItems = "baseline";
        wrap.style.gap = "0.35rem";
        wrap.style.whiteSpace = "nowrap";

        wrap.innerHTML =
          `<span dir="ltr" class="inline-flex items-baseline gap-1 whitespace-nowrap" style="unicode-bidi: isolate;">` +
            `<span id="totalHoursText" class="${escapeHtml(cls)}">${escapeHtml(currentVal)}</span>` +
            `<span class="opacity-60">/</span>` +
            `<span>${TOTAL_REQUIRED_HOURS}</span>` +
          `</span>` +
          (hasWordHour ? `<span class="text-xs font-semibold text-muted">ساعة</span>` : "");

        if (pctEl) wrap.appendChild(pctEl);
      } else {
        const totalStr = String(TOTAL_REQUIRED_HOURS);
        const isTotalSibling = (node) => {
          if (!node) return false;
          if (node === splitEl || (splitEl && node.nodeType === 1 && node.contains(splitEl))) return false;
          const txt = (node.textContent || "").trim();
          return txt.includes("/") && txt.includes(totalStr) && txt.length <= 24;
        };

        const prev = totalEl.previousSibling;
        const next = totalEl.nextSibling;
        const matchPrev = isTotalSibling(prev) ? prev : null;
        const matchNext = isTotalSibling(next) ? next : null;

        const ltrSpan = document.createElement("span");
        ltrSpan.setAttribute("dir", "ltr");
        ltrSpan.className = "inline-flex items-baseline gap-1 whitespace-nowrap";
        ltrSpan.style.setProperty("unicode-bidi", "isolate");

        wrap.insertBefore(ltrSpan, totalEl);
        if (matchPrev) matchPrev.remove();
        if (matchNext) matchNext.remove();

        ltrSpan.appendChild(totalEl);
        if (matchPrev || matchNext) {
          ltrSpan.insertAdjacentHTML("beforeend", `<span class="opacity-60">/</span><span>${TOTAL_REQUIRED_HOURS}</span>`);
        }

        const hourSibling = Array.from(wrap.childNodes).find(
          (n) =>
            n !== ltrSpan &&
            n !== splitEl &&
            !(splitEl && n.nodeType === 1 && n.contains(splitEl)) &&
            (n.textContent || "").trim() === "ساعة"
        );
        if (hourSibling) {
          wrap.insertBefore(hourSibling, ltrSpan.nextSibling);
        }
      }
    }

    const startSel = document.getElementById("startTermSelect");
    const targetSel = document.getElementById("targetGradSelect");
    [startSel, targetSel].forEach((sel) => {
      if (!sel) return;
      sel.style.minWidth = "min(215px, 100%)";
      sel.style.width = "auto";
      sel.style.maxWidth = "100%";
      if (sel.parentElement) {
        sel.parentElement.style.flexWrap = "wrap";
        sel.parentElement.style.minWidth = "0";
      }
    });
  }

  function checkCanPlaceCourse(code, targetTermId, options = { ignoreCurrentLocation: false, ignoreCap: false }) {
    const course = getCourse(code);
    const term = getTermById(targetTermId);
    if (!course || !term) return { ok: false, reason: "مساق أو فصل غير صالح." };

    const ordered = getOrderedTerms();
    const targetIdx = ordered.findIndex((t) => t.id === targetTermId);
    const existingList = (state.terms[targetTermId] || []).filter(
      (c) => !(options.ignoreCurrentLocation && c === code)
    );

    if (getExemptRemedialCodes().has(code)) {
      return { ok: false, reason: "أنت معفى من مادة الاستدراكي بعد النجاح بامتحان المستوى." };
    }

    if (state.priorCompleted.includes(code)) {
      return { ok: false, reason: "هذا المساق مُعلَّم كـ «منجز مسبقاً»." };
    }

    const loc = getCourseLocation(code);
    if (loc && loc.type === "term" && !options.ignoreCurrentLocation) {
      return { ok: false, reason: `المساق موجود بالفعل في ${getTermById(loc.termId)?.label || loc.termId}.` };
    }

    if (isUniElec(course.category)) {
      const bundleCheck = checkUniElecPlacement(course.category, code);
      if (!bundleCheck.ok) return bundleCheck;
    }

    const catMeta = CATEGORY_META[course.category];
    if (FIXED_CAPPED_CATEGORIES.includes(course.category)) {
      const currentCount = countUsedInCategory(course.category, code);
      if (currentCount >= catMeta.maxCourses) {
        return {
          ok: false,
          reason: `تجاوزت الحد الأقصى لفئة «${catMeta.label}» (${catMeta.maxCourses} ${catMeta.maxCourses === 1 ? "مساق" : "مساقات"}).`,
        };
      }
    }

    if (PLACEMENT_RULES[code] && !isPlacementOrRemedialSatisfied(code, targetTermId)) {
      const rule = PLACEMENT_RULES[code];
      return {
        ok: false,
        reason: `لا يمكن تنزيل ${code} (${rule.label}) إلا بعد النجاح بامتحان المستوى أو إنزال/إنجاز مادة الاستدراكي (${rule.remedial}) في فصل سابق.`,
      };
    }

    const missingPrereqs = [];
    for (const p of course.prereqs) {
      if (state.priorCompleted.includes(p)) continue;
      const pLoc = getCourseLocation(p);
      if (!pLoc || pLoc.type !== "term" || pLoc.index >= targetIdx) {
        missingPrereqs.push(p);
      }
    }
    if (missingPrereqs.length > 0) {
      return { ok: false, reason: `يتطلب إنجاز (${missingPrereqs.join("، ")}) في فصل سابق.` };
    }

    if (course.summerOnly && term.type !== "summer") {
      return { ok: false, reason: `${course.code} يُطرح في الفصل الصيفي حصراً.` };
    }

    if (course.minPriorHours) {
      let priorHrs = getPriorCompletedHours();
      for (let i = 0; i < targetIdx; i++) {
        for (const cCode of state.terms[ordered[i].id] || []) {
          if (options.ignoreCurrentLocation && cCode === code) continue;
          priorHrs += getCourse(cCode)?.hours || 0;
        }
      }
      if (priorHrs < course.minPriorHours) {
        const deficit = course.minPriorHours - priorHrs;
        return {
          ok: false,
          reason: `يشترط إنجاز ${course.minPriorHours} ساعة معتمدة على الأقل قبل الفصل الصيفي للتدريب الميداني. رصيدك قبله: ${priorHrs} ساعة (ينقصك ${deficit} ساعة).`,
        };
      }
    }

    if (course.onlyOnlineCoReq) {
      const nonOnline = existingList.filter((cCode) => !isCourseOnlineForTerm(getCourse(cCode), term));
      if (nonOnline.length > 0) {
        return {
          ok: false,
          reason: `لا يمكن تنزيل مواد وجاهية مع التدريب الميداني في نفس الفصل الصيفي (${nonOnline.join("، ")}).`,
        };
      }
    }

    if (existingList.includes("RTV 322") && !isCourseOnlineForTerm(course, term)) {
      return {
        ok: false,
        reason: "هذا الفصل يحتوي على التدريب الميداني — يُسمح فقط بإضافة المواد الأونلاين.",
      };
    }

    if (state.strictCap && !options.ignoreCap) {
      const currentHours = existingList.reduce((s, cCode) => s + (getCourse(cCode)?.hours || 0), 0);
      const cap = getCapForTerm(term);
      if (currentHours + course.hours > cap) {
        return { ok: false, reason: `يتجاوز سقف الساعات للفصل (${cap} ساعة). يمكنك تعديل السقف من الإعدادات.` };
      }
    }

    return { ok: true, reason: "" };
  }

  function validateFullPlan() {
    const errors = [];
    const errorMap = {};
    const addErr = (termId, code, message) => {
      errors.push({ termId, code, message });
      const k = `${termId}|${code}`;
      if (!errorMap[k]) errorMap[k] = [];
      errorMap[k].push(message);
    };

    const ordered = getOrderedTerms();
    ordered.forEach((term, idx) => {
      const list = state.terms[term.id] || [];
      const hasTraining = list.includes("RTV 322");

      list.forEach((code) => {
        const course = getCourse(code);
        if (!course) return;

        if (PLACEMENT_RULES[code] && !isPlacementOrRemedialSatisfied(code, term.id)) {
          const rule = PLACEMENT_RULES[code];
          addErr(term.id, code, `يتطلب النجاح بامتحان المستوى أو إنجاز/تنزيل الاستدراكي (${rule.remedial}) في فصل سابق.`);
        }

        const missing = [];
        for (const p of course.prereqs) {
          if (state.priorCompleted.includes(p)) continue;
          const pLoc = getCourseLocation(p);
          if (!pLoc || pLoc.type !== "term" || pLoc.index >= idx) {
            missing.push(p);
          }
        }
        if (missing.length > 0) {
          addErr(term.id, code, `المتطلب السابق غير مكتمل في فصل سابق: ${missing.join("، ")}`);
        }

        if (course.summerOnly && term.type !== "summer") {
          addErr(term.id, code, `${course.code} يُطرح في الفصل الصيفي حصراً.`);
        }
        if (course.minPriorHours) {
          const priorHrs = getPriorHoursBeforeTerm(term.id);
          if (priorHrs < course.minPriorHours) {
            addErr(term.id, code, `رصيدك قبل الصيفي ${priorHrs} ساعة (المطلوب ${course.minPriorHours} ساعة).`);
          }
        }
        if (hasTraining && code !== "RTV 322" && !isCourseOnlineForTerm(course, term)) {
          addErr(term.id, code, "مادة غير أونلاين متعارضة مع التدريب الميداني في نفس الفصل الصيفي.");
        }
      });
    });

    const uniCounts = getUniElecCounts();
    const uniTotal = UNI_ELEC_CATEGORIES.reduce((s, cat) => s + uniCounts[cat], 0);
    const bundlesAtMax = UNI_ELEC_CATEGORIES.filter(
      (cat) => uniCounts[cat] >= UNI_ELEC_MAX_PER_BUNDLE
    ).length;
    const anyOverMax = UNI_ELEC_CATEGORIES.some(
      (cat) => uniCounts[cat] > UNI_ELEC_MAX_PER_BUNDLE
    );
    const uniMinNeeded = UNI_ELEC_CATEGORIES.reduce(
      (s, cat) => s + Math.max(UNI_ELEC_MIN_PER_BUNDLE, uniCounts[cat]),
      0
    );
    if (
      uniTotal > UNI_ELEC_TOTAL_COURSES ||
      anyOverMax ||
      bundlesAtMax > 1 ||
      uniMinNeeded > UNI_ELEC_TOTAL_COURSES
    ) {
      const msg =
        uniTotal > UNI_ELEC_TOTAL_COURSES
          ? `تجاوزت الحد الأقصى لمجموع حزم الجامعة الاختيارية (${UNI_ELEC_TOTAL_COURSES} مساقات / ${UNI_ELEC_TOTAL_HOURS} ساعة).`
          : "توزيع حزم الجامعة الاختيارية غير صالح: يُسمح بمساق إضافي واحد (6 ساعات) في حزمة واحدة فقط، مع مساق واحد على الأقل من كل حزمة.";
      let flagged = false;
      for (const term of ordered) {
        for (const code of state.terms[term.id] || []) {
          const c = getCourse(code);
          if (c && isUniElec(c.category)) {
            addErr(term.id, code, msg);
            flagged = true;
            break;
          }
        }
        if (flagged) break;
      }
      if (!flagged) {
        errors.push({ termId: "", code: "الجامعة الاختيارية", message: msg });
      }
    }

    return { errors, errorMap };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          state = {
            ...state,
            ...parsed,
            summerEnabled: { ...DEFAULT_SUMMER_ENABLED, ...(parsed.summerEnabled || {}) },
            terms: parsed.terms && typeof parsed.terms === "object" ? parsed.terms : {},
            priorCompleted: Array.isArray(parsed.priorCompleted) ? parsed.priorCompleted : [],
            placementPassed: {
              arabic: false,
              english: false,
              computer: false,
              ...(parsed.placementPassed && typeof parsed.placementPassed === "object" ? parsed.placementPassed : {}),
            },
            onlineOverrides: parsed.onlineOverrides && typeof parsed.onlineOverrides === "object" ? parsed.onlineOverrides : {},
          };

          if (parsed.lightDefaultV2 !== true) {
            state.darkMode = false;
            state.lightDefaultV2 = true;
          }

          if (parsed.calcDefaultV1 !== true) {
            const hasAnyPlanned = Object.values(state.terms).some(
              (arr) => Array.isArray(arr) && arr.length > 0
            );
            if (state.priorCompleted.length === 0 && !hasAnyPlanned) {
              state.startTermId = "Y1S1";
              state.targetGradTermId = "Y4S2";
              state.activeTermId = "Y1S1";
            }
            state.calcDefaultV1 = true;
          }
        }
      }
    } catch (e) {}
    ensureTermArrays();
    scrubLegacyCodes();
    state.placementPassed = {
      arabic: false,
      english: false,
      computer: false,
      ...(state.placementPassed || {}),
    };
    applyPlacementExemption();
    applyTheme();
  }

  function applyTheme() {
    const html = document.documentElement;
    const sun = document.getElementById("iconSun");
    const moon = document.getElementById("iconMoon");
    const toggle = document.getElementById("btnThemeToggle");
    if (state.darkMode) {
      html.classList.add("dark");
      sun.classList.remove("hidden");
      moon.classList.add("hidden");
      if (toggle) {
        toggle.setAttribute("aria-pressed", "true");
        toggle.setAttribute("title", "التبديل إلى الوضع الأبيض");
      }
    } else {
      html.classList.remove("dark");
      sun.classList.add("hidden");
      moon.classList.remove("hidden");
      if (toggle) {
        toggle.setAttribute("aria-pressed", "false");
        toggle.setAttribute("title", "التبديل إلى الوضع الداكن");
      }
    }
  }

  function showToast(message, type = "error") {
    const container = document.getElementById("toastContainer");
    const colors = {
      error: "bg-red-600 text-white border-red-400",
      success: "bg-emerald-600 text-white border-emerald-400",
      info: "bg-blue-600 text-white border-blue-400",
      warning: "bg-amber-500 text-white border-amber-300",
    };
    const el = document.createElement("div");
    el.className = `pointer-events-auto rounded-xl px-3.5 py-2.5 text-xs font-bold shadow-xl border flex items-start gap-2 transition-all duration-300 ${colors[type] || colors.info}`;
    el.innerHTML = `<span class="flex-1 leading-relaxed">${escapeHtml(message)}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateY(8px)";
      setTimeout(() => el.remove(), 300);
    }, 3600);
  }

  function addCourseToTerm(code, termId) {
    const check = checkCanPlaceCourse(code, termId);
    if (!check.ok) {
      showToast(check.reason, "error");
      return false;
    }
    state.terms[termId].push(code);
    saveState();
    renderAll();
    return true;
  }

  function moveCourse(code, fromTermId, toTermId) {
    if (fromTermId === toTermId) return;
    const check = checkCanPlaceCourse(code, toTermId, { ignoreCurrentLocation: true });
    if (!check.ok) {
      showToast(check.reason, "error");
      return;
    }
    state.terms[fromTermId] = state.terms[fromTermId].filter((c) => c !== code);
    state.terms[toTermId].push(code);
    saveState();
    renderAll();
  }

  function removeCourseFromTerm(code, termId) {
    state.terms[termId] = (state.terms[termId] || []).filter((c) => c !== code);
    saveState();
    renderAll();
  }

  function toggleSummer(year) {
    const id = makeTermId(year, "SU");
    if (state.summerEnabled[year]) {
      const removed = (state.terms[id] || []).length;
      state.terms[id] = [];
      state.summerEnabled[year] = false;
      if (state.activeTermId === id) state.activeTermId = makeTermId(year, "S2");
      if (removed > 0) showToast(`تم إزالة الفصل الصيفي وإرجاع ${removed} مساقاً إلى القائمة المتبقية.`, "info");
    } else {
      state.summerEnabled[year] = true;
    }
    saveState();
    renderAll();
  }

  function removeYear5() {
    const ids = ["Y5S1", "Y5S2", "Y5SU"];
    let removed = 0;
    ids.forEach((id) => {
      removed += (state.terms[id] || []).length;
      state.terms[id] = [];
    });
    state.summerEnabled[5] = false;
    state.maxYears = 4;
    if (ids.includes(state.activeTermId)) state.activeTermId = "Y4S2";
    if (ids.includes(state.startTermId)) state.startTermId = "Y1S1";
    if (ids.includes(state.targetGradTermId)) state.targetGradTermId = "Y4S2";
    saveState();
    renderAll();
    showToast(
      removed > 0
        ? `تمت إزالة السنة الخامسة وإرجاع ${removed} مساقاً إلى القائمة المتبقية.`
        : "تمت إزالة السنة الخامسة.",
      "info"
    );
  }

  function loadPresetPlan() {
    state.priorCompleted = [];
    state.maxYears = 4;
    state.summerEnabled = { ...DEFAULT_SUMMER_ENABLED };
    state.terms = {};
    ensureTermArrays();
    for (const [tid, list] of Object.entries(PRESET_PLAN)) {
      state.terms[tid] = [...list];
    }
    scrubLegacyCodes();
    applyPlacementExemption();
    state.activeTermId = "Y1S1";
    state.startTermId = "Y1S1";
    state.targetGradTermId = "Y4S1";
    saveState();
    renderAll();
    showToast("تمت تعبئة الخطة الاسترشادية الكاملة (132 ساعة) بنجاح!", "success");
  }

  function copyPlanSummary() {
    const ordered = getOrderedTerms();
    const lines = [
      "خطة قسم الإذاعة والتلفزيون – جامعة اليرموك (المسار المنفرد)",
      "========================================",
    ];
    const priorHrs = getPriorCompletedHours();
    if (priorHrs > 0) {
      lines.push(`\n[المواد المنجزة مسبقاً – ${priorHrs} ساعة]`);
      lines.push(state.priorCompleted.map((c) => `• ${c} – ${getCourse(c)?.name}`).join("\n"));
    }
    let total = priorHrs;
    ordered.forEach((term) => {
      const list = state.terms[term.id] || [];
      if (list.length === 0) return;
      const hrs = getTermHours(term.id);
      total += hrs;
      lines.push(`\n[${term.label} – ${hrs} ساعة]`);
      list.forEach((code) => {
        const c = getCourse(code);
        const onlineHere = isCourseOnlineForTerm(c, term);
        const modeTag = c.onlineInSummer && !c.hasOnlineOverride
          ? (onlineHere ? " [أونلاين]" : " [وجاهي]")
          : (onlineHere ? " [أونلاين]" : "");
        lines.push(`• ${c.code} – ${c.name} (${c.hours} س)${modeTag}`);
      });
    });
    lines.push("\n========================================");
    lines.push(`المجموع الكلي: ${total} / ${TOTAL_REQUIRED_HOURS} ساعة معتمدة`);
    const text = lines.join("\n");

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast("تم نسخ ملخص الخطة إلى الحافظة!", "success"))
        .catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast("تم نسخ ملخص الخطة إلى الحافظة!", "success");
    } catch (e) {
      showToast("تعذر النسخ التلقائي.", "error");
    }
    ta.remove();
  }

  function focusTerm(termId) {
    if (!termId) return;
    state.activeTermId = termId;
    saveState();
    renderAll();
    const el = document.querySelector(`[data-term-card="${termId}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function renderAll() {
    const validation = validateFullPlan();
    renderDashboard(validation);
    renderErrorBanner(validation);
    renderTargetGraduation();
    renderSidebar();
    renderTimeline(validation);
    if (!document.getElementById("modalPicker").classList.contains("hidden")) {
      renderPickerModal();
    }
  }

  function renderDashboard(validation) {
    const priorHrs = getPriorCompletedHours();
    const plannedHrs = getOrderedTerms().reduce((s, t) => s + getTermHours(t.id), 0);
    const totalHrs = priorHrs + plannedHrs;
    const remainingHrs = Math.max(0, TOTAL_REQUIRED_HOURS - totalHrs);
    const totalPct = Math.min(100, Math.round((totalHrs / TOTAL_REQUIRED_HOURS) * 100));

    document.getElementById("priorBadgeCount").textContent = state.priorCompleted.length;
    document.getElementById("totalHoursText").textContent = totalHrs;

    const pctBadge = document.getElementById("totalPctBadge");
    if (pctBadge) pctBadge.textContent = `${totalPct}%`;

    document.getElementById("totalSplitText").innerHTML = `
      <span class="badge-neutral px-2.5 py-1 rounded-lg font-semibold">منجزة مسبقاً: <strong class="code-badge">${priorHrs}</strong> س</span>
      <span class="badge-neutral px-2.5 py-1 rounded-lg font-semibold">مخططة بالفصول: <strong class="code-badge">${plannedHrs}</strong> س</span>
      <span class="badge-neutral px-2.5 py-1 rounded-lg font-semibold">المتبقي: <strong id="remainingHoursText" class="code-badge">${remainingHrs}</strong> س</span>
    `;

    const compPct = Math.min(100, (priorHrs / TOTAL_REQUIRED_HOURS) * 100);
    const planPct = Math.min(100 - compPct, (plannedHrs / TOTAL_REQUIRED_HOURS) * 100);
    document.getElementById("barCompleted").style.width = `${compPct}%`;
    document.getElementById("barPlanned").style.width = `${planPct}%`;

    document.getElementById("printSummaryLine").textContent =
      `إجمالي الساعات: \u2066${totalHrs} / ${TOTAL_REQUIRED_HOURS}\u2069 ساعة (${totalPct}%) — منجزة مسبقاً: ${priorHrs} ساعة | مخططة: ${plannedHrs} ساعة`;
    const printDateEl = document.getElementById("printDateLine");
    if (printDateEl) {
      printDateEl.textContent = `تاريخ الطباعة: ${new Date().toLocaleDateString("ar-JO")}`;
    }

    const celeb = document.getElementById("celebrationBanner");
    if (totalHrs === TOTAL_REQUIRED_HOURS && validation.errors.length === 0) {
      celeb.classList.remove("hidden");
    } else {
      celeb.classList.add("hidden");
    }

    const pills = document.getElementById("categoryPills");
    const used = getAllUsedCodes();
    const hoursByCat = {};
    for (const key of Object.keys(CATEGORY_META)) hoursByCat[key] = 0;
    used.forEach((code) => {
      const c = getCourse(code);
      if (c && Object.prototype.hasOwnProperty.call(hoursByCat, c.category)) {
        hoursByCat[c.category] += c.hours;
      }
    });

    const standardOrder = ["uni_req", "col_req", "col_elec", "dept_req", "dept_elec"];
    const standardHtml = standardOrder
      .map((catKey) => {
        const meta = CATEGORY_META[catKey];
        const hrs = hoursByCat[catKey] || 0;
        const done = hrs >= meta.reqHours;
        const catPct = Math.min(100, Math.round((hrs / meta.reqHours) * 100));
        return `
          <div data-cat="${catKey}" title="${escapeHtml(meta.label)}" class="cat-card rounded-xl p-2.5 flex flex-col gap-1.5 ${done ? "is-done" : ""}">
            <div class="flex items-center justify-between gap-1.5">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-2 h-2 rounded-full shrink-0 ${meta.dot}"></span>
                <span class="text-[11px] font-bold leading-snug">${escapeHtml(meta.label)}</span>
              </div>
              ${done ? `<svg class="w-3.5 h-3.5 text-brand shrink-0" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>` : ""}
            </div>
            <div class="flex items-baseline justify-start gap-1.5">
              <span dir="ltr" class="text-sm font-extrabold code-badge ${done ? "text-brand" : ""}" style="unicode-bidi: isolate;">${hrs}/${meta.reqHours}</span>
              <span class="text-[10px] font-semibold text-muted">ساعة</span>
            </div>
            <div class="w-full h-1 rounded-full progress-track overflow-hidden">
              <div class="h-full cat-bar-${catKey} transition-all duration-300" style="width: ${catPct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");

    const uniTotalHrs = UNI_ELEC_CATEGORIES.reduce((s, cat) => s + (hoursByCat[cat] || 0), 0);
    const allBundlesCovered = UNI_ELEC_CATEGORIES.every((cat) => (hoursByCat[cat] || 0) >= 3);
    const uniDone = uniTotalHrs === UNI_ELEC_TOTAL_HOURS && allBundlesCovered;
    const uniPct = Math.min(100, Math.round((uniTotalHrs / UNI_ELEC_TOTAL_HOURS) * 100));

    const bundlesHtml = UNI_ELEC_CATEGORIES.map((catKey) => {
      const meta = CATEGORY_META[catKey];
      const hrs = hoursByCat[catKey] || 0;
      const hasMin = hrs >= 3;
      const hasExtra = hrs >= 6;
      const catPct = Math.min(100, Math.round((hrs / 3) * 100));

      let statusPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full badge-amber shrink-0">متبقّي مساق</span>`;
      if (hasExtra) {
        statusPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full badge-brand shrink-0">أساسي + إضافي</span>`;
      } else if (hasMin) {
        statusPill = `<span class="text-[10px] font-bold px-2 py-0.5 rounded-full badge-brand shrink-0">أساسي ✓</span>`;
      }

      return `
        <div data-cat="${catKey}" title="${escapeHtml(meta.label)}" class="cat-card rounded-xl p-2.5 flex flex-col gap-1.5 ${hasMin ? "is-done" : ""}">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-start gap-1.5 min-w-0">
              <span class="w-2 h-2 rounded-full shrink-0 mt-1.5 ${meta.dot}"></span>
              <span class="text-[11px] font-bold leading-snug">${escapeHtml(meta.label)}</span>
            </div>
          </div>
          <div class="flex items-center justify-between gap-2 flex-wrap pt-0.5">
            <div class="flex items-baseline gap-1.5">
              <span class="text-sm font-extrabold code-badge ${hasMin ? "text-brand" : ""}">${hrs}</span>
              <span class="text-[10px] font-semibold text-muted">ساعة (3–6 س)</span>
            </div>
            ${statusPill}
          </div>
          <div class="w-full h-1 rounded-full progress-track overflow-hidden">
            <div class="h-full cat-bar-${catKey} transition-all duration-300" style="width: ${catPct}%"></div>
          </div>
        </div>
      `;
    }).join("");

    const catsGridHtml = `<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 w-full">${standardHtml}</div>`;

    const uniGroupHtml = `
      <details class="group uni-elec-group w-full rounded-2xl p-3 border divider-line space-y-2.5">
        <summary class="cursor-pointer list-none flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="w-2.5 h-2.5 rounded-full bg-purple-500 shrink-0"></span>
              <span class="text-xs font-extrabold">متطلبات الجامعة الاختيارية (الحزم الثلاث)</span>
              ${uniDone ? `<svg class="w-4 h-4 text-brand shrink-0" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>` : ""}
            </div>
            <p class="text-[11px] text-muted mt-0.5 leading-snug">
              مساق على الأقل من كل حزمة + رابع من أي حزمة (وجاهي عادي • أونلاين صيفي)
            </p>
          </div>
          <div class="flex items-center gap-3 shrink-0">
            <div class="flex items-baseline gap-1.5">
              <span dir="ltr" class="text-base font-extrabold code-badge ${uniDone ? "text-brand" : ""}" style="unicode-bidi: isolate;">${uniTotalHrs}/${UNI_ELEC_TOTAL_HOURS}</span>
              <span class="text-[11px] font-semibold text-muted">ساعة</span>
            </div>
            <svg class="w-4 h-4 text-muted transition-transform duration-200 group-open:rotate-180" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true"><polyline points="6 9 12 15 18 9" /></svg>
          </div>
        </summary>
        <div class="w-full h-1.5 rounded-full progress-track overflow-hidden">
          <div class="h-full bg-purple-500 transition-all duration-300" style="width: ${uniPct}%"></div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
          ${bundlesHtml}
        </div>
      </details>
    `;

    pills.innerHTML = `<div class="w-full space-y-3" style="flex: 1 1 100%; grid-column: 1 / -1;">${catsGridHtml}${uniGroupHtml}</div>`;
  }

  function renderTargetGraduation() {
    const ordered = getOrderedTerms();
    const targetSel = document.getElementById("targetGradSelect");
    const startSel = document.getElementById("startTermSelect");

    if (!ordered.some((t) => t.id === state.targetGradTermId)) {
      state.targetGradTermId = ordered[ordered.length - 1].id;
    }
    if (!ordered.some((t) => t.id === state.startTermId)) {
      state.startTermId = ordered[0].id;
    }

    const optsHtml = ordered.map((t) => `<option value="${t.id}">${t.label}</option>`).join("");
    targetSel.innerHTML = optsHtml;
    startSel.innerHTML = optsHtml;
    targetSel.value = state.targetGradTermId;
    startSel.value = state.startTermId;

    const startIdx = ordered.findIndex((t) => t.id === state.startTermId);
    const targetIdx = ordered.findIndex((t) => t.id === state.targetGradTermId);
    const out = document.getElementById("targetGradOutput");
    const wrap = document.getElementById("targetGradOutputWrap");

    const priorHrs = getPriorCompletedHours();
    const remainingHrs = Math.max(0, TOTAL_REQUIRED_HOURS - priorHrs);
    let isValid = true;

    if (remainingHrs === 0) {
      out.textContent = `لقد أتممت جميع ساعات الخطة (${TOTAL_REQUIRED_HOURS} ساعة).`;
    } else if (targetIdx < startIdx) {
      out.textContent = "فصل التخرج المستهدف يجب أن يكون بعد فصل البداية.";
      isValid = false;
    } else {
      const windowTerms = ordered.slice(startIdx, targetIdx + 1);
      const regularCount = windowTerms.filter((t) => t.type === "regular").length;
      const summerTerms = windowTerms.filter((t) => t.type === "summer");
      const summerCount = summerTerms.length;
      const hasTrainingDone = state.priorCompleted.includes("RTV 322");

      // الساعات المخططة فعلياً في الفصول الصيفية ضمن النطاق
      const plannedSummerHrs = summerTerms.reduce((sum, t) => sum + getTermHours(t.id), 0);

      // خصم صيفي التدريب (6 ساعات) مرة واحدة فقط إذا لم يُنجز وكان هناك فصل صيفي ضمن النطاق
      const trainingHrs = (!hasTrainingDone && summerCount > 0) ? 6 : 0;
      const extraSummerCount = Math.max(0, summerCount - (trainingHrs > 0 ? 1 : 0));

      // أي ساعات مخططة في الفصول الصيفية تتجاوز ساعات التدريب تُخصم من المتبقي على الفصول العادية
      const extraSummerPlannedHrs = Math.max(0, plannedSummerHrs - trainingHrs);
      const regularNeeded = Math.max(0, remainingHrs - trainingHrs - extraSummerPlannedHrs);

      let extraNote = "";
      if (trainingHrs > 0) {
        extraNote = ` (بالإضافة إلى صيفي التدريب ${trainingHrs} ساعات`;
        if (extraSummerCount > 0) {
          extraNote += ` و${extraSummerCount} صيفي إضافي`;
        }
        extraNote += ")";
      } else if (summerCount > 0) {
        extraNote = ` (يتضمن ${summerCount} ${summerCount === 1 ? "فصل صيفي" : "فصول صيفية"})`;
      }

      if (regularCount === 0) {
        out.textContent = `الفترة المحددة لا تحتوي على فصول عادية (المتبقي: ${remainingHrs} ساعة).`;
        isValid = false;
      } else {
        const avg = (regularNeeded / regularCount).toFixed(1);
        out.textContent = `تحتاج معدل ${avg} ساعة لكل فصل عادي متبقٍّ (${regularCount} فصول)${extraNote} للتخرج في موعدك.`;
      }
    }

    if (wrap) {
      wrap.classList.toggle("badge-brand", isValid);
      wrap.classList.toggle("badge-amber", !isValid);
    }
  }

  function renderErrorBanner(validation) {
    const banner = document.getElementById("errorBanner");
    const list = document.getElementById("errorList");
    if (validation.errors.length === 0) {
      banner.classList.add("hidden");
      return;
    }
    banner.classList.remove("hidden");
    document.getElementById("errorCount").textContent = validation.errors.length;
    list.innerHTML = validation.errors
      .map((e) => {
        const tLabel = e.termId ? (getTermById(e.termId)?.label || e.termId) : "المواد المنجزة";
        return `
          <li class="flex items-center justify-between gap-2">
            <span>• <strong class="code-badge">${escapeHtml(e.code)}</strong> في (${escapeHtml(tLabel)}): ${escapeHtml(e.message)}</span>
            ${e.termId ? `<button type="button" data-focus-term="${escapeHtml(e.termId)}" class="shrink-0 underline font-bold hover:opacity-80">انتقال</button>` : ""}
          </li>
        `;
      })
      .join("");

    list.querySelectorAll("[data-focus-term]").forEach((btn) => {
      btn.addEventListener("click", () => focusTerm(btn.dataset.focusTerm));
    });
  }

  function renderSidebar() {
    const activeTerm = getTermById(state.activeTermId) || getOrderedTerms()[0];
    if (activeTerm) state.activeTermId = activeTerm.id;
    document.getElementById("activeTermLabel").textContent = activeTerm ? activeTerm.label : "—";

    const query = document.getElementById("sidebarSearch").value.trim().toLowerCase();
    const catFilter = document.getElementById("sidebarCatFilter").value;
    const eligibleOnly = document.getElementById("sidebarEligibleOnly").checked;

    let courses = getRemainingCourses();

    courses = courses.filter((c) => {
      if (catFilter !== "all" && c.category !== catFilter) return false;
      if (!matchesQuery(c, query)) return false;
      if (eligibleOnly && activeTerm) return checkCanPlaceCourse(c.code, activeTerm.id).ok;
      return true;
    });

    const clearBtn = document.getElementById("btnClearSidebarSearch");
    if (clearBtn) clearBtn.classList.toggle("hidden", query.length === 0);
    const allRemaining = getRemainingCourses();
    document.getElementById("remainingCountBadge").textContent = allRemaining.length;
    const shownEl = document.getElementById("sidebarShownCount");
    if (shownEl) shownEl.textContent = courses.length === allRemaining.length ? "" : `يعرض ${courses.length} من ${allRemaining.length}`;

    const listEl = document.getElementById("sidebarCourseList");
    if (courses.length === 0) {
      listEl.innerHTML = `<div class="text-center text-xs text-muted py-6">لا توجد مساقات مطابقة للبحث أو الفلتر.</div>`;
      return;
    }

    listEl.innerHTML = courses
      .map((c) => {
        const check = activeTerm ? checkCanPlaceCourse(c.code, activeTerm.id) : { ok: true, reason: "" };
        const isLocked = !check.ok;
        return `
          <div
            draggable="true"
            data-sidebar-code="${escapeHtml(c.code)}"
            class="course-chip course-chip-sidebar surface-elevated rounded-xl p-2.5 cat-${c.category} ${isLocked ? "is-locked" : "cursor-pointer hover:border-emerald-500"}"
            title="${escapeHtml(isLocked ? check.reason : "اضغط لإضافتها إلى الفصل النشط أو اسحبها إلى أي فصل")}"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center flex-wrap gap-1.5">
                  <span class="text-xs font-extrabold code-badge">${escapeHtml(c.code)}</span>
                  <span class="text-[10px] font-bold px-1.5 py-0.5 rounded badge-neutral"><span class="code-badge">${c.hours}</span> س</span>
                  ${getModalityBadgeHtml(c, activeTerm, false)}
                  ${c.summerOnly ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded badge-amber">صيفي حصراً</span>` : ""}
                </div>
                <p class="text-xs font-semibold mt-1 leading-snug">${escapeHtml(c.name)}</p>
                ${c.prereqs.length ? `<p class="text-[10px] text-muted mt-1">المتطلب: <span class="code-badge">${escapeHtml(c.prereqs.join("، "))}</span></p>` : ""}
                ${c.prereqNote ? `<p class="text-[10px] text-muted mt-0.5 leading-snug">${escapeHtml(c.prereqNote)}</p>` : ""}
                ${Array.isArray(c.equiv) && c.equiv.length ? `<p class="text-[10px] text-muted mt-0.5">المكافئ: <span class="code-badge">${escapeHtml(c.equiv.join("، "))}</span></p>` : ""}
                ${isLocked ? `<p class="text-[10px] badge-danger px-1.5 py-0.5 rounded font-semibold mt-1 leading-snug">🔒 ${escapeHtml(check.reason)}</p>` : ""}
              </div>
              <button
                type="button"
                data-add-code="${escapeHtml(c.code)}"
                class="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-sm font-bold transition ${isLocked ? "bg-red-500/10 text-red-500 hover:bg-red-500/20" : "bg-emerald-600 text-white hover:bg-emerald-700"}"
                title="إضافة للفصل النشط"
                aria-label="إضافة ${escapeHtml(c.code)} للفصل النشط"
              >+</button>
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-add-code]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        addCourseToTerm(btn.dataset.addCode, state.activeTermId);
      });
    });

    listEl.querySelectorAll("[data-sidebar-code]").forEach((card) => {
      card.addEventListener("click", () => addCourseToTerm(card.dataset.sidebarCode, state.activeTermId));
      card.addEventListener("dragstart", (e) => {
        draggedInfo = { code: card.dataset.sidebarCode, fromTermId: null };
        e.dataTransfer.setData("text/plain", card.dataset.sidebarCode);
      });
      card.addEventListener("dragend", () => { draggedInfo = null; });
      card.addEventListener("mouseenter", () => applyChainHighlight(card.dataset.sidebarCode));
      card.addEventListener("mouseleave", clearChainHighlight);
    });
  }

  function renderTimeline(validation) {
    const container = document.getElementById("yearsContainer");
    const addYear5Wrap = document.getElementById("addYear5Wrap");
    addYear5Wrap.style.display = state.maxYears >= 5 ? "none" : "flex";

    let html = "";
    for (let y = 1; y <= state.maxYears; y++) {
      const hasSummer = !!state.summerEnabled[y];
      const termIds = [makeTermId(y, "S1"), makeTermId(y, "S2")];
      if (hasSummer) termIds.push(makeTermId(y, "SU"));

      html += `
        <div class="year-block space-y-2.5">
          <div class="flex items-center justify-between gap-2 px-1">
            <h2 class="text-sm sm:text-base font-extrabold flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              ${YEAR_NAMES[y]}
            </h2>
            <div class="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                data-toggle-summer="${y}"
                class="no-print text-xs font-bold px-3 py-1 rounded-xl border transition ${hasSummer ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:bg-amber-500/20" : "surface-card hover:border-amber-500 text-muted hover:text-amber-500"}"
              >
                ${hasSummer ? "− إزالة الفصل الصيفي" : "+ إضافة فصل صيفي"}
              </button>
              ${y === 5 ? `<button type="button" data-remove-year5="true" class="no-print text-xs font-bold px-3 py-1 rounded-xl border border-red-500/40 bg-red-500/10 text-red-500 hover:bg-red-500/20 transition">− إزالة السنة الخامسة</button>` : ""}
            </div>
          </div>
          <div class="grid grid-cols-1 ${hasSummer ? "md:grid-cols-2 lg:grid-cols-3 has-summer-print" : "md:grid-cols-2"} gap-3.5 print-grid">
            ${termIds.map((tid) => renderTermCard(tid, validation)).join("")}
          </div>
        </div>
      `;
    }
    container.innerHTML = html;

    container.querySelectorAll("[data-toggle-summer]").forEach((btn) => {
      btn.addEventListener("click", () => toggleSummer(parseInt(btn.dataset.toggleSummer, 10)));
    });
    const removeYear5Btn = container.querySelector("[data-remove-year5]");
    if (removeYear5Btn) {
      removeYear5Btn.addEventListener("click", removeYear5);
    }

    container.querySelectorAll("[data-term-card]").forEach((card) => {
      const tid = card.dataset.termCard;
      card.addEventListener("click", (e) => {
        if (e.target.closest("button") || e.target.closest("[data-placed-code]")) return;
        state.activeTermId = tid;
        saveState();
        renderAll();
      });
      card.addEventListener("dragover", (e) => {
        e.preventDefault();
        card.classList.add("drop-active");
      });
      card.addEventListener("dragleave", () => card.classList.remove("drop-active"));
      card.addEventListener("drop", (e) => {
        e.preventDefault();
        card.classList.remove("drop-active");
        const code = (draggedInfo && draggedInfo.code) || e.dataTransfer.getData("text/plain");
        if (!code) return;
        if (draggedInfo && draggedInfo.fromTermId) {
          moveCourse(code, draggedInfo.fromTermId, tid);
        } else {
          addCourseToTerm(code, tid);
        }
        draggedInfo = null;
      });
    });

    container.querySelectorAll("[data-open-picker]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.activeTermId = btn.dataset.openPicker;
        saveState();
        openPickerModal(btn.dataset.openPicker);
      });
    });

    container.querySelectorAll("[data-remove-course]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        removeCourseFromTerm(btn.dataset.removeCourse, btn.dataset.fromTerm);
      });
    });

    container.querySelectorAll("[data-placed-code]").forEach((chip) => {
      chip.addEventListener("dragstart", (e) => {
        draggedInfo = { code: chip.dataset.placedCode, fromTermId: chip.dataset.fromTerm };
        e.dataTransfer.setData("text/plain", chip.dataset.placedCode);
      });
      chip.addEventListener("dragend", () => { draggedInfo = null; });
      chip.addEventListener("mouseenter", () => applyChainHighlight(chip.dataset.placedCode));
      chip.addEventListener("mouseleave", clearChainHighlight);
    });
  }

  function renderTermCard(termId, validation) {
    const term = getTermById(termId);
    const list = state.terms[termId] || [];
    const hrs = getTermHours(termId);
    const cap = getCapForTerm(term);
    const priorHrs = getPriorHoursBeforeTerm(termId);
    const afterHrs = priorHrs + hrs;
    const isSummer = term.type === "summer";
    const isActive = state.activeTermId === termId;

    const pct = Math.min(100, (hrs / cap) * 100);
    let barColor = "bg-emerald-500";
    if (hrs > cap) barColor = "bg-red-500";
    else if (hrs === cap) barColor = "bg-amber-500";

    const coursesHtml = list.length === 0
      ? `<div class="empty-dropzone h-full min-h-[56px] rounded-xl border border-dashed divider-line flex items-center justify-center text-[11px] text-muted">اسحب مساقاً إلى هنا أو اضغط إضافة</div>`
      : list.map((code) => {
          const c = getCourse(code);
          const errs = validation.errorMap[`${termId}|${code}`] || [];
          const hasErr = errs.length > 0;
          const equivTxt = Array.isArray(c.equiv) && c.equiv.length ? ` | المكافئ: ${c.equiv.join("، ")}` : "";
          const titleMsg = hasErr
            ? errs.join(" | ")
            : (c.prereqNote
                ? c.prereqNote
                : c.prereqs.length
                  ? `المتطلب: ${c.prereqs.join("، ")}`
                  : "بدون متطلب سابق") + equivTxt;
          return `
            <div
              draggable="true"
              data-placed-code="${escapeHtml(c.code)}"
              data-from-term="${escapeHtml(termId)}"
              class="course-chip surface-elevated rounded-xl px-2.5 py-2 cat-${c.category} cursor-grab active:cursor-grabbing ${hasErr ? "has-error" : ""}"
              title="${escapeHtml(titleMsg)}"
            >
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <div class="flex items-center flex-wrap gap-1">
                    <span class="text-[11px] font-extrabold code-badge">${escapeHtml(c.code)}</span>
                    <span class="text-[10px] font-bold text-muted code-badge">(${c.hours})</span>
                    ${getModalityBadgeHtml(c, term, true)}
                    ${c.summerOnly ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded badge-amber">صيفي</span>` : ""}
                  </div>
                  <p class="text-[11px] font-semibold leading-snug mt-0.5">${escapeHtml(c.name)}</p>
                  ${hasErr ? `<p class="text-[10px] badge-danger px-1.5 py-0.5 rounded font-bold mt-1 leading-snug">⚠ ${escapeHtml(errs[0])}</p>` : ""}
                </div>
                <button
                  type="button"
                  data-remove-course="${escapeHtml(c.code)}"
                  data-from-term="${escapeHtml(termId)}"
                  class="no-print shrink-0 w-5 h-5 rounded-md hover:bg-red-500/20 text-muted hover:text-red-500 flex items-center justify-center text-sm leading-none transition"
                  title="إزالة المساق"
                  aria-label="إزالة ${escapeHtml(c.code)}"
                >×</button>
              </div>
            </div>
          `;
        }).join("");

    return `
      <div
        data-term-card="${termId}"
        class="term-card rounded-2xl p-3 flex flex-col gap-2.5 transition ${isActive ? "semester-active" : ""} ${isSummer ? "is-summer" : ""}"
      >
        <div class="flex items-start justify-between gap-2">
          <div>
            <h3 class="text-xs sm:text-sm font-extrabold">${term.label}</h3>
            <p class="text-[11px] font-medium text-muted mt-0.5">قبله <span class="code-badge font-bold">${priorHrs}</span> س • بعده <span class="code-badge font-bold">${afterHrs}</span> س</p>
          </div>
          <span class="text-xs font-extrabold px-2 py-0.5 rounded-lg surface-elevated ${hrs > cap ? "text-red-500" : hrs === cap ? "text-amber-500" : "text-emerald-500"}">
            <span dir="ltr" class="code-badge" style="unicode-bidi: isolate;">${hrs}/${cap}</span> س
          </span>
        </div>

        ${isSummer ? `<div class="text-[10px] font-bold px-2 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">فصل صيفي — يُسمح بالتدريب الميداني، وحزم الجامعة الاختيارية تُحسب أونلاين هنا</div>` : ""}

        <div class="w-full h-1.5 rounded-full progress-track overflow-hidden">
          <div class="h-full ${barColor} transition-all duration-300" style="width: ${pct}%"></div>
        </div>

        <div class="flex-1 space-y-1.5 min-h-[64px]">${coursesHtml}</div>

        <button
          type="button"
          data-open-picker="${termId}"
          class="btn-add-term-course no-print w-full py-1.5 rounded-xl text-[11px] font-bold surface-elevated hover:border-emerald-500 hover:text-emerald-500 transition"
        >+ أضف مساقاً</button>
      </div>
    `;
  }

  function applyChainHighlight(code) {
    const course = getCourse(code);
    if (!course) return;
    const prereqs = new Set(course.prereqs);
    const unlocks = new Set(getCoursesUnlockedBy(code));

    document.querySelectorAll("[data-placed-code], [data-sidebar-code]").forEach((el) => {
      const cCode = el.dataset.placedCode || el.dataset.sidebarCode;
      el.classList.remove("highlight-self", "highlight-prereq", "highlight-unlock", "highlight-dim");
      if (cCode === code) el.classList.add("highlight-self");
      else if (prereqs.has(cCode)) el.classList.add("highlight-prereq");
      else if (unlocks.has(cCode)) el.classList.add("highlight-unlock");
      else el.classList.add("highlight-dim");
    });
  }

  function clearChainHighlight() {
    document.querySelectorAll(".highlight-self, .highlight-prereq, .highlight-unlock, .highlight-dim").forEach((el) => {
      el.classList.remove("highlight-self", "highlight-prereq", "highlight-unlock", "highlight-dim");
    });
  }

  function openModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.remove("hidden");
    m.classList.add("flex");
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.add("hidden");
    m.classList.remove("flex");
  }

  function closeAllModals() {
    document.querySelectorAll("[id^='modal']").forEach((m) => {
      m.classList.add("hidden");
      m.classList.remove("flex");
    });
  }

  function renderPriorModal() {
    const cbAr = document.getElementById("placementArabic");
    const cbEn = document.getElementById("placementEnglish");
    const cbCo = document.getElementById("placementComputer");
    if (cbAr) cbAr.checked = !!state.placementPassed.arabic;
    if (cbEn) cbEn.checked = !!state.placementPassed.english;
    if (cbCo) cbCo.checked = !!state.placementPassed.computer;

    const q = document.getElementById("priorSearch").value.trim().toLowerCase();
    const cat = document.getElementById("priorCatFilter").value;
    const hrs = getPriorCompletedHours();

    document.getElementById("priorModalHours").textContent = hrs;
    const b80 = document.getElementById("prior80Badge");
    if (hrs >= 80) {
      b80.textContent = "✓ مؤهل للتدريب الميداني (+80 ساعة)";
      b80.className = "px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
    } else {
      b80.textContent = `ينقصك ${80 - hrs} ساعة للتدريب الميداني`;
      b80.className = "px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400";
    }

    const uniCounts = getUniElecCounts();
    const uniTotalUsed = UNI_ELEC_CATEGORIES.reduce((s, k) => s + uniCounts[k], 0);
    const exemptRemedials = getExemptRemedialCodes();

    const container = document.getElementById("priorCourseList");
    let html = `
      <div class="rounded-xl px-3 py-2 text-[11px] font-semibold bg-[var(--md-surface-container-low)] border divider-line text-muted">
        حزم الجامعة الاختيارية: المحدد حالياً <strong class="code-badge text-brand">${uniTotalUsed}/${UNI_ELEC_TOTAL_COURSES}</strong> مساقات (${uniTotalUsed * 3}/${UNI_ELEC_TOTAL_HOURS} ساعة) — مساق على الأقل من كل حزمة + الرابع من أي حزمة.
      </div>
    `;
    let hasResults = false;

    for (const [catKey, meta] of Object.entries(CATEGORY_META)) {
      if (cat !== "all" && cat !== catKey) continue;
      const list = getAllCourses().filter((c) => {
        if (exemptRemedials.has(c.code)) return false;
        if (c.category !== catKey) return false;
        if (!matchesQuery(c, q)) return false;
        return true;
      });
      if (list.length === 0) continue;
      hasResults = true;

      const headerSubtitle = isUniElec(catKey)
        ? "(مساق واحد على الأقل – 3 إلى 6 ساعات)"
        : `(${meta.reqHours} ساعة)`;

      html += `
        <div>
          <div class="flex items-center justify-between gap-2 mb-2">
            <h4 class="text-xs font-extrabold flex items-center gap-1.5 leading-snug">
              <span class="w-2.5 h-2.5 rounded-full shrink-0 ${meta.dot}"></span>
              <span>${escapeHtml(meta.label)} <span class="font-semibold text-muted">${headerSubtitle}</span></span>
            </h4>
            ${!isUniElec(catKey) ? `<button type="button" data-select-cat="${catKey}" class="text-[11px] font-bold text-emerald-500 hover:underline shrink-0">تحديد الكل</button>` : ""}
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            ${list.map((c) => {
              const checked = state.priorCompleted.includes(c.code);
              return `
                <label class="flex items-center gap-2.5 p-2.5 rounded-xl surface-elevated cursor-pointer cat-${c.category} ${checked ? "border-emerald-500/60 bg-emerald-500/10" : ""}">
                  <input type="checkbox" data-prior-code="${escapeHtml(c.code)}" ${checked ? "checked" : ""} class="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 shrink-0" />
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <span class="text-xs font-extrabold code-badge">${escapeHtml(c.code)}</span>
                      <span class="text-[10px] text-muted code-badge">(${c.hours} س)</span>
                    </div>
                    <p class="text-[11px] font-semibold truncate">${escapeHtml(c.name)}</p>
                    ${Array.isArray(c.equiv) && c.equiv.length ? `<p class="text-[10px] text-muted truncate">مكافئ: <span class="code-badge">${escapeHtml(c.equiv.join("، "))}</span></p>` : ""}
                  </div>
                </label>
              `;
            }).join("")}
          </div>
        </div>
      `;
    }
    container.innerHTML = hasResults ? html : `<p class="text-center text-xs text-muted py-6">لا توجد نتائج مطابقة.</p>`;

    container.querySelectorAll("[data-prior-code]").forEach((cb) => {
      cb.addEventListener("change", () => {
        const code = cb.dataset.priorCode;
        const course = getCourse(code);
        if (cb.checked) {
          if (course && isUniElec(course.category)) {
            const check = checkUniElecPlacement(course.category, code);
            if (!check.ok) {
              cb.checked = false;
              showToast(check.reason, "error");
              return;
            }
          }
          if (!state.priorCompleted.includes(code)) state.priorCompleted.push(code);
          for (const tid of Object.keys(state.terms)) {
            state.terms[tid] = state.terms[tid].filter((x) => x !== code);
          }
        } else {
          state.priorCompleted = state.priorCompleted.filter((x) => x !== code);
        }
        saveState();
        renderPriorModal();
        renderAll();
      });
    });

    container.querySelectorAll("[data-select-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const catKey = btn.dataset.selectCat;
        const catCourses = getAllCourses().filter((c) => c.category === catKey);
        const maxC = CATEGORY_META[catKey].maxCourses;
        let added = 0;
        for (const c of catCourses) {
          if (exemptRemedials.has(c.code)) continue;
          if (state.priorCompleted.includes(c.code)) continue;
          if (isUniElec(catKey) && !checkUniElecPlacement(catKey, c.code).ok) break;
          if (FIXED_CAPPED_CATEGORIES.includes(catKey) && countUsedInCategory(catKey) >= maxC) break;
          state.priorCompleted.push(c.code);
          for (const tid of Object.keys(state.terms)) {
            state.terms[tid] = state.terms[tid].filter((x) => x !== c.code);
          }
          added++;
        }
        saveState();
        renderPriorModal();
        renderAll();
        if (added > 0) showToast(`تم تحديد ${added} مساقاً كمواد منجزة.`, "success");
      });
    });
  }

  function renderOnlineModal() {
    const q = document.getElementById("onlineSearch").value.trim().toLowerCase();
    const body = document.getElementById("onlineTableBody");
    const list = getAllCourses().filter((c) => matchesQuery(c, q));
    body.innerHTML = list
      .map((c) => {
        let modeNote = "";
        if (c.onlineInSummer && !c.hasOnlineOverride) {
          modeNote = `<div class="mt-0.5"><span class="text-[10px] font-bold px-1.5 py-0.5 rounded badge-amber">وجاهي عادي • أونلاين صيفاً</span></div>`;
        } else if (c.hasOnlineOverride) {
          modeNote = `<div class="mt-0.5"><span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${c.isOnline ? "badge-online" : "badge-neutral"}">${c.isOnline ? "مخصّص: أونلاين دائماً" : "مخصّص: وجاهي دائماً"}</span></div>`;
        }
        return `
          <tr class="border-b divider-line">
            <td class="py-2 px-2 font-extrabold code-badge whitespace-nowrap">${escapeHtml(c.code)}</td>
            <td class="py-2 px-2 font-semibold">${escapeHtml(c.name)}${modeNote}</td>
            <td class="py-2 px-2 text-center code-badge">${c.hours}</td>
            <td class="py-2 px-2 text-muted code-badge">${c.prereqs.length ? escapeHtml(c.prereqs.join("، ")) : "—"}</td>
            <td class="py-2 px-2 text-center">
              <label class="inline-flex items-center cursor-pointer" title="تفعيل لإبقاء المادة أونلاين دائماً أو تعطيل لتخصيصها كوجاهية دائماً">
                <input type="checkbox" data-online-code="${escapeHtml(c.code)}" ${c.isOnline ? "checked" : ""} class="sr-only peer" />
                <div class="w-9 h-5 bg-gray-400/40 peer-focus:outline-none rounded-full peer peer-checked:bg-blue-500 relative transition after:content-[''] after:absolute after:top-0.5 after:right-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:-translate-x-4"></div>
              </label>
            </td>
          </tr>
        `;
      })
      .join("");

    body.querySelectorAll("[data-online-code]").forEach((cb) => {
      cb.addEventListener("change", () => {
        state.onlineOverrides[cb.dataset.onlineCode] = cb.checked;
        saveState();
        renderOnlineModal();
        renderAll();
      });
    });
  }

  function openPickerModal(termId) {
    state.activeTermId = termId;
    openModal("modalPicker");
    renderPickerModal();
  }

  function renderPickerModal() {
    const term = getTermById(state.activeTermId);
    if (!term) return;
    document.getElementById("pickerTermName").textContent = term.label;
    document.getElementById("pickerTermMeta").textContent =
      `الساعات الحالية: ${getTermHours(term.id)} / ${getCapForTerm(term)} • قبله: ${getPriorHoursBeforeTerm(term.id)} ساعة`;

    const q = document.getElementById("pickerSearch").value.trim().toLowerCase();
    const eligibleOnly = document.getElementById("pickerEligibleOnly").checked;
    const list = getRemainingCourses().filter((c) => {
      if (!matchesQuery(c, q)) return false;
      if (eligibleOnly) return checkCanPlaceCourse(c.code, term.id).ok;
      return true;
    });

    const el = document.getElementById("pickerCourseList");
    if (list.length === 0) {
      el.innerHTML = `<p class="text-center text-xs text-muted py-6">لا توجد مساقات متاحة مطابقة.</p>`;
      return;
    }
    el.innerHTML = list
      .map((c) => {
        const check = checkCanPlaceCourse(c.code, term.id);
        return `
          <div class="surface-elevated rounded-xl p-2.5 cat-${c.category} flex items-center justify-between gap-2 ${check.ok ? "" : "opacity-70"}">
            <div class="min-w-0">
              <div class="flex items-center flex-wrap gap-1.5">
                <span class="text-xs font-extrabold code-badge">${escapeHtml(c.code)}</span>
                <span class="text-[10px] text-muted code-badge">${c.hours} س</span>
                ${getModalityBadgeHtml(c, term, false)}
                ${c.summerOnly ? `<span class="text-[9px] font-bold px-1.5 py-0.5 rounded badge-amber">صيفي حصراً</span>` : ""}
              </div>
              <p class="text-xs font-semibold mt-0.5">${escapeHtml(c.name)}</p>
              ${c.prereqNote ? `<p class="text-[10px] text-muted mt-0.5 leading-snug">${escapeHtml(c.prereqNote)}</p>` : ""}
              ${Array.isArray(c.equiv) && c.equiv.length ? `<p class="text-[10px] text-muted mt-0.5">المكافئ: <span class="code-badge">${escapeHtml(c.equiv.join("، "))}</span></p>` : ""}
              ${!check.ok ? `<p class="text-[10px] badge-danger px-1.5 py-0.5 rounded font-semibold mt-1">🔒 ${escapeHtml(check.reason)}</p>` : ""}
            </div>
            <button type="button" data-pick-code="${escapeHtml(c.code)}" class="shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold ${check.ok ? "bg-emerald-600 text-white hover:bg-emerald-700" : "bg-red-500/10 text-red-500"}">إضافة</button>
          </div>
        `;
      })
      .join("");

    el.querySelectorAll("[data-pick-code]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (addCourseToTerm(btn.dataset.pickCode, term.id)) {
          renderPickerModal();
        }
      });
    });
  }

  function init() {
    loadState();
    fixUiLayout();

    document.getElementById("btnThemeToggle").addEventListener("click", () => {
      state.darkMode = !state.darkMode;
      applyTheme();
      saveState();
    });

    document.getElementById("btnOpenPrior").addEventListener("click", () => {
      renderPriorModal();
      openModal("modalPrior");
    });

    document.getElementById("btnLoadPreset").addEventListener("click", loadPresetPlan);

    document.getElementById("btnOpenSettings").addEventListener("click", () => {
      document.getElementById("inputRegularCap").value = state.regularCap;
      document.getElementById("valRegularCap").textContent = state.regularCap;
      document.getElementById("inputSummerCap").value = state.summerCap;
      document.getElementById("valSummerCap").textContent = state.summerCap;
      document.getElementById("inputStrictCap").checked = state.strictCap;
      openModal("modalSettings");
    });

    document.getElementById("btnOpenOnline").addEventListener("click", () => {
      renderOnlineModal();
      openModal("modalOnline");
    });

    document.getElementById("btnCopyPlan").addEventListener("click", copyPlanSummary);
    document.getElementById("btnPrint").addEventListener("click", () => window.print());
    document.getElementById("btnCelebratePrint").addEventListener("click", () => window.print());
    document.getElementById("btnClearPlan").addEventListener("click", () => openModal("modalConfirmClear"));

    document.getElementById("btnDoClearPlan").addEventListener("click", () => {
      state.terms = {};
      state.activeTermId = "Y1S1";
      state.startTermId = "Y1S1";
      state.targetGradTermId = "Y4S2";
      ensureTermArrays();
      saveState();
      closeModal("modalConfirmClear");
      renderAll();
      showToast("تم تفريغ جميع الفصول بنجاح.", "info");
    });

    document.getElementById("btnAddYear5").addEventListener("click", () => {
      state.maxYears = 5;
      saveState();
      renderAll();
      showToast("تمت إضافة السنة الخامسة.", "info");
    });

    document.getElementById("inputRegularCap").addEventListener("input", (e) => {
      state.regularCap = parseInt(e.target.value, 10);
      document.getElementById("valRegularCap").textContent = state.regularCap;
      saveState();
      renderAll();
    });

    document.getElementById("inputSummerCap").addEventListener("input", (e) => {
      state.summerCap = parseInt(e.target.value, 10);
      document.getElementById("valSummerCap").textContent = state.summerCap;
      saveState();
      renderAll();
    });

    document.getElementById("inputStrictCap").addEventListener("change", (e) => {
      state.strictCap = e.target.checked;
      saveState();
      renderAll();
    });

    document.getElementById("targetGradSelect").addEventListener("change", (e) => {
      state.targetGradTermId = e.target.value;
      saveState();
      renderTargetGraduation();
    });

    document.getElementById("startTermSelect").addEventListener("change", (e) => {
      state.startTermId = e.target.value;
      saveState();
      renderTargetGraduation();
    });

    document.getElementById("sidebarSearch").addEventListener("input", renderSidebar);
    const btnClearSearch = document.getElementById("btnClearSidebarSearch");
    if (btnClearSearch) {
      btnClearSearch.addEventListener("click", () => {
        document.getElementById("sidebarSearch").value = "";
        renderSidebar();
        document.getElementById("sidebarSearch").focus();
      });
    }
    document.getElementById("sidebarCatFilter").addEventListener("change", renderSidebar);
    document.getElementById("sidebarEligibleOnly").addEventListener("change", renderSidebar);

    document.getElementById("priorSearch").addEventListener("input", renderPriorModal);
    document.getElementById("priorCatFilter").addEventListener("change", renderPriorModal);
    document.getElementById("btnClearPrior").addEventListener("click", () => {
      state.priorCompleted = [];
      saveState();
      renderPriorModal();
      renderAll();
    });

    const bindPlacement = (id, key) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", () => {
        state.placementPassed[key] = el.checked;
        if (el.checked) applyPlacementExemption();
        saveState();
        renderPriorModal();
        renderAll();
      });
    };
    bindPlacement("placementArabic", "arabic");
    bindPlacement("placementEnglish", "english");
    bindPlacement("placementComputer", "computer");

    document.getElementById("onlineSearch").addEventListener("input", renderOnlineModal);
    document.getElementById("btnResetOnline").addEventListener("click", () => {
      state.onlineOverrides = {};
      saveState();
      renderOnlineModal();
      renderAll();
      showToast("تمت استعادة حالة الأونلاين الافتراضية.", "info");
    });

    document.getElementById("pickerSearch").addEventListener("input", renderPickerModal);
    document.getElementById("pickerEligibleOnly").addEventListener("change", renderPickerModal);

    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.dataset.close));
    });

    document.querySelectorAll("[id^='modal']").forEach((m) => {
      m.addEventListener("click", (e) => {
        if (e.target === m) closeModal(m.id);
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllModals();
    });

    renderAll();
  }

  init();
})();

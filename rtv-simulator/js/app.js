/* ==========================================================================
   منطق التشغيل والتفاعل – محاكي الخطة الدراسية (الإذاعة والتلفزيون)
   لا حاجة لتعديل هذا الملف عند تغيير أسماء أو شروط المواد؛ عدّل courses.js فقط
   ========================================================================== */

(function () {
  "use strict";

  const {
    DEFAULT_COURSES,
    CATEGORY_META,
    TOTAL_REQUIRED_HOURS,
    STORAGE_KEY,
    YEAR_NAMES,
    PRESET_PLAN,
  } = window.RTV_DATA;

  const DEFAULT_SUMMER_ENABLED = { 1: false, 2: false, 3: true, 4: false, 5: false };

  // ==================== حالة التطبيق ====================
  let state = {
    darkMode: false,
    lightDefaultV2: true,
    maxYears: 4,
    summerEnabled: { ...DEFAULT_SUMMER_ENABLED },
    terms: {},
    priorCompleted: [],
    onlineOverrides: {},
    regularCap: 18,
    summerCap: 9,
    strictCap: true,
    activeTermId: "Y1S1",
    targetGradTermId: "Y4S2",
    startTermId: "Y1S1",
  };

  let draggedInfo = null; // { code, fromTermId | null }

  // ==================== دوال مساعدة ====================
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getCourse(code) {
    const base = DEFAULT_COURSES.find((c) => c.code === code);
    if (!base) return null;
    const isOnline = Object.prototype.hasOwnProperty.call(state.onlineOverrides, code)
      ? state.onlineOverrides[code]
      : base.isOnline;
    return { ...base, isOnline };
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

  function getRemainingCourses() {
    const used = getAllUsedCodes();
    return getAllCourses().filter((c) => !used.has(c.code));
  }

  // ==================== محرك التحقق من القوانين والمتطلبات ====================
  function checkCanPlaceCourse(code, targetTermId, options = { ignoreCurrentLocation: false, ignoreCap: false }) {
    const course = getCourse(code);
    const term = getTermById(targetTermId);
    if (!course || !term) return { ok: false, reason: "مساق أو فصل غير صالح." };

    const ordered = getOrderedTerms();
    const targetIdx = ordered.findIndex((t) => t.id === targetTermId);
    const existingList = (state.terms[targetTermId] || []).filter(
      (c) => !(options.ignoreCurrentLocation && c === code)
    );

    if (state.priorCompleted.includes(code)) {
      return { ok: false, reason: "هذا المساق مُعلَّم كـ «منجز مسبقاً»." };
    }

    const loc = getCourseLocation(code);
    if (loc && loc.type === "term" && !options.ignoreCurrentLocation) {
      return { ok: false, reason: `المساق موجود بالفعل في ${getTermById(loc.termId)?.label || loc.termId}.` };
    }

    // سقف المواد الاختيارية للكلية والقسم
    const catMeta = CATEGORY_META[course.category];
    if (course.category === "col_elec" || course.category === "dept_elec") {
      const currentCount = countUsedInCategory(course.category, code);
      if (currentCount >= catMeta.maxCourses) {
        return {
          ok: false,
          reason: `تجاوزت الحد الأقصى لفئة «${catMeta.label}» (${catMeta.maxCourses} ${catMeta.maxCourses === 1 ? "مساق" : "مساقات"}).`,
        };
      }
    }

    // المتطلبات السابقة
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

    // شروط التدريب الميداني (RTV 322)
    if (course.summerOnly && term.type !== "summer") {
      return { ok: false, reason: "التدريب الميداني (RTV 322) يُطرح في الفصل الصيفي حصراً." };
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
      const nonOnline = existingList.filter((cCode) => !getCourse(cCode)?.isOnline);
      if (nonOnline.length > 0) {
        return {
          ok: false,
          reason: `لا يمكن تنزيل مواد غير أونلاين مع التدريب الميداني في نفس الفصل الصيفي (${nonOnline.join("، ")}).`,
        };
      }
    }

    // منع إضافة مادة غير أونلاين لفصل يحتوي على التدريب الميداني
    if (existingList.includes("RTV 322") && !course.isOnline) {
      return {
        ok: false,
        reason: "هذا الفصل يحتوي على التدريب الميداني — يُسمح فقط بإضافة المواد الأونلاين.",
      };
    }

    // سقف الساعات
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
          addErr(term.id, code, "التدريب الميداني (RTV 322) يُطرح في الفصل الصيفي حصراً.");
        }
        if (course.minPriorHours) {
          const priorHrs = getPriorHoursBeforeTerm(term.id);
          if (priorHrs < course.minPriorHours) {
            addErr(term.id, code, `رصيدك قبل الصيفي ${priorHrs} ساعة (المطلوب ${course.minPriorHours} ساعة).`);
          }
        }
        if (hasTraining && code !== "RTV 322" && !course.isOnline) {
          addErr(term.id, code, "مادة غير أونلاين متعارضة مع التدريب الميداني في نفس الفصل الصيفي.");
        }
      });
    });

    return { errors, errorMap };
  }

  // ==================== الحفظ المحلي والثيم ====================
  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn("Could not save state to localStorage", e);
    }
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
            onlineOverrides: parsed.onlineOverrides && typeof parsed.onlineOverrides === "object" ? parsed.onlineOverrides : {},
          };

          if (parsed.lightDefaultV2 !== true) {
            state.darkMode = false;
            state.lightDefaultV2 = true;
          }
        }
      }
    } catch (e) {
      console.warn("Could not load state from localStorage", e);
    }
    ensureTermArrays();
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

  // ==================== الإشعارات ====================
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

  // ==================== إجراءات الخطة ====================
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

  function loadPresetPlan() {
    state.priorCompleted = [];
    state.maxYears = 4;
    state.summerEnabled = { ...DEFAULT_SUMMER_ENABLED };
    state.terms = {};
    ensureTermArrays();
    for (const [tid, list] of Object.entries(PRESET_PLAN)) {
      state.terms[tid] = [...list];
    }
    state.activeTermId = "Y1S1";
    state.startTermId = "Y1S1";
    state.targetGradTermId = "Y4S2";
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
        lines.push(`• ${c.code} – ${c.name} (${c.hours} س)${c.isOnline ? " [أونلاين]" : ""}`);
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
    state.activeTermId = termId;
    saveState();
    renderAll();
    const el = document.querySelector(`[data-term-card="${termId}"]`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // ==================== العرض والتحديث ====================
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
      `إجمالي الساعات: ${totalHrs} / ${TOTAL_REQUIRED_HOURS} ساعة (${totalPct}%) — منجزة مسبقاً: ${priorHrs} ساعة | مخططة: ${plannedHrs} ساعة`;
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
    pills.innerHTML = Object.entries(CATEGORY_META)
      .map(([catKey, meta]) => {
        let hrs = 0;
        used.forEach((code) => {
          const c = getCourse(code);
          if (c && c.category === catKey) hrs += c.hours;
        });
        const done = hrs >= meta.reqHours;
        const catPct = Math.min(100, Math.round((hrs / meta.reqHours) * 100));
        return `
          <div class="cat-card rounded-xl p-2.5 flex flex-col gap-1.5 ${done ? "is-done" : ""}">
            <div class="flex items-center justify-between gap-1.5">
              <div class="flex items-center gap-1.5 min-w-0">
                <span class="w-2 h-2 rounded-full shrink-0 ${meta.dot}"></span>
                <span class="text-[11px] font-bold truncate">${meta.label}</span>
              </div>
              ${done ? `<svg class="w-3.5 h-3.5 text-brand shrink-0" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>` : ""}
            </div>
            <div class="flex items-baseline justify-between gap-1">
              <span class="text-sm font-extrabold code-badge ${done ? "text-brand" : ""}">${hrs}/${meta.reqHours}</span>
              <span class="text-[10px] font-semibold text-muted">ساعة</span>
            </div>
            <div class="w-full h-1 rounded-full progress-track overflow-hidden">
              <div class="h-full cat-bar-${catKey} transition-all duration-300" style="width: ${catPct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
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
      const hasTrainingDone = state.priorCompleted.includes("RTV 322");
      const summerInWindow = windowTerms.some((t) => t.type === "summer");

      let regularNeeded = remainingHrs;
      let extraNote = "";
      if (!hasTrainingDone && summerInWindow) {
        regularNeeded = Math.max(0, remainingHrs - 6);
        extraNote = " (بالإضافة إلى صيفي التدريب 6 ساعات)";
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
        const tLabel = getTermById(e.termId)?.label || e.termId;
        return

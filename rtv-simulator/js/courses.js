/* ==========================================================================
   بيانات المساقات والخطة الاسترشادية – قسم الإذاعة والتلفزيون (132 ساعة)
   ==========================================================================
   هذا هو الملف الوحيد الذي تحتاجه عند تعديل:
   - رموز وأسماء مواد الجامعة الاختيارية (UNI-E1..E4)
   - المتطلبات السابقة (prereqs) وملاحظات المتطلبات (prereqNote)
   - المساقات المكافئة القديمة (equiv)
   - حالة الأونلاين الافتراضية (isOnline: true / false)
   - شروط التدريب الميداني RTV 322 (summerOnly / minPriorHours / onlyOnlineCoReq)
   - توزيع الخطة الاسترشادية (PRESET_PLAN)
   ========================================================================== */

window.RTV_DATA = {
  TOTAL_REQUIRED_HOURS: 132,
  STORAGE_KEY: "yu_rtv_study_simulator_v1",

  YEAR_NAMES: {
    1: "السنة الأولى",
    2: "السنة الثانية",
    3: "السنة الثالثة",
    4: "السنة الرابعة",
    5: "السنة الخامسة",
  },

  CATEGORY_META: {
    uni_req:   { label: "الجامعة إجباري",  reqHours: 15, maxCourses: 6,  dot: "bg-indigo-500" },
    uni_elec:  { label: "الجامعة اختياري", reqHours: 12, maxCourses: 4,  dot: "bg-purple-500" },
    col_req:   { label: "الكلية إجباري",   reqHours: 21, maxCourses: 7,  dot: "bg-sky-500" },
    col_elec:  { label: "الكلية اختياري",  reqHours: 3,  maxCourses: 1,  dot: "bg-teal-500" },
    dept_req:  { label: "القسم إجباري",    reqHours: 66, maxCourses: 21, dot: "bg-emerald-500" },
    dept_elec: { label: "القسم اختياري",   reqHours: 15, maxCourses: 5,  dot: "bg-amber-500" },
    remedial:  { label: "استدراكي (غير محسوب بالتخرج)", reqHours: 0, maxCourses: 3, dot: "bg-slate-400", hiddenInSummary: true },
  },

  DEFAULT_COURSES: [
    // 1) متطلبات الجامعة الإجبارية (15 ساعة محتسبة: 5 مساقات × 3 س + SA 100 بـ 0 س)
    { code: "HUM 121",   name: "مهارات الاتصال والتواصل (اللغة العربية)", hours: 3, category: "uni_req", prereqs: [], equiv: ["ع 101", "AL 101"], isOnline: false },
    {
      code: "HUM 120",   name: "مهارات الاتصال والتواصل (اللغة الإنجليزية)", hours: 3, category: "uni_req", prereqs: [],
      prereqNote: "في SIS: يتطلب EL 099 فقط للطلبة غير المجتازين لامتحان مستوى اللغة الإنجليزية (استدراكي)",
      equiv: ["ل.ز 101", "EL 101"], isOnline: false
    },
    { code: "HUM 124",   name: "التربية الوطنية", hours: 3, category: "uni_req", prereqs: [], equiv: ["س.ه 102", "PS 102"], isOnline: false },
    { code: "HUM 146",   name: "مهارات القيادة والريادة والابتكار", hours: 3, category: "uni_req", prereqs: [], equiv: [], isOnline: false },
    { code: "MILT 100A", name: "العلوم العسكرية والمواطنة", hours: 3, category: "uni_req", prereqs: [], equiv: ["ع.ع 100", "MILT 100"], isOnline: false },
    { code: "SA 100",    name: "الأخلاقيات والعمل التطوعي", hours: 0, category: "uni_req", prereqs: [], equiv: [], isOnline: false },

    // مساقات استدراكية (حسب امتحان المستوى – لا تُحسب ضمن 132 ساعة للتخرج)
    { code: "AL 099",    name: "لغة عربية - استدراكي", hours: 3, category: "remedial", prereqs: [], equiv: ["ع 099"], isOnline: false, countsInTotal: false },
    { code: "COMP 099",  name: "مهارات حاسوب - استدراكي", hours: 3, category: "remedial", prereqs: [], equiv: ["ع.ح 099", "ح 099"], isOnline: false, countsInTotal: false },
    { code: "EL 099",    name: "مهارات لغة إنجليزية - استدراكي", hours: 3, category: "remedial", prereqs: [], equiv: ["ل.ز 099"], isOnline: false, countsInTotal: false },

    // 2) متطلبات الجامعة الاختيارية (12 ساعة - 4 خانات عامة)
    { code: "UNI-E1", name: "متطلب جامعة اختياري (1)", hours: 3, category: "uni_elec", prereqs: [], isOnline: false },
    { code: "UNI-E2", name: "متطلب جامعة اختياري (2)", hours: 3, category: "uni_elec", prereqs: [], isOnline: false },
    { code: "UNI-E3", name: "متطلب جامعة اختياري (3)", hours: 3, category: "uni_elec", prereqs: [], isOnline: false },
    { code: "UNI-E4", name: "متطلب جامعة اختياري (4)", hours: 3, category: "uni_elec", prereqs: [], isOnline: false },

    // 3) متطلبات الكلية الإجبارية (21 ساعة - 7 مساقات)
    { code: "JRN 101",  name: "مدخل في الاتصال", hours: 3, category: "col_req", prereqs: [], equiv: ["ص.ا 101", "ص.ح 101"], isOnline: false },
    { code: "JRN 102",  name: "مهارات إعلامية باللغة الإنجليزية", hours: 3, category: "col_req", prereqs: [], equiv: ["ص.ح 112"], isOnline: false },
    { code: "SCI 108",  name: "مهارات حاسوب", hours: 3, category: "col_req", prereqs: [], equiv: ["ن.ح 100"], isOnline: false },
    { code: "ARAB 216", name: "مهارات اللغة الإعلامية (لطلبة كلية الإعلام)", hours: 3, category: "col_req", prereqs: [], equiv: [], isOnline: false },
    { code: "RTV 201",  name: "نظريات إعلامية معاصرة", hours: 3, category: "col_req", prereqs: ["JRN 101"], equiv: ["ات 225"], isOnline: false },
    { code: "PRA 201",  name: "مدخل في البحث الإعلامي", hours: 3, category: "col_req", prereqs: ["JRN 101"], equiv: ["ع.ن 230"], isOnline: false },
    { code: "JRN 411",  name: "تشريعات الإعلام وأخلاقياته", hours: 3, category: "col_req", prereqs: [], equiv: ["JRN 408", "ص.ح 403"], isOnline: false },

    // 4) متطلبات الكلية الاختيارية (3 ساعات - مساق واحد من 5)
    { code: "RTV 101",  name: "الإعلام الأردني", hours: 3, category: "col_elec", prereqs: [], equiv: ["ات 121"], isOnline: false },
    {
      code: "JRN 271",  name: "التصوير الصحفي الرقمي", hours: 3, category: "col_elec", prereqs: ["JRN 141"],
      prereqNote: "في SIS: (JRN 141) أو (RTV 211) — وRTV 211 مكافئ لـ JRN 141",
      equiv: ["ص.ح 213"], isOnline: false
    },
    { code: "PRA 211",  name: "الرأي العام", hours: 3, category: "col_elec", prereqs: ["PRA 201"], equiv: ["ع.ن 238"], isOnline: false },
    { code: "PRA 313",  name: "العلاقات العامة الرقمية", hours: 3, category: "col_elec", prereqs: [], equiv: [], isOnline: false },
    { code: "STAT 108", name: "مدخل إلى الإحصاء (لطلبة كلية الإعلام)", hours: 3, category: "col_elec", prereqs: [], equiv: [], isOnline: false },

    // 5) متطلبات القسم الإجبارية (66 ساعة - 21 مساقاً)
    { code: "JRN 141", name: "مبادئ التحرير الصحفي", hours: 3, category: "dept_req", prereqs: [], equiv: ["RTV 211", "JRN 111", "ص.ح 110"], isOnline: false },
    { code: "PRA 112", name: "مبادئ العلاقات العامة", hours: 3, category: "dept_req", prereqs: [], equiv: ["PRA 111"], isOnline: false },
    { code: "RTV 111", name: "مبادئ الإذاعة والتلفزيون", hours: 3, category: "dept_req", prereqs: [], equiv: ["ات 120"], isOnline: false },
    { code: "RTV 121", name: "التصوير التلفزيوني والإضاءة", hours: 3, category: "dept_req", prereqs: ["RTV 111"], equiv: ["ات 122"], isOnline: false },
    { code: "RTV 122", name: "المونتاج الإلكتروني والتسجيل الصوتي", hours: 3, category: "dept_req", prereqs: ["RTV 121"], equiv: [], isOnline: false },
    { code: "RTV 123", name: "فن الإلقاء الإذاعي والتلفزيوني", hours: 3, category: "dept_req", prereqs: ["RTV 111"], equiv: ["ات 124"], isOnline: false },
    { code: "RTV 131", name: "الكتابة والتحرير في الإذاعة والتلفزيون", hours: 3, category: "dept_req", prereqs: ["RTV 111"], equiv: ["ات 123"], isOnline: false },
    { code: "RTV 231", name: "فن المقابلة في الإذاعة والتلفزيون", hours: 3, category: "dept_req", prereqs: ["RTV 122"], equiv: ["ات 322"], isOnline: false },
    {
      code: "RTV 232", name: "الخبر الإذاعي والتلفزيوني", hours: 3, category: "dept_req",
      prereqs: ["JRN 141", "RTV 121", "RTV 122"],
      prereqNote: "في SIS: (RTV 211 و RTV 121 و RTV 122) أو (JRN 111 و RTV 121 و RTV 122) — وكلاهما مكافئ لـ JRN 141",
      equiv: ["ات 221"], isOnline: false
    },
    { code: "RTV 241", name: "الإعلان الإذاعي والتلفزيوني", hours: 3, category: "dept_req", prereqs: [], equiv: ["ات 222"], isOnline: false },
    { code: "RTV 242", name: "إعلام متعدد الوسائط", hours: 3, category: "dept_req", prereqs: ["RTV 122"], equiv: ["ات 224"], isOnline: true },
    { code: "RTV 321", name: "ترجمة إعلامية باللغة الإنجليزية", hours: 3, category: "dept_req", prereqs: [], equiv: ["ات 327"], isOnline: true },

    // شروط التدريب الميداني: صيفي حصراً + 80 ساعة منجزة قبله + مواد أونلاين فقط معه
    {
      code: "RTV 322", name: "تدريب ميداني", hours: 6, category: "dept_req", prereqs: [], equiv: ["ات 399"], isOnline: false,
      summerOnly: true, minPriorHours: 80, onlyOnlineCoReq: true
    },

    { code: "RTV 330", name: "إعداد وإنتاج البرامج الإذاعية", hours: 3, category: "dept_req", prereqs: ["RTV 122"], equiv: ["RTV 331"], isOnline: false },
    { code: "RTV 332", name: "إعداد وإنتاج البرامج التلفزيونية", hours: 3, category: "dept_req", prereqs: ["RTV 122"], equiv: ["RTV 212"], isOnline: false },
    { code: "RTV 341", name: "الإخراج الإذاعي والتلفزيوني", hours: 3, category: "dept_req", prereqs: ["RTV 122"], equiv: ["ات 324"], isOnline: false },
    { code: "RTV 421", name: "إدارة المؤسسات الإذاعية والتلفزيونية", hours: 3, category: "dept_req", prereqs: ["RTV 111"], equiv: ["ات 422"], isOnline: true },
    { code: "RTV 422", name: "بحوث تطبيقية في الإذاعة والتلفزيون", hours: 3, category: "dept_req", prereqs: ["PRA 201"], equiv: [], isOnline: false },
    { code: "RTV 431", name: "مشروع تخرج", hours: 3, category: "dept_req", prereqs: [], equiv: ["ات 499"], isOnline: false },
    { code: "RTV 441", name: "الفيلم الوثائقي", hours: 3, category: "dept_req", prereqs: ["RTV 341"], equiv: ["ات 423"], isOnline: false },
    { code: "RTV 443", name: "الصحافة الاستقصائية في الإذاعة والتلفزيون", hours: 3, category: "dept_req", prereqs: ["RTV 341"], equiv: [], isOnline: false },

    // 6) متطلبات القسم الاختيارية (15 ساعة - 5 مساقات من 12)
    { code: "RTV 245",  name: "التصميم الرقمي للهويات المرئية", hours: 3, category: "dept_elec", prereqs: ["RTV 122"], equiv: [], isOnline: false },
    { code: "RTV 251",  name: "الاتصال والمجتمع", hours: 3, category: "dept_elec", prereqs: ["JRN 101"], equiv: ["ات 226"], isOnline: false },
    { code: "RTV 442",  name: "الحملات الإعلامية", hours: 3, category: "dept_elec", prereqs: ["RTV 341"], equiv: ["ات 424"], isOnline: false },
    { code: "RTV 451",  name: "الإعلام المتخصص للإذاعة والتلفزيون", hours: 3, category: "dept_elec", prereqs: ["RTV 341"], equiv: ["ات 421"], isOnline: false },
    { code: "RTV 452",  name: "الدراما الإذاعية والتلفزيونية", hours: 3, category: "dept_elec", prereqs: ["RTV 341"], equiv: ["ات 325"], isOnline: false },
    { code: "JRN 211",  name: "الصحافة العربية والعالمية", hours: 3, category: "dept_elec", prereqs: [], equiv: ["ص.ح 215"], isOnline: false },
    {
      code: "JRN 281",  name: "الصحافة الإلكترونية", hours: 3, category: "dept_elec", prereqs: ["JRN 141"],
      prereqNote: "في SIS: (RTV 211) أو (JRN 111) — وكلاهما مكافئ لـ JRN 141",
      equiv: ["JRN 223"], isOnline: false
    },
    { code: "JRN 384",  name: "صحافة البيانات", hours: 3, category: "dept_elec", prereqs: [], equiv: ["RTV 351"], isOnline: false },
    { code: "PRA 331",  name: "الاتصال الإقناعي", hours: 3, category: "dept_elec", prereqs: ["PRA 112"], equiv: ["ع.ن 331"], isOnline: false },
    { code: "ARAB 214", name: "نحو عام (لطلبة الصحافة)", hours: 3, category: "dept_elec", prereqs: [], equiv: ["ARAB 244", "ع 244"], isOnline: false },
    { code: "ISS 130",  name: "المدخل إلى الدعوة والإعلام الإسلامي", hours: 3, category: "dept_elec", prereqs: [], equiv: ["ش.د 130"], isOnline: false },
    { code: "TOUR 232", name: "مهارات الاتصال السياحي", hours: 3, category: "dept_elec", prereqs: [], equiv: ["اس 110"], isOnline: false },
  ],

  // توزيع الخطة الاسترشادية الكاملة (132 ساعة)
  PRESET_PLAN: {
    Y1S1: ["JRN 101", "JRN 102", "RTV 111", "HUM 121", "HUM 120", "SA 100"],
    Y1S2: ["JRN 141", "PRA 112", "SCI 108", "RTV 121", "HUM 124", "HUM 146"],
    Y2S1: ["ARAB 216", "RTV 122", "RTV 123", "RTV 101", "MILT 100A", "UNI-E1"],
    Y2S2: ["RTV 201", "PRA 201", "JRN 411", "RTV 131", "RTV 231", "UNI-E2"],
    Y3S1: ["RTV 232", "RTV 241", "RTV 330", "RTV 332", "RTV 341", "UNI-E3"],
    Y3S2: ["RTV 422", "RTV 441", "RTV 245", "RTV 251", "UNI-E4"],
    Y3SU: ["RTV 322", "RTV 242"],
    Y4S1: ["RTV 321", "RTV 421", "RTV 442", "RTV 451"],
    Y4S2: ["RTV 443", "RTV 431", "RTV 452"],
  },
};

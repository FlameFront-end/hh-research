// HH_RESEARCH_VERSION: recruiter-cto-v2-chrome-folder
// Chrome version: asks once for an output folder and writes files into it.
(function startHHChromeFolderPicker() {
  window.__HH_CHROME_OUTPUT_DIRECTORY__ = null;
  window.__HH_CHROME_OUTPUT_DIRECTORY_PROMISE__ = (async function () {
    if (typeof window.showDirectoryPicker !== "function") {
      console.warn("[HH Chrome] Выбор папки недоступен; использую обычные скачивания в Downloads.");
      return null;
    }
    try {
      const handle = await window.showDirectoryPicker({ id: "hh-research-output", mode: "readwrite", startIn: "downloads" });
      window.__HH_CHROME_OUTPUT_DIRECTORY__ = handle;
      console.info("[HH Chrome] Папка выбрана: " + handle.name + ". Файлы будут записаны напрямую в неё.");
      return handle;
    } catch (error) {
      console.warn("[HH Chrome] Папка не выбрана; использую обычные скачивания в Downloads.", error);
      return null;
    }
  })();
})();

(async function hhResumeResearch() {
  "use strict";
  if (window.__HH_RESEARCH_RUNNING__) return console.warn("[HH research] Сбор уже запущен.");
  window.__HH_RESEARCH_RUNNING__ = true;
  if (window.__HH_CHROME_OUTPUT_DIRECTORY_PROMISE__) await window.__HH_CHROME_OUTPUT_DIRECTORY_PROMISE__;

  const QUERIES = [
    "Senior Frontend Developer",
    "Frontend разработчик React",
    "Senior React Developer",
    "Frontend разработчик"
  ];

  const CONFIG = {
    runType: "full",
    dryRun: { mode: "recruiter_cto_initial", queryIndex: 0, maxCandidates: 5 },
    modes: { recruiter_cto_initial: QUERIES },
    filters: { area: "113", experience: "between3And6", employment_form: "FULL", work_format: "REMOTE", order_by: "relevance", logic: "normal", pos: "full_text", ored_clusters: "true" },
    regionLabel: "Россия (area=113)",
    maxPerQuery: 30,
    maxPagesPerQuery: 2,
    frameSettleMs: 1400,
    frameTimeoutMs: 30000
  };

  const TECH = [
    ["React", /\breact(?:\.js|js)?\b/i], ["TypeScript", /\btypescript\b/i], ["Next.js", /\bnext(?:\.js|js)?\b/i],
    ["JavaScript", /\bjavascript\b|\bjs\b/i], ["React Native", /\breact\s+native\b/i], ["Redux Toolkit", /\bredux\s+toolkit\b|\brtk\b/i],
    ["Redux", /\bredux\b/i], ["TanStack Query", /\btanstack\s+query\b/i], ["RTK Query", /\brtk\s*query\b/i], ["Zustand", /\bzustand\b/i],
    ["Vue", /\bvue(?:\.js|js)?\b/i], ["Angular", /\bangular\b/i], ["Node.js", /\bnode(?:\.js|js)?\b/i], ["WebSocket", /\bwebsocket(?:s)?\b/i],
    ["GraphQL", /\bgraphql\b/i], ["REST API", /\brest(?:ful)?(?:\s+api)?\b/i], ["HTML", /\bhtml5?\b/i], ["CSS", /\bcss3?\b/i],
    ["SCSS", /\bscss\b|\bsass\b/i], ["Tailwind CSS", /\btailwind(?:\s+css)?\b/i], ["Vite", /\bvite\b/i], ["Webpack", /\bwebpack\b/i],
    ["Jest", /\bjest\b/i], ["Vitest", /\bvitest\b/i], ["Cypress", /\bcypress\b/i], ["Playwright", /\bplaywright\b/i],
    ["Storybook", /\bstorybook\b/i], ["Docker", /\bdocker\b/i], ["Git", /\bgit(?:hub|lab)?\b/i], ["Figma", /\bfigma\b/i]
  ];
  const logs = [], rawByMode = {}, queryResults = [], runStartedAt = Date.now(), runDate = new Date(runStartedAt).toISOString().slice(0, 10);
  const runId = new Date(runStartedAt).toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  let stopRequested = false, runnerFrame = null;

  function compact(v) { return String(v || "").replace(/\s+/g, " ").trim(); }
  function unique(v) { return Array.from(new Set((v || []).filter(Boolean))); }
  function safeText(n, limit) { return (n ? compact(n.innerText || n.textContent || "") : "").slice(0, limit || 3000); }
  function redact(v, limit) {
    let t = compact(v);
    t = t.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email removed]");
    t = t.replace(/(^|[^\da-zA-Z])(?:\+?7|8)(?:[\s().-]*\d){10}(?!\d)/g, "$1[phone removed]");
    t = t.replace(/(?:https?:\/\/|www\.)\S+/gi, "[link removed]");
    return t.slice(0, limit || 5000);
  }
  function formatDuration(ms) {
    const totalSeconds = Math.max(0, Math.floor(Number(ms || 0) / 1000));
    const hours = Math.floor(totalSeconds / 3600), minutes = Math.floor((totalSeconds % 3600) / 60), seconds = totalSeconds % 60;
    return (hours ? String(hours).padStart(2, "0") + ":" : "") + String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0");
  }
  function log(level, event, message, data) {
    const clean = {};
    Object.keys(data || {}).forEach(function (k) { clean[k] = k === "resumeId" ? String(data[k] || "") : typeof data[k] === "string" ? redact(data[k], 1000) : data[k]; });
    const elapsedMs = Date.now() - runStartedAt, sequence = logs.length + 1;
    logs.push({ sequence: sequence, timestamp: new Date().toISOString(), elapsedMs: elapsedMs, elapsed: formatDuration(elapsedMs), level: level, event: event, message: message, data: clean });
    const icon = level === "error" ? "✖" : level === "warn" ? "⚠" : "●";
    const prefix = "[HH " + formatDuration(elapsedMs) + " #" + String(sequence).padStart(3, "0") + "] " + icon + " " + event;
    console[level === "error" ? "error" : level === "warn" ? "warn" : "info"](prefix + " — " + message, clean);
  }
  function fieldQuality(row) {
    const fields = ["title", "currentRole", "totalExperience", "updatedAt", "jobSearchStatus", "location", "about", "experienceText", "education"];
    const filled = fields.filter(function (key) { return Boolean(row && row[key]); });
    return { filledFields: filled.length, totalFields: fields.length, missingFields: fields.filter(function (key) { return filled.indexOf(key) < 0; }), skillsCount: row && row.skills ? row.skills.length : 0 };
  }
  function runSnapshot() {
    const rawRows = Object.keys(rawByMode).reduce(function (sum, mode) { return sum + rawByMode[mode].length; }, 0);
    const detailsFailed = queryResults.reduce(function (sum, query) { return sum + Number(query.detailsFailed || 0); }, 0);
    return { runId: runId, elapsed: formatDuration(Date.now() - runStartedAt), queriesStarted: queryResults.length, queriesCompleted: queryResults.filter(function (query) { return Boolean(query.completedAt); }).length, rawRows: rawRows, detailsFailed: detailsFailed, stopped: stopRequested };
  }
  function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  function occurrences(text, pattern) {
    const flags = pattern.flags.indexOf("g") >= 0 ? pattern.flags : pattern.flags + "g";
    const m = String(text || "").match(new RegExp(pattern.source, flags));
    return m ? m.length : 0;
  }
  function countReact(text) { return occurrences(String(text || "").replace(/react\s+native/gi, " "), /\breact(?:\.js|js)?\b/i); }
  function techTerms(text) { return unique(TECH.filter(function (x) { return x[1].test(String(text || "")); }).map(function (x) { return x[0]; })); }
  function accessNotes(doc) {
    const t = safeText(doc.body, 18000), notes = [];
    if (/войдите|авторизуйтесь/i.test(t)) notes.push("login_required");
    if (/непроверенн(?:ая|ой) регистрац/i.test(t)) notes.push("unverified_employer_account");
    if (/\d[\d\s\u00a0]*\s+резюм\S*\s+скрыт/i.test(t)) notes.push("hidden_resumes_notice");
    if (/купить доступ|приобрести доступ|доступ к базе резюме/i.test(t)) notes.push("paid_access_notice");
    if (/показаны не все|часть резюме|доступ ограничен/i.test(t)) notes.push("possibly_limited_results");
    return notes;
  }
  function blocked(doc) { return /captcha|капч|подозрительная активность|проверьте, что вы не робот/i.test(safeText(doc.body, 18000) + " " + compact(doc.title)); }
  function searchUrl(query, page) {
    const u = new URL("/search/resume", location.origin);
    u.searchParams.set("text", query);
    Object.keys(CONFIG.filters).forEach(function (k) { u.searchParams.set(k, CONFIG.filters[k]); });
    u.searchParams.set("isDefaultArea", "false");
    u.searchParams.set("exp_period", "all_time");
    u.searchParams.set("hhtmFrom", "resume_search_result");
    u.searchParams.set("hhtmFromLabel", "resume_search_line");
    u.searchParams.set("page", String(page));
    return u.href;
  }
  function ensureFrame() {
    if (runnerFrame && runnerFrame.isConnected) return runnerFrame;
    runnerFrame = document.createElement("iframe");
    runnerFrame.id = "hh-research-runner-frame";
    runnerFrame.setAttribute("aria-hidden", "true");
    runnerFrame.style.cssText = "position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    document.body.appendChild(runnerFrame);
    return runnerFrame;
  }
  function removeFrame() { if (runnerFrame && runnerFrame.parentNode) runnerFrame.parentNode.removeChild(runnerFrame); runnerFrame = null; }
  function loadDoc(url, pageType) {
    const frame = ensureFrame(), navigationStartedAt = Date.now(), target = new URL(url);
    log("info", "navigation:start", "Загружаю страницу в скрытом iframe.", { pageType: pageType, query: pageType === "search" ? target.searchParams.get("text") : "", page: pageType === "search" ? Number(target.searchParams.get("page") || 0) + 1 : null, resumeId: pageType === "resume_detail" ? resumeId(url) : "", timeoutMs: CONFIG.frameTimeoutMs });
    return new Promise(function (resolve, reject) {
      let done = false;
      const timer = setTimeout(function () { if (!done) { done = true; frame.onload = null; reject(new Error("frame_timeout")); } }, CONFIG.frameTimeoutMs);
      frame.onload = function () {
        setTimeout(function () {
          if (done) return;
          try {
            const actualUrl = frame.contentWindow.location.href;
            if (new URL(actualUrl).origin !== location.origin) throw new Error("cross_origin_redirect");
            if (/\/login|\/account\/login/i.test(actualUrl)) throw new Error("login_required");
            const doc = frame.contentDocument;
            if (!doc || !doc.body) throw new Error("frame_document_empty");
            if (blocked(doc)) throw new Error("captcha_or_bot_protection");
            try { doc.__HH_RESEARCH_ACTUAL_URL__ = actualUrl; } catch (metadataError) {}
            log("info", "navigation:ready", "Страница готова к чтению.", { pageType: pageType, loadMs: Date.now() - navigationStartedAt, actualPath: new URL(actualUrl).pathname, actualQuery: pageType === "search" ? new URL(actualUrl).searchParams.get("text") : "", documentTitle: compact(doc.title).slice(0, 180) });
            done = true; clearTimeout(timer); frame.onload = null; resolve(doc);
          } catch (error) { done = true; clearTimeout(timer); frame.onload = null; reject(error); }
        }, CONFIG.frameSettleMs);
      };
      frame.src = url;
    });
  }
  function resumeId(url) {
    try { const m = new URL(url, location.origin).pathname.match(/\/resume\/([^/?#]+)/); return m ? m[1].replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 120) : ""; }
    catch (error) { return ""; }
  }
  function canonicalUrl(url) { try { const p = new URL(url, location.origin); return p.origin + p.pathname; } catch (error) { return ""; } }
  function cardContainer(link) {
    let node = link.closest("[data-qa='resume-serp__resume'],[data-qa*='resume-serp-item'],[data-qa='serp-item'],article,li");
    if (node) return node;
    node = link;
    for (let depth = 0; node && depth < 8; depth += 1) {
      const links = node.querySelectorAll ? node.querySelectorAll("a[href*='/resume/']").length : 0, text = safeText(node, 5000);
      if (links <= 1 && text.length >= 50 && text.length <= 5000) return node;
      node = node.parentElement;
    }
    return link.parentElement || link;
  }
  function firstText(root, selectors, limit) {
    for (let i = 0; i < selectors.length; i += 1) { const v = safeText(root.querySelector(selectors[i]), limit); if (v) return v; }
    return "";
  }
  function findMoney(t) { const m = String(t || "").match(/\d[\d\s\u00a0]*(?:[.,]\d+)?\s*(?:₽|руб(?:\.|лей)?|RUB)/i); return m ? compact(m[0]) : ""; }
  function findUpdated(t) { const m = String(t || "").match(/(?:обновлено|обновлялось)\s*[:—-]?\s*(.{1,60}?)(?=\s+(?:был(?:а)?|активно|рассматривает|где)(?:\s|$)|$)/i); return m ? compact(m[1]) : ""; }
  function findStatus(t) { const m = String(t || "").match(/активно ищет работу|ищет работу|рассматривает предложения|не ищет работу/i); return m ? compact(m[0]) : ""; }
  function findExperience(t) { const m = String(t || "").match(/опыт работы\s*:?\s*((?:\d+\s*(?:года|год|лет))?(?:\s*\d+\s*месяц(?:а|ев)?)?)/i); return m ? compact(m[1]) : ""; }
  function cleanLocation(t) { const value = redact(t, 300); return /^(где жив[её]т|место жительства|локация)$/i.test(value) ? "" : value; }
  function section(doc, headingPattern, qaPattern, limit) {
    const qa = Array.from(doc.querySelectorAll("[data-qa]")).find(function (n) { return qaPattern.test(String(n.getAttribute("data-qa") || "")); });
    if (qa) return redact(safeText(qa, limit), limit);
    const h = Array.from(doc.querySelectorAll("h2,h3,h4,[role='heading']")).find(function (n) { return headingPattern.test(safeText(n, 200)); });
    if (!h) return "";
    let p = h.parentElement;
    for (let d = 0; p && d < 4; d += 1) { const t = safeText(p, limit + 500); if (t.length > 20 && t.length <= limit + 500) return redact(t, limit); p = p.parentElement; }
    return "";
  }
  function scrapeCards(doc) {
    const rows = [], seen = new Set();
    const strictSelectors = [
      "a[data-qa='serp-item__title'][href*='/resume/']",
      "[data-qa='resume-serp__resume'] a[href*='/resume/']",
      "[data-qa*='resume-serp-item'] a[href*='/resume/']",
      "[data-qa='serp-item'] a[href*='/resume/']"
    ];
    let links = Array.from(doc.querySelectorAll(strictSelectors.join(",")));
    if (!links.length) {
      links = Array.from(doc.querySelectorAll("a[href*='/resume/']")).filter(function (link) {
        return Boolean(link.closest("[data-qa='resume-serp__resume'],[data-qa*='resume-serp-item'],[data-qa='serp-item']"));
      });
    }
    links.forEach(function (link) {
      const url = canonicalUrl(link.href), id = resumeId(url), key = id || url;
      if (!url || !id || seen.has(key)) return;
      const card = cardContainer(link), text = redact(safeText(card, 6000), 6000);
      const title = redact(firstText(card, ["[data-qa='serp-item__title']", "[data-qa*='title']", "h2", "h3", "h4"], 500) || safeText(link, 500), 500);
      seen.add(key);
      rows.push({ key: key, resumeId: id, resumeUrl: url, title: title, listingText: text, totalExperience: findExperience(text), updatedAt: findUpdated(text), jobSearchStatus: findStatus(text), salary: findMoney(text), location: cleanLocation(firstText(card, ["[data-qa*='location']", "[data-qa*='address']"], 300)), skills: techTerms(text) });
    });
    return rows;
  }
  function searchPageMeta(doc, expectedQuery) {
    let actualUrl = "";
    try { actualUrl = String(doc.__HH_RESEARCH_ACTUAL_URL__ || ""); } catch (error) {}
    let actualQuery = "", actualArea = "";
    try { const parsed = new URL(actualUrl); actualQuery = compact(parsed.searchParams.get("text")); actualArea = compact(parsed.searchParams.get("area")); } catch (error) {}
    const input = doc.querySelector("input[name='text'],input[data-qa*='search-input'],[data-qa*='search-input'] input");
    const inputQuery = input ? compact(input.value) : "";
    const queryMatches = actualQuery.toLowerCase() === compact(expectedQuery).toLowerCase() && (!inputQuery || inputQuery.toLowerCase() === compact(expectedQuery).toLowerCase());
    return { actualQuery: actualQuery, inputQuery: inputQuery, actualArea: actualArea, queryMatches: queryMatches };
  }
  function queryEvidence(cards) {
    return cards.filter(function (card) { return /frontend|front-end|фронтенд|react|developer|разработчик/i.test(card.title + " " + card.listingText); }).length;
  }
  function totalResults(doc) {
    const text = safeText(doc.body, 18000), pattern = /(\d[\d\s\u00a0]*)\s+резюм\S*/gi;
    let match;
    while ((match = pattern.exec(text))) {
      const contextAfter = text.slice(pattern.lastIndex, pattern.lastIndex + 50);
      if (!/скрыт/i.test(contextAfter)) return Number(match[1].replace(/[\s\u00a0]/g, ""));
    }
    return null;
  }
  function scrapeDetail(doc, card) {
    const full = redact(safeText(doc.querySelector("main") || doc.body, 45000), 45000);
    const experienceText = section(doc, /опыт работы/i, /experience/i, 12000), about = section(doc, /^(обо мне|о себе)$/i, /about|summary/i, 5000), education = section(doc, /образование/i, /education/i, 5000), skillsText = section(doc, /навыки/i, /skill/i, 5000);
    return { title: redact(firstText(doc, ["[data-qa='resume-block-title']", "[data-qa*='resume-title']", "h1"], 500) || card.title, 500), currentRole: redact(firstText(doc, ["[data-qa='resume-block-experience-position']", "[data-qa*='experience-position']", "[data-qa*='last-position']", "[data-qa*='resume-block-position']", "[data-qa*='experience-item'] h3", "[data-qa*='experience-item'] h4"], 500), 500), totalExperience: findExperience(full) || card.totalExperience, updatedAt: findUpdated(full) || card.updatedAt, jobSearchStatus: findStatus(full) || card.jobSearchStatus, salary: findMoney(full) || card.salary, location: cleanLocation(firstText(doc, ["[data-qa*='resume-personal-address']", "[data-qa*='location']"], 300) || card.location), skills: unique(card.skills.concat(techTerms(skillsText + " " + experienceText))), about: about, experienceText: experienceText, education: education, detailAccessNotes: accessNotes(doc) };
  }
  async function loadDetailWithRetry(card, query, rawRank) {
    let lastError = null;
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try { return scrapeDetail(await loadDoc(card.resumeUrl, "resume_detail"), card); }
      catch (error) {
        lastError = error;
        if (attempt < 2) {
          log("warn", "detail:retry", "Детальная страница не загрузилась; пересоздаю iframe и повторяю один раз.", { query: query, rawRank: rawRank, resumeId: card.resumeId, failedAttempt: attempt, nextAttempt: attempt + 1, maxAttempts: 2, errorName: error.name || "Error", error: error.message });
          removeFrame();
          await sleep(1000);
        }
      }
    }
    throw lastError || new Error("detail_load_failed");
  }
  function extractSignals(c) {
    const corpus = compact(c.title + " " + c.currentRole + " " + c.skills.join(" ") + " " + c.about + " " + c.experienceText);
    return { reactMentions: countReact(corpus), typescriptMentions: occurrences(corpus, /\btypescript\b/i), nextMentions: occurrences(corpus, /\bnext(?:\.js|js)?\b/i), frontendMentions: occurrences(corpus, /frontend|front-end|фронтенд/i), seniorMentions: occurrences(corpus, /senior|ведущ(?:ий|ая)|lead|лид|middle\+?/i) };
  }
  function makeRow(card, query, mode, rawRank, page) {
    return { query: query, mode: mode, rawRank: rawRank, page: page, resumeId: card.resumeId, resumeUrl: card.resumeUrl, title: card.title, currentRole: "", totalExperience: card.totalExperience, updatedAt: card.updatedAt, jobSearchStatus: card.jobSearchStatus, salary: card.salary, location: card.location, skills: card.skills, about: "", experienceText: "", education: "", classification: "UNCLASSIFIED", rejectReason: "", reactMentions: 0, typescriptMentions: 0, nextMentions: 0, frontendMentions: 0, seniorMentions: 0, detailStatus: "listing_only", detailAccessNotes: [] };
  }
  function mergeDetail(row, detail) {
    ["title", "currentRole", "totalExperience", "updatedAt", "jobSearchStatus", "salary", "location", "about", "experienceText", "education"].forEach(function (k) { if (detail[k]) row[k] = detail[k]; });
    row.skills = unique(row.skills.concat(detail.skills || [])); row.detailAccessNotes = unique(detail.detailAccessNotes || []); row.detailStatus = row.detailAccessNotes.length ? "limited" : "ok";
  }
  function applyPassiveSignals(row) { const signals = extractSignals(row); Object.keys(signals).forEach(function (k) { row[k] = signals[k]; }); }
  function mergeCandidates(rows) {
    const map = new Map();
    rows.forEach(function (row) {
      const key = row.resumeId || row.resumeUrl;
      let target = map.get(key);
      if (!target) { target = Object.assign({}, row, { matches: [] }); delete target.query; delete target.mode; delete target.rawRank; delete target.page; map.set(key, target); }
      target.matches.push({ query: row.query, mode: row.mode, rawRank: row.rawRank });
      target.skills = unique((target.skills || []).concat(row.skills || []));
    });
    return Array.from(map.values()).map(function (c) {
      const ranks = c.matches.map(function (m) { return m.rawRank; });
      c.bestRank = Math.min.apply(null, ranks); c.averageRank = Math.round(ranks.reduce(function (s, r) { return s + r; }, 0) / ranks.length * 100) / 100;
      c.queriesCount = unique(c.matches.map(function (m) { return m.query; })).length; c.modesCount = unique(c.matches.map(function (m) { return m.mode; })).length; return c;
    }).sort(function (a, b) { return a.bestRank - b.bestRank || b.queriesCount - a.queriesCount; });
  }
  function frequency(values, limit) {
    const counts = {}; values.forEach(function (v) { const k = compact(v); if (k) counts[k] = (counts[k] || 0) + 1; });
    return Object.keys(counts).map(function (k) { return { value: k, count: counts[k] }; }).sort(function (a, b) { return b.count - a.count || a.value.localeCompare(b.value); }).slice(0, limit || 30);
  }
  function titleTokens(rows) {
    const values = []; rows.forEach(function (r) { compact(r.title).split(/[^A-Za-zА-Яа-яЁё0-9.+#-]+/).forEach(function (t) { if (t.length > 2 && !/^(developer|разработчик|the)$/i.test(t)) values.push(t.toLowerCase()); }); }); return frequency(values, 30);
  }
  function averageRank(rows) { return rows.length ? Math.round(rows.reduce(function (s, r) { return s + r.rawRank; }, 0) / rows.length * 100) / 100 : null; }
  function grouped(rows, selector) {
    const groups = {}, result = {}; rows.forEach(function (r) { const k = selector(r) || "unknown"; if (!groups[k]) groups[k] = []; groups[k].push(r); });
    Object.keys(groups).forEach(function (k) { result[k] = { count: groups[k].length, averageRawRank: averageRank(groups[k]) }; }); return result;
  }
  function keywordLocations(rows) {
    const result = {}, terms = [["React", /\breact(?:\.js|js)?\b/i], ["TypeScript", /\btypescript\b/i], ["Next.js", /\bnext(?:\.js|js)?\b/i]];
    terms.forEach(function (term) { result[term[0]] = { title: 0, skills: 0, experience: 0, about: 0 }; rows.forEach(function (r) { if (term[1].test(r.title || "")) result[term[0]].title += 1; if (term[1].test((r.skills || []).join(" "))) result[term[0]].skills += 1; if (term[1].test(r.experienceText || "")) result[term[0]].experience += 1; if (term[1].test(r.about || "")) result[term[0]].about += 1; }); }); return result;
  }
  function analytics(rows, merged) {
    const top10 = rows.filter(function (r) { return r.rawRank <= 10; }), top20 = rows.filter(function (r) { return r.rawRank <= 20; }), later = rows.filter(function (r) { return r.rawRank >= 11 && r.rawRank <= 30; });
    const skills = function (set) { return frequency([].concat.apply([], set.map(function (r) { return r.skills || []; })), 30); };
    return { generatedAt: new Date().toISOString(), caveat: "Наблюдательные связи в одной выборке; причинность не установлена.", sample: { rawResults: rows.length, uniqueCandidates: merged.length, unclassified: rows.length }, top10: { titleTokens: titleTokens(top10), skills: skills(top10) }, top20: { titleTokens: titleTokens(top20), skills: skills(top20) }, skillsComparison: { top10: skills(top10), ranks11to30: skills(later) }, keywordLocations: keywordLocations(rows), exactRoleMatchByRank: grouped(rows, function (r) { const q = compact(r.query).toLowerCase().split(/\s+/).filter(function (x) { return x.length > 3; }), t = compact(r.title).toLowerCase(), n = q.filter(function (x) { return t.indexOf(x) >= 0; }).length, score = q.length ? n / q.length : 0; return score >= .75 ? "high" : score >= .4 ? "medium" : "low"; }), freshnessByRank: grouped(rows, function (r) { const t = compact(r.updatedAt); return /сегодня|минут|час/i.test(t) ? "today" : /вчера/i.test(t) ? "yesterday" : t ? "dated_or_other" : "unknown"; }), searchStatusByRank: grouped(rows, function (r) { return compact(r.jobSearchStatus).toLowerCase() || "unknown"; }), stableHighCandidates: merged.filter(function (c) { return c.queriesCount >= 2 && c.bestRank <= 10; }).map(function (c) { return { resumeId: c.resumeId, title: c.title, bestRank: c.bestRank, averageRank: c.averageRank, queriesCount: c.queriesCount, modesCount: c.modesCount, classification: c.classification }; }), possibleKeywordStuffing: merged.filter(function (c) { return c.reactMentions + c.typescriptMentions + c.nextMentions + c.frontendMentions >= 20 || (c.skills || []).length >= 22; }).map(function (c) { return { resumeId: c.resumeId, title: c.title, bestRank: c.bestRank }; }), topSignals: ["Точное или близкое название frontend-роли", "React подтверждён в опыте", "Свежесть резюме", "Повторный top-10 по нескольким запросам", "Технологии используются только как наблюдаемые признаки"] };
  }
  function report(a) {
    const list = function (v) { return v.slice(0, 12).map(function (x) { return "- " + x.value + ": " + x.count; }).join("\n") || "- Недостаточно данных"; };
    return ["# HH resume research", "", "Сформировано: " + a.generatedAt, "", "Выборка: " + a.sample.rawResults + " исходных позиций, " + a.sample.uniqueCandidates + " уникальных резюме. Baseline не классифицирован и не очищен.", "", "> " + a.caveat, "", "## Заголовки top-10", "", list(a.top10.titleTokens), "", "## Навыки top-10", "", list(a.skillsComparison.top10), "", "## Навыки позиций 11–30", "", list(a.skillsComparison.ranks11to30), "", "## Стабильно высокие кандидаты", "", a.stableHighCandidates.map(function (x) { return "- " + x.title + ": best " + x.bestRank + ", запросов " + x.queriesCount; }).join("\n") || "- Не обнаружены", "", "## Возможный keyword stuffing", "", a.possibleKeywordStuffing.map(function (x) { return "- " + x.title + ": best " + x.bestRank; }).join("\n") || "- Явных признаков не обнаружено", "", "## Наблюдаемые сигналы", "", a.topSignals.map(function (x) { return "- " + x; }).join("\n"), "", "Подробные распределения находятся в analytics.json."].join("\n");
  }
  function csvEscape(v) { const t = Array.isArray(v) ? v.join(" | ") : typeof v === "object" && v !== null ? JSON.stringify(v) : String(v || ""); return '"' + t.replace(/"/g, '""') + '"'; }
  function candidatesCsv(rows) { const cols = ["resumeId", "resumeUrl", "title", "currentRole", "totalExperience", "updatedAt", "jobSearchStatus", "salary", "location", "skills", "classification", "rejectReason", "reactMentions", "typescriptMentions", "nextMentions", "frontendMentions", "seniorMentions", "bestRank", "averageRank", "queriesCount", "modesCount", "matches"]; return [cols.map(csvEscape).join(",")].concat(rows.map(function (r) { return cols.map(function (k) { return csvEscape(r[k]); }).join(","); })).join("\n"); }
  function logText() { return logs.map(function (e) { return "[" + e.timestamp + "] [" + e.elapsed + "] [#" + String(e.sequence).padStart(3, "0") + "] [" + e.level.toUpperCase() + "] [" + e.event + "] " + e.message + " " + JSON.stringify(e.data); }).join("\n"); }
  async function writeToSelectedFolder(name, text, type) {
    const base = window.__HH_CHROME_OUTPUT_DIRECTORY__;
    if (!base) return false;
    const results = await base.getDirectoryHandle("results", { create: true });
    const directory = await results.getDirectoryHandle(runDate, { create: true });
    const file = await directory.getFileHandle(name, { create: true }), writable = await file.createWritable();
    await writable.write(new Blob([text], { type: type }));
    await writable.close();
    return true;
  }
  async function download(name, text, type) {
    try {
      if (await writeToSelectedFolder(name, text, type)) return;
    } catch (error) {
      log("warn", "export:folder-write-failed", "Не удалось записать файл в выбранную папку; переключаюсь на Downloads.", { file: name, errorName: error.name || "Error", error: error.message });
    }
    const b = new Blob([text], { type: type }), href = URL.createObjectURL(b), a = document.createElement("a");
    a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(href); }, 10000);
  }
  async function exportFiles(label) {
    const allRaw = Object.keys(rawByMode).reduce(function (a, m) { return a.concat(rawByMode[m]); }, []), merged = mergeCandidates(allRaw), a = analytics(allRaw, merged), files = [];
    log("info", "export:prepare", "Готовлю структурированные файлы и журнал.", { label: label, rawRows: allRaw.length, uniqueCandidates: merged.length, queryResults: queryResults.length, warnings: logs.filter(function (entry) { return entry.level === "warn"; }).length, errors: logs.filter(function (entry) { return entry.level === "error"; }).length });
    Object.keys(CONFIG.modes).forEach(function (mode) { files.push({ name: mode + ".json", text: JSON.stringify({ schemaVersion: "4.1", runId: runId, runType: CONFIG.runType, mode: mode, filters: CONFIG.filters, region: CONFIG.regionLabel, queries: queryResults.filter(function (q) { return q.mode === mode; }), results: rawByMode[mode] || [] }, null, 2), type: "application/json;charset=utf-8" }); });
    files.push({ name: "candidates.json", text: JSON.stringify(merged, null, 2), type: "application/json;charset=utf-8" }, { name: "candidates.csv", text: candidatesCsv(merged), type: "text/csv;charset=utf-8" }, { name: "analytics.json", text: JSON.stringify(a, null, 2), type: "application/json;charset=utf-8" }, { name: "report.md", text: report(a), type: "text/markdown;charset=utf-8" });
    log("info", "export:destination", window.__HH_CHROME_OUTPUT_DIRECTORY__ ? "Пишу файлы в папку results с датой прогона." : "Передаю файлы браузеру для скачивания в Downloads.", { directFolder: Boolean(window.__HH_CHROME_OUTPUT_DIRECTORY__), folder: window.__HH_CHROME_OUTPUT_DIRECTORY__ ? window.__HH_CHROME_OUTPUT_DIRECTORY__.name : null, runDate: runDate });
    for (let i = 0; i < files.length; i += 1) { await download(files[i].name, files[i].text, files[i].type); await sleep(250); }
    const exportedNames = files.map(function (file) { return file.name; }).concat(["run.log"]);
    log("info", "export:complete", "Все файлы переданы браузеру на скачивание.", { files: exportedNames, fileCount: exportedNames.length, snapshot: runSnapshot() });
    await download("run.log", logText(), "text/plain;charset=utf-8");
    window.HH_RESEARCH_RESULT = { label: label, raw: rawByMode, merged: merged, analytics: a, queries: queryResults, logs: logs };
    console.log("[HH] Полный результат доступен в HH_RESEARCH_RESULT", window.HH_RESEARCH_RESULT);
    console.table(allRaw.map(function (r) { return { mode: r.mode, query: r.query, rawRank: r.rawRank, title: r.title, classification: r.classification, reason: r.rejectReason }; }));
  }
  function selectedRuns() {
    if (CONFIG.runType === "dry-run") { const q = CONFIG.modes[CONFIG.dryRun.mode] || []; return [{ mode: CONFIG.dryRun.mode, queries: q.slice(CONFIG.dryRun.queryIndex, CONFIG.dryRun.queryIndex + 1), limit: CONFIG.dryRun.maxCandidates }]; }
    return Object.keys(CONFIG.modes).map(function (m) { return { mode: m, queries: CONFIG.modes[m], limit: CONFIG.maxPerQuery }; });
  }

  window.HH_RESEARCH = { version: "recruiter-cto-v2", config: CONFIG, stop: function () { stopRequested = true; log("warn", "run:stop", "Остановка запрошена; текущая безопасная операция завершится и данные выгрузятся.", { snapshot: runSnapshot() }); }, status: function () { const snapshot = runSnapshot(); log("info", "run:status", "Текущий статус сбора.", snapshot); console.table(queryResults.map(function (query) { return { query: query.query, collected: query.rawCollected, total: query.totalResults, pages: query.pages, detailErrors: query.detailsFailed, access: (query.accessNotes || []).join(", "), errors: (query.errors || []).join(", ") }; })); return { snapshot: snapshot, queries: queryResults, rows: rawByMode }; }, result: function () { return window.HH_RESEARCH_RESULT || null; }, download: function () { return exportFiles("manual"); } };
  try {
    const runs = selectedRuns();
    const plannedQueries = runs.reduce(function (sum, run) { return sum + run.queries.length; }, 0), plannedRawLimit = runs.reduce(function (sum, run) { return sum + run.queries.length * run.limit; }, 0);
    log("info", "run:start", "Сбор начат в Chrome через скрытый same-origin iframe, без новых вкладок и Fetch API.", { runId: runId, version: "recruiter-cto-v2-chrome-folder", runType: CONFIG.runType, region: CONFIG.regionLabel, filters: CONFIG.filters, plannedQueries: plannedQueries, plannedRawLimit: plannedRawLimit, maxPagesPerQuery: CONFIG.maxPagesPerQuery, detailAttempts: 2, directFolder: Boolean(window.__HH_CHROME_OUTPUT_DIRECTORY__) });
    for (let ri = 0; ri < runs.length && !stopRequested; ri += 1) {
      const run = runs[ri]; if (!rawByMode[run.mode]) rawByMode[run.mode] = [];
      for (let qi = 0; qi < run.queries.length && !stopRequested; qi += 1) {
        const query = run.queries[qi], queryStartedAt = Date.now(), state = { mode: run.mode, query: query, region: CONFIG.regionLabel, startedAt: new Date(queryStartedAt).toISOString(), totalResults: null, rawCollected: 0, detailsOpened: 0, detailsFailed: 0, pages: 0, classifications: { UNCLASSIFIED: 0 }, accessNotes: [], errors: [] }, seenPages = new Set();
        queryResults.push(state); let rankBase = 0;
        log("info", "query:start", "Начинаю поисковый запрос " + (qi + 1) + " из " + run.queries.length + ".", { mode: run.mode, query: query, queryNumber: qi + 1, queriesInMode: run.queries.length, rawLimit: run.limit, region: CONFIG.regionLabel });
        for (let page = 0; page < CONFIG.maxPagesPerQuery && state.rawCollected < run.limit && !stopRequested; page += 1) {
          let doc;
          try { doc = await loadDoc(searchUrl(query, page), "search"); }
          catch (error) { state.errors.push(redact(error.message, 300)); log("error", "page:error", "Не удалось загрузить выдачу.", { mode: run.mode, query: query, page: page + 1, error: error.message }); if (/captcha|bot_protection/i.test(error.message)) stopRequested = true; break; }
          const meta = searchPageMeta(doc, query), cards = scrapeCards(doc), total = totalResults(doc), notes = accessNotes(doc), evidence = queryEvidence(cards), fingerprint = cards.slice(0, 10).map(function (c) { return c.key; }).join("|");
          if (state.totalResults === null) state.totalResults = total; state.accessNotes = unique(state.accessNotes.concat(notes)); state.pages += 1;
          log("info", "search:verified", "Проверяю фактический запрос и карточки выдачи.", { query: query, actualQuery: meta.actualQuery, inputQuery: meta.inputQuery, requestedArea: CONFIG.filters.area, actualArea: meta.actualArea, queryMatches: meta.queryMatches, strictCardsFound: cards.length, cardsWithRoleEvidence: evidence });
          if (!meta.queryMatches) { state.errors.push("search_query_lost"); log("error", "search:mismatch", "HH открыл страницу с другим поисковым запросом; результаты не сохраняю.", { expectedQuery: query, actualQuery: meta.actualQuery, inputQuery: meta.inputQuery }); break; }
          if (cards.length && evidence === 0) { state.errors.push("search_results_do_not_reflect_query"); log("error", "search:mismatch", "Карточки не отражают frontend-запрос; результаты не сохраняю.", { query: query, cardsFound: cards.length }); break; }
          if (total !== null && total > 100000) { state.accessNotes = unique(state.accessNotes.concat(["suspicious_total_results"])); log("warn", "search:suspicious-total", "Счётчик результатов выглядит как общий размер базы, а не результат запроса.", { query: query, totalResults: total }); }
          if (!fingerprint || seenPages.has(fingerprint)) { state.errors.push(fingerprint ? "duplicate_page" : "no_cards"); log("warn", "page:invalid", fingerprint ? "HH повторил страницу." : "Карточки не найдены.", { query: query, page: page + 1 }); break; }
          seenPages.add(fingerprint); log(notes.length ? "warn" : "info", "page:parsed", "Страница выдачи прочитана; начинаю обработку кандидатов.", { mode: run.mode, query: query, page: page + 1, cardsFound: cards.length, cardsWithRoleEvidence: evidence, roleEvidenceRatio: cards.length ? Math.round(evidence / cards.length * 100) + "%" : "0%", totalResults: total, alreadyCollected: state.rawCollected, remainingToLimit: Math.max(0, run.limit - state.rawCollected), accessLimited: state.accessNotes.length > 0, accessNotes: state.accessNotes });
          for (let ci = 0; ci < cards.length && state.rawCollected < run.limit && !stopRequested; ci += 1) {
            const card = cards[ci], rawRank = rankBase + ci + 1, row = makeRow(card, query, run.mode, rawRank, page + 1);
            log("info", "candidate:start", "Открываю кандидата " + (state.rawCollected + 1) + " из " + run.limit + ".", { query: query, progress: (state.rawCollected + 1) + "/" + run.limit, rawRank: rawRank, page: page + 1, titleFromSearch: card.title, resumeId: card.resumeId });
            state.detailsOpened += 1;
            try { mergeDetail(row, await loadDetailWithRetry(card, query, rawRank)); }
            catch (error) { row.detailStatus = "failed"; row.detailAccessNotes = [redact(error.message, 300)]; state.detailsFailed += 1; log("warn", "detail:failed", "Результат сохранён по выдаче, но детальная страница не прочитана после двух попыток.", { query: query, rawRank: rawRank, resumeId: card.resumeId, errorName: error.name || "Error", error: error.message, fallbackFields: fieldQuality(row) }); }
            applyPassiveSignals(row); rawByMode[run.mode].push(row); state.rawCollected += 1; state.classifications.UNCLASSIFIED += 1;
            log(row.detailStatus === "failed" ? "warn" : "info", "candidate:saved", "Позиция HH сохранена без post-filter и изменения rawRank.", { mode: run.mode, query: query, progress: state.rawCollected + "/" + run.limit, rawRank: rawRank, page: page + 1, title: row.title, currentRole: row.currentRole, totalExperience: row.totalExperience, updatedAt: row.updatedAt, searchStatus: row.jobSearchStatus, detailStatus: row.detailStatus, detailAccessNotes: row.detailAccessNotes, extraction: fieldQuality(row), passiveSignals: { react: row.reactMentions, typescript: row.typescriptMentions, next: row.nextMentions, frontend: row.frontendMentions, senior: row.seniorMentions } });
          }
          rankBase += cards.length;
        }
        state.completedAt = new Date().toISOString(); state.durationMs = Date.now() - queryStartedAt;
        log(state.errors.length || state.accessNotes.length ? "warn" : "info", "query:complete", "Запрос завершён за " + formatDuration(state.durationMs) + ".", { mode: run.mode, query: query, durationMs: state.durationMs, rawCollected: state.rawCollected, requestedLimit: run.limit, completionRatio: run.limit ? Math.round(state.rawCollected / run.limit * 100) + "%" : "0%", totalResults: state.totalResults, pages: state.pages, detailsOpened: state.detailsOpened, detailsFailed: state.detailsFailed, accessLimited: state.accessNotes.length > 0, accessNotes: state.accessNotes, errors: state.errors });
      }
    }
    log(stopRequested ? "warn" : "info", "run:complete", "Сбор завершён за " + formatDuration(Date.now() - runStartedAt) + "; начинаю выгрузку.", { runType: CONFIG.runType, snapshot: runSnapshot(), perQuery: queryResults.map(function (query) { return { query: query.query, collected: query.rawCollected, total: query.totalResults, pages: query.pages, detailErrors: query.detailsFailed, accessNotes: query.accessNotes, errors: query.errors }; }) });
    await exportFiles(stopRequested ? "partial" : CONFIG.runType);
  } catch (error) {
    log("error", "run:fatal", "Критическая ошибка; выгружаю все доступные данные.", { errorName: error.name || "Error", error: error.message, stack: String(error.stack || "").slice(0, 1500), snapshot: runSnapshot() });
    try { await exportFiles("error"); } catch (exportError) { console.error("[HH research] Не удалось выгрузить файлы.", exportError); }
  }
  removeFrame(); window.__HH_RESEARCH_RUNNING__ = false;
})();

/* ===========================================================
   斯多葛精读 · 专业双语学习阅读器核心逻辑
   =========================================================== */
"use strict";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

/* ---------- 古英语常见词对照（George Long 1862 译本） ---------- */
const ARCHAIC_MAP = {
  thou: "you（你，主格）",
  thee: "you（你，宾格）",
  thy: "your（你的）",
  thine: "yours / your（你的，元音前）",
  thyself: "yourself（你自己）",
  ye: "you（你们）",
  hast: "have（第二人称单数）",
  hath: "has（第三人称单数）",
  dost: "do（第二人称单数）",
  doth: "does（第三人称单数）",
  doest: "do（第二人称单数）",
  art: "are（主语为 thou 时；作名词仍为“技艺”）",
  wilt: "will（第二人称单数）",
  shalt: "shall（第二人称单数）",
  canst: "can（第二人称单数）",
  wouldst: "would（第二人称单数）",
  couldst: "could（第二人称单数）",
  shouldst: "should（第二人称单数）",
  mayst: "may（第二人称单数）",
  didst: "did（第二人称单数）",
  knowest: "know（知道）",
  makest: "make（制造/使）",
  givest: "give（给予）",
  seest: "see（看见）",
  sayest: "say（说）",
  thinkest: "think（思考）",
  comest: "come（来）",
  goest: "go（去）",
  takest: "take（拿取）",
  saith: "says（说）",
  unto: "to（向、对于）",
  verily: "truly（确实、真正地）",
  whither: "to where（往何处）",
  thither: "to there（往那里）",
  hither: "to here（到这里）",
  hence: "from here / therefore（从此/因此）",
  thence: "from there（从那里）",
  whence: "from where（从何处）",
  ere: "before（在……之前）",
  oft: "often（常常）",
  anon: "soon（不久、立刻）",
  nay: "no（不、甚至）",
  yea: "yes（是的、确实）",
  lo: "look（看哪）",
  behold: "look at / see（看、注视）",
};

/* ---------- 状态 ---------- */
const S = {
  manifest: [],
  book: null,        // 当前书目 meta
  data: null,        // 当前书内容
  chap: 0,           // 当前章索引
  mode: "cols",
  fs: 14,
  lh: 1.7,
  theme: "auto",     // auto / light / sepia / dark / oled
  font: "serif",     // serif / sans
  blurZh: false,     // 盲读遮译文模式
  dblLookup: true,   // 移动端默认双击查词防误触
  dict: null,
  lemma: null,
  vocab: null,
  marks: [],         // 书签
  stars: [],         // 生词
  known: [],         // 已掌握
  boss: false,
  curSent: null,     // 当前选中句元素
  speaking: false,
};

const LS = {
  get(k, d) {
    try { const v = localStorage.getItem("stoic." + k); return v !== null ? JSON.parse(v) : d; }
    catch { return d; }
  },
  set(k, v) { try { localStorage.setItem("stoic." + k, JSON.stringify(v)); } catch {} },
};

/* ---------- 工具 ---------- */
function toast(msg, ms = 1500) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(t._tm);
  t._tm = setTimeout(() => { t.hidden = true; }, ms);
}

function el(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
}

function isMobile() {
  return window.matchMedia("(max-width: 900px)").matches;
}

function closePanels() {
  $("#wpanel")?.classList.remove("open");
  $("#mpanel")?.classList.remove("open");
}

function closeDrawers() {
  $("#paneLeft")?.classList.remove("open");
  $("#paneRight")?.classList.remove("open");
  $("#scrim")?.classList.remove("on");
}

function closeAllOverlays() {
  closePanels();
  closeDrawers();
}

function openDrawer(which) {
  closePanels();
  const L = $("#paneLeft"), R = $("#paneRight"), sc = $("#scrim");
  L.classList.toggle("open", which === "left");
  R.classList.toggle("open", which === "right");
  sc.classList.toggle("on", which === "left" || which === "right");
  if (which === "left") {
    requestAnimationFrame(() => {
      $("#toc .toc-item.on")?.scrollIntoView({ block: "center" });
    });
  }
}

function toggleDrawer(which) {
  const t = which === "left" ? $("#paneLeft") : $("#paneRight");
  if (t.classList.contains("open")) closeDrawers();
  else openDrawer(which);
}

/* ---------- 语音朗读（单词 / 整句） ---------- */
function speakText(text, rate = 0.92, onDone) {
  if (!window.speechSynthesis) { toast("此设备不支持语音朗读"); return; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  u.rate = rate;
  S.speaking = true;
  u.onend = u.onerror = () => {
    S.speaking = false;
    syncSentBar();
    if (onDone) onDone();
  };
  speechSynthesis.speak(u);
  syncSentBar();
}

function stopSpeak() {
  if (window.speechSynthesis) speechSynthesis.cancel();
  S.speaking = false;
  syncSentBar();
}

/* ---------- 右栏标签切换 ---------- */
function openTab(k) {
  $$(".tab").forEach(x => x.classList.toggle("on", x.dataset.tab === k));
  $("#tabWord").hidden = k !== "word";
  $("#tabMarks").hidden = k !== "marks";
  $("#tabVocab").hidden = k !== "vocab";
  if (k === "marks") renderMarks();
  if (k === "vocab") renderVocab();
}

/* ---------- 手机「阅读设置」面板 ---------- */
function openMorePanel() {
  const mp = $("#mpanel");
  if (!mp) return;
  if (mp.classList.contains("open")) {
    closeAllOverlays();
    return;
  }
  closeAllOverlays();
  syncMorePanel();
  mp.classList.add("open");
  $("#scrim")?.classList.add("on");
}

function syncMorePanel() {
  const fs = $("#mpFs"), lh = $("#mpLh"), seg = $("#mpSeg");
  if (fs) fs.textContent = S.fs;
  if (lh) lh.textContent = S.lh.toFixed(1);
  const mMode = (S.mode === "stack" || S.mode === "both") ? "cols" : S.mode;
  if (seg) $$("#mpSeg button").forEach(b => b.classList.toggle("on", b.dataset.mode === mMode));

  const effTheme = S.theme === "auto"
    ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : S.theme;
  $$("#mpThemes .th-btn").forEach(b => b.classList.toggle("on", b.dataset.theme === effTheme));
  $$(".mp-font").forEach(b => b.classList.toggle("on", b.dataset.font === S.font));

  $("#mpBlurZh")?.classList.toggle("on", S.blurZh);
  const dblBtn = $("#mpDblLookup");
  if (dblBtn) {
    dblBtn.classList.toggle("on", S.dblLookup);
    dblBtn.textContent = S.dblLookup ? "双击查词 ✓" : "单击查词";
  }
  const vb = $("#mpVocabBtn"), mb = $("#mpMarksBtn");
  if (vb) vb.textContent = S.stars.length ? `生词本 (${S.stars.length})` : "生词本";
  const bookMarks = S.book ? S.marks.filter(m => m.b === S.book.id).length : S.marks.length;
  if (mb) mb.textContent = bookMarks ? `书签 (${bookMarks})` : "书签";
}

/* ---------- 数据加载 ---------- */
async function loadJSON(p) {
  const r = await fetch(p, { cache: "no-cache" });
  if (!r.ok) throw new Error(p + " " + r.status);
  return r.json();
}

async function init() {
  // 仅在 HTTPS（如 GitHub Pages）或 localhost 下注册离线缓存，局域网 HTTP 自动跳过不报错
  if ("serviceWorker" in navigator &&
      (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  try {
    S.manifest = await loadJSON("data/manifest.json");
  } catch (e) {
    $("#readBody").innerHTML =
      '<div class="empty" style="padding:40px">数据未就绪。<br>' +
      '请先运行 <code>python tools/build_web_data.py</code></div>';
    return;
  }
  S.marks = LS.get("marks", []);
  S.stars = LS.get("stars", []);
  S.known = LS.get("known", []);
  S.mode = LS.get("mode", "cols");
  if (S.mode === "both") S.mode = "cols";
  S.fs = LS.get("fs", 14);
  S.lh = LS.get("lh", 1.7);
  S.theme = LS.get("theme", "auto");
  S.font = LS.get("font", "serif");
  S.blurZh = LS.get("blurZh", false);
  // 移动端默认开启双击查词防滚动误触，桌面端默认单击即查
  S.dblLookup = LS.get("dblLookup", isMobile());

  buildSheets();
  applyView();
  await loadDict();
  bindUI();

  const last = LS.get("last", null);
  const bid = last && S.manifest.some(b => b.id === last.b) ? last.b : S.manifest[0].id;
  const ci = last && last.b === bid ? last.c : 0;
  await openBook(bid, ci, true);

  if (LS.get("boss", false)) setBoss(true);
}

/* ---------- 词典 ---------- */
async function loadDict() {
  try {
    const [w, l] = await Promise.all([
      loadJSON("data/dict_words.json"),
      loadJSON("data/dict_lemma.json"),
    ]);
    S.dict = w; S.lemma = l;
  } catch (e) {
    S.dict = {}; S.lemma = {};
  }
}

function lookup(word) {
  if (!S.dict) return null;
  const w = word.toLowerCase().replace(/^['"’]+|['"’]+$/g, "");
  if (S.dict[w]) return { key: w, e: S.dict[w], base: null };
  const base = S.lemma && S.lemma[w];
  if (base && S.dict[base]) return { key: base, e: S.dict[base], base };
  for (const suf of ["s", "es", "ed", "d", "ing", "ly", "er", "est"]) {
    if (w.length > suf.length + 2 && w.endsWith(suf)) {
      const stem = w.slice(0, -suf.length);
      if (S.dict[stem]) return { key: stem, e: S.dict[stem], base: stem };
    }
  }
  return null;
}

/* ---------- 书目标签（桌面底栏 + 移动端目录抽屉） ---------- */
function buildSheets() {
  const box = $("#sheets");
  box.innerHTML = "";
  const mbox = $("#tocBooks");
  if (mbox) mbox.innerHTML = "";

  S.manifest.forEach(b => {
    const unitTxt = b.unit === "letter" ? "封" : (b.id === "meditations" ? "卷" : "章");
    const s = el("div", "sheet");
    s.dataset.id = b.id;
    s.innerHTML = `<span>${b.title_zh || b.title}</span>` +
                  `<span class="dot">${b.translated ? "●" : "○"}</span>`;
    s.title = `${b.title} — ${b.author}｜${b.chapters} ${unitTxt}｜${b.paras} 段`;
    s.onclick = () => openBook(b.id, 0);
    box.appendChild(s);

    if (mbox) {
      const mb = el("button", "toc-bk-btn");
      mb.dataset.id = b.id;
      mb.innerHTML = `<span class="bk-t">${esc(b.title_zh || b.title)}</span>` +
                     `<span class="bk-c">${b.chapters}${unitTxt}</span>`;
      mb.onclick = () => {
        if (S.book && S.book.id === b.id) return;
        openBook(b.id, 0);
      };
      mbox.appendChild(mb);
    }
  });
}

/* ---------- 打开书 ---------- */
async function openBook(id, chapIdx = 0, restoreScroll = false) {
  $$(".sheet, .toc-bk-btn").forEach(s => s.classList.toggle("on", s.dataset.id === id));
  const meta = S.manifest.find(b => b.id === id);
  S.book = meta;
  $("#docSub").textContent = `${meta.title_zh} · ${meta.author_zh || meta.author}`;
  $("#readBody").innerHTML = '<div class="empty" style="padding:40px">加载中…</div>';
  S.data = await loadJSON(`data/book_${id}.json`);
  const safeIdx = Math.max(0, Math.min(chapIdx, S.data.chapters.length - 1));
  S.chap = safeIdx;
  buildTOC();
  renderChapter(safeIdx, restoreScroll);
}

/* ---------- 目录 ---------- */
function buildTOC() {
  const toc = $("#toc");
  toc.innerHTML = "";
  const list = S.data.chapters;

  let lastUnit = null;
  list.forEach((ch, i) => {
    const unit = ch.vol || null;
    if (unit && unit !== lastUnit) {
      toc.appendChild(el("div", "toc-book", `卷 ${roman(unit)}`));
      lastUnit = unit;
    }
    const d = el("div", "toc-item");
    d.dataset.i = i;
    if (i === S.chap) d.classList.add("on");
    const isMarkedChap = S.marks.some(m => m.b === S.book.id && m.c === i);
    d.innerHTML = `<span class="toc-no">${pad(ch.no)}</span>` +
                  `<span class="toc-t">${esc(ch.h || "第 " + ch.no + " 章")}</span>` +
                  (isMarkedChap ? '<span class="mark">☆</span>' : "");
    d.onclick = () => {
      renderChapter(i);
      if (isMobile()) closeDrawers();
    };
    toc.appendChild(d);
  });
  $("#tocCount").textContent = list.length + " 章";
}

function roman(n) {
  const m = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X",
             "XI", "XII", "XIII", "XIV", "XV", "XVI"];
  return m[n] || n;
}
const pad = n => String(n).padStart(3, "0");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ---------- 渲染章节 ---------- */
function renderChapter(i, restoreScroll = false) {
  stopSpeak();
  S.chap = i;
  S.curSent = null;
  hits = []; hitIdx = -1;
  updateSearchNav();
  syncSentBar();

  const ch = S.data.chapters[i];
  const total = S.data.chapters.length;
  const box = $("#readBody");
  box.innerHTML = "";

  $$(".toc-item").forEach(t => t.classList.toggle("on", +t.dataset.i === i));

  $("#rhBook").textContent = S.book.title_zh || S.book.title;
  $("#rhChap").textContent = ch.h || `第 ${ch.no} 章`;
  $("#docSub").textContent = `${S.book.title_zh || S.book.title} · ${i + 1}/${total}`;

  // 章头
  const head = el("div", "ch-head");
  head.innerHTML = `<span class="ch-no">${pad(ch.no)}</span>` +
                   `<span class="ch-title">${esc(ch.h || "")}</span>` +
                   `<span class="ch-mt" title="中文整句译文为机器翻译，仅供参考">机翻</span>` +
                   `<span class="ch-count">${ch.p.length} 段 · ` +
                   `${ch.p.reduce((a, p) => a + p.s.length, 0)} 句</span>`;
  box.appendChild(head);

  let sentGlobal = 0;
  ch.p.forEach((para, pi) => {
    const pe = el("div", "para");
    pe.dataset.pi = pi;
    const no = el("span", "para-no", pi + 1);
    const pb = el("div", "para-body");

    para.s.forEach((s, si) => {
      const row = el("div", "sent");
      row.dataset.b = S.book.id;
      row.dataset.c = i;
      row.dataset.p = pi;
      row.dataset.s = si;
      row.dataset.g = sentGlobal++;
      row.dataset.en = s.e;
      row.dataset.zh = s.z || "";

      if (isMarked(i, pi, si)) row.classList.add("marked");

      const ce = el("div", "cell-en");
      ce.appendChild(markWords(s.e, row));

      const cz = el("div", "cell-zh");
      if (s.z) {
        cz.textContent = s.z;
      } else {
        cz.appendChild(el("span", "zh-empty", "— 未翻译 —"));
      }

      row.appendChild(ce);
      row.appendChild(cz);
      row.onclick = ev => {
        if (ev.target.closest(".w")) return;
        if (isMobile() && ($("#wpanel")?.classList.contains("open") || $("#mpanel")?.classList.contains("open"))) {
          closeAllOverlays();
          return;
        }
        if (S.blurZh) row.classList.toggle("rev");
        selectSent(S.curSent === row ? null : row);
      };
      pb.appendChild(row);
    });

    pe.appendChild(no);
    pe.appendChild(pb);
    box.appendChild(pe);
  });

  // 章末导航
  const end = el("div", "read-end");
  const nav = el("div", "end-nav");
  const bPrev = el("button", "end-btn", "← 上一章");
  const bNext = el("button", "end-btn", "下一章 →");
  bPrev.disabled = i <= 0;
  bNext.disabled = i >= total - 1;
  bPrev.onclick = () => { if (S.chap > 0) renderChapter(S.chap - 1); };
  bNext.onclick = () => { if (S.chap < total - 1) renderChapter(S.chap + 1); };
  nav.appendChild(bPrev);
  nav.appendChild(bNext);
  end.appendChild(nav);
  box.appendChild(end);

  // 同步桌面 + 移动端导航按钮状态
  $("#btnPrev").disabled = i <= 0;
  $("#btnNext").disabled = i >= total - 1;
  if ($("#mbPrev")) $("#mbPrev").disabled = i <= 0;
  if ($("#mbNext")) $("#mbNext").disabled = i >= total - 1;
  syncMarkBtn();

  // 恢复或重置滚动位置 + 更新进度条
  const sc = $("#readScroll");
  if (restoreScroll) {
    const savedY = LS.get("scroll." + S.book.id + "." + i, 0);
    requestAnimationFrame(() => { sc.scrollTop = savedY || 0; updateReadProg(); });
  } else {
    sc.scrollTop = 0;
    requestAnimationFrame(updateReadProg);
  }

  updateStatus(i);
  LS.set("last", { b: S.book.id, c: i });

  const sq = $("#search")?.value.trim();
  if (sq && sq.length >= 2) doSearch(sq, true);
}

function updateReadProg() {
  const sc = $("#readScroll"), fill = $("#readProgFill");
  if (!sc || !fill) return;
  const max = sc.scrollHeight - sc.clientHeight;
  const pct = max <= 0 ? 100 : Math.min(100, Math.max(0, Math.round(sc.scrollTop / max * 100)));
  fill.style.width = pct + "%";
}

function markWords(text, row) {
  const frag = document.createDocumentFragment();
  const re = /[A-Za-z][A-Za-z'’\-]*/g;
  let last = 0, m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
    const w = m[0];
    const sp = el("span", "w", w);
    sp.dataset.w = w;
    const lk = lookup(w);
    if (lk) {
      sp.dataset.k = lk.key;
      if (S.stars.some(x => x.w === lk.key)) sp.classList.add("star");
      else if (S.known.includes(lk.key)) sp.classList.add("known");
    }
    if (ARCHAIC_MAP[w.toLowerCase()]) {
      sp.classList.add("arch");
      sp.title = "古语词：" + ARCHAIC_MAP[w.toLowerCase()];
    }
    frag.appendChild(sp);
    last = m.index + w.length;
  }
  if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
  return frag;
}

function selectSent(row) {
  if (S.curSent) S.curSent.classList.remove("on");
  S.curSent = row;
  if (row) row.classList.add("on");
  syncMarkBtn();
  syncSentBar();
}

function syncSentBar() {
  const bar = $("#sentBar");
  if (!bar) return;
  const show = isMobile() && !!S.curSent;
  bar.hidden = !show;
  if (!show) return;
  const marked = S.curSent.classList.contains("marked");
  const sbMark = $("#sbMark");
  if (sbMark) {
    sbMark.textContent = marked ? "★ 已藏" : "☆ 收藏";
    sbMark.classList.toggle("on", marked);
  }
  const sbSpeak = $("#sbSpeak");
  if (sbSpeak) {
    sbSpeak.textContent = S.speaking ? "■ 停止朗读" : "🔊 朗读本句";
    sbSpeak.classList.toggle("on", S.speaking);
  }
}

function syncMarkBtn() {
  const btn = $("#mbMark");
  if (!btn) return;
  const marked = !!(S.curSent && S.curSent.classList.contains("marked"));
  btn.classList.toggle("on", marked);
  const ic = $("#mbMarkIc"), tx = $("#mbMarkTxt");
  if (ic) ic.textContent = marked ? "★" : "☆";
  if (tx) tx.textContent = marked ? "已藏" : "书签";
}

function findFirstVisibleSent() {
  const sc = $("#readScroll");
  if (!sc) return null;
  const top = sc.getBoundingClientRect().top + 36;
  const rows = $$(".sent");
  for (const r of rows) {
    if (r.getBoundingClientRect().bottom > top) return r;
  }
  return rows[0] || null;
}

function updateStatus(i) {
  const ch = S.data.chapters[i];
  const total = S.data.chapters.length;
  $("#stPos").textContent = `${pad(i + 1)} / ${pad(total)}`;
  const pct = Math.round((i + 1) / total * 100);
  $("#stProg").textContent = pct + "%";
  $("#stCount").textContent =
    `${S.book.title_zh || S.book.title} · ${ch.p.length} 段 · ` +
    `${ch.p.reduce((a, p) => a + p.s.length, 0)} 句`;
}

/* ---------- 书签 ---------- */
const isMarked = (c, p, s) =>
  S.marks.some(m => m.b === S.book.id && m.c === c && m.p === p && m.s === s);

function toggleMark() {
  let row = S.curSent || hitCur();
  if (!row) {
    row = findFirstVisibleSent();
    if (row) selectSent(row);
  }
  if (!row) { toast("当前章节无可收藏句子"); return; }
  const { b, c, p, s } = row.dataset;
  const idx = S.marks.findIndex(m => m.b === b && m.c == c && m.p == p && m.s == s);
  if (idx >= 0) {
    S.marks.splice(idx, 1);
    row.classList.remove("marked");
    toast("已移除书签");
  } else {
    S.marks.push({
      b, c: +c, p: +p, s: +s,
      en: row.dataset.en, zh: row.dataset.zh,
      chap: S.data.chapters[+c].h,
      t: Date.now(),
    });
    row.classList.add("marked");
    toast("已加书签");
  }
  LS.set("marks", S.marks);
  syncMarkBtn();
  syncSentBar();
  renderMarks();
  buildTOC();
}

function renderMarks() {
  const box = $("#tabMarks");
  const mine = S.marks.filter(m => m.b === S.book.id);
  if (!mine.length) {
    box.innerHTML = '<div class="empty">还没有书签<br><span class="muted">点底部「书签」或按 B 收藏当前句</span></div>';
    return;
  }
  box.innerHTML = "";
  mine.slice().reverse().forEach(m => {
    const d = el("div", "mk-item");
    d.innerHTML =
      `<div class="mk-meta"><span>${esc(m.chap || "")}</span>` +
      `<span class="mk-del" data-k="${m.b}|${m.c}|${m.p}|${m.s}">删除</span></div>` +
      `<span class="mk-en">${esc(m.en)}</span>` +
      `<span class="mk-zh">${esc(m.zh || "")}</span>`;
    d.querySelector(".mk-del").onclick = ev => {
      ev.stopPropagation();
      S.marks = S.marks.filter(x => !(x.b === m.b && x.c === m.c && x.p === m.p && x.s === m.s));
      LS.set("marks", S.marks);
      renderMarks(); buildTOC();
      const row = findRow(m.b, m.c, m.p, m.s);
      if (row) row.classList.remove("marked");
      syncMarkBtn();
      syncSentBar();
    };
    d.onclick = () => {
      if (isMobile()) closeDrawers();
      if (m.b !== S.book.id) {
        openBook(m.b, m.c).then(() => jumpTo(m.p, m.s));
      } else {
        renderChapter(m.c);
        jumpTo(m.p, m.s);
      }
    };
    box.appendChild(d);
  });
}

function findRow(b, c, p, s) {
  return document.querySelector(
    `.sent[data-b="${b}"][data-c="${c}"][data-p="${p}"][data-s="${s}"]`);
}

function jumpTo(p, s) {
  requestAnimationFrame(() => {
    const row = document.querySelector(`.sent[data-p="${p}"][data-s="${s}"]`);
    if (!row) return;
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    selectSent(row);
  });
}

/* ---------- 生词本 + CSV 导出 ---------- */
function renderVocab() {
  const head = $("#vcHead");
  const stat = $("#vcStat");
  const list = $("#vcList");
  if (!list) return;
  if (!S.stars.length) {
    if (head) head.hidden = true;
    list.innerHTML = '<div class="empty">生词本为空<br><span class="muted">双击正文单词查词后加入</span></div>';
    return;
  }
  if (head) head.hidden = false;
  if (stat) stat.textContent = `${S.stars.length} 个生词`;
  list.innerHTML = "";
  S.stars.slice().reverse().forEach(x => {
    const d = el("div", "vc-item");
    const e = S.dict && S.dict[x.w];
    d.innerHTML = `<span class="vc-w">${esc(x.w)}</span>` +
                  `<span class="vc-t">${esc(e ? (e.t || "").split("\n")[0].slice(0, 30) : "")}</span>` +
                  `<span class="vc-del">×</span>`;
    d.onclick = ev => {
      if (ev.target.classList.contains("vc-del")) {
        S.stars = S.stars.filter(y => y.w !== x.w);
        LS.set("stars", S.stars);
        renderVocab(); refreshStars();
      } else {
        showWord(x.w);
      }
    };
    list.appendChild(d);
  });
}

function exportVocabCSV() {
  if (!S.stars.length) { toast("生词本为空"); return; }
  const csvEsc = v => '"' + String(v || "").replace(/"/g, '""').replace(/\r?\n/g, " ; ") + '"';
  const lines = [["单词", "音标", "中文释义", "英文释义", "词频排名"].join(",")];
  S.stars.forEach(x => {
    const e = (S.dict && S.dict[x.w]) || {};
    lines.push([csvEsc(e.w || x.w), csvEsc(e.p || ""), csvEsc(e.t || ""), csvEsc(e.en || ""), csvEsc(e.r || "")].join(","));
  });
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `stoic-vocab-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast(`已导出 ${S.stars.length} 个生词`);
}

function refreshStars() {
  const starSet = new Set(S.stars.map(x => x.w));
  const knownSet = new Set(S.known);
  $$(".w[data-k]").forEach(sp => {
    const k = sp.dataset.k;
    const isStar = starSet.has(k);
    sp.classList.toggle("star", isStar);
    sp.classList.toggle("known", !isStar && knownSet.has(k));
  });
}

/* ---------- 查词 ---------- */
function showWord(raw) {
  const lk = lookup(raw);

  $$(".w.act").forEach(e => e.classList.remove("act"));
  if (lk) {
    $$(`.w[data-k="${CSS.escape(lk.key)}"]`).forEach(e => e.classList.add("act"));
  }

  const html = renderWordCard(lk, raw);

  // 桌面侧栏
  const card = $("#wordCard");
  $("#wordEmpty").hidden = true;
  card.hidden = false;
  card.innerHTML = html;
  bindWordCard(card, lk, raw);

  // 手机底部面板
  if (isMobile()) {
    closeAllOverlays();
    const wc = $("#wpanelCard");
    wc.innerHTML = html;
    bindWordCard(wc, lk, raw);
    $("#wpanel").classList.add("open");
  }
}

function renderWordCard(lk, raw) {
  const archHint = ARCHAIC_MAP[raw.toLowerCase()];
  const archHtml = archHint
    ? `<div class="wc-arch">古英语提示：<b>${esc(raw)}</b> → ${esc(archHint)}</div>`
    : "";

  if (!lk) {
    return `<div class="wc-word">${esc(raw)}</div>` +
           archHtml +
           `<div class="wc-base">词典未收录此词</div>`;
  }
  const e = lk.e;
  const starred = S.stars.some(x => x.w === lk.key);
  const known = S.known.includes(lk.key);
  const posRaw = e.pos ? e.pos.split(":")[0].split(" ")[0] : "";

  return `<div class="wc-word">${esc(e.w)}` +
      (posRaw ? `<span class="pos">${esc(posRaw.slice(0, 12))}</span>` : "") +
    `</div>` +
    (e.p ? `<div class="wc-phon">/${esc(e.p)}/</div>` : "") +
    archHtml +
    (lk.base && lk.base !== e.w.toLowerCase()
      ? `<div class="wc-base">原形 <b>${esc(e.w)}</b> · 词形 ${esc(lk.base)}</div>`
      : "") +
    `<div class="wc-sec"><div class="wc-sec-t">中文释义</div>` +
      `<div class="wc-trans">${esc(e.t || "")}</div></div>` +
    (e.en ? `<div class="wc-sec"><div class="wc-sec-t">英文释义</div>` +
            `<div class="wc-en">${esc(e.en)}</div></div>` : "") +
    `<div class="wc-actions">` +
      `<button data-act="star" class="${starred ? "on" : ""}">${starred ? "★ 已在生词本" : "☆ 加入生词本"}</button>` +
      `<button data-act="known" class="${known ? "on" : ""}">${known ? "✓ 已掌握" : "标记已掌握"}</button>` +
      `<button data-act="say">🔊 发音</button>` +
    `</div>` +
    (e.r ? `<div class="wc-freq">词频排名 ${e.r}</div>` : "");
}

function bindWordCard(root, lk, raw) {
  if (!lk) return;
  const e = lk.e;
  const bs = root.querySelectorAll("[data-act]");
  bs.forEach(btn => {
    btn.onclick = () => {
      const act = btn.dataset.act;
      if (act === "star") {
        const i = S.stars.findIndex(x => x.w === lk.key);
        if (i >= 0) { S.stars.splice(i, 1); toast("已移出生词本"); }
        else { S.stars.push({ w: lk.key, t: Date.now() }); toast("已加入生词本"); }
        LS.set("stars", S.stars);
        refreshStars(); renderVocab(); showWord(raw);
        return;
      }
      if (act === "known") {
        const i = S.known.indexOf(lk.key);
        if (i >= 0) S.known.splice(i, 1);
        else S.known.push(lk.key);
        LS.set("known", S.known);
        refreshStars(); showWord(raw);
        return;
      }
      if (act === "say") {
        speakText(e.w, 0.88);
      }
    };
  });
}

/* ---------- 视图设置（唯一出口） ---------- */
function applyView() {
  document.body.dataset.mode = S.mode;
  document.body.dataset.font = S.font;
  document.body.classList.toggle("blur-zh", S.blurZh);
  if (S.theme === "auto") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.dataset.theme = S.theme;
  }
  document.documentElement.style.setProperty("--fs-base", S.fs + "px");
  document.documentElement.style.setProperty("--lh", S.lh);
  $("#fontVal").textContent = S.fs;
  $("#lhVal").textContent = S.lh.toFixed(1);
  $$("#segMode button").forEach(b => b.classList.toggle("on", b.dataset.mode === S.mode));
  syncMorePanel();
}

/* ---------- 老板键 ---------- */
function setBoss(on) {
  S.boss = on;
  const b = $("#boss");
  if (on) {
    closeAllOverlays();
    stopSpeak();
    buildBoss();
    b.hidden = false;
    document.title = "成本核算表.xlsx - Excel";
    const link = document.querySelector('link[rel="icon"]');
    if (link) {
      link.href = "data:image/svg+xml," + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">` +
        `<rect width="16" height="16" fill="#217346"/>` +
        `<text x="2" y="12" font-size="9" fill="#fff" font-family="serif">X</text></svg>`);
    }
    if (isMobile()) toast("点击顶部绿条返回阅读", 1800);
  } else {
    b.hidden = true;
    document.title = "斯多葛精读";
  }
  LS.set("boss", on);
}

function buildBoss() {
  const tb = $("#bossRows");
  if (tb.childElementCount) return;
  const rows = [
    ["1", "成本项目", "计量单位", "数量", "单价", "金额", "占比"],
    ["2", "直接材料", "吨", "1,280", "4,320.00", "5,529,600.00", "38.4%"],
    ["3", "直接人工", "工时", "18,400", "86.50", "1,591,600.00", "11.1%"],
    ["4", "制造费用", "—", "", "", "2,148,300.00", "14.9%"],
    ["5", "燃料动力", "千瓦时", "960,000", "0.68", "652,800.00", "4.5%"],
    ["6", "包装物", "件", "42,000", "12.40", "520,800.00", "3.6%"],
    ["7", "运输费", "吨公里", "2,860,000", "0.42", "1,201,200.00", "8.3%"],
    ["8", "折旧费", "—", "", "", "986,400.00", "6.9%"],
    ["9", "修理费", "—", "", "", "372,500.00", "2.6%"],
    ["10", "其他制造费用", "—", "", "", "418,900.00", "2.9%"],
    ["11", "管理费用", "—", "", "", "684,200.00", "4.8%"],
    ["12", "销售费用", "—", "", "", "521,700.00", "3.6%"],
    ["13", "财务费用", "—", "", "", "198,300.00", "1.4%"],
    ["14", "合计", "—", "", "", "14,405,100.00", "100.0%"],
  ];
  rows.forEach((r, i) => {
    const tr = document.createElement("tr");
    r.forEach((c, j) => {
      const td = document.createElement("td");
      td.textContent = c;
      if (j >= 3) td.className = "n";
      if (i === 0) { td.style.background = "#f7f7f7"; td.style.fontWeight = "600"; }
      tr.appendChild(td);
    });
    tb.appendChild(tr);
  });
}

/* ---------- 搜索 ---------- */
let hits = [], hitIdx = -1;

function updateSearchNav() {
  const nav = $("#searchNav");
  const cnt = $("#searchCount");
  if (!nav) return;
  const q = $("#search")?.value.trim() || "";
  if (q.length < 2) {
    nav.hidden = true;
    return;
  }
  nav.hidden = false;
  if (cnt) cnt.textContent = hits.length ? `${hitIdx + 1}/${hits.length}` : "0/0";
  if ($("#srPrev")) $("#srPrev").disabled = hits.length <= 1;
  if ($("#srNext")) $("#srNext").disabled = hits.length <= 1;
}

function doSearch(q, silent = false) {
  $$(".sent.hit, .sent.hit-cur").forEach(e => e.classList.remove("hit", "hit-cur"));
  hits = []; hitIdx = -1;
  if (!q || q.length < 2) {
    updateSearchNav();
    return;
  }
  const lq = q.toLowerCase();
  const rows = $$(".sent");
  rows.forEach(r => {
    if ((r.dataset.en + " " + r.dataset.zh).toLowerCase().includes(lq)) {
      r.classList.add("hit");
      hits.push(r);
    }
  });
  if (hits.length) {
    hitIdx = 0;
    focusHit();
    if (!silent) toast(`命中 ${hits.length} 句`);
  } else {
    updateSearchNav();
    if (!silent) toast("本章无匹配");
  }
}

function focusHit() {
  $$(".sent.hit-cur").forEach(e => e.classList.remove("hit-cur"));
  const r = hits[hitIdx];
  if (!r) return;
  r.classList.add("hit-cur");
  r.scrollIntoView({ block: "center", behavior: "smooth" });
  selectSent(r);
  updateSearchNav();
}

function hitCur() { return hits[hitIdx] || null; }

/* ---------- 下滑关闭底部面板 ---------- */
function bindSwipeClose(panel, grab) {
  if (!panel || !grab) return;
  let y0 = null;
  panel.addEventListener("touchstart", e => {
    if (e.target.closest(".panel-top")) y0 = e.touches[0].clientY;
  }, { passive: true });
  panel.addEventListener("touchmove", e => {
    if (y0 == null) return;
    const dy = e.touches[0].clientY - y0;
    if (dy > 0) panel.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  panel.addEventListener("touchend", e => {
    if (y0 == null) return;
    const dy = e.changedTouches[0].clientY - y0;
    panel.style.transform = "";
    if (dy > 45) closeAllOverlays();
    y0 = null;
  });
  grab.onclick = closeAllOverlays;
}

/* ---------- 手机正文左右滑翻章（防纵向滚动误触） ---------- */
function bindSwipeChapter() {
  const sc = $("#readScroll");
  if (!sc) return;
  let sx = 0, sy = 0, st = 0;
  sc.addEventListener("touchstart", e => {
    if (!isMobile() || e.touches.length !== 1) return;
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    st = Date.now();
  }, { passive: true });
  sc.addEventListener("touchend", e => {
    if (!isMobile() || !st) return;
    const dt = Date.now() - st;
    st = 0;
    if (dt > 600) return;
    if ($("#paneLeft").classList.contains("open") || $("#paneRight").classList.contains("open") ||
        $("#wpanel").classList.contains("open") || $("#mpanel").classList.contains("open")) return;
    if (window.getSelection && window.getSelection().toString()) return;
    const dx = e.changedTouches[0].clientX - sx;
    const dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) < 75 || Math.abs(dx) < Math.abs(dy) * 2.2) return;
    if (dx < 0 && S.data && S.chap < S.data.chapters.length - 1) {
      renderChapter(S.chap + 1);
      toast(`第 ${S.chap + 1} 章`, 900);
    } else if (dx > 0 && S.chap > 0) {
      renderChapter(S.chap - 1);
      toast(`第 ${S.chap + 1} 章`, 900);
    }
  }, { passive: true });
}

/* ---------- 事件绑定 ---------- */
function bindUI() {
  // 视图模式
  $$("#segMode button").forEach(b => {
    b.onclick = () => {
      S.mode = b.dataset.mode;
      LS.set("mode", S.mode);
      applyView();
    };
  });

  // 字号 & 行距
  $("#fontUp").onclick = () => { S.fs = Math.min(24, S.fs + 1); LS.set("fs", S.fs); applyView(); };
  $("#fontDown").onclick = () => { S.fs = Math.max(11, S.fs - 1); LS.set("fs", S.fs); applyView(); };
  $("#lhUp").onclick = () => { S.lh = Math.min(2.4, +(S.lh + .1).toFixed(1)); LS.set("lh", S.lh); applyView(); };
  $("#lhDown").onclick = () => { S.lh = Math.max(1.2, +(S.lh - .1).toFixed(1)); LS.set("lh", S.lh); applyView(); };

  // 导航
  $("#btnPrev").onclick = () => { if (S.chap > 0) renderChapter(S.chap - 1); };
  $("#btnNext").onclick = () => {
    if (S.chap < S.data.chapters.length - 1) renderChapter(S.chap + 1);
  };
  $("#btnMark").onclick = toggleMark;
  $("#btnExportVocab")?.addEventListener("click", exportVocabCSV);

  // 侧栏标签
  $$(".tab").forEach(t => {
    t.onclick = () => openTab(t.dataset.tab);
  });

  // 正文单词点击 / 双击查词（移动端默认双击查词防误触，可在设置切回单击）
  let lastWordEl = null, lastWordTs = 0, dblHintShown = LS.get("dblHint", false);
  $("#readBody").addEventListener("click", ev => {
    const w = ev.target.closest(".w");
    if (!w) return;
    ev.stopPropagation();
    const row = w.closest(".sent");
    const now = Date.now();
    const needDbl = isMobile() && S.dblLookup;

    if (!needDbl || (lastWordEl === w && now - lastWordTs < 380)) {
      lastWordEl = null;
      lastWordTs = 0;
      if (row) selectSent(row);
      showWord(w.dataset.w);
      $$(".tab").forEach(x => x.classList.toggle("on", x.dataset.tab === "word"));
      $("#tabWord").hidden = false;
      $("#tabMarks").hidden = true;
      $("#tabVocab").hidden = true;
      return;
    }

    // 双击模式下首次轻触：选中该句（盲读模式同时展开译文）
    lastWordEl = w;
    lastWordTs = now;
    if ($("#wpanel")?.classList.contains("open") || $("#mpanel")?.classList.contains("open")) {
      closeAllOverlays();
    }
    if (row) {
      if (S.blurZh) row.classList.toggle("rev");
      selectSent(row);
    }
    if (!dblHintShown) {
      dblHintShown = true;
      LS.set("dblHint", true);
      toast("双击单词查释义（可在「阅读」切回单击）", 2200);
    }
  });

  // 移动端顶栏搜索开关
  $("#btnSearchToggle")?.addEventListener("click", () => {
    const tb = $("#toolbar");
    const on = tb.classList.toggle("open");
    $("#btnSearchToggle").classList.toggle("on", on);
    if (on) {
      closeAllOverlays();
      setTimeout(() => $("#search")?.focus(), 60);
    } else {
      $("#search").value = "";
      doSearch("");
    }
  });

  // 搜索与命中跳转
  let sTm;
  $("#search").addEventListener("input", e => {
    clearTimeout(sTm);
    sTm = setTimeout(() => doSearch(e.target.value.trim()), 260);
  });
  $("#search").addEventListener("keydown", e => {
    if (e.key === "Enter" && hits.length) {
      hitIdx = (hitIdx + 1) % hits.length;
      focusHit();
    }
  });
  $("#srPrev").onclick = () => {
    if (!hits.length) return;
    hitIdx = (hitIdx - 1 + hits.length) % hits.length;
    focusHit();
  };
  $("#srNext").onclick = () => {
    if (!hits.length) return;
    hitIdx = (hitIdx + 1) % hits.length;
    focusHit();
  };
  $("#srClear").onclick = () => {
    $("#search").value = "";
    doSearch("");
  };

  // 选句学习操作条
  $("#sbSpeak")?.addEventListener("click", () => {
    if (!S.curSent) return;
    if (S.speaking) { stopSpeak(); return; }
    speakText(S.curSent.dataset.en || "", 0.92);
  });
  $("#sbMark")?.addEventListener("click", toggleMark);
  $("#sbCopy")?.addEventListener("click", async () => {
    if (!S.curSent) return;
    const txt = S.curSent.dataset.en + (S.curSent.dataset.zh ? "\n" + S.curSent.dataset.zh : "");
    try {
      await navigator.clipboard.writeText(txt);
      toast("已复制双语");
    } catch {
      const ta = el("textarea", "", txt);
      ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      toast("已复制双语");
    }
  });
  $("#sbClose")?.addEventListener("click", () => {
    stopSpeak();
    selectSent(null);
  });

  // 老板键进入与退出
  $("#btnBoss").onclick = () => setBoss(true);
  $("#bossTitle").onclick = () => setBoss(false);

  // ---------- 移动端：抽屉 + 底部操作条 ----------
  $("#scrim").onclick = closeAllOverlays;

  const wire = (id, fn) => { const b = $(id); if (b) b.onclick = fn; };
  wire("#mbToc", () => toggleDrawer("left"));
  wire("#mbPrev", () => { if (S.chap > 0) renderChapter(S.chap - 1); });
  wire("#mbNext", () => {
    if (S.data && S.chap < S.data.chapters.length - 1) renderChapter(S.chap + 1);
  });
  wire("#mbMark", toggleMark);
  wire("#mbMore", openMorePanel);
  wire("#tocClose", closeAllOverlays);
  wire("#rightClose", closeAllOverlays);
  wire("#wpanelClose", closeAllOverlays);
  wire("#mpanelClose", closeAllOverlays);

  bindSwipeClose($("#wpanel"), $("#wpanelGrab"));
  bindSwipeClose($("#mpanel"), $("#mpanelGrab"));
  bindSwipeChapter();

  // 「阅读设置」面板
  const mp = $("#mpanel");
  if (mp) {
    mp.addEventListener("click", e => {
      const b = e.target.closest("[data-mp]");
      if (!b) return;
      const k = b.dataset.mp;
      if (k === "fsDown") { S.fs = Math.max(11, S.fs - 1); LS.set("fs", S.fs); applyView(); }
      else if (k === "fsUp") { S.fs = Math.min(24, S.fs + 1); LS.set("fs", S.fs); applyView(); }
      else if (k === "lhDown") { S.lh = Math.max(1.2, +(S.lh - .1).toFixed(1)); LS.set("lh", S.lh); applyView(); }
      else if (k === "lhUp") { S.lh = Math.min(2.4, +(S.lh + .1).toFixed(1)); LS.set("lh", S.lh); applyView(); }
      else if (k === "mode") { S.mode = b.dataset.mode; LS.set("mode", S.mode); applyView(); }
      else if (k === "theme") { S.theme = b.dataset.theme; LS.set("theme", S.theme); applyView(); }
      else if (k === "font") { S.font = b.dataset.font; LS.set("font", S.font); applyView(); }
      else if (k === "blurZh") {
        S.blurZh = !S.blurZh; LS.set("blurZh", S.blurZh); applyView();
        toast(S.blurZh ? "盲读开启：点句子看译文" : "已恢复常显译文");
      }
      else if (k === "dblLookup") {
        S.dblLookup = !S.dblLookup; LS.set("dblLookup", S.dblLookup); applyView();
        toast(S.dblLookup ? "已切为双击查词" : "已切为单击查词");
      }
      else if (k === "vocab") { closeAllOverlays(); openTab("vocab"); openDrawer("right"); }
      else if (k === "marks") { closeAllOverlays(); openTab("marks"); openDrawer("right"); }
    });
  }

  fixIOSViewport();

  // 快捷键
  document.addEventListener("keydown", e => {
    const typing = /^(INPUT|TEXTAREA)$/.test(e.target.tagName);
    if (e.key === "Escape") {
      e.preventDefault();
      setBoss(!S.boss);
      return;
    }
    if (S.boss) return;
    if (typing) return;

    if (e.key === "b" || e.key === "B") { e.preventDefault(); toggleMark(); }
    else if (e.key === "ArrowLeft" && !e.altKey) { if (S.chap > 0) renderChapter(S.chap - 1); }
    else if (e.key === "ArrowRight") { if (S.chap < S.data.chapters.length - 1) renderChapter(S.chap + 1); }
    else if (e.key === "j") { scrollBy(120); }
    else if (e.key === "k") { scrollBy(-120); }
    else if (e.key === "/") { e.preventDefault(); $("#search").focus(); }
  });

  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && S.boss) {
      e.preventDefault();
      setBoss(false);
    }
  }, true);

  // 节流保存滚动位置 + 实时更新阅读进度条
  let scrollTm;
  $("#readScroll").addEventListener("scroll", () => {
    updateReadProg();
    clearTimeout(scrollTm);
    scrollTm = setTimeout(() => {
      if (!S.book) return;
      LS.set("scroll." + S.book.id + "." + S.chap, Math.round($("#readScroll").scrollTop));
    }, 250);
  }, { passive: true });

  renderMarks();
  renderVocab();
}

function scrollBy(d) {
  const sc = $("#readScroll");
  sc.scrollBy({ top: d, behavior: "smooth" });
}

/* ---------- iOS 视口修复 ---------- */
function fixIOSViewport() {
  const isStandalone = window.navigator.standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;
  if (!isStandalone) return;

  let fullH = window.innerHeight;
  const root = document.documentElement;
  const apply = h => root.style.setProperty("--app-h", h + "px");
  apply(fullH);
  root.classList.add("ios-standalone");

  const isEditable = el => {
    if (!el || !el.tagName) return false;
    const t = el.tagName;
    return t === "INPUT" || t === "TEXTAREA" || el.isContentEditable;
  };

  const vv = window.visualViewport;
  if (vv) {
    vv.addEventListener("resize", () => {
      const h = vv.height;
      if (!isEditable(document.activeElement) && h > fullH) fullH = h;
      if (isEditable(document.activeElement)) return;
      if (h > fullH - 2) {
        fullH = Math.max(fullH, h);
        apply(fullH);
      }
    });
  }

  document.addEventListener("focusout", () => {
    setTimeout(() => {
      if (isEditable(document.activeElement)) return;
      const h = window.innerHeight;
      if (h > fullH) fullH = h;
      apply(fullH);
      root.style.height = "";
      void root.offsetHeight;
    }, 260);
  });
}

/* ---------- 启动 ---------- */
init();

(function () {
  const data = window.KOTONA_DATA;
  if (!data) return;

  const chapterMap = Object.fromEntries(data.chapters.map((c) => [c.id, c]));
  const quoteMap = Object.fromEntries(data.quotes.map((q) => [q.id, q]));

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatTs(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
  }

  function ytUrl(videoId, t) {
    const base = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
    return t && t > 0 ? `${base}&t=${Math.floor(t)}s` : base;
  }

  // 検索用正規化（NFKC＋カタカナ→ひらがな＋小文字化）
  function normSearch(str) {
    return String(str || "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\u30a1-\u30f6]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
  }

  function highlightText(raw, query) {
    const escaped = escapeHtml(raw);
    if (!query) return escaped;
    const nRaw = normSearch(raw);
    const nQ = normSearch(query);
    if (!nQ) return escaped;
    let pos = 0;
    let out = "";
    while (pos < raw.length) {
      const idx = nRaw.indexOf(nQ, pos);
      if (idx === -1) {
        out += escapeHtml(raw.slice(pos));
        break;
      }
      out += escapeHtml(raw.slice(pos, idx));
      out += `<mark>${escapeHtml(raw.slice(idx, idx + query.length))}</mark>`;
      pos = idx + query.length;
    }
    return out;
  }

  // 1. 扉の日替わり一節（現地日付ハッシュ＋「ほかの一節」）
  const epigraphQuoteEl = document.getElementById("epigraph-quote");
  const epigraphCiteEl = document.getElementById("epigraph-cite");
  const epigraphLinksEl = document.getElementById("epigraph-links");
  const nextQuoteBtn = document.getElementById("next-quote-btn");

  const featuredList = (data.featuredQuoteIds || [])
    .map((id) => quoteMap[id])
    .filter(Boolean);
  let currentEpigraphId = null;

  function dateHashIndex(len) {
    const d = new Date();
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    let h = 2166136261;
    for (let i = 0; i < key.length; i++) {
      h ^= key.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return Math.abs(h) % len;
  }

  function renderEpigraph(q) {
    if (!q || !epigraphQuoteEl) return;
    currentEpigraphId = q.id;
    epigraphQuoteEl.textContent = `「${q.text}」`;
    epigraphCiteEl.textContent = `${q.videoTitle}（${q.t > 0 ? formatTs(q.t) : "00:00"}）`;
    epigraphLinksEl.innerHTML = `
      <a href="#${q.id}">索引 #${q.id.replace("q-", "")}</a>
      <a href="${ytUrl(q.videoId, q.t)}" target="_blank" rel="noopener noreferrer">動画を開く →</a>
    `;
  }

  if (featuredList.length > 0 && epigraphQuoteEl) {
    renderEpigraph(featuredList[dateHashIndex(featuredList.length)]);
  }

  if (nextQuoteBtn) {
    nextQuoteBtn.addEventListener("click", () => {
      const pool = data.quotes;
      let pick = pool[0];
      for (let tries = 0; tries < 8; tries++) {
        const cand = pool[Math.floor(Math.random() * pool.length)];
        if (cand.id !== currentEpigraphId) {
          pick = cand;
          break;
        }
      }
      renderEpigraph(pick);
    });
  }

  // 2. 目次
  const tocEl = document.getElementById("toc-list");
  if (tocEl) {
    const chapterItems = data.chapters
      .map((ch) => {
        const cnt = data.quotes.filter((q) => q.theme === ch.id).length;
        return `
          <li>
            <a href="#chapter-${ch.id}">${ch.kanji}、${escapeHtml(ch.title)}</a>
            <span class="toc-dots" aria-hidden="true"></span>
            <span class="toc-meta">語録 ${cnt}件</span>
          </li>`;
      })
      .join("");

    tocEl.innerHTML =
      chapterItems +
      `
        <li class="toc-sep">
          <a href="#appendix-profile">付録一、ことなについて（本人発言による覚書）</a>
          <span class="toc-dots" aria-hidden="true"></span>
          <span class="toc-meta">${data.profileNotes.length}項目</span>
        </li>
        <li>
          <a href="#appendix-index">付録二、語録索引（検索・絞り込み）</a>
          <span class="toc-dots" aria-hidden="true"></span>
          <span class="toc-meta">全 ${data.quotes.length}件</span>
        </li>
        <li>
          <a href="#appendix-stats">付録三、数えたもの（153本の集計）</a>
          <span class="toc-dots" aria-hidden="true"></span>
          <span class="toc-meta">142.3時間</span>
        </li>
      `;
  }

  // 3. 六つの章（代表引用のみ組み込み、残りは索引へリンク）
  const chaptersEl = document.getElementById("chapters-root");
  if (chaptersEl) {
    chaptersEl.innerHTML = data.chapters
      .map((ch) => {
        const reps = ch.quoteIds.map((id) => quoteMap[id]).filter(Boolean);
        const totalInTheme = data.quotes.filter((q) => q.theme === ch.id).length;
        const excerptClass = ch.kind === "aphorism" ? "excerpt excerpt--aphorism" : "excerpt";
        const excerptsHtml = reps
          .map(
            (q) => `
          <figure class="${excerptClass}">
            <blockquote>「${escapeHtml(q.text)}」</blockquote>
            <figcaption>
              <cite class="excerpt-cite">${escapeHtml(q.videoTitle)}</cite>
              <a class="q-time" href="${ytUrl(q.videoId, q.t)}" target="_blank" rel="noopener noreferrer">${formatTs(q.t)} →</a>
              <a class="q-id" href="#${q.id}">#${q.id.replace("q-", "")}</a>
            </figcaption>
            ${q.note ? `<p class="excerpt-note">※ ${escapeHtml(q.note)}</p>` : ""}
          </figure>`
          )
          .join("");

        return `
          <section class="chapter" id="chapter-${ch.id}">
            <header class="chapter-head">
              <span class="chapter-kanji">第${ch.kanji}章</span>
              <h2>${escapeHtml(ch.title)}</h2>
            </header>
            <p class="chapter-lead">${escapeHtml(ch.lead)}</p>
            <div class="chapter-body">
              ${ch.body.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
            </div>
            <div class="excerpts">
              ${excerptsHtml}
            </div>
            ${ch.footnote ? `<p class="chapter-footnote">${escapeHtml(ch.footnote)}</p>` : ""}
            <footer class="chapter-foot">
              <a href="#appendix-index" data-jump-tag="${ch.id}">この章の語録を索引で全部見る（全${totalInTheme}件）→</a>
              <a href="#toc">↑ 目次へ</a>
            </footer>
          </section>`;
      })
      .join("");
  }

  // 4. 付録一：定義リスト
  const profileDl = document.getElementById("profile-dl");
  if (profileDl) {
    profileDl.innerHTML = data.profileNotes
      .map(
        (item) => `
      <div class="profile-row">
        <dt>${escapeHtml(item.term)}</dt>
        <dd>${escapeHtml(item.desc)}</dd>
      </div>`
      )
      .join("");
  }

  // 5. 付録二：語録索引（全件表示・正規化検索・URL ?tag= / ?q= 同期）
  const tabsEl = document.getElementById("index-tabs");
  const searchEl = document.getElementById("index-search");
  const countEl = document.getElementById("index-count");
  const listEl = document.getElementById("quote-index");

  let activeTag = "all";
  let activeQuery = "";

  function readUrlParams() {
    try {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get("tag");
      const q = sp.get("q");
      if (t && (t === "all" || chapterMap[t])) activeTag = t;
      if (q) activeQuery = q;
    } catch (_) {}
  }

  function syncUrlParams() {
    try {
      const url = new URL(window.location.href);
      if (activeTag && activeTag !== "all") {
        url.searchParams.set("tag", activeTag);
      } else {
        url.searchParams.delete("tag");
      }
      if (activeQuery.trim()) {
        url.searchParams.set("q", activeQuery.trim());
      } else {
        url.searchParams.delete("q");
      }
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    } catch (_) {}
  }

  function renderIndex() {
    if (!listEl) return;
    const nq = normSearch(activeQuery.trim());
    const filtered = data.quotes.filter((q) => {
      if (activeTag !== "all" && q.theme !== activeTag) return false;
      if (!nq) return true;
      const hay = normSearch(`${q.text} ${q.tag} ${q.note} ${q.videoTitle}`);
      return hay.includes(nq);
    });

    if (countEl) {
      countEl.textContent = `${filtered.length} / ${data.quotes.length}件`;
    }

    if (!filtered.length) {
      listEl.innerHTML = `<li class="q-item"><p class="q-note">該当する語録はありませんでした。</p></li>`;
      return;
    }

    const qTrim = activeQuery.trim();
    listEl.innerHTML = filtered
      .map((q) => {
        const ch = chapterMap[q.theme];
        return `
          <li class="q-item" id="${q.id}">
            <div class="q-top">
              <a class="q-id" href="#${q.id}">#${q.id.replace("q-", "")}</a>
              <span class="q-theme">${escapeHtml(ch ? ch.shortLabel : "")}</span>
              <span>${escapeHtml(q.tag)}</span>
            </div>
            <p class="q-body">「${highlightText(q.text, qTrim)}」</p>
            ${q.note ? `<p class="q-note">※ ${highlightText(q.note, qTrim)}</p>` : ""}
            <div class="q-foot">
              <span>${highlightText(q.videoTitle, qTrim)}</span>
              <a class="q-time" href="${ytUrl(q.videoId, q.t)}" target="_blank" rel="noopener noreferrer">${formatTs(q.t)} → YouTube</a>
            </div>
          </li>`;
      })
      .join("");
  }

  function updateTabButtons() {
    if (!tabsEl) return;
    tabsEl.querySelectorAll("button[data-tag]").forEach((btn) => {
      btn.setAttribute("aria-pressed", btn.dataset.tag === activeTag ? "true" : "false");
    });
  }

  if (tabsEl && searchEl && listEl) {
    readUrlParams();
    searchEl.value = activeQuery;

    const tabDefs = [
      { id: "all", label: `すべて (${data.quotes.length})` },
      ...data.chapters.map((c) => ({ id: c.id, label: c.shortLabel }))
    ];
    tabsEl.innerHTML = tabDefs
      .map(
        (t) =>
          `<button type="button" class="index-tab" data-tag="${t.id}" aria-pressed="${t.id === activeTag ? "true" : "false"}">${escapeHtml(t.label)}</button>`
      )
      .join("");

    tabsEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-tag]");
      if (!btn) return;
      activeTag = btn.dataset.tag;
      updateTabButtons();
      syncUrlParams();
      renderIndex();
    });

    searchEl.addEventListener("input", () => {
      activeQuery = searchEl.value;
      syncUrlParams();
      renderIndex();
    });

    // 各章末尾からの「この章の語録を索引で見る」連動
    document.addEventListener("click", (e) => {
      const link = e.target.closest("a[data-jump-tag]");
      if (!link) return;
      activeTag = link.dataset.jumpTag;
      activeQuery = "";
      searchEl.value = "";
      updateTabButtons();
      syncUrlParams();
      renderIndex();
    });

    renderIndex();

    // 初期URLに #q-XX が指定されている場合、描画完了後に位置合わせ
    if (window.location.hash && window.location.hash.startsWith("#q-")) {
      const target = document.getElementById(window.location.hash.slice(1));
      if (target) {
        requestAnimationFrame(() => target.scrollIntoView({ behavior: "auto" }));
      }
    }
  }

  // 6. 付録三：数えたもの（単色細線＋素朴な表）
  const tabTableBody = document.getElementById("stats-tab-body");
  if (tabTableBody) {
    const rows = data.stats.byTab
      .map(
        (r) => `
      <tr>
        <td>${escapeHtml(r.name)}</td>
        <td class="num">${r.count}本</td>
        <td class="num">${r.hours.toFixed(1)}時間</td>
        <td class="num">${r.cues.toLocaleString()}</td>
        <td class="num">${r.chars.toLocaleString()}字</td>
      </tr>`
      )
      .join("");
    tabTableBody.innerHTML =
      rows +
      `<tr class="total-row">
        <td>合計</td>
        <td class="num">${data.meta.analyzedVideos}本</td>
        <td class="num">${data.meta.totalHours.toFixed(1)}時間</td>
        <td class="num">${data.meta.totalCues.toLocaleString()}</td>
        <td class="num">${data.meta.totalChars.toLocaleString()}字</td>
      </tr>`;
  }

  const kwBody = document.getElementById("stats-kw-body");
  if (kwBody) {
    const maxC = Math.max(...data.stats.keywords.map((k) => k.count));
    kwBody.innerHTML = data.stats.keywords
      .map((k, idx) => {
        const pct = Math.max(2, Math.round((k.count / maxC) * 100));
        const barCls = idx === 0 || k.label.includes("下に見て") ? "mono-bar mono-bar--accent" : "mono-bar";
        return `
          <tr>
            <td>${escapeHtml(k.label)}</td>
            <td class="bar-cell"><div class="${barCls}" style="width: ${pct}%"></div></td>
            <td class="num">${k.count.toLocaleString()}回</td>
          </tr>`;
      })
      .join("");
  }

  const longestBody = document.getElementById("stats-longest-body");
  if (longestBody) {
    longestBody.innerHTML = data.stats.longest
      .map(
        (x) => `
      <tr>
        <td><a href="${ytUrl(x.id, 0)}" target="_blank" rel="noopener noreferrer">${escapeHtml(x.title)}</a></td>
        <td class="num">${Math.round(x.min)}分</td>
        <td class="num">${x.chars.toLocaleString()}字</td>
      </tr>`
      )
      .join("");
  }

  const talkBody = document.getElementById("stats-talk-body");
  if (talkBody) {
    talkBody.innerHTML = data.stats.mostTalkative
      .map(
        (x) => `
      <tr>
        <td><a href="${ytUrl(x.id, 0)}" target="_blank" rel="noopener noreferrer">${escapeHtml(x.title)}</a></td>
        <td class="num">${x.cpm.toFixed(1)}字/分</td>
        <td class="num">${Math.round(x.min)}分</td>
      </tr>`
      )
      .join("");
  }

  // 7. 昼／夜 配色切替（OS設定追従＋localStorage保存）
  const toggleBtn = document.getElementById("theme-toggle");
  const root = document.documentElement;

  function setTheme(mode, persist) {
    if (mode === "dark") {
      root.setAttribute("data-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
    }
    if (toggleBtn) {
      toggleBtn.setAttribute("aria-pressed", mode === "dark" ? "true" : "false");
      toggleBtn.textContent = mode === "dark" ? "夜 → 昼" : "昼 → 夜";
    }
    if (persist) {
      try {
        localStorage.setItem("kotona_zine_theme", mode);
      } catch (_) {}
    }
  }

  let initial = root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  setTheme(initial, false);

  if (toggleBtn) {
    toggleBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      setTheme(next, true);
    });
  }
})();

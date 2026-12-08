/* =========================================================
   全ページ共通の動き（基本的に触らなくてOK）
   ========================================================= */

// スマホのメニュー開閉
document.querySelectorAll(".menu-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelector(".nav ul").classList.toggle("open");
  });
});

// メールのリンク（アドレスは自動収集されにくいよう分けて書いておき、ここで組み立てる）
document.querySelectorAll(".js-mail").forEach(a => { a.href = "mailto:" + ["shogo.katsuki.work", "gmail.com"].join("@"); });

// フッターの年
document.querySelectorAll(".year").forEach(el => el.textContent = new Date().getFullYear());

// アイコン画像（icon.png）が無いときの文字代用は、各HTMLの onerror で行っている

// =====================================================================
//  トップの演出：すべてスクロールに合わせて進む（上に戻ると巻き戻る）
//  動画が真ん中で止まる → 字幕1（左上）→ 字幕2（右上）→ カットイン → 写真 → 字幕3
// =====================================================================
//  ▼ タイミング：写真が止まってから抜けるまでを 0〜1 として、各演出の [始まり, 終わり]
const SHOWCASE = {
  expand:   [0.000, 0.057],  // カードが画面いっぱいまで広がる
  dim:      [0.014, 0.057],  // 広がりながら背景動画を暗くする
  dimAmount: 0.45,           // 暗くする強さ（0〜1）
  line12:   [0.057, 0.093],  // 字幕1・2の線（左右同時）
  text12:   [0.071, 0.114],  // 字幕1「企画・配信・裏方」（左から）と字幕2「音ゲー」（右から）
  cutin:    [0.143, 0.471],  // カットイン（128コマ）
  hide:     [0.236, 0.250],  // カットインで画面が隠れたところで、字幕1・2と動画を消す
  photo:    [0.479, 0.557],  // カットイン後、写真が透明 → くっきり
  line3:    [0.557, 0.593],  // 字幕3の線
  text3:    [0.571, 0.621],  // 字幕3「DJ活動中」（左下）
  shrink:   [0.686, 0.886],  // 写真が画面ごとゆっくり縮小
  drift:    [0.886, 1.000],  // 縮んだあと、ゆっくり上へ動きながら下のページへつながる
  driftAmount: 0.12,         // ↑で上へ動く量（画面の高さに対する割合）
  holdMs:   1000,            // 字幕が出終わったところで止まる時間（ミリ秒）
  lag:      0.22,            // マウスを勢いよく回したときに、なめらかに追いつくまでの時間の目安（秒）
};
//  ▼ カットインの素材
const CUTIN = {
  dir: "cutin/",            // 横向き（PC・タブレット横）用（1920×1080）
  dirPortrait: "cutin-sp/", // 縦向き（スマホ）用：中央を切り出したもの（810×1080）
  count: 128,               // コマ数（0 にするとカットインなし）
  ext: "webp",
  digits: 4,                // 連番の桁数（0001 なら 4）
  fit: "cover",             // cover：画面いっぱい / contain：全体が入るように
};

(function () {
  const sec = document.getElementById("showcase");
  if (!sec) return;
  const clamp = t => Math.min(Math.max(t, 0), 1);
  const ease = t => 1 - Math.pow(1 - t, 3);
  const range = (p, [a, b]) => clamp((p - a) / (b - a));
  const portrait = window.matchMedia("(orientation: portrait)");

  // ---------- 動画（音なしループ。見えている間だけ再生） ----------
  const video = sec.querySelector(".showcase-video");
  let inView = false, swapped = false;
  // 縦向きなら縦長（data-tall）、無ければ横長（data-wide）を使う
  const failed = new Set();
  function chooseSrc(el) {
    const tall = el.dataset.tall;
    return (portrait.matches && tall && !failed.has(tall)) ? tall : el.dataset.wide;
  }
  function pickVideo() {
    if (!video) return;
    const src = chooseSrc(video);
    if (video.dataset.cur === src) return;
    video.dataset.cur = src;
    video.src = src;
    video.load();
  }
  if (video) video.addEventListener("error", () => {   // 縦長の動画がまだ無いときは横長に
    if (video.dataset.cur === video.dataset.tall) { failed.add(video.dataset.tall); pickVideo(); }
  });

  // カットイン後の写真も同じように切り替え
  const photo = sec.querySelector(".showcase-photo");
  function pickPhoto() {
    if (!photo) return;
    const src = chooseSrc(photo);
    if (photo.dataset.cur === src) return;
    photo.dataset.cur = src;
    photo.src = src;
  }
  if (photo) {
    photo.addEventListener("error", () => {
      if (photo.dataset.cur === photo.dataset.tall) { failed.add(photo.dataset.tall); pickPhoto(); }
    });
    portrait.addEventListener("change", pickPhoto);
    pickPhoto();
  }
  function playState() {
    if (!video) return;
    if (inView && !swapped) video.play().catch(() => {}); else video.pause();
  }
  if (video) {
    video.addEventListener("loadeddata", playState);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(e => { inView = e[0].isIntersecting; playState(); }).observe(sec.querySelector(".showcase-card"));
    } else inView = true;
    portrait.addEventListener("change", pickVideo);
    pickVideo();
  }

  // ---------- カットイン（連番画像をキャンバスに描く） ----------
  const canvas = document.getElementById("cutin");
  const ctx = canvas && canvas.getContext("2d");
  let frames = [], dir = "", shown = -1, want = -1;
  function loadFrames() {
    if (!CUTIN.count || !ctx) return;
    const d = portrait.matches && CUTIN.dirPortrait ? CUTIN.dirPortrait : CUTIN.dir;
    if (d === dir) return;
    dir = d; frames = []; shown = -1;
    for (let i = 1; i <= CUTIN.count; i++) {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => { if (i - 1 === want) draw(want, true); };
      img.src = `${d}${String(i).padStart(CUTIN.digits, "0")}.${CUTIN.ext}`;
      frames.push(img);
    }
  }
  function sizeCanvas() {
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    shown = -1;
  }
  function clearCanvas() { if (ctx && shown !== -2) { ctx.clearRect(0, 0, canvas.width, canvas.height); shown = -2; } }
  function draw(n, force) {
    if (!ctx || !frames.length || n < 0) return;
    let i = n;
    while (i >= 0 && !(frames[i].complete && frames[i].naturalWidth)) i--;
    if (i < 0 || (i === shown && !force)) return;
    shown = i;
    const img = frames[i];
    // 描く範囲：PCは画面全体、スマホは2段の動画と同じ上下の範囲（cutBox は render が更新）
    const dpr = canvas.width / canvas.clientWidth;
    const bx = 0, bw = canvas.width;
    const by = cutBox ? cutBox.top * dpr : 0;
    const bh = cutBox ? cutBox.height * dpr : canvas.height;
    const s = (CUTIN.fit === "contain" ? Math.min : Math.max)(bw / img.naturalWidth, bh / img.naturalHeight);
    const w = img.naturalWidth * s, h = img.naturalHeight * s;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip();      // 範囲からはみ出た分は描かない
    ctx.drawImage(img, bx + (bw - w) / 2, by + (bh - h) / 2, w, h);
    ctx.restore();
  }
  let cutBox = null;

  // ---------- 一時停止（字幕のあと、カットインの前） ----------
  let holding = false, lastP = 0;
  const held = {};   // どの止まる位置で止まったか
  const stop = e => { if (holding) e.preventDefault(); };
  const keys = [" ", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End"];
  const stopKey = e => { if (holding && keys.includes(e.key)) e.preventDefault(); };
  window.addEventListener("wheel", stop, { passive: false });
  window.addEventListener("touchmove", stop, { passive: false });
  window.addEventListener("keydown", stopKey);
  function hold(atP, total) {
    holding = true;
    const y = sec.offsetTop + atP * total;
    window.scrollTo({ top: y, behavior: "instant" });
    document.documentElement.style.overflow = "hidden";
    setTimeout(() => { holding = false; document.documentElement.style.overflow = ""; }, SHOWCASE.holdMs);
  }

  // ---------- スクロール位置 → 各演出 ----------
  // 見た目に使う進み具合（実際のスクロール位置に、なめらかに追いつく）
  let shownP = null, running = false, lastT = 0;
  function render(p) {
    const S = SHOWCASE;
    const hidden = range(p, S.hide);                 // カットインで隠れたら字幕1・2と動画を消す
    const l12 = ease(range(p, S.line12)), t12 = ease(range(p, S.text12));
    const l3 = ease(range(p, S.line3)), t3 = ease(range(p, S.text3));
    const st = sec.style;
    st.setProperty("--l1", l12.toFixed(4));
    st.setProperty("--t1", t12.toFixed(4));
    st.setProperty("--off", (1 - hidden).toFixed(4));
    st.setProperty("--l3", l3.toFixed(4));
    st.setProperty("--t3", t3.toFixed(4));
    st.setProperty("--dim", (S.dimAmount * range(p, S.dim) * (1 - hidden)).toFixed(4));
    st.setProperty("--shade", Math.max(t12 * (1 - hidden), t3).toFixed(4));
    st.setProperty("--zoom", (1.06 - 0.06 * p).toFixed(4));

    // カード ⇄ 全画面
    //  広がるとき：カードの枠が外へ広がる（切り抜きを広げる）
    //  縮むとき　：写真の見え方はそのままで、画面全体をそのまま縮小する
    const grow = ease(range(p, S.expand)), k = ease(range(p, S.shrink));
    const e = grow * (1 - k);
    const vw = window.innerWidth, vh = window.innerHeight;
    const port = portrait.matches;
    const W = port ? vw - 32 : Math.min(1000, vw - 80);
    // スマホのカードは縦長動画（16:9 × 2段）と同じ比率にして、カードの段階では黒い余白が出ないように
    const VID_RATIO = 1216 / 1080, PHOTO_RATIO = 16 / 9;   // 高さ ÷ 幅
    const H = port ? Math.min(vh * 0.72, W * VID_RATIO) : Math.min(vh * 0.7, W * 9 / 16);
    const scale = 1 - k * (1 - W / vw);               // 縮んだあとの幅 = カードの幅
    st.setProperty("--ix", ((vw - W) / 2 * (1 - grow)).toFixed(1) + "px");
    st.setProperty("--iy", ((vh - H) / 2 * (1 - grow)).toFixed(1) + "px");
    // 角の丸み：縮小しても見た目が 24px になるように、縮小率で割り戻す
    st.setProperty("--r", ((24 * (1 - grow) + 24 * k) / scale).toFixed(1) + "px");
    st.setProperty("--scale", scale.toFixed(4));
    if (port) {   // 映っている動画・写真の位置（字幕の位置合わせ用）
      const ix = (vw - W) / 2 * (1 - grow), iy = (vh - H) / 2 * (1 - grow);
      const cw = vw - ix * 2, ch = vh - iy * 2;
      const vH = Math.min(ch, cw * VID_RATIO), pH = Math.min(ch, cw * PHOTO_RATIO);
      st.setProperty("--vt", ((vh - vH) / 2).toFixed(1) + "px");
      // カットインは、画面いっぱいに広がったときの動画の上下に合わせる
      const fullVH = Math.min(vh, vw * VID_RATIO);
      const nb = { top: (vh - fullVH) / 2, height: fullVH };
      if (!cutBox || Math.abs(cutBox.top - nb.top) > 0.5 || Math.abs(cutBox.height - nb.height) > 0.5) { cutBox = nb; shown = -1; }
      st.setProperty("--vh2", vH.toFixed(1) + "px");
      st.setProperty("--pb", ((vh - pH) / 2).toFixed(1) + "px");
      // 上下の黒い余白は切り取って、カードが動画・写真の大きさにぴったり沿うように
      const mH = hidden < 1 ? vH : Math.max(vH + (pH - vH) * range(p, S.photo), 0);
      st.setProperty("--iy", Math.max(iy, (vh - mH) / 2).toFixed(1) + "px");
    }
    if (!port && cutBox) { cutBox = null; shown = -1; }
    st.setProperty("--dy", (-S.driftAmount * vh * ease(range(p, S.drift))).toFixed(1) + "px");
    st.setProperty("--vig", e.toFixed(4));
    // 全画面に近いあいだは上のメニューを隠す
    const r = sec.getBoundingClientRect();
    document.body.classList.toggle("immersive", e > 0.6 && r.top <= 0 && r.bottom >= vh);
    st.setProperty("--vid", (1 - hidden).toFixed(4));
    st.setProperty("--photo", range(p, S.photo).toFixed(4));
    const nowSwapped = hidden >= 1;
    if (nowSwapped !== swapped) { swapped = nowSwapped; playState(); }

    // カットイン
    if (frames.length && p >= S.cutin[0] && p <= S.cutin[1]) {
      want = Math.min(frames.length - 1, Math.floor(range(p, S.cutin) * frames.length));
      draw(want);
    } else { want = -1; clearCanvas(); }
  }
  // 実際のスクロール位置
  function rawP() {
    const total = sec.offsetHeight - window.innerHeight;
    return { p: total > 0 ? clamp(-sec.getBoundingClientRect().top / total) : 1, total };
  }
  // 字幕が出終わったところで、少しのあいだ止める（下へ進んでいるときだけ）
  function checkHolds(p, total) {
    const S = SHOWCASE;
    for (const [from, at] of [[S.text12[0], S.text12[1]], [S.text3[0], S.text3[1]]]) {
      if (p < from) held[at] = false;                  // 戻ったらもう一度止まるように
      if (!held[at] && p >= at && lastP < at) { held[at] = true; hold(at, total); lastP = at; return; }
    }
    lastP = p;
  }
  function loop(now) {
    const { p } = rawP();
    const dt = lastT ? Math.min((now - lastT) / 1000, 0.1) : 1 / 60;
    lastT = now;
    if (shownP === null) shownP = p;
    shownP += (p - shownP) * (1 - Math.exp(-dt / SHOWCASE.lag));
    if (Math.abs(p - shownP) < 0.0004) shownP = p;
    render(shownP);
    if (shownP !== p) requestAnimationFrame(loop); else { running = false; lastT = 0; }
  }
  function onScroll() {
    const { p, total } = rawP();
    checkHolds(p, total);
    if (!running) { running = true; requestAnimationFrame(loop); }
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", () => { sizeCanvas(); onScroll(); });
  portrait.addEventListener("change", () => { loadFrames(); sizeCanvas(); onScroll(); });
  sizeCanvas();
  shownP = rawP().p; lastP = shownP;
  render(shownP);
  // カットイン画像は、ページ本体の表示が終わってから読み込む
  if (document.readyState === "complete") loadFrames(); else window.addEventListener("load", loadFrames);
})();

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// "2025-09" → "2025.09"
function fmtDate(d) {
  return String(d).replace(/-/g, ".");
}

// YouTubeのURLやIDから埋め込みURLを作る
function ytEmbed(v) {
  if (!v) return "";
  const list = v.match(/[?&]list=([\w-]+)/);
  const id = v.match(/(?:youtu\.be\/|v=|\/live\/|\/embed\/)([\w-]{11})/) || (/^[\w-]{11}$/.test(v) ? [0, v] : null);
  if (id) return `https://www.youtube-nocookie.com/embed/${id[1]}`;
  if (list) return `https://www.youtube-nocookie.com/embed/videoseries?list=${list[1]}`;
  return "";
}

/**
 * 「詳細」の文章を表示用に変換する（かんたんな書き方に対応）
 *   # 見出し              … 行の頭に「# 」で見出し（大きい文字）
 *   ![説明](写真.jpg)     … その行に写真を入れる（文章の途中でもOK）
 *   [文字](https://…)    … 文字にリンクを付ける
 *   空行                  … 段落の区切り
 */
function safeUrl(u) {
  u = String(u).trim();
  if (/^(https?:\/\/|mailto:)/i.test(u)) return u;           // http / https / mailto
  if (/^[\w\-./%]+$/.test(u) && !u.includes("..")) return u;  // サイト内のファイル（photo/xxx.jpg など）
  return "";
}
function inlineDetail(text) {
  // [文字](URL) だけをリンクにして、それ以外はそのまま文字として表示
  let out = "", last = 0;
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let m;
  while ((m = re.exec(text))) {
    out += esc(text.slice(last, m.index));
    const url = safeUrl(m[2]);
    const external = /^https?:/i.test(url);
    out += url ? `<a class="accent" href="${esc(url)}"${external ? ' target="_blank" rel="noopener"' : ""}>${esc(m[1])}</a>` : esc(m[0]);
    last = re.lastIndex;
  }
  return out + esc(text.slice(last));
}
function renderDetail(src) {
  const lines = String(src).replace(/\r\n?/g, "\n").trim().split("\n");
  let html = "", para = [], figs = [];
  const fig = f => `<figure class="tl-fig"><a href="${esc(f.url)}" target="_blank" rel="noopener"><img src="${esc(f.url)}" alt="${esc(f.alt)}" loading="lazy"></a>${f.alt ? `<figcaption>${esc(f.alt)}</figcaption>` : ""}</figure>`;
  // 写真が1枚だけなら大きく、続けて2枚以上なら小さくして横一列に並べる
  const flushFigs = () => {
    if (figs.length === 1) html += fig(figs[0]);
    else if (figs.length > 1) html += `<div class="tl-figrow">${figs.map(fig).join("")}</div>`;
    figs = [];
  };
  const flush = () => { flushFigs(); if (para.length) { html += `<p>${para.map(inlineDetail).join("<br>")}</p>`; para = []; } };
  for (const raw of lines) {
    const line = raw.trim();
    let m;
    if (!line) { flush(); continue; }
    const im = line.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (im) {   // 写真の行：続けて並んだ写真はまとめる
      if (para.length) { html += `<p>${para.map(inlineDetail).join("<br>")}</p>`; para = []; }
      const url = safeUrl(im[2]);
      if (url) figs.push({ url, alt: im[1] });
      continue;
    }
    flushFigs();
    if ((m = line.match(/^#\s+(.+)$/))) { flush(); html += `<h4 class="tl-h">${inlineDetail(m[1])}</h4>`; continue; }
    para.push(line);
  }
  flush();
  return html;
}

/**
 * 活動歴のタイムラインを描画する
 * items : [{ date, game, title, host, roles:[...], yt }]
 * tabsEl: 絞り込みボタンを入れる要素（null なら絞り込みなし）
 * listEl: <ul class="timeline">
 * fallbackYt: yt が空の項目で代わりに開く動画・再生リスト（省略可）
 */
// 丸の色（ここに無いタイトルは緑）
const DOT_COLORS = { "ユメステ": "#ff3b6b", "プロセカ": "#4fd2ff" };

function renderTimeline(items, tabsEl, listEl, fallbackYt) {
  let current = "すべて";
  const games = [...new Set(items.map(i => i.game).filter(Boolean))];

  function drawTabs() {
    if (!tabsEl || games.length < 2) return;
    tabsEl.innerHTML = "";
    ["すべて", ...games].forEach(g => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = g;
      // タブの色：「すべて」は赤、各タイトルは丸と同じ色
      const col = g === "すべて" ? "#ff3b6b" : (DOT_COLORS[g] || "#7ee08a");
      b.style.setProperty("--c", col);
      b.style.setProperty("--fg", col === "#ff3b6b" ? "#fff" : "#0a0a0c");
      if (g === current) b.classList.add("active");
      b.onclick = () => { current = g; drawTabs(); drawList(); };
      tabsEl.appendChild(b);
    });
  }

  function drawList() {
    const rows = items
      .map((it, i) => ({ ...it, _i: i }))
      .filter(it => current === "すべて" || it.game === current)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)) || a._i - b._i);

    listEl.innerHTML = rows.map(it => {
      // yt は URL 1つでも、["URL1", "URL2"] のような複数でもOK
      const srcs = it.archive === false ? [] :
        [].concat(it.yt && it.yt.length ? it.yt : (fallbackYt || [])).map(ytEmbed).filter(Boolean);
      // ytLabels: ["DAY1", "DAY2"] のように書くとボタンの（）内に表示
      const label = (i) => srcs.length > 1 ? `▶ 配信アーカイブを見る（${(it.ytLabels && it.ytLabels[i]) || i + 1}）` : "▶ 配信アーカイブを見る";
      const dot = it.dot || DOT_COLORS[it.game] || "#7ee08a";
      // 詳細（文章 detail と 画像 images）があるときだけ「詳細」ボタンを出す
      const images = [].concat(it.images || []).filter(Boolean);
      const hasDetail = !!(it.detail && String(it.detail).trim()) || images.length > 0;  // dot: "#色" で個別指定も可
      return `<li style="--dot:${dot}">
        <div class="tl">
          <div class="tl-head">
            <span class="tl-date">${esc(fmtDate(it.date))}</span>
            ${it.game ? `<span class="tl-game">${esc(it.game)}</span>` : ""}
          </div>
          <div class="tl-title">${esc(it.title)}</div>
          ${it.host ? `<div class="tl-host">${esc(it.host)}</div>` : ""}
          ${it.roles && it.roles.length ? `<div class="roles">${it.roles.map(r => `<span>${esc(r)}</span>`).join("")}</div>` : ""}
          ${(srcs.length || hasDetail) ? `<div class="tl-actions">
            ${srcs.length ? `<div class="yt-btns">${srcs.map((src, i) =>
              `<button type="button" class="yt-btn" data-src="${esc(src)}" data-label="${esc(label(i))}">${esc(label(i))}</button>`).join("")}</div>` : ""}
            ${hasDetail ? `<button type="button" class="detail-btn" aria-expanded="false">詳細 ↓</button>` : ""}
          </div>` : ""}
          ${hasDetail ? `<div class="tl-detail"><div class="tl-detail-inner">
            ${images.length ? `<div class="tl-images">${images.map(src =>
              `<a href="${esc(src)}" target="_blank" rel="noopener"><img src="${esc(src)}" alt="${esc(it.title)} の写真" loading="lazy"></a>`).join("")}</div>` : ""}
            ${it.detail ? renderDetail(it.detail) : ""}
          </div></div>` : ""}
        </div>
      </li>`;
    }).join("");

    // ボタンを押したときだけ動画を読み込む（ページを軽くするため）
    listEl.querySelectorAll(".yt-btns").forEach(group => {
      const btns = group.querySelectorAll(".yt-btn");
      btns.forEach(btn => {
        btn.addEventListener("click", () => {
          const open = btn.classList.contains("open");
          const row = group.closest(".tl-actions") || group;
          const old = row.nextElementSibling;
          if (old && old.classList.contains("yt-wrap")) old.remove();
          btns.forEach(b => { b.classList.remove("open"); b.textContent = b.dataset.label; });
          if (open) return;
          const wrap = document.createElement("div");
          wrap.className = "yt-wrap";
          wrap.innerHTML = `<iframe src="${btn.dataset.src}" title="YouTube" loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
          row.after(wrap);
          btn.classList.add("open");
          btn.textContent = "✕ 閉じる";
        });
      });
    });
  }

  // 「詳細」ボタン：押すと枠が広がって画像と文章が出る
  listEl.addEventListener("click", e => {
    const btn = e.target.closest(".detail-btn");
    if (!btn) return;
    const card = btn.closest(".tl");
    const open = card.classList.toggle("open");
    btn.textContent = open ? "閉じる ↑" : "詳細 ↓";
    btn.setAttribute("aria-expanded", open);
  });

  drawTabs();
  drawList();
}

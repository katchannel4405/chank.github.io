/* =========================================================
   ▼ 出演・開催予定はここを編集するだけでOK
   トップページとDJページの両方に表示されます。
   ・日付の近いものが上に来るように自動で並びます
   ・開催日を過ぎた予定は、自動で「PAST（過去の出演・開催）」の欄へ移ります
   ・終わった予定も消さずに残しておくと、PASTの欄に表示されます
   date : "2027-01-30" のように 年-月-日
   title: 表示する文
   url  : 詳細ページ（TwiPlaなど）
   image: 告知画像（同じフォルダに置いたファイル名。無ければ "" でOK）
   ========================================================= */
const SCHEDULE = [
  { date: "2027-01-30", title: "音ゲーメインDJイベント「Rhythmic_WAVE」　DJ出演",
    url: "https://twipla.jp/events/735259", image: "flyer-rhythmic-wave.jpg" },
  { date: "2026-12-12", title: "ワールドダイスター中心DJイベント「StellaRhythm-vol.3- in Asakusa」　DJ出演",
    url: "https://twipla.jp/events/748719", image: "flyer-stellarhythm-vol3.jpg" },
];

/* ---------- ここから下は触らなくてOK ---------- */
(function () {
  const today = new Date();
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const fmt = d => d.replace(/-/g, ".");

  // 画像つきの1件
  const bigItem = s => `
    <div class="sched-item">
      ${s.image ? `<a class="sched-img" href="${esc(s.image)}" target="_blank" rel="noopener"><img src="${esc(s.image)}" alt="${esc(s.title)} の告知画像" loading="lazy"></a>` : ""}
      <div class="sched-body">
        <div class="sched-date">${esc(fmt(s.date))}</div>
        <div class="sched-title">${esc(s.title)}</div>
        ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener" class="more ghost">詳細 ↗</a>` : ""}
      </div>
    </div>`;

  // 画像なしの1行
  const smallItem = s => `
    <div class="sched-row">
      <span class="sched-date">${esc(fmt(s.date))}</span>
      <span class="sched-title">${esc(s.title)}</span>
      ${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener" class="accent sched-link">詳細 ↗</a>` : ""}
    </div>`;

  // もっと見る ボタンつきで描画
  function mount(box, shortHtml, longHtml, hasMore, moreLabel) {
    let open = false;
    function draw() {
      box.innerHTML = (open ? longHtml : shortHtml) +
        (hasMore ? `<button type="button" class="sched-more">${open ? "閉じる ▲" : moreLabel}</button>` : "");
      const btn = box.querySelector(".sched-more");
      if (btn) btn.onclick = () => { open = !open; draw(); };
    }
    draw();
  }

  // ---- NEXT（これからの予定）: 近い順に3件、もっと見るで全件 ----
  const nextBox = document.getElementById("schedule");
  if (nextBox) {
    const up = SCHEDULE.filter(s => s.date >= todayStr).sort((a, b) => a.date.localeCompare(b.date));
    if (!up.length) {
      nextBox.innerHTML = '<p class="sched-empty">次の出演・開催予定は未定</p>';
    } else {
      mount(nextBox,
        up.slice(0, 3).map(bigItem).join(""),
        up.map(bigItem).join(""),
        up.length > 3, `もっと見る（あと${up.length - 3}件） ▼`);
    }
  }

  // ---- PAST（終わった予定）: 新しい順に3件（画像なし）、もっと見るで10件（画像つき）----
  const pastBox = document.getElementById("past");
  if (pastBox) {
    const past = SCHEDULE.filter(s => s.date < todayStr).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
    const wrap = pastBox.closest(".past-wrap");
    if (!past.length) {
      if (wrap) wrap.hidden = true;   // まだ無いときは欄ごと隠す
    } else {
      if (wrap) wrap.hidden = false;
      mount(pastBox,
        past.slice(0, 3).map(smallItem).join(""),
        past.map(bigItem).join(""),
        past.length > 0 && (past.length > 3 || past.some(s => s.image)),
        "もっと見る ▼");
    }
  }
})();

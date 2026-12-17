const main = document.getElementById("main");
const stage = document.getElementById("stage");
const view = document.getElementById("view");
const { siteName, games, posts } = window.NEWS ?? { siteName: "Patch Day", games: [], posts: [] };
const gameOf = (post) => games.find((g) => g.id === post.game);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const tint = (game) => `style="--game:${esc(game.color ?? "#c9ccd6")}"`;
const format = (seconds, options) => new Date(seconds * 1000).toLocaleDateString(undefined, options);

function ago(seconds) {
  const minutes = Math.max(0, Math.round((Date.now() / 1000 - seconds) / 60));
  const rel = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (minutes < 60) return rel.format(-minutes, "minute");
  if (minutes < 60 * 24) return rel.format(-Math.round(minutes / 60), "hour");
  const days = Math.round(minutes / 1440);
  if (days < 60) return rel.format(-days, "day");
  return rel.format(-Math.round(days / 30), "month");
}

// Remember the newest post seen, so the next visit can mark what's new.
let lastSeen = Infinity;
try {
  lastSeen = Number(localStorage.getItem("lastSeen")) || Infinity;
  if (posts[0]) localStorage.setItem("lastSeen", posts[0].date);
} catch { /* storage is blocked; nothing gets marked new */ }

function link(game, patches) {
  const q = new URLSearchParams();
  if (game) q.set("game", game);
  if (patches) q.set("patches", "1");
  return "#" + q;
}

// One slanted panel per game: the art filters the list, the coloured foot opens the latest patch.
function panel(game) {
  const own = posts.filter((p) => p.game === game.id);
  const post = own.find((p) => p.patch) ?? own[0];
  return `<li ${tint(game)} data-game="${esc(game.id)}">
    <a class="art" href="${link(game.id)}"><img src="${esc(game.cover)}" alt="${esc(game.name)}">
      ${game.coverHasLogo ? "" : `<b aria-hidden="true">${esc(game.name)}</b>`}</a>
    ${post ? `<a class="foot" href="#post=${post.id}"><strong>${esc(post.title)}</strong>
      <span>${post.patch ? "Last patch" : "Last news"} ${ago(post.date)}</span></a>` : '<span class="foot">No news yet</span>'}
  </li>`;
}

// The page takes on the colour of the chosen game.
function setMood(game) {
  document.documentElement.style.setProperty("--accent", game?.color ?? "");
  document.documentElement.classList.toggle("picked", Boolean(game));
}

function row(post) {
  const game = gameOf(post);
  const text = post.patch && post.sections.length > 1 ? post.sections.join(", ") : post.summary;
  return `<a class="post" ${tint(game)} href="#post=${post.id}">
    <time>${format(post.date, { day: "numeric" })}<small>${format(post.date, { month: "short" })}</small></time>
    <div><span class="game">${esc(game.name)}${post.date > lastSeen ? ' <b class="flag">New</b>' : ""}</span>
      <h3>${esc(post.title)}</h3><p>${esc(text)}</p></div>
  </a>`;
}

function showList(params) {
  const gameId = params.get("game");
  const patches = params.has("patches");
  const shown = posts.filter((p) => (!gameId || p.game === gameId) && (!patches || p.patch));
  document.title = siteName;
  setMood(games.find((g) => g.id === gameId));
  stage.hidden = false;
  for (const li of stage.children) {
    li.classList.toggle("on", li.dataset.game === gameId);
    li.firstElementChild.href = link(li.dataset.game === gameId ? null : li.dataset.game, patches);
  }

  let month = "";
  const list = shown.map((post) => {
    const name = format(post.date, { month: "long", year: "numeric" });
    const heading = name === month ? "" : `<h2 class="month">${name}</h2>`;
    month = name;
    return heading + row(post);
  }).join("");

  const notes = games.filter((g) => g.patchNotesUrl && (g.id === gameId || (!gameId && patches)))
    .map((g) => `<p class="notes">Some ${esc(g.name)} patch notes are only posted on its own site. <a href="${esc(g.patchNotesUrl)}" target="_blank" rel="noopener">See the official list</a></p>`).join("");

  const tab = (id, label, game) => `<a ${game ? tint(game) : ""} href="${link(id, patches)}"${id === gameId ? ' aria-current="true"' : ""}>${label}</a>`;
  view.innerHTML = `
    <nav class="filters" aria-label="Filter posts"><div>
      ${tab(null, "All games")}${games.map((g) => tab(g.id, esc(g.name), g)).join("")}
      <a class="patches" href="${link(gameId, !patches)}"${patches ? ' aria-current="true"' : ""}>${patches ? "Showing patch notes only" : "Show patch notes only"}</a>
    </div></nav>
    <div class="feed">${notes}
    ${list || '<p class="empty">No posts here yet. Try another game or show all news.</p>'}</div>`;
  // On a phone the chosen filter may be off to the side.
  const bar = view.querySelector(".filters div");
  const current = bar.querySelector("[aria-current]");
  if (current) bar.scrollLeft = current.offsetLeft - 16;
}

function showPost(post, back) {
  const game = gameOf(post);
  document.title = `${post.title} | ${siteName}`;
  setMood(game);
  stage.hidden = true;
  view.innerHTML = `<article>
    <header class="hero"><img src="${esc(game.hero)}" alt="">
      <div><a class="back" href="${back}">Back to all updates</a>
        <h1>${esc(post.title)}</h1>
        <p>${esc(game.name)}, ${format(post.date, { dateStyle: "long" })}</p></div>
    </header>
    <div class="reader">
      <div class="actions"><button type="button" id="copy">Copy link for friends</button>
        <a href="${esc(post.url)}" target="_blank" rel="noopener">${game.steamId ? "View on Steam" : "View original post"}</a></div>
      <div class="body">${post.html}</div>
      <div class="actions"><a href="${back}">Back to all updates</a></div>
    </div>
  </article>`;
  document.getElementById("copy").onclick = async (e) => {
    try {
      await navigator.clipboard.writeText(location.href);
      e.target.textContent = "Link copied";
    } catch {
      prompt("Copy this link:", location.href);
    }
  };
}

let listHash = "#";
let listScroll = 0;
let onList = false;
let picked = false;
stage.addEventListener("click", (e) => { picked = Boolean(e.target.closest(".art")); });

function render(first) {
  const params = new URLSearchParams(location.hash.slice(1));
  const id = params.get("post");
  const post = posts.find((p) => p.id === id);
  if (post) {
    showPost(post, listHash);
    scrollTo({ top: 0, behavior: "instant" });
  } else {
    const returning = !onList && !first;
    listHash = location.hash || "#";
    showList(params);
    if (id) view.querySelector(".feed").insertAdjacentHTML("afterbegin", '<p class="empty">That post is no longer listed. Here is the latest news.</p>');
    if (returning) scrollTo({ top: listScroll, behavior: "instant" });
  }
  onList = !post;
  // After picking a game from the art, bring its news up if it is mostly off screen.
  if (picked && onList) {
    const bar = view.querySelector(".filters").getBoundingClientRect().top;
    if (bar > innerHeight * 0.6) scrollBy({ top: bar - innerHeight * 0.3 });
  }
  picked = false;
  if (!first) main.focus({ preventScroll: true });
}

history.scrollRestoration = "manual";
addEventListener("click", () => { if (onList) listScroll = scrollY; }, true);
addEventListener("hashchange", () => render(false));

document.getElementById("name").textContent = siteName;
if (window.CHECKED) {
  const { at, failed } = window.CHECKED;
  document.getElementById("checked").textContent = `Checked for news ${ago(at)}` +
    (failed.length ? `, but couldn't reach ${failed.join(" or ")}` : "");
}
if (posts.length) {
  stage.innerHTML = games.map(panel).join("");
  render(true);
} else view.innerHTML = '<p class="empty">No news has been downloaded yet. Run <code>node fetch-news.mjs</code>, then reload.</p>';

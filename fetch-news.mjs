// Downloads official news for every game in games.json and saves it for the site.
// Run with: node fetch-news.mjs
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const POSTS_PER_GAME = 25; // newest posts of any kind
const PATCHES_PER_GAME = 20; // plus older patch notes, up to this many in total
const IMAGE_HOST = "https://clan.akamai.steamstatic.com/images";

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function safeUrl(raw) {
  try {
    const url = new URL(raw.trim().replace(/\{STEAM_CLAN(_LOC)?_IMAGE\}/g, IMAGE_HOST));
    return /^https?:$/.test(url.protocol) ? escapeHtml(url.href) : null;
  } catch {
    return null;
  }
}

const youtube = (id) =>
  `<a class="video" href="https://www.youtube.com/watch?v=${id}" target="_blank" rel="noopener"><img src="https://i.ytimg.com/vi/${id}/hqdefault.jpg" alt="" loading="lazy"><span>Watch on YouTube</span></a>`;

const INLINE = { b: "strong", i: "em", u: "u", strike: "s", c: "code" };
const BLOCK = {
  p: "div", h1: "h2", h2: "h3", h3: "h4", h4: "h4", h5: "h4", list: "ul", olist: "ol",
  quote: "blockquote", code: "pre", table: "table", tr: "tr", th: "th", td: "td",
};
const TAG = /\\([[\]])|\[(\/?)([a-z][a-z0-9]*|\*)((?:=|\s)[^\]]*)?\]/gi;

// Converts Steam's [b]-style markup to HTML. All text is escaped and only the
// tags listed above are produced, so posts cannot inject code into the page.
export function toHtml(source) {
  let out = "";
  const stack = []; // { tag, close }
  const closeTo = (index) => {
    while (stack.length > index) out += stack.pop().close;
  };
  const open = (tag, html, close) => {
    out += html;
    stack.push({ tag, close });
  };
  const attr = (text, name) =>
    text.match(new RegExp(`${name}="([^"]*)"`, "i"))?.[1] ?? text.match(/^=\s*"?([^"]*)"?/)?.[1] ?? "";
  const image = (raw) => {
    const url = safeUrl(raw);
    return url ? `<img src="${url}" alt="" loading="lazy">` : "";
  };

  const text = source.replace(/\r/g, "");
  let pos = 0;
  TAG.lastIndex = 0;
  for (let m; (m = TAG.exec(text)); ) {
    out += escapeHtml(text.slice(pos, m.index));
    pos = TAG.lastIndex;
    if (m[1]) { out += m[1]; continue; }

    const tag = m[3].toLowerCase();
    const rest = m[4] ?? "";
    const openAt = stack.findLastIndex((s) => s.tag === tag);

    if (m[2]) {
      if (openAt >= 0) closeTo(openAt);
    } else if (INLINE[tag]) {
      open(tag, `<${INLINE[tag]}>`, `</${INLINE[tag]}>`);
    } else if (BLOCK[tag]) {
      const cls = tag === "p" ? ' class="p"' : "";
      open(tag, `<${BLOCK[tag]}${cls}>`, `</${BLOCK[tag]}>`);
    } else if (tag === "*") {
      const listAt = stack.findLastIndex((s) => s.tag === "list" || s.tag === "olist");
      if (listAt < 0) { out += "• "; continue; }
      closeTo(listAt + 1);
      open("*", "<li>", "</li>");
    } else if (tag === "hr") {
      out += "<hr>";
    } else if (tag === "img") {
      const src = attr(rest, "src");
      if (src) { out += image(src); continue; }
      const end = text.slice(pos).search(/\[\/img\]/i);
      if (end >= 0) {
        out += image(text.slice(pos, pos + end));
        pos = TAG.lastIndex = pos + end + 6;
      }
    } else if (tag === "url" || tag === "dynamiclink") {
      let target = attr(rest, tag === "url" ? "url" : "href");
      if (tag === "url" && !target) target = text.slice(pos).match(/^[^[]*/)[0];
      const url = safeUrl(target);
      if (tag === "dynamiclink") {
        if (url) out += `<a href="${url}" target="_blank" rel="noopener">${url}</a>`;
      } else if (url) open(tag, `<a href="${url}" target="_blank" rel="noopener">`, "</a>");
      else open(tag, "", "");
    } else if (tag === "previewyoutube") {
      const id = rest.match(/[\w-]{11}/)?.[0];
      if (id) out += youtube(id);
    } else if (!/^(carousel|expand|spoiler|noparse|center|left|right|user|media|video)$/.test(tag)) {
      out += escapeHtml(m[0]); // ordinary text in brackets, e.g. [Main Menu]
    }
  }
  out += escapeHtml(text.slice(pos));
  closeTo(0);

  // Tidy blank space around blocks; remaining line breaks are shown by CSS.
  return out
    .replace(/\s*(<\/?(?:div|h2|h3|h4|ul|ol|li|hr|blockquote|table|tr|th|td)(?: class="p")?>)\s*/g, "$1")
    .replace(/<div class="p">(?:<\/?(?:strong|em|u)>|\s)*<\/div>/g, "")
    .replace(/<(h[234])>(?:<\/?(?:strong|em|u)>|\s)*<\/\1>/g, "")
    .replace(/\n{3,}/g, "\n\n");
}

const plain = (html) =>
  html.replace(/<a class="video".*?<\/a>/g, " ").replace(/<\/(p|div|h\d|li)>|<(br|ul|ol|li)>/g, " ").replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&#39;|&rsquo;/g, "’").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();

// "BUG FIXES:" becomes "Bug Fixes" in list previews.
const calm = (heading) => {
  const text = heading.replace(/[:\s]+$/, "");
  return text === text.toUpperCase() ? text.toLowerCase().replace(/(^|[\s(/-])\p{L}/gu, (c) => c.toUpperCase()) : text;
};

function summarize(html) {
  const body = plain(html.replace(/<h[234]>.*?<\/h[234]>/gs, " "));
  return body.length > 220 ? body.slice(0, 220).replace(/\s+\S*$/, "") + "…" : body;
}

export const isPatch = (title, tags = []) =>
  tags.includes("patchnotes") ||
  (/patch|hotfix|changelog|(stable|gameplay|content|matchmaking) update|update notes|release notes|(?<![$\d.])\bv?\d+\.\d+/i.test(title) &&
    !/faq|preview|timeline|trailer|cinematic|reveal|watch|deep dive|everything you need/i.test(title));

const gameId = (game) => String(game.steamId ?? game.name);

async function get(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} answered ${res.status}`);
  return res;
}

function makePost(game, { id, title, tags, date, url, html }) {
  return {
    id: String(id), game: gameId(game), title: title.trim(), date, patch: isPatch(title, tags), url,
    summary: summarize(html),
    sections: [...html.matchAll(/<h[234]>(.*?)<\/h[234]>/gs)].map((m) => calm(plain(m[1]))).filter(Boolean).slice(0, 5),
    html,
  };
}

// --- Steam ---

// Tall cover (with the game's logo) and wide background art.
async function steamArt(game) {
  const root = "https://shared.akamai.steamstatic.com/store_item_assets/";
  try {
    const url = new URL("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/");
    url.searchParams.set("input_json", JSON.stringify({
      ids: [{ appid: game.steamId }], context: { language: "english", country_code: "US" },
      data_request: { include_assets: true },
    }));
    const { assets } = (await (await get(url)).json()).response.store_items[0];
    const file = (name) => root + assets.asset_url_format.split("?")[0].replace("${FILENAME}", name);
    if (!assets.library_capsule_2x || !assets.library_hero) throw new Error("no library art");
    return { cover: file(assets.library_capsule_2x), hero: file(assets.library_hero), coverHasLogo: true };
  } catch {
    const header = `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.steamId}/header.jpg`;
    return { cover: header, hero: header };
  }
}

async function steamPosts(game) {
  const url = new URL("https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/");
  url.search = new URLSearchParams({
    appid: game.steamId, count: 200, feeds: "steam_community_announcements,steam_updates",
  });
  let patches = 0;
  return (await (await get(url)).json()).appnews.newsitems
    .filter((n, i) => {
      const patch = isPatch(n.title, n.tags) && ++patches <= PATCHES_PER_GAME;
      return i < POSTS_PER_GAME || patch;
    })
    .map((n) => makePost(game, {
      id: n.gid, title: n.title, tags: n.tags, date: n.date, url: encodeURI(n.url), html: toHtml(n.contents),
    }));
}

// --- Blizzard ---

const HTML_TAGS = {
  p: "p", div: "div", h1: "h2", h2: "h2", h3: "h3", h4: "h4", h5: "h4", h6: "h4", strong: "strong", b: "strong",
  em: "em", i: "em", u: "u", s: "s", ul: "ul", ol: "ol", li: "li", blockquote: "blockquote", pre: "pre", code: "code",
  table: "table", thead: "thead", tbody: "tbody", tr: "tr", th: "th", td: "td", a: "a",
};
const decode = (s) => s.replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

// Rebuilds a web article using only the tags above, with every attribute dropped
// except checked link and image addresses.
export function cleanHtml(source) {
  const text = source
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|template|noscript|svg|button|form)\b[\s\S]*?<\/\1\s*>/gi, "");
  const stack = [];
  let out = "";
  let pos = 0;
  const addText = (s) => { out += s.replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
  const link = (attrs, name) => {
    const raw = attrs.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
    if (!raw) return null;
    const value = decode(raw[1] ?? raw[2]);
    return safeUrl(value.startsWith("//") ? "https:" + value : value.startsWith("/") ? "https://news.blizzard.com" + value : value);
  };
  for (const m of text.matchAll(/<(\/?)([a-z][a-z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)) {
    addText(text.slice(pos, m.index).replace(/\s+/g, " "));
    pos = m.index + m[0].length;
    const name = m[2].toLowerCase();
    const tag = HTML_TAGS[name];
    if (m[1]) {
      const at = stack.lastIndexOf(tag);
      if (tag && at >= 0) while (stack.length > at) out += `</${stack.pop()}>`;
    } else if (name === "br" || name === "hr") {
      out += `<${name}>`;
    } else if (name === "img") {
      const url = link(m[3], "src") ?? link(m[3], "data-src");
      if (url) out += `<img src="${url}" alt="" loading="lazy">`;
    } else if (name === "iframe") {
      const id = (link(m[3], "src") ?? "").match(/youtube(?:-nocookie)?\.com\/embed\/([\w-]{11})/)?.[1];
      if (id) out += youtube(id);
    } else if (tag) {
      const url = tag === "a" ? link(m[3], "href") : null;
      out += url ? `<a href="${url}" target="_blank" rel="noopener">` : `<${tag}>`;
      stack.push(tag);
    }
  }
  addText(text.slice(pos).replace(/\s+/g, " "));
  while (stack.length) out += `</${stack.pop()}>`;
  return out
    .replace(/\s*(<\/?(?:p|div|h2|h3|h4|ul|ol|li|hr|blockquote|table|thead|tbody|tr|th|td)>)\s*/g, "$1")
    .replace(/<(p|div|h2|h3|h4)>(?:<\/?(?:strong|em|u|br)>|&nbsp;|\s)*<\/\1>/g, "");
}

// Blizzard's news page carries its article list as data inside the page's scripts.
function blizzardArticles(page) {
  const data = [...page.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => JSON.parse(m[1])).join("");
  const found = new Map();
  for (const record of data.split('{"contentId":').slice(1)) {
    const field = (name) => {
      const m = record.match(new RegExp(`"${name}":("(?:[^"\\\\]|\\\\.)*")`));
      return m && JSON.parse(m[1]);
    };
    const article = { id: field("newsId"), title: field("title"), url: field("newsUrl"), date: Date.parse(field("lastUpdated")) / 1000 };
    if (article.id && article.title && article.url?.startsWith("https://news.blizzard.com/") && article.date) found.set(article.id, article);
  }
  if (!found.size) throw new Error("Blizzard's news page has changed and could not be read");
  return [...found.values()];
}

async function blizzardPosts(game, saved) {
  const page = await (await get(`https://news.blizzard.com/en-us/feed/${game.blizzardFeed}`)).text();
  const wanted = blizzardArticles(page).filter((a) => a.title.toLowerCase().includes(game.titleIncludes.toLowerCase()));
  // The page only lists recent articles, so keep the ones saved on earlier runs.
  const posts = new Map(saved.map((p) => [p.id, p]));
  for (const article of wanted) {
    if (posts.get(article.id)?.date === article.date) continue;
    const body = await (await get(article.url)).text();
    const start = body.indexOf('<section class="blog">');
    const end = body.indexOf("</section>", start);
    if (start < 0 || end < 0) throw new Error(`Could not read "${article.title}"`);
    posts.set(article.id, makePost(game, { ...article, html: cleanHtml(body.slice(start, end)) }));
  }
  let patches = 0;
  return [...posts.values()].sort((a, b) => b.date - a.date)
    .filter((p, i) => (p.patch && ++patches <= PATCHES_PER_GAME) || i < POSTS_PER_GAME);
}

// --- Everything together ---

async function savedPosts() {
  try {
    const text = await readFile(new URL("site/data/news.js", import.meta.url), "utf8");
    return JSON.parse(text.replace(/^window\.NEWS = /, "").replace(/;\s*$/, "")).posts;
  } catch {
    return [];
  }
}

async function main() {
  const config = JSON.parse(await readFile(new URL("games.json", import.meta.url), "utf8"));
  const saved = await savedPosts();
  const failed = [];

  const results = await Promise.all(config.games.map(async (game) => {
    const own = saved.filter((p) => String(p.game) === gameId(game));
    for (let attempt = 1; ; attempt++) {
      try {
        return game.steamId ? await steamPosts(game) : await blizzardPosts(game, own);
      } catch (err) {
        if (attempt < 3) {
          await new Promise((r) => setTimeout(r, attempt * 2000));
          continue;
        }
        // Keep the last good posts. "::warning::" makes GitHub highlight the line.
        console.log(`::warning::Could not update ${game.name}: ${err.message}`);
        failed.push(game.name);
        return own;
      }
    }
  }));
  if (failed.length === config.games.length) throw new Error("No game could be updated, so nothing was changed.");

  const posts = results.flat().sort((a, b) => b.date - a.date);
  const games = await Promise.all(config.games.map(async (g) =>
    ({ ...g, id: gameId(g), ...(g.image ? { cover: g.image, hero: g.image } : await steamArt(g)) })));
  const save = (file, name, value) =>
    writeFile(new URL(`site/data/${file}`, import.meta.url),
      `window.${name} = ${JSON.stringify(value).replace(/</g, "\\u003c")};\n`);
  await mkdir(new URL("site/data/", import.meta.url), { recursive: true });
  await save("news.js", "NEWS", { ...config, games, posts });
  await save("checked.js", "CHECKED", { at: Math.floor(Date.now() / 1000), failed });
  for (const [i, g] of config.games.entries()) console.log(`${g.name}: ${results[i].length} posts`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main();
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}

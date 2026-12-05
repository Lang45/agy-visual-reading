import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROCESS_IMAGE_SCRIPT = path.join(__dirname, "process_image.py");

if (typeof http.setGlobalProxyFromEnv === "function") {
  try {
    http.setGlobalProxyFromEnv();
  } catch {
    // Fallback to NODE_USE_ENV_PROXY / direct fetch
  }
}

const WIKI_USER_AGENT = "AgyInlineCards/0.5 (Antigravity Local Native Media; +https://antigravity.google)";
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 4800;
const MAX_DOWNLOAD_BYTES = 4.5 * 1024 * 1024;
const MAX_CONCURRENCY = 6;

const BAD_IMAGE_RE =
  /(\.svg(\?|$)|\/logo|[_-]logo|wordmark|favicon|flag_of|coat_of_arms|seal_of|signature|autograph|diagram|schematic|flowchart|chart|map_of|blank_map|placeholder|commons-logo|wiki\.png|istockphoto|gettyimages|shutterstock|alamy|dreamstime|123rf|depositphotos|vecteezy|ftcdn\.net|preview\.redd\.it)/i;

const PREFERRED_HOST_RE =
  /(io\.google|storage\.googleapis\.com|googlecloudpresscorner\.com|lh3\.googleusercontent\.com|static\.time\.com|images\.pexels\.com|images\.unsplash\.com|upload\.wikimedia\.org|thumb\.wikimedia\.org|api\.openverse\.org|pbs\.twimg\.com|partnershiponai\.org|raeng\.org\.uk|m\.media-amazon\.com|image\.tmdb\.org|img\.etimg\.com)/i;

const OBJECT_QUERY_MAP = {
  苹果: "beautiful fresh red apple fruit",
  apple: "beautiful fresh red apple fruit",
  香蕉: "beautiful ripe bright yellow bananas",
  banana: "beautiful ripe bright yellow bananas",
  西红柿: "beautiful fresh red ripe tomatoes",
  番茄: "beautiful fresh red ripe tomatoes",
  tomato: "beautiful fresh red ripe tomatoes",
  草莓: "beautiful fresh red strawberries",
  橙子: "beautiful fresh orange fruit",
  牛油果: "beautiful fresh sliced avocado",
};

const PORTRAIT_STOPWORDS_RE =
  /\b(official|portrait|headshot|photo|photograph|picture|image|actor|actress|executive|ceo|svp|vp|cto|president|chief|scientist|researcher|director|google|deepmind|alphabet|cloud|labs|studio|ai|antigravity|windsurf|codeium|youtube|dexter|cast|profile|smiling|close-up|closeup|computer|global|affairs|responsibility|research|knowledge|information|platforms|devices|infrastructure)\b/gi;

const CJK_FLUFF_RE = /(?:高清|实拍|全景|摄影|外景|风景|照片|官图|外观|图片|产品|开箱|剧照|场景|正面|特写|大图)/g;

function extractCleanWikiSubject(query) {
  const cleaned = (query || "")
    .replace(PORTRAIT_STOPWORDS_RE, " ")
    .replace(CJK_FLUFF_RE, " ")
    .replace(/[,/|()（）[\]【】]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || (query || "").trim();
}

function isPrivateHost(hostname) {
  const h = (hostname || "").toLowerCase().trim();
  if (!h || h === "localhost" || h === "::1" || h === "[::1]" || h.endsWith(".local")) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  const m172 = h.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  return false;
}

function isSafePublicUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    if (isPrivateHost(u.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

function isLikelyPhotoUrl(url) {
  if (!isSafePublicUrl(url)) return false;
  if (BAD_IMAGE_RE.test(url)) return false;
  return true;
}

function userAgentForUrl(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host.endsWith("wikipedia.org") || host.endsWith("wikimedia.org")) {
      return WIKI_USER_AGENT;
    }
  } catch {
    // ignore
  }
  return BROWSER_USER_AGENT;
}

function titleMatchesQuery(pageTitle, query) {
  const t = (pageTitle || "").toLowerCase();
  const q = extractCleanWikiSubject(query).toLowerCase();
  if (!t || !q) return false;
  if (t.includes(q) || q.includes(t)) return true;
  const words = q.split(/\s+/).filter((w) => w.length >= 2);
  if (words.length >= 2) {
    const surname = words[words.length - 1];
    const first = words[0];
    return t.includes(surname) && (t.includes(first) || words.every((w) => t.includes(w)));
  }
  return false;
}

async function fetchWithTimeout(url, options = {}, timeoutMs = FETCH_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        "User-Agent": userAgentForUrl(url),
        ...(options.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function extractContextKeywords(query) {
  const clean = extractCleanWikiSubject(query).toLowerCase();
  const cleanSet = new Set(clean.split(/\s+/).filter(Boolean));
  const generic = new Set(["official", "portrait", "headshot", "photo", "photograph", "picture", "image", "profile", "actor", "actress", "executive", "ceo", "svp", "vp", "cto", "president", "chief", "scientist", "researcher", "director"]);
  return (query || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !cleanSet.has(w) && !generic.has(w));
}

async function fetchWikiSummaryThumb(lang, title, fullQuery = "") {
  if (!title || title.length < 2) return null;
  const clean = encodeURIComponent(title.trim().replace(/\s+/g, "_"));
  const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${clean}`;
  try {
    const resp = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, 3200);
    if (!resp.ok) return null;
    const data = await resp.json();
    if (data?.type === "disambiguation") return null;
    // Homonym guard: if query specifies an org/show (e.g. Google / DeepMind / Dexter), verify the wiki bio mentions at least one!
    const ctxWords = extractContextKeywords(fullQuery);
    if (ctxWords.length > 0) {
      const bio = `${data?.description || ""} ${data?.extract || ""}`.toLowerCase();
      if (bio.length > 20 && !ctxWords.some((w) => bio.includes(w))) {
        return null;
      }
    }
    const orig = data?.originalimage;
    const thumb = data?.thumbnail?.source || "";
    const chosen =
      orig?.source && (orig.width || 0) >= 300 && (orig.width || 0) <= 2800 && isLikelyPhotoUrl(orig.source)
        ? orig.source
        : thumb;
    if (chosen && isLikelyPhotoUrl(chosen)) {
      return {
        url: chosen,
        credit: `Wikipedia (${lang})`,
        pageUrl: data?.content_urls?.desktop?.page || "",
      };
    }
  } catch {
    // ignore
  }
  return null;
}

async function searchWikiThumb(lang, query, thumbSize = 520) {
  if (!query || query.length < 2) return null;
  const q = encodeURIComponent(query.trim());
  const url = `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${q}&gsrlimit=3&prop=pageimages|info&inprop=url&pithumbsize=${thumbSize}&format=json&origin=*`;
  try {
    const resp = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, 3500);
    if (!resp.ok) return null;
    const data = await resp.json();
    const pages = Object.values(data?.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));
    for (const p of pages) {
      if (!titleMatchesQuery(p?.title || "", query)) continue;
      const thumb = p?.thumbnail?.source;
      if (thumb && isLikelyPhotoUrl(thumb)) {
        return {
          url: thumb,
          credit: `Wikipedia (${lang})`,
          pageUrl: p?.fullurl || "",
        };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function searchOpenversePhoto(query) {
  const q = query.trim();
  const url = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&category=photograph&aspect_ratio=wide&page_size=6`;
  try {
    const resp = await fetchWithTimeout(url, { headers: { Accept: "application/json" } }, 4000);
    if (!resp.ok) return null;
    const data = await resp.json();
    const results = data?.results || [];
    const scored = results
      .filter((x) => {
        const u = x.thumbnail || x.url || "";
        const t = (x.title || "").toLowerCase();
        if (!isLikelyPhotoUrl(u)) return false;
        if (/(pepper|stew|vendor|street|meme|poster|drawing|cartoon)/i.test(t) && !/(pepper|stew)/i.test(q)) {
          return false;
        }
        return (x.width || 0) >= 480 && (x.height || 0) >= 260;
      })
      .map((x) => {
        let score = 0;
        if (x.source === "rawpixel" || x.source === "stocksnap") score += 30;
        if (x.source === "flickr") score += 10;
        if ((x.width || 0) >= 1200) score += 15;
        const ratio = (x.width || 1) / Math.max(x.height || 1, 1);
        if (ratio >= 1.25 && ratio <= 1.9) score += 14;
        const t = (x.title || "").toLowerCase();
        const words = q.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
        for (const w of words) {
          if (t.includes(w)) score += 8;
        }
        return { x, score };
      })
      .sort((a, b) => b.score - a.score);

    if (scored.length > 0 && scored[0].score >= 18) {
      const best = scored[0].x;
      return {
        url: best.thumbnail || best.url,
        credit: `Openverse (${best.source || "photo"})`,
        pageUrl: best.foreign_landing_url || "",
      };
    }
  } catch {
    // ignore
  }
  return null;
}

function enrichSearchQuery(rawQuery, kind) {
  const q = rawQuery.trim();
  const low = q.toLowerCase();
  if (kind === "portrait") {
    if (/\bheadshot\b/i.test(low)) return q;
    if (/(portrait|photo|profile)/i.test(low)) return `${q} headshot`;
    return `${q} official portrait headshot`;
  }
  if (kind === "scene") {
    const hasCjk = /[\u4e00-\u9fff]/.test(q);
    if (
      /(still|scene|frame|episode|screenshot|cluster|hardware|datacenter|campus|interior|landscape|wide|photo)/i.test(low) ||
      (hasCjk && /(实拍|摄影|风景|外景|剧照|照片|高清|全景|建筑|风光)/.test(q))
    ) {
      return q;
    }
    return hasCjk ? `${q} 实拍全景` : `${q} wide scene still photo`;
  }
  const mapped = OBJECT_QUERY_MAP[low];
  if (mapped) return mapped;
  const hasCjk = /[\u4e00-\u9fff]/.test(q);
  if (
    /(beautiful|fresh|close|photo|photography|aesthetic|high quality|product|studio|card|gpu)/i.test(low) ||
    (hasCjk && /(实拍|外观|产品|照片|开箱|官网|官图)/.test(q))
  ) {
    return q;
  }
  if (hasCjk) {
    return parseObjectQuery(q).isSpecificProduct ? `${q} 产品官图 实拍` : `${q} 清晰实拍`;
  }
  return `beautiful ${q} clean photography`;
}

const OBJECT_FLUFF_WORDS = new Set([
  "实拍",
  "照片",
  "官图",
  "外观",
  "高清",
  "图片",
  "产品",
  "开箱",
  "正面",
  "特写",
  "大图",
  "photo",
  "photos",
  "photograph",
  "photography",
  "picture",
  "image",
  "product",
  "official",
  "clean",
  "studio",
  "isolated",
  "background",
  "white",
  "black",
  "midnight",
  "silver",
  "blue",
  "red",
  "green",
  "gray",
  "grey",
  "gold",
  "pink",
  "purple",
  "sandstone",
  "graphite",
  "titanium",
  "matte",
  "glossy",
  "high",
  "quality",
  "beautiful",
  "aesthetic",
  "wireless",
  "bluetooth",
  "noise",
  "cancelling",
  "canceling",
  "active",
  "anc",
  "edition",
  "version",
  "series",
  "model",
  "new",
  "latest",
  "usb",
  "usbc",
  "usb-c",
  "type-c",
  "and",
  "the",
  "with",
  "for",
  "from",
]);

const OBJECT_GENERIC_CATEGORY_WORDS = new Set([
  "headphone",
  "headphones",
  "headset",
  "over-ear",
  "on-ear",
  "earbud",
  "earbuds",
  "earphone",
  "earphones",
  "speaker",
  "speakers",
  "loudspeaker",
  "soundbar",
  "subwoofer",
  "camera",
  "lens",
  "grinder",
  "dripper",
  "kettle",
  "coffee",
  "espresso",
  "machine",
  "laptop",
  "notebook",
  "smartphone",
  "phone",
  "tablet",
  "watch",
  "smartwatch",
  "keyboard",
  "mouse",
  "monitor",
  "gpu",
  "graphics",
  "card",
  "router",
  "microphone",
  "mic",
  "console",
  "controller",
  "drone",
  "car",
  "bike",
  "bicycle",
  "shoe",
  "shoes",
  "sneaker",
  "sneakers",
  "bottle",
  "cup",
  "mug",
  "pan",
  "pot",
  "knife",
]);

const OBJECT_CATEGORY_GUARDS = [
  {
    queryRe: /\b(headphones?|headsets?|over-?ear|on-?ear)\b/i,
    positiveRe: /\b(headphones?|headsets?|over-?ear|on-?ear|ear\s?cups?|headband)\b/i,
    conflictRe: /\b(loudspeakers?|floorstanding|bookshelf\s+speakers?|subwoofers?|soundbars?|speakers?|woofers?|tweeters?|turntables?|amplifiers?|av\s+receivers?|in-?ear\s+earbuds?|earbuds?|tws)\b/i,
  },
  {
    queryRe: /\b(earbuds?|in-?ear|earphones?|tws|airpods\s+pro)\b/i,
    positiveRe: /\b(earbuds?|in-?ear|earphones?|tws|airpods\s+pro)\b/i,
    conflictRe: /\b(over-?ear\s+headphones?|floorstanding|loudspeakers?|soundbars?|subwoofers?)\b/i,
  },
  {
    queryRe: /\b(speakers?|loudspeakers?|soundbars?|subwoofers?)\b/i,
    positiveRe: /\b(speakers?|loudspeakers?|soundbars?|subwoofers?|woofer|tweeter)\b/i,
    conflictRe: /\b(headphones?|headsets?|earbuds?|earphones?)\b/i,
  },
  {
    queryRe: /\b(cameras?|mirrorless|dslr)\b/i,
    positiveRe: /\b(camera|mirrorless|dslr|body|viewfinder)\b/i,
    conflictRe: /\b(tripod\s+only|camera\s+bag|backpack|memory\s+card|sd\s+card|battery\s+charger)\b/i,
  },
  {
    queryRe: /\b(laptops?|notebooks?|macbooks?|thinkpads?|ultrabooks?)\b/i,
    positiveRe: /\b(laptop|notebook|macbook|thinkpad|keyboard|screen)\b/i,
    conflictRe: /\b(smartphone|iphone|phone\s+case|smartwatch|earbuds?|power\s+bank)\b/i,
  },
  {
    queryRe: /\b(smartphones?|iphones?|(?<!head|micro|ear)phones?)\b/i,
    positiveRe: /\b(smartphone|iphone|phone|handset|mobile)\b/i,
    conflictRe: /\b(laptop|macbook|tablet|ipad|smartwatch|headphones?|floorstanding|speaker)\b/i,
  },
  {
    queryRe: /\b(gpus?|graphics\s+cards?|rtx\s*\d+|radeon|geforce)\b/i,
    positiveRe: /\b(graphics\s+card|gpu|rtx|radeon|geforce|founders\s+edition|video\s+card)\b/i,
    conflictRe: /\b(gaming\s+laptop|monitor|keyboard|mouse|motherboard|power\s+supply)\b/i,
  },
];

function parseObjectQuery(rawQuery) {
  const q = (rawQuery || "").trim();
  const low = q.toLowerCase();
  const isMappedGeneric = Boolean(OBJECT_QUERY_MAP[low]);
  const rawTokens = q
    .replace(/[()（）[\]【】,/|+]+/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^[^a-zA-Z0-9\u4e00-\u9fff]+|[^a-zA-Z0-9\u4e00-\u9fff]+$/g, ""))
    .filter(Boolean);

  const modelCodes = [];
  const subjectWords = [];
  const categoryWords = [];
  const seenCode = new Set();
  const seenSub = new Set();

  for (let i = 0; i < rawTokens.length; i++) {
    const tok = rawTokens[i];
    const tl = tok.toLowerCase();
    if (!tl || tl === "&" || OBJECT_FLUFF_WORDS.has(tl)) continue;

    if (OBJECT_GENERIC_CATEGORY_WORDS.has(tl)) {
      if (!categoryWords.includes(tl)) categoryWords.push(tl);
      continue;
    }

    const isPureYear = /^(19|20)\d{2}$/.test(tl);
    const isSpecUnit = /^(4k|8k|5g|4g|3d|2d|usb-?c|usbc|\d+gb|\d+tb|\d+mm|\d+w|\d+hz|\d+mah)$/i.test(tl);
    const hasDigit = /\d/.test(tl);
    const isRomanGen = /^(ii|iii|iv|vi|mk2|mk3|mk4|gen2|gen3|gen4)$/i.test(tl);

    if (!isPureYear && !isSpecUnit && ((hasDigit && tl.length >= 2) || isRomanGen)) {
      if (!seenCode.has(tl)) {
        seenCode.add(tl);
        modelCodes.push(tl);
      }
      continue;
    }
    // Single-digit generation right after a product word (e.g. "Momentum 4", "Ode 2")
    if (/^[1-9]$/.test(tl) && i > 0) {
      const prev = rawTokens[i - 1].toLowerCase();
      if (prev.length >= 2 && !OBJECT_FLUFF_WORDS.has(prev) && !OBJECT_GENERIC_CATEGORY_WORDS.has(prev)) {
        const combo = `${prev} ${tl}`;
        if (!seenCode.has(combo)) {
          seenCode.add(combo);
          modelCodes.push(combo);
        }
        continue;
      }
    }
    if (tl.length >= 2 && !seenSub.has(tl)) {
      seenSub.add(tl);
      subjectWords.push(tl);
    }
  }

  const capitalizedCount = rawTokens.filter((t) => /^[A-Z][a-zA-Z0-9-]*/.test(t)).length;
  const isSpecificProduct =
    !isMappedGeneric &&
    (modelCodes.length > 0 || (subjectWords.length >= 2 && (capitalizedCount >= 2 || categoryWords.length > 0)));

  return {
    isMappedGeneric,
    isSpecificProduct,
    modelCodes,
    subjectWords,
    categoryWords,
    rawTokens,
  };
}

function tokenMatchesHaystack(token, haystack, compactHaystack) {
  const tl = token.toLowerCase();
  if (haystack.includes(tl)) return true;
  const compactTok = tl.replace(/[-_\s]+/g, "");
  if (compactTok.length >= 3 && compactHaystack.includes(compactTok)) return true;
  if (tl.includes("-")) {
    const parts = tl.split("-").filter((p) => p.length >= 3 && /\d/.test(p));
    if (parts.some((p) => haystack.includes(p) || compactHaystack.includes(p))) return true;
  }
  return false;
}

function hasObjectCategoryConflict(rawQuery, haystack) {
  for (const guard of OBJECT_CATEGORY_GUARDS) {
    if (guard.queryRe.test(rawQuery)) {
      if (guard.conflictRe.test(haystack) && !guard.positiveRe.test(haystack)) {
        return true;
      }
    }
  }
  return false;
}

function buildRelaxedObjectQuery(rawQuery) {
  const parsed = parseObjectQuery(rawQuery);
  const keep = [];
  for (const tok of parsed.rawTokens) {
    const tl = tok.toLowerCase();
    if (OBJECT_FLUFF_WORDS.has(tl)) continue;
    keep.push(tok);
  }
  if (keep.length === 0) return "";
  const base = keep.join(" ");
  const hasCjk = /[\u4e00-\u9fff]/.test(base);
  const candidate = /\b(photo|product)\b/i.test(base) || /(实拍|官图|照片)/.test(base)
    ? base
    : hasCjk
      ? `${base} 产品实拍`
      : `${base} product photo`;
  return candidate.toLowerCase() === rawQuery.trim().toLowerCase() ? "" : candidate;
}

async function searchTavilyPhoto(query, kind, skipEnrich = false) {
  const apiKey = process.env.TAVILY_API_KEY || "";
  if (!apiKey) return [];

  const searchQ = skipEnrich ? query.trim() : enrichSearchQuery(query, kind);
  const objMeta = kind === "object" ? parseObjectQuery(query) : null;
  try {
    const resp = await fetchWithTimeout(
      "https://api.tavily.com/search",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey,
          query: searchQ,
          max_results: kind === "object" ? 5 : 3,
          include_images: true,
          include_image_descriptions: true,
          search_depth: "basic",
        }),
      },
      6500
    );
    if (!resp.ok) return [];
    const data = await resp.json();
    const imgs = data?.images || [];
    const subjectWords = extractCleanWikiSubject(query)
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 2);
    const rawWords = query
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 3);

    const candidates = imgs
      .map((entry) => {
        const url = typeof entry === "string" ? entry : entry?.url || "";
        const desc = typeof entry === "string" ? "" : entry?.description || "";
        return { url, desc };
      })
      .filter(({ url, desc }) => {
        if (!isLikelyPhotoUrl(url)) return false;
        if (/(cartoon|meme|costume|superman|illustration|vector|clipart|watermark)/i.test(desc)) {
          return false;
        }
        return true;
      })
      .map((item) => {
        let score = 0;
        const ul = item.url.toLowerCase();
        const dl = item.desc.toLowerCase();

        if (PREFERRED_HOST_RE.test(item.url)) score += 28;
        if (/pexels|unsplash/i.test(ul)) score += 16;
        if (/io\.google|storage\.googleapis\.com|googlecloudpresscorner|static\.time\.com|raeng\.org\.uk|partnershiponai\.org/i.test(ul)) {
          score += 24;
        }
        if (/max-200x200|150x150|100x100|_\d{2}x\d{2}/i.test(ul)) score -= 28;

        if (kind === "portrait") {
          let matchedWords = 0;
          for (const w of subjectWords) {
            if (dl.includes(w) || ul.includes(w)) {
              score += 14;
              matchedWords++;
            }
          }
          // Strong guard against wrong-person photos from the same company/show
          if (subjectWords.length >= 2 && matchedWords === 0 && dl.length > 10) {
            score -= 48;
          }
          if (/headshot|portrait|profile_images|400x400|500x540|1200,height-1200/i.test(ul)) score += 24;
          if (/(headshot|close-up portrait|smiling warmly|wearing a|professional portrait)/i.test(dl)) {
            score += 12;
          }
          // Strongly penalize collages, marketing banners, stylized pop-art, YouTube thumbnails & multi-person shots
          if (/i\.ytimg\.com|img\.youtube\.com|hqdefault|sddefault|who-is-|banner|marketing-live|thumbnail/i.test(ul)) {
            score -= 45;
          }
          if (
            /(stylized|halftone|geometric shapes|black and white|alongside a smartphone|marketing live|webinar|banner|slide|collage|split|two men|two people|three people|along with two|group of|panel|podcast|promotional|text overlay|logo|youtube)/i.test(
              dl
            )
          ) {
            score -= 48;
          }
        } else if (kind === "scene") {
          for (const w of rawWords) {
            if (dl.includes(w) || ul.includes(w)) score += 9;
          }
          if (/(scene|still|episode|series|showtime|frame|dramatic|cluster|datacenter|server|rack|autonomous|vehicle|robotaxi|glasses|campus|landscape|scenic|mountain|railway|viaduct|bridge|temple|garden|fjord|architecture|panorama|glacier|train|exterior|aerial|reflection)/i.test(dl)) {
            score += 14;
          }
          if (/m\.media-amazon\.com|image\.tmdb\.org|ew\.com|variety\.com|hollywoodreporter|tvline|deadline|storage\.googleapis\.com|images\.unsplash\.com|images\.pexels\.com|upload\.wikimedia\.org/i.test(ul)) {
            score += 22;
          }
          if (/(1200|1400|1600|1920|2000|2048|2400|large|full)/i.test(ul)) score += 8;
          if (/(300x|400x|thumb|small)/i.test(ul)) score -= 14;
          if (/(dvd|blu-ray|book cover|poster|logo|merchandise|t-shirt|funko|map|route map)/i.test(dl + " " + ul)) {
            score -= 30;
          }
          if (/i\.ytimg\.com\/vi\/.*\/hqdefault/i.test(ul)) score -= 18;
        } else {
          const hay = `${ul} ${dl}`;
          const compactHay = hay.replace(/[-_\s]+/g, "");
          const hasDesc = dl.length > 10;

          if (objMeta?.isSpecificProduct) {
            const hasCjkQuery = /[\u4e00-\u9fff]/.test(query);
            const isCnTechHost = /(mi-img\.com|xiaomi|360buyimg|jd\.com|smzdm|zol\.com|ithome|mydrivers|tp-link|zte|huawei|vmall|alicdn|sinaimg|sohu|pconline|126\.net|chiphell)/i.test(ul);
            let matchedCodes = 0;
            for (const code of objMeta.modelCodes) {
              if (tokenMatchesHaystack(code, hay, compactHay)) {
                score += 24;
                matchedCodes++;
              }
            }
            const latinSubjectWords = objMeta.subjectWords.filter((w) => !/[\u4e00-\u9fff]/.test(w));
            let matchedSub = 0;
            let matchedLatinSub = 0;
            for (const sw of objMeta.subjectWords) {
              if (tokenMatchesHaystack(sw, hay, compactHay)) {
                score += 10;
                matchedSub++;
                if (!/[\u4e00-\u9fff]/.test(sw)) matchedLatinSub++;
              }
            }
            for (const cw of objMeta.categoryWords) {
              if (tokenMatchesHaystack(cw, hay, compactHay)) {
                score += 10;
              }
            }

            // Hard guard: reject wrong-SKU images when query contains explicit model codes (e.g. Px7 S2e / WH-1000XM5)
            // Soften penalty for hash-URL Chinese official/retail CDNs where Tavily's English vision caption omits SKU text
            if (objMeta.modelCodes.length > 0 && matchedCodes === 0 && hasDesc) {
              score -= hasCjkQuery && isCnTechHost ? 12 : 70;
            } else if (objMeta.modelCodes.length >= 2 && matchedCodes < objMeta.modelCodes.length && hasDesc) {
              score -= 18;
            }
            if (latinSubjectWords.length >= 2 && matchedLatinSub === 0 && matchedCodes === 0 && hasDesc) {
              score -= 50;
            }

            // Hard guard: reject cross-category brand mismatches (e.g. B&W wooden floorstanding speakers for Px7 S2e headphones)
            if (hasObjectCategoryConflict(query, hay)) {
              score -= 80;
            }

            // Reward clean studio full-product imagery
            if (/(white background|plain background|light background|gray background|grey background|studio|product photo|product image|isolated|full view|front view|three-quarter|angled view|sleek)/i.test(dl)) {
              score += 18;
            }
            if (/(store\.storeimages\.cdn-apple\.com|bowerswilkins\.com|sony\.com|bose\.com|sennheiser-hearing\.com|audioadvisor\.com|crutchfield|bhphotovideo|rtings\.com|soundguys\.com|whathifi|cdn\.shopify\.com|images\.ctfassets\.net)/i.test(ul)) {
              score += 14;
            }

            // Penalize zoomed-in close-ups, accessories, boxes, collages & people wearing the product (unless explicitly requested)
            if (!/\b(close-?up|macro|detail)\b/i.test(query) && /(close-?up|macro|cropped|zoomed|detail shot|partial view)/i.test(dl)) {
              score -= 36;
            }
            if (!/\b(case|box|packaging|cable|earpad|stand|comparison|versus|vs)\b/i.test(query)) {
              if (/(packaging|retail box|unboxing|carrying case|travel case|hard case|replacement ear|earpad|ear cushion|cable only|charging cable|adapter|stand only|holder|collage|comparison|lineup|versus|spec sheet|infographic|screenshot)/i.test(hay)) {
                score -= 34;
              }
            }
            if (!/\b(wearing|person|man|woman|model|portrait)\b/i.test(query) && /(person wearing|woman wearing|man wearing|model wearing|wearing headphones|wearing the)/i.test(dl)) {
              score -= 22;
            }
          } else {
            for (const w of rawWords) {
              if (dl.includes(w) || ul.includes(w)) score += 8;
            }
            if (/(fresh|glossy|wooden|table|bowl|bright|vibrant|hardware|product|device|graphics card|founders edition)/i.test(dl)) {
              score += 12;
            }
          }
        }
        return { ...item, score };
      })
      .filter((item) => !(kind === "object" && objMeta?.isSpecificProduct && item.score <= -20))
      .sort((a, b) => b.score - a.score);

    return candidates.slice(0, 7).map((top) => ({
      url: top.url,
      credit: new URL(top.url).hostname.replace(/^www\./, ""),
      pageUrl: top.url,
    }));
  } catch {
    return [];
  }
}

async function resolveQueryToImageCandidates(query, kind) {
  const q = (query || "").trim();
  if (!q) return [];
  const out = [];
  const seen = new Set();
  const pushUnique = (item) => {
    if (!item?.url || seen.has(item.url)) return;
    seen.add(item.url);
    out.push(item);
  };

  if (kind === "portrait") {
    const cleanSubject = extractCleanWikiSubject(q);
    const hasCjk = /[\u4e00-\u9fff]/.test(cleanSubject);
    const primaryLang = hasCjk ? "zh" : "en";

    const [wikiDirect, tvList] = await Promise.all([
      fetchWikiSummaryThumb(primaryLang, cleanSubject, q),
      searchTavilyPhoto(q, "portrait"),
    ]);

    if (wikiDirect) pushUnique(wikiDirect);
    for (const c of tvList) pushUnique(c);

    if (out.length < 3) {
      const [wikiSearch, wikiAlt] = await Promise.all([
        searchWikiThumb(primaryLang, cleanSubject),
        primaryLang === "en" ? fetchWikiSummaryThumb("zh", cleanSubject, q) : fetchWikiSummaryThumb("en", cleanSubject, q),
      ]);
      if (wikiAlt) pushUnique(wikiAlt);
      if (wikiSearch) pushUnique(wikiSearch);
    }
    return out;
  }

  if (kind === "scene") {
    const hasCjk = /[\u4e00-\u9fff]/.test(q);
    if (hasCjk && !/(剧照|电影|电视剧|影视|still|episode)/i.test(q)) {
      const cleanName = extractCleanWikiSubject(q);
      const [wikiDirect, wikiSearch, tvList] = await Promise.all([
        fetchWikiSummaryThumb("zh", cleanName, q),
        searchWikiThumb("zh", cleanName, 1024),
        searchTavilyPhoto(q, "scene"),
      ]);
      if (wikiDirect) pushUnique(wikiDirect);
      for (const c of tvList) pushUnique(c);
      if (wikiSearch) pushUnique(wikiSearch);
      return out;
    }
    const tvList = await searchTavilyPhoto(q, "scene");
    for (const c of tvList) pushUnique(c);
    if (out.length < 3 && !hasCjk) {
      const ov = await searchOpenversePhoto(q);
      if (ov) pushUnique(ov);
    }
    return out;
  }

  const boosted = enrichSearchQuery(q, "object");
  const hasCjk = /[\u4e00-\u9fff]/.test(boosted);
  const objMeta = parseObjectQuery(q);

  // For specific commercial product models (e.g. AirPods Max, B&W Px7 S2e, RTX 5090),
  // NEVER let Openverse (generic CC stock/Flickr) hijack slot #1 ahead of Tavily!
  if (objMeta.isSpecificProduct) {
    const tvList = await searchTavilyPhoto(q, "object");
    for (const c of tvList) pushUnique(c);
    if (out.length === 0) {
      const cleanName = extractCleanWikiSubject(q);
      const [wikiEn, wikiZh] = await Promise.all([
        fetchWikiSummaryThumb("en", cleanName, q),
        fetchWikiSummaryThumb("zh", cleanName, q),
      ]);
      if (wikiEn) pushUnique(wikiEn);
      if (wikiZh) pushUnique(wikiZh);
    }
    return out;
  }

  if (!hasCjk) {
    const [ov, tvList] = await Promise.all([
      searchOpenversePhoto(boosted.replace(/\bclean photography\b/gi, "").trim()),
      searchTavilyPhoto(q, "object"),
    ]);
    if (tvList[0] && /pexels|unsplash/i.test(tvList[0].url)) {
      for (const c of tvList) pushUnique(c);
    }
    if (ov) pushUnique(ov);
    for (const c of tvList) pushUnique(c);
  } else {
    const tvList = await searchTavilyPhoto(q, "object");
    for (const c of tvList) pushUnique(c);
  }
  if (out.length === 0) {
    const cleanName = extractCleanWikiSubject(q);
    const [wikiEn, wikiZh] = await Promise.all([
      fetchWikiSummaryThumb("en", cleanName),
      fetchWikiSummaryThumb("zh", cleanName),
    ]);
    if (wikiEn) pushUnique(wikiEn);
    if (wikiZh) pushUnique(wikiZh);
  }
  return out;
}

async function processImageWithYuNet(buf, kind, outPath, mode = "strict") {
  const tmpPath = `${outPath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp.webp`;
  try {
    const child = execFileAsync("py", ["-3", PROCESS_IMAGE_SCRIPT, kind, tmpPath, mode], {
      maxBuffer: 256 * 1024,
      timeout: 7000,
    });
    child.child.stdin.end(buf);
    const { stdout } = await child;
    const out = (stdout || "").trim();
    if (out.startsWith("OK") && fs.existsSync(tmpPath) && fs.statSync(tmpPath).size > 256) {
      fs.renameSync(tmpPath, outPath);
      const parts = out.split(/\s+/);
      const width = Number(parts[1]) || (kind === "portrait" ? 206 : kind === "scene" ? 360 : 288);
      const height = Number(parts[2]) || (kind === "portrait" ? 224 : kind === "scene" ? 202 : 192);
      try {
        fs.writeFileSync(`${outPath}.meta.json`, JSON.stringify({ width, height }), "utf8");
      } catch {
        // ignore
      }
      return { ok: true, width, height };
    }
  } catch {
    // rejected by quality/face gate or timeout
  }
  try {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  } catch {
    // ignore
  }
  return { ok: false };
}

async function downloadBuffer(url) {
  if (!isSafePublicUrl(url)) return null;
  try {
    const resp = await fetchWithTimeout(
      url,
      {
        redirect: "follow",
        headers: {
          Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
        },
      },
      FETCH_TIMEOUT_MS
    );
    if (!resp.ok) return null;
    const ct = (resp.headers.get("content-type") || "").toLowerCase().split(";")[0].trim();
    if (ct && !ct.startsWith("image/") && ct !== "application/octet-stream" && ct !== "binary/octet-stream") {
      return null;
    }
    const len = Number(resp.headers.get("content-length") || 0);
    if (len > MAX_DOWNLOAD_BYTES) return null;
    const ab = await resp.arrayBuffer();
    if (ab.byteLength < 1024 || ab.byteLength > MAX_DOWNLOAD_BYTES) return null;
    return Buffer.from(ab);
  } catch {
    return null;
  }
}

export async function runWithConcurrency(items, worker, limit = MAX_CONCURRENCY) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= items.length) break;
      try {
        results[idx] = await worker(items[idx], idx);
      } catch {
        results[idx] = null;
      }
    }
  });
  await Promise.all(runners);
  return results;
}

export class ImageResolver {
  constructor(mediaDir) {
    this.mediaDir = mediaDir;
    fs.mkdirSync(mediaDir, { recursive: true });
  }

  _normalizeKind(kind) {
    if (kind === "portrait" || kind === "scene") return kind;
    return "object";
  }

  _dimsFor(kind) {
    if (kind === "portrait") return { width: 200, height: 208 };
    if (kind === "scene") return { width: 720, height: 405 };
    return { width: 360, height: 240 };
  }

  _fileFor(keyType, keyValue, kind) {
    const safeKind = this._normalizeKind(kind);
    const dims = this._dimsFor(safeKind);
    const ver = safeKind === "portrait" ? "v13" : "v14";
    const hash = crypto
      .createHash("sha256")
      .update(`${ver}|${keyType}|${safeKind}|${keyValue.trim().toLowerCase()}`)
      .digest("hex")
      .slice(0, 20);
    return {
      filePath: path.join(this.mediaDir, `${ver}_${hash}_${safeKind}.webp`),
      width: dims.width,
      height: dims.height,
      kind: safeKind,
    };
  }

  _isFresh(filePath) {
    try {
      const st = fs.statSync(filePath);
      return st.size > 512 && Date.now() - st.mtimeMs < CACHE_TTL_MS;
    } catch {
      return false;
    }
  }

  _readSavedDims(filePath, fallbackWidth, fallbackHeight) {
    try {
      const meta = JSON.parse(fs.readFileSync(`${filePath}.meta.json`, "utf8"));
      if (Number(meta?.width) > 0 && Number(meta?.height) > 0) {
        return { width: Number(meta.width), height: Number(meta.height) };
      }
    } catch {
      // ignore
    }
    return { width: fallbackWidth, height: fallbackHeight };
  }

  async _tryCandidates(candidates, safeKind, outPath, maxTry = 6) {
    const fallbackBufs = [];
    for (const cand of candidates.slice(0, maxTry)) {
      const buf = await downloadBuffer(cand.url);
      if (!buf) continue;
      const res = await processImageWithYuNet(buf, safeKind, outPath, "strict");
      if (res.ok) {
        return { ok: true, credit: cand.credit || "", width: res.width, height: res.height };
      }
      if (fallbackBufs.length < 2) {
        fallbackBufs.push({ buf, credit: cand.credit || "" });
      }
    }
    return { ok: false, fallbackBufs };
  }

  async resolveToLocalFile({ imageUrl, query, kind = "object" }) {
    const safeKind = this._normalizeKind(kind);

    if (imageUrl && typeof imageUrl === "string" && isSafePublicUrl(imageUrl)) {
      const target = this._fileFor("url", imageUrl, safeKind);
      if (this._isFresh(target.filePath)) {
        const dims = this._readSavedDims(target.filePath, target.width, target.height);
        return { ...target, ...dims, fileUrl: pathToFileURL(target.filePath).href, cached: true };
      }
      const buf = await downloadBuffer(imageUrl);
      if (buf) {
        let res = await processImageWithYuNet(buf, safeKind, target.filePath, "strict");
        if (!res.ok) res = await processImageWithYuNet(buf, safeKind, target.filePath, "fallback");
        if (res.ok) {
          return { ...target, width: res.width, height: res.height, fileUrl: pathToFileURL(target.filePath).href, cached: false };
        }
      }
    }

    if (query && typeof query === "string" && query.trim()) {
      const target = this._fileFor("query", query, safeKind);
      if (this._isFresh(target.filePath)) {
        const dims = this._readSavedDims(target.filePath, target.width, target.height);
        return { ...target, ...dims, fileUrl: pathToFileURL(target.filePath).href, cached: true };
      }
      const candidates = await resolveQueryToImageCandidates(query, safeKind);
      const pass1 = await this._tryCandidates(candidates, safeKind, target.filePath, safeKind === "object" ? 6 : 4);
      if (pass1.ok) {
        return {
          ...target,
          width: pass1.width,
          height: pass1.height,
          fileUrl: pathToFileURL(target.filePath).href,
          credit: pass1.credit,
          cached: false,
        };
      }

      // Pass 2: concise relaxed query fallback (for objects, preserve model codes + category noun — NEVER slice words[0..3]!)
      let relaxed = "";
      if (safeKind === "portrait") {
        const cleanSub = extractCleanWikiSubject(query);
        relaxed = cleanSub && cleanSub.split(/\s+/).length >= 2 ? `${cleanSub} photo` : "";
      } else if (safeKind === "object") {
        relaxed = buildRelaxedObjectQuery(query);
      } else {
        const words = query.trim().split(/\s+/);
        if (words.length > 4) relaxed = `${words.slice(0, 3).join(" ")} photo`;
      }
      if (relaxed && relaxed.toLowerCase() !== query.trim().toLowerCase()) {
        const cands2 = await searchTavilyPhoto(relaxed, safeKind, true);
        const pass2 = await this._tryCandidates(cands2, safeKind, target.filePath, 4);
        if (pass2.ok) {
          return {
            ...target,
            width: pass2.width,
            height: pass2.height,
            fileUrl: pathToFileURL(target.filePath).href,
            credit: pass2.credit,
            cached: false,
          };
        }
      }

      // Pass 3: last-resort fallback mode on already-downloaded square/portrait buffers
      for (const fb of pass1.fallbackBufs || []) {
        const resFb = await processImageWithYuNet(fb.buf, safeKind, target.filePath, "fallback");
        if (resFb.ok) {
          return {
            ...target,
            width: resFb.width,
            height: resFb.height,
            fileUrl: pathToFileURL(target.filePath).href,
            credit: fb.credit,
            cached: false,
          };
        }
      }
    }

    return null;
  }
}

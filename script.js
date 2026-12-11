const $ = (id) => document.getElementById(id);
const QUOTES_URL = "https://dummyjson.com/quotes";

// The quotes API has no categories, so each category is a set of keywords
// that are searched for in the quote text.
const CATEGORIES = {
  all: { name: "All", words: "" },
  motivation: { name: "Motivation", words: "motivat\\w*|inspir\\w*|dream\\w*|believ\\w*|courage\\w*|goals?|persever\\w*|never give up" },
  love: { name: "Love", words: "lov(?:e|es|ed|ing|er|ers)" },
  life: { name: "Life", words: "life|lives|living|live" },
  success: { name: "Success", words: "success\\w*|succeed\\w*|achiev\\w*|victory|winning" },
  philosophy: { name: "Philosophy", words: "wisdom|wise|truth\\w*|mind|soul|philosoph\\w*|exist\\w*|reality|meaning" }
};

let mode = "quote";      // "quote", "joke" or "daily"
let category = "all";
let current = "";        // text used by Copy and Share
let allQuotes = null;    // all quotes, loaded once when needed

const fail = (msg) => Object.assign(new Error(msg), { expected: true });
const toItem = (q, label) => ({ text: "\u201C" + q.quote + "\u201D", sub: "\u2014 " + q.author, punch: "", label: label || "" });

// ---------- API calls ----------
// 1) One random quote with its author
async function fetchRandomQuote() {
  const res = await fetch(QUOTES_URL + "/random");
  if (!res.ok) throw new Error("Quote request failed");
  return toItem(await res.json());
}

// 2) All quotes at once (used for categories, search and quote of the day)
async function loadAll() {
  if (allQuotes) return allQuotes;
  const res = await fetch(QUOTES_URL + "?limit=0");
  if (!res.ok) throw new Error("Quotes request failed");
  const data = await res.json();
  allQuotes = data.quotes.slice().sort((a, b) => a.id - b.id);
  return allQuotes;
}

// 3) Random safe joke (single or two-part)
async function fetchJoke() {
  const res = await fetch("https://v2.jokeapi.dev/joke/Any?safe-mode");
  if (!res.ok) throw new Error("Joke request failed");
  const d = await res.json();
  if (d.error) throw new Error("No joke found");
  if (d.type === "twopart") return { text: d.setup, sub: "", punch: d.delivery, label: "" };
  return { text: d.joke, sub: "", punch: "", label: "" };
}

// ---------- Features ----------
// Random quote from the chosen category
async function fetchFromCategory(cat) {
  const re = new RegExp("\\b(?:" + CATEGORIES[cat].words + ")\\b", "i");
  const list = (await loadAll()).filter((q) => re.test(q.quote));
  if (!list.length) throw fail("No quotes found in this category.");
  return toItem(list[Math.floor(Math.random() * list.length)], CATEGORIES[cat].name);
}

// Quote of the day: the day number picks the same quote for the whole day
async function fetchDaily() {
  const all = await loadAll();
  const now = new Date();
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  const date = now.toLocaleDateString("en", { day: "numeric", month: "long", year: "numeric" });
  return toItem(all[day % all.length], "Quote of the day \u00B7 " + date);
}

// Search by author name or keyword
async function searchQuotes(term) {
  const t = term.toLowerCase();
  const all = await loadAll();
  return all.filter((q) => q.author.toLowerCase().includes(t) || q.quote.toLowerCase().includes(t));
}

// ---------- Display ----------
function setStatus(msg) { $("status").textContent = msg; }

function show(item) {
  $("label").textContent = item.label || "";
  $("text").textContent = item.text;
  $("sub").textContent = item.sub;
  $("punch").textContent = item.punch;
  $("punch").hidden = !item.punch;
  current = [item.text, item.punch, item.sub].filter(Boolean).join("\n");

  // Share links (WhatsApp, Telegram, X)
  const t = encodeURIComponent(current);
  const page = location.protocol.indexOf("http") === 0 ? location.href : "";
  $("lnkWa").href = "https://wa.me/?text=" + t;
  $("lnkTg").href = "https://t.me/share/url?url=" + encodeURIComponent(page || " ") + "&text=" + t;
  $("lnkX").href = "https://twitter.com/intent/tweet?text=" + t;
  $("shareLinks").hidden = false;
}

async function load() {
  setStatus("");
  $("results").textContent = "";
  $("next").disabled = true;
  try {
    let item;
    if (mode === "joke") item = await fetchJoke();
    else if (mode === "daily") item = await fetchDaily();
    else item = category === "all" ? await fetchRandomQuote() : await fetchFromCategory(category);
    show(item);
  } catch (err) {
    setStatus(err.expected ? err.message : "Could not load. Check your connection and press the button again.");
  } finally {
    $("next").disabled = false;
  }
}

// ---------- Tabs ----------
function setMode(m) {
  mode = m;
  $("tabQuote").setAttribute("aria-pressed", m === "quote");
  $("tabJoke").setAttribute("aria-pressed", m === "joke");
  $("tabDaily").setAttribute("aria-pressed", m === "daily");
  $("quoteTools").hidden = m !== "quote";
  $("next").hidden = m === "daily";
  $("next").textContent = m === "joke" ? "New joke" : "New quote";
  load();
}
$("tabQuote").onclick = () => setMode("quote");
$("tabJoke").onclick = () => setMode("joke");
$("tabDaily").onclick = () => setMode("daily");
$("next").onclick = load;

// ---------- Categories ----------
function renderCategories() {
  const box = $("cats");
  box.textContent = "";
  Object.keys(CATEGORIES).forEach((key) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = CATEGORIES[key].name;
    b.setAttribute("aria-pressed", key === category);
    b.onclick = () => { category = key; renderCategories(); load(); };
    box.appendChild(b);
  });
}

// ---------- Search ----------
$("searchForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const term = $("q").value.trim();
  if (!term) return;
  setStatus("Searching...");
  $("results").textContent = "";
  try {
    const found = await searchQuotes(term);
    if (!found.length) { setStatus("Nothing found for \"" + term + "\"."); return; }
    setStatus(found.length + " found" + (found.length > 30 ? " (showing the first 30)" : ""));
    show(toItem(found[0], "Search: " + term));
    found.slice(0, 30).forEach((q) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = q.quote;
      const by = document.createElement("span");
      by.textContent = q.author;
      b.appendChild(by);
      b.onclick = () => show(toItem(q, "Search: " + term));
      li.appendChild(b);
      $("results").appendChild(li);
    });
  } catch (err) {
    setStatus("Search failed. Check your connection and try again.");
  }
});

// ---------- Copy and Share ----------
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(current);
    setStatus("Copied");
  } catch (e) {
    setStatus("Copy is not available in this browser.");
  }
};
if (navigator.share) {
  $("share").hidden = false;
  $("share").onclick = () => { navigator.share({ text: current }).catch(() => {}); };
}

// ---------- Start ----------
renderCategories();
load();

const main = document.querySelector("#main");
const navigation = JSON.parse(main.dataset.navigation);
const search = document.querySelector("#catalog-search");
const query = document.querySelector("#catalog-query");
const clear = document.querySelector("#clear-search");
const status = document.querySelector("#search-status");
const results = document.querySelector("#search-results");
const routes = new Map();
const catalogs = new Map();
const normalize = (value) => value.normalize("NFKC").toLowerCase();
const plainText = (value) => value.replace(/<\/?code>/g, "");
let indexRequest;

for (const [id, catalog] of Object.entries(navigation)) {
  const url = document.getElementById(id + "-entry").href;
  catalogs.set(id, { ...catalog, url });
  routes.set(id, url);
  for (const [categoryId, category] of Object.entries(catalog.categories)) {
    routes.set(categoryId, url);
    for (const groupId of Object.keys(category.groups)) routes.set(groupId, url);
  }
}
routes.set("extensions", catalogs.get("tools").url);

function followLegacyLink() {
  const anchor = location.hash.slice(1);
  const route = routes.get(anchor.replace(/-title$/, ""));
  if (route) {
    const target = new URL(route);
    target.hash = anchor;
    location.replace(target);
  }
}

function getMcpBadge(mcp) {
  const roles = mcp?.roles ?? [];
  if (!roles.length) return null;
  if (roles.includes("client") && roles.includes("server")) return { cls: "both", label: "MCP 双向" };
  if (roles.includes("client")) return { cls: "client", label: "MCP 客户端" };
  return { cls: "server", label: "官方 MCP" };
}

function toResult(entry, catalog, category, group, anchor, parentName = "", metadata = null, mcp = null) {
  const target = new URL(catalog.url);
  target.hash = anchor;
  const label = catalog.title + " · " + group;
  const summary = plainText(entry.summary);
  const mcpBadge = getMcpBadge(mcp);
  const keywords = normalize([
    label, category.title, parentName, plainText(entry.name), entry.alias, summary, entry.type, entry.url,
    entry.docs?.label, entry.usage?.example, ...(entry.integrations ?? []).map(integration => integration.host),
    ...(mcp?.roles ?? []), mcpBadge ? `mcp model context protocol ${mcpBadge.label}` : "",
    ...(metadata?.ecosystems ?? []), ...(metadata?.functions ?? []), metadata?.kind,
  ].join(" "));
  return { entry, label, target, summary, keywords, mcp };
}

async function loadIndex() {
  const response = await fetch(main.dataset.index);
  if (!response.ok) throw new Error("Unable to load catalog index");
  const data = await response.json();
  const entries = [];
  const catalogData = data.catalog ?? data;
  const componentData = data.components ?? {};
  const mcpData = data.mcp ?? {};
  for (const [catalogId, catalog] of catalogs) {
    for (const category of Object.values(catalog.categories)) {
      for (const [groupId, group] of Object.entries(category.groups)) {
        if (catalogId === "components") {
          for (const metadata of componentData[groupId] ?? []) {
            const entry = (catalogData[metadata.source_group] ?? []).find(item => item.component_id === metadata.id);
            if (entry) entries.push(toResult(entry, catalog, category, group, "component-" + metadata.id, "", metadata, mcpData[entry.name] ?? null));
          }
          continue;
        }
        for (const entry of catalogData[groupId] ?? []) {
          entries.push(toResult(entry, catalog, category, group, entry.anchor ? `tool-${entry.anchor}` : groupId, "", null, mcpData[entry.name] ?? null));
          for (const extension of entry.extensions ?? []) {
            entries.push(toResult(extension, catalog, category, group, "extensions", entry.name));
          }
        }
      }
    }
  }
  return entries;
}

function resultCard({ entry, label, target, summary, mcp }) {
  const card = document.createElement("li");
  const title = document.createElement("h3");
  title.className = "card-title-with-icon";
  if (entry.icon || entry.icon_url) {
    const icon = document.createElement("img");
    icon.className = "tool-icon";
    icon.addEventListener("error", () => { icon.remove(); }, { once: true });
    icon.src = entry.icon_url || main.dataset.iconBase + entry.icon;
    icon.alt = "";
    icon.width = 20;
    icon.height = 20;
    icon.loading = "lazy";
    title.append(icon);
  }
  const link = document.createElement("a");
  link.href = entry.url;
  link.textContent = plainText(entry.name);
  title.append(link);

  const description = document.createElement("p");
  description.textContent = summary;
  const details = document.createElement("div");
  details.className = "card-details";
  const categoryLink = document.createElement("a");
  categoryLink.className = "path";
  categoryLink.href = target;
  categoryLink.textContent = label;
  details.append(categoryLink);
  const mcpBadge = getMcpBadge(mcp);
  if (mcpBadge && mcp?.url) {
    const badge = document.createElement("a");
    badge.className = `mcp-badge mcp-badge--${mcpBadge.cls}`;
    badge.href = mcp.url;
    badge.textContent = `${mcpBadge.label} ↗`;
    details.append(badge);
  }
  card.append(title, description, details, favoriteButton(link));
  return card;
}

function getIndex() {
  indexRequest ??= loadIndex().catch(error => {
    indexRequest = undefined;
    throw error;
  });
  return indexRequest;
}

const folders = document.querySelector(".folders");
const back = document.getElementById("back");
function showResults(active) {
  main.classList.toggle("searching", active);
  folders.hidden = active;
  back.hidden = !active;
  main.querySelector("h1").textContent = active ? "搜索结果" : "工具箱";
}

async function searchCatalog() {
  const value = query.value;
  if (history.state?.catalogQuery && history.state.catalogQuery !== value) {
    history.replaceState(null, "");
  }
  const terms = normalize(value).trim().split(/\s+/).filter(Boolean);
  const phrase = terms.join(" ");
  clear.hidden = value === "";
  results.replaceChildren();
  results.hidden = true;
  status.textContent = "";
  showResults(terms.length > 0);
  if (terms.length === 0) return;

  status.textContent = "正在搜索…";
  try {
    const entries = await getIndex();
    if (query.value !== value) return;
    const rank = ({ entry }) => {
      const name = normalize(plainText(entry.name));
      if (name === phrase) return 0;
      return name.startsWith(phrase) ? 1 : 2;
    };
    const matches = entries.filter(({ keywords }) => terms.every((term) => keywords.includes(term)));
    matches.sort((a, b) => rank(a) - rank(b));
    results.replaceChildren(...matches.map(resultCard));
    results.hidden = matches.length === 0;
    status.textContent = matches.length ? `找到 ${matches.length} 项` : "没有匹配的条目";
  } catch {
    if (query.value !== value) return;
    showResults(false);
    status.textContent = "搜索暂时不可用，可以直接打开相应目录。";
  }
}

const panel = document.getElementById("panel");
const items = document.getElementById("items");
const note = document.getElementById("collection-status");
const erase = document.getElementById("erase");
const remember = document.getElementById("remember");
const labels = new Map([
  ["about", "关于Kurage"], ["favorites", "收藏夹"], ["recent", "最近访问"],
]);
let selection = "";
let favorites = new Set(ocean.read("favorites", []));

function paintStar(button) {
  const saved = favorites.has(button.dataset.url);
  button.setAttribute("aria-pressed", String(saved));
  button.textContent = saved ? "" : "☆";
  button.title = (saved ? "取消收藏" : "收藏") + button.dataset.name;
  button.setAttribute("aria-label", button.title);
}

function favoriteButton(link) {
  const button = document.createElement("button");
  button.className = "pin";
  button.dataset.url = link.href;
  button.dataset.name = link.textContent;
  paintStar(button);
  button.onclick = () => {
    favorites = new Set(ocean.read("favorites", []));
    if (!favorites.delete(link.href)) favorites.add(link.href);
    ocean.save("favorites", [...favorites]);
    document.querySelectorAll(".pin").forEach(paintStar);
    if (selection === "favorites" && panel.open) {
      const row = button.closest("li");
      const target = row.nextElementSibling || row.previousElementSibling;
      row.remove();
      if (!target) {
        erase.hidden = true;
        note.textContent = "点击搜索结果旁的星星，把常用工具放在这里。";
      }
      (target?.querySelector(".pin") || panel.querySelector(".close-panel")).focus();
    }
  };
  return button;
}

// Resolve stored keys against the current catalog. Never use a stored value as a link.
function folderItems() {
  return [...folders.querySelectorAll("a")].map(link => ({
    entry: { name: link.textContent.trim(), url: link.href, icon_url: link.querySelector("img").src },
    summary: "站内文件夹", target: main.baseURI, label: "工具箱",
  }));
}

let collectionVersion = 0;
async function populate() {
  const version = ++collectionVersion;
  const saved = selection === "favorites";
  const keys = ocean.read(selection, []);
  items.replaceChildren();
  remember.hidden = saved;
  if (!saved) updateRecording();
  erase.hidden = !keys.length;
  erase.textContent = saved ? "清空收藏夹" : "清除访问记录";
  note.textContent = "正在读取…";
  let entries = [];
  let failed = false;
  try {
    if (keys.length) entries = await getIndex();
  } catch { failed = true; }
  if (version !== collectionVersion) return;
  note.textContent = "";
  const byUrl = new Map();
  for (const item of [...folderItems(), ...entries]) {
    byUrl.set(new URL(item.entry.url, location.href).href, item);
  }
  for (const key of keys) {
    const item = byUrl.get(key);
    if (!item) continue;
    const card = resultCard(item);
    if (!saved) {
      const remove = document.createElement("button");
      remove.className = "remove";
      remove.textContent = "移除";
      remove.setAttribute("aria-label", "移除记录 " + item.entry.name);
      remove.onclick = () => {
        ocean.save("recent", ocean.read("recent", []).filter(value => value !== key));
        populate();
        panel.querySelector(".close-panel").focus();
      };
      card.append(remove);
    }
    items.append(card);
  }
  if (failed) note.textContent = "部分条目暂时无法加载。";
  else if (!items.children.length) note.textContent = saved ?
    "点击搜索结果旁的星星，把常用工具放在这里。" : "暂无访问记录。";
}

function updateRecording() {
  remember.textContent = ocean.read("remember", true) ? "暂停记录" : "继续记录";
}
remember.onclick = () => {
  ocean.save("remember", !ocean.read("remember", true));
  updateRecording();
};

function openPanel(name) {
  if (!labels.has(name)) return;
  selection = name;
  document.getElementById("panel-name").textContent = labels.get(name);
  document.getElementById("session-only").hidden = ocean.persistent;
  const section = name === "about" ? "about" : "collection";
  for (const element of panel.querySelectorAll("section")) element.hidden = element.id !== section;
  if (section === "collection") populate();
  panel.showModal();
  panel.scrollTop = 0;
}
for (const link of document.querySelectorAll('.taskbar a[href*="?panel="]')) {
  link.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    ocean.displayMenu(false);
    openPanel(new URL(link.href).searchParams.get("panel"));
  };
}
panel.querySelector(".close-panel").onclick = () => panel.close();
panel.onclose = () => { selection = ""; collectionVersion++; };
panel.onclick = event => {
  if (event.target !== panel) return;
  const rect = panel.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) panel.close();
};
erase.onclick = () => {
  if (!confirm("确定要" + erase.textContent + "吗？")) return;
  ocean.save(selection, []);
  if (selection === "favorites") {
    favorites.clear();
    document.querySelectorAll(".pin").forEach(paintStar);
  }
  populate();
  panel.querySelector(".close-panel").focus();
};
function resetQuery() {
  query.value = "";
  searchCatalog();
  window.scrollTo(0, 0);
}
document.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.isComposing || panel.open || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key === "/" && document.activeElement !== query) {
    event.preventDefault();
    query.focus();
    query.select();
  }
  if (event.key === "Escape" && query.value) {
    event.preventDefault();
    resetQuery();
    query.focus();
  }
});
query.addEventListener("input", event => { if (!event.isComposing) searchCatalog(); });
query.addEventListener("compositionend", searchCatalog);
// The browser can rebuild the desktop on Back without restoring the search field.
results.addEventListener("click", event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (event.target.closest("a")) history.replaceState({ catalogQuery: query.value }, "");
});
clear.onclick = () => { resetQuery(); query.focus(); };
back.onclick = () => { resetQuery(); main.focus(); };
document.querySelector(".task").onclick = event => {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  resetQuery();
  main.focus();
};
window.addEventListener("hashchange", followLegacyLink);
window.addEventListener("pageshow", event => {
  if (event.persisted) {
    favorites = new Set(ocean.read("favorites", []));
    document.querySelectorAll(".pin").forEach(paintStar);
    if (panel.open && selection === "recent") populate();
  }
});
followLegacyLink();
search.hidden = false;
if (history.state?.catalogQuery) query.value = history.state.catalogQuery;
searchCatalog();
const initial = new URL(location.href);
if (labels.has(initial.searchParams.get("panel"))) {
  openPanel(initial.searchParams.get("panel"));
  initial.searchParams.delete("panel");
  history.replaceState(null, "", initial);
}

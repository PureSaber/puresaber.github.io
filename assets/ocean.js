// Shared by the desktop and the three catalog windows.
const ocean = (() => {
  const get = id => document.getElementById(id);
  const memory = new Map();
  const prefix = "kurage:";
  let persistent = true;
  function read(key, fallback) {
    if (persistent) {
      try {
        const raw = localStorage.getItem(prefix + key);
        if (raw !== null) {
          const value = JSON.parse(raw);
          if (Array.isArray(fallback) ? Array.isArray(value) : typeof value === typeof fallback) {
            memory.set(key, value);
          }
        } else memory.delete(key);
      } catch (error) {
        if (!(error instanceof SyntaxError)) persistent = false;
      }
    }
    return memory.get(key) ?? fallback;
  }
  function save(key, value) {
    memory.set(key, value);
    try {
      if (persistent) localStorage.setItem(prefix + key, JSON.stringify(value));
    } catch { persistent = false; }
    if (get("session-only")) get("session-only").hidden = persistent;
  }

  function remember(event) {
    const link = event.target.closest(".folders a,.result-list h3 a,.catalog-card-heading h5 a")
      || event.target.closest(".result-list .path")?.closest("li").querySelector("h3 a");
    if (!link || !read("remember", true)) return;
    const recent = read("recent", []).filter(url => url !== link.href);
    save("recent", [link.href, ...recent].slice(0, 30));
  }
  document.addEventListener("click", remember);
  document.addEventListener("auxclick", event => { if (event.button === 1) remember(event); });

  const start = get("start");
  const menu = get("start-menu");
  const links = [...menu.querySelectorAll("a")];
  const gear = document.querySelector(".gear");
  start.hidden = gear.hidden = false;
  function displayMenu(open, focus = true) {
    start.setAttribute("aria-expanded", String(open));
    menu.hidden = !open;
    if (focus) (open ? links[0] : start).focus({ preventScroll: true });
  }
  start.onclick = () => displayMenu(menu.hidden);
  start.onkeydown = event => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      displayMenu(true);
    }
  };
  menu.onkeydown = event => {
    const index = links.indexOf(document.activeElement);
    const target = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: links.length - 1 }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    links[(target + links.length) % links.length].focus();
  };
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !menu.hidden) {
      event.preventDefault();
      displayMenu(false);
    }
  });
  document.addEventListener("click", event => {
    if (!menu.hidden && !menu.contains(event.target) && !start.contains(event.target)) {
      displayMenu(false, menu.contains(document.activeElement) || document.activeElement === document.body);
    }
  });
  document.addEventListener("focusin", event => {
    if (!menu.hidden && !menu.contains(event.target) && event.target !== start) displayMenu(false, false);
  });

  const clock = get("clock");
  function tick() {
    const now = new Date();
    clock.textContent = now.toTimeString().slice(0, 5);
    clock.dateTime = clock.textContent;
    clock.title = now.toLocaleDateString("zh-CN", { dateStyle: "full" });
    setTimeout(tick, 60000 - Date.now() % 60000);
  }
  tick();

  const pet = get("jelly");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const motion = get("motion");
  const rest = "0% 0%";
  let timer, cycle = 0;
  function play(name) {
    clearTimeout(timer);
    pet.style.backgroundPosition = rest;
    if (document.hidden || pet.disabled) return;
    const { row, count, ms } = clips[name];
    let frame = 0;
    function step() {
      pet.style.backgroundPosition = (frame / 12 * 100) + "% " + (row / 3 * 100) + "%";
      if (++frame < count) timer = setTimeout(step, ms);
      else {
        const next = name === "idle" && ++cycle % 2 === 0
          ? (cycle % 4 === 0 ? "bubbles" : "blink") : "idle";
        timer = setTimeout(() => play(next), ms);
      }
    }
    step();
  }
  function updateMotion() {
    const enabled = read("motion", true) && !reduce.matches;
    document.body.classList.toggle("still", !enabled);
    pet.disabled = !enabled;
    if (motion) {
      motion.disabled = reduce.matches;
      motion.checked = enabled;
      get("system-motion").hidden = !reduce.matches;
    }
    play("idle");
  }
  const clips = {
    idle: { row: 0, count: 8, ms: 280 },
    blink: { row: 1, count: 5, ms: 70 },
    bubbles: { row: 2, count: 13, ms: 120 },
    click: { row: 3, count: 8, ms: 100 },
  };
  pet.onclick = () => play("click");
  motion?.addEventListener("change", () => { save("motion", motion.checked); updateMotion(); });
  reduce.addEventListener("change", updateMotion);
  document.addEventListener("visibilitychange", updateMotion);
  window.addEventListener("pageshow", updateMotion);
  updateMotion();
  return { read, save, displayMenu, get persistent() { return persistent; } };
})();

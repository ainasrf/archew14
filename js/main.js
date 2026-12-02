import { buildings, getBuilding, pad, styleFilters } from "./buildings.js";
import { mountExplorer } from "./explorer.js";
import { plate } from "./plates.js";
import { escapeHtml, loadDesign, saveDesign } from "./storage.js";
import { Viewer } from "./viewer.js";
import { buildFreeform } from "./freeform.js";
import { architecturalDna, buildDesign, colourPalette, defaultDesign, mountWorkshop, pieces, workshopCamera } from "./workshop.js";

const pages = [...document.querySelectorAll("[data-page]")];
const navLinks = [...document.querySelectorAll("[data-nav]")];
const stage = document.querySelector("#stage");
const viewer = new Viewer(stage);
const explorer = mountExplorer(viewer, () => {});
const workshop = mountWorkshop(viewer, (text) => {
  const node = document.querySelector("#workshop-status");
  if (node) node.textContent = text;
});
let archiveFilter = "all";
let archiveView = "grid";
let homePlayed = false;
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function route() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [name, id] = raw.split("/");
  if (!name || name === "home") return { name: "home" };
  if ((name === "explore" || name === "study") && id) return { name: "explore", id };
  if (name === "explore") return { name: "explore", id: "pantheon" };
  if (name === "workshop") return { name: "workshop", id: id === "customize" || id === "freeform" ? id : null };
  if (["archive", "creation"].includes(name)) return { name };
  return { name: "home" };
}

function showPage(name) {
  pages.forEach((page) => {
    page.hidden = page.dataset.page !== name;
  });
  navLinks.forEach((link) => {
    const active = link.dataset.nav === name || (name === "explore" && link.dataset.nav === "archive");
    link.dataset.active = active ? "true" : "false";
  });
  document.querySelector("#menu")?.setAttribute("hidden", "");
  window.scrollTo(0, 0);
}

function mountStage(slot) {
  const host = document.querySelector(slot);
  if (host && stage.parentElement !== host) host.appendChild(stage);
}

function renderArchive() {
  const list = buildings.filter((building) => archiveFilter === "all" || building.styles.includes(archiveFilter));
  document.querySelectorAll("[data-filter]").forEach((button) => {
    button.dataset.active = button.dataset.filter === archiveFilter ? "true" : "false";
  });
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.dataset.active = button.dataset.view === archiveView ? "true" : "false";
  });
  const grid = document.querySelector("#archive-grid");
  const timeline = document.querySelector("#archive-timeline");
  grid.hidden = archiveView !== "grid";
  timeline.hidden = archiveView !== "timeline";
  grid.innerHTML = list
    .map(
      (building) => `<a class="card" href="#explore/${building.id}">
        <div class="plate">${plate(building.id)}</div>
        <div class="card-body">
          <div class="meta-row"><span>${pad(building.index)} / 06</span><span>${escapeHtml(building.styleLabel)}</span></div>
          <h2>${escapeHtml(building.name)}</h2>
          <p class="muted">${escapeHtml(building.location)}</p>
          <p class="hook">${escapeHtml(building.prompt)}</p>
        </div>
      </a>`,
    )
    .join("");
  const min = -80;
  const max = 2040;
  const percent = (year) => ((year - min) / (max - min)) * 100;
  timeline.querySelector(".time-rows").innerHTML = buildings
    .map((building, index) => {
      const match = archiveFilter === "all" || building.styles.includes(archiveFilter);
      const left = percent(building.startYear);
      const width = Math.max(percent(building.endYear) - left, 1.2);
      const events = building.events
        .map((event) => `<span class="time-dot ${event.kind}" style="left:${percent(event.year)}%" title="${escapeHtml(event.label)}"></span>`)
        .join("");
      return `<div class="time-row" style="top:${28 + index * 52}px">
        <a class="${match ? "" : "dim"}" href="#explore/${building.id}" style="left:${left}%;width:${width}%"><span class="bar"></span><span class="start"></span><span class="end"></span></a>
        ${events}
        <span class="time-name ${match ? "" : "dim"}" style="left:${left}%">${escapeHtml(building.name)}</span>
      </div>`;
    })
    .join("");
}

function renderCreation() {
  const design = loadDesign(defaultDesign());
  if (!Array.isArray(design.freeform)) design.freeform = [];
  const freeform = design.mode === "freeform";
  document.querySelector("#creation-name").value = design.name;
  document.querySelector("#creation-kicker").textContent = design.finished ? "Your building" : "Study in progress";
  document.querySelector("#creation-title").textContent = design.name || "Untitled study";
  document.querySelector("#edit-creation").href = `#workshop/${freeform ? "freeform" : "customize"}`;
  const dna = architecturalDna(design)
    .map((row) => `<div class="dna-row"><span>${escapeHtml(row.label)}</span><span class="track"><span style="width:${row.percent}%"></span></span><span>${row.percent}%</span></div>`)
    .join("");
  const componentRows = freeform
    ? (design.freeform || []).map((item) => ({ name: item.name, detail: item.buildingName, color: item.color }))
    : pieces(design).filter((item) => item.on).map((item) => ({ name: item.name, detail: item.detail || item.style, color: item.color }));
  const components = (componentRows.length ? componentRows : [{ name: "No pieces yet", detail: "Freeform", color: "" }])
    .map((item) => `<li><span>${escapeHtml(item.name)}</span><span><strong>${escapeHtml(item.detail || "")}</strong><small>${escapeHtml(item.color)}</small></span></li>`)
    .join("");
  const palette = colourPalette(design)
    .map(
      (item) => `<li><button type="button" class="swatch-btn" style="background:${escapeHtml(item.hex)}" data-copy="${escapeHtml(item.hex)}" aria-label="Copy ${escapeHtml(item.hex)}"></button><code>${escapeHtml(item.hex)}</code><span>${escapeHtml(item.names.join(", "))}</span></li>`,
    )
    .join("");
  const note = freeform
    ? "Shares of the buildings you borrowed. This describes your selection, not a historical classification."
    : "Shares of the pieces you left on the building. The podium is not counted. This describes your selection, not a historical classification.";
  document.querySelector("#creation-copy").innerHTML = `<h2>Architectural DNA</h2><p class="note">${note}</p>${dna || "<p class=\"note\">No pieces yet.</p>"}<h2>Components</h2><ul class="components">${components}</ul><h2>Palette</h2><ul class="palette">${palette}</ul>`;
  mountStage("#creation-slot");
  viewer.show(
    { id: "creation", build: (target) => (freeform ? buildFreeform(target, design.freeform || []) : buildDesign(target, design)), camera: workshopCamera },
    { markers: false, zoom: true, pan: true, autoRotate: !reduced, plinth: freeform ? 8 : 6.4 },
  );
  viewer.resume();
}

async function render() {
  const current = route();
  showPage(current.name === "explore" ? "explore" : current.name);
  if (current.name === "home") {
    mountStage("#hero-slot");
    const pantheon = getBuilding("pantheon");
    await viewer.show(pantheon, {
      markers: false,
      assemble: !homePlayed && !reduced,
      autoRotate: !reduced,
      zoom: true,
      pan: false,
      plinth: 5.6,
      camera: { position: [9.2, 4.5, 11.8], target: [0.1, 1.65, 0.35], fov: 28, min: 6, max: 20 },
    });
    homePlayed = true;
    viewer.resume();
  } else if (current.name === "archive") {
    renderArchive();
    viewer.pause();
  } else if (current.name === "explore") {
    mountStage("#explore-slot");
    viewer.resume();
    await explorer.enter(current.id);
  } else if (current.name === "workshop") {
    mountStage("#workshop-slot");
    viewer.resume();
    workshop.enter(current.id);
  } else if (current.name === "creation") {
    viewer.resume();
    renderCreation();
  } else {
    viewer.pause();
  }
}

document.querySelector("#filters").innerHTML = styleFilters.map((item) => `<button type="button" data-filter="${item.id}">${item.label}</button>`).join("");

document.body.addEventListener("click", (event) => {
  const filter = event.target.closest("[data-filter]");
  if (filter) {
    archiveFilter = filter.dataset.filter;
    renderArchive();
  }
  const view = event.target.closest("[data-view]");
  if (view) {
    archiveView = view.dataset.view;
    renderArchive();
  }
  if (event.target.closest("#menu-button")) {
    const menu = document.querySelector("#menu");
    if (menu.hasAttribute("hidden")) menu.removeAttribute("hidden");
    else menu.setAttribute("hidden", "");
  }
  const copy = event.target.closest("[data-copy]");
  if (copy) {
    const hex = copy.dataset.copy;
    navigator.clipboard?.writeText(hex).then(
      () => {
        copy.setAttribute("aria-label", `Copied ${hex}`);
      },
      () => {},
    );
  }
  if (event.target.closest("#save-image")) {
    const design = loadDesign(defaultDesign());
    const link = document.createElement("a");
    link.href = viewer.snapshot();
    link.download = `${(design.name || "arche").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "arche"}.png`;
    link.click();
  }
  if (event.target.closest("#start-new")) {
    document.querySelector("#confirm-text").textContent = "Start a new building? The one saved in this browser will be replaced.";
    document.querySelector("#confirm").dataset.action = "start-new";
    document.querySelector("#confirm").showModal();
  }
  if (event.target.closest("#confirm-yes")) {
    const action = document.querySelector("#confirm").dataset.action;
    document.querySelector("#confirm").close();
    if (action === "reset-workshop") workshop.resetAll();
    if (action === "start-new") {
      saveDesign(defaultDesign());
      location.hash = "#workshop";
    }
  }
  if (event.target.closest("#confirm-no")) document.querySelector("#confirm").close();
});

document.querySelector("#creation-name").addEventListener("input", (event) => {
  const design = loadDesign(defaultDesign());
  design.name = event.target.value.slice(0, 60);
  saveDesign(design);
  document.querySelector("#creation-title").textContent = design.name || "Untitled study";
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") document.querySelector("#menu")?.setAttribute("hidden", "");
});

window.addEventListener("hashchange", () => {
  render();
});

render();

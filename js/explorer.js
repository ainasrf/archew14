import * as THREE from "three";
import { getBuilding, neighbors, pad } from "./buildings.js";
import { arch, column, dome, spire } from "./shapes.js";
import { part } from "./kit.js";

const PAIRS = [
  { id: "arches", name: "Rounded and pointed arches" },
  { id: "orders", name: "Doric and Corinthian" },
  { id: "crowns", name: "Dome and spire" },
];

function buildPair(kind) {
  const root = new THREE.Group();
  if (kind === "orders") {
    column(part(root, [-1.3, 0, 0], [0, 0, 0], null, "doric", "Doric"), "doric", 2.4, {});
    column(part(root, [1.3, 0, 0], [0, 0, 0], null, "corinthian", "Corinthian"), "corinthian", 2.4, {});
  } else if (kind === "crowns") {
    dome(part(root, [-1.5, 0, 0], [0, 0, 0], null, "dome", "Dome"), 0.9, {}, { variant: "renaissance" });
    spire(part(root, [1.4, 0, 0], [0, 0, 0], null, "spire", "Spire"), 2.2, 0.28, {});
  } else {
    arch(part(root, [-1.4, 0, 0], [0, 0, 0], null, "round", "Rounded arch"), { span: 1.1, pier: 1.1, depth: 0.28, thickness: 0.1, kind: "round" }, {});
    arch(part(root, [1.4, 0, 0], [0, 0, 0], null, "pointed", "Pointed arch"), { span: 1.1, pier: 1.1, depth: 0.28, thickness: 0.08, kind: "pointed" }, {});
  }
  return root;
}

export function mountExplorer(viewer, status) {
  const panel = document.querySelector("#explore-panel");
  const dock = document.querySelector("#slider-dock");
  const sectionRange = document.querySelector("#section-range");
  const explodeRange = document.querySelector("#explode-range");
  const sectionLabel = document.querySelector("#section-label");
  const explodeLabel = document.querySelector("#explode-label");
  let building = null;
  let mode = "explore";
  let selected = null;
  let pair = "arches";

  function component(id) {
    return building?.components.find((item) => item.id === id) || null;
  }

  function setStatus(text) {
    status(text);
    document.querySelector("#explore-status").textContent = text;
  }

  function toolState() {
    document.querySelectorAll("[data-tool]").forEach((button) => {
      button.dataset.active = button.dataset.tool === mode ? "true" : "false";
    });
    const sectionOn = mode === "section";
    const explodeOn = mode === "exploded";
    dock.hidden = !(sectionOn || explodeOn);
    document.querySelector("#section-controls").hidden = !sectionOn;
    document.querySelector("#explode-controls").hidden = !explodeOn;
  }

  function renderPanel() {
    const open = mode === "layers" || mode === "compare" || !!selected;
    panel.dataset.open = open ? "true" : "false";
    panel.hidden = !open;
    if (!open) {
      panel.innerHTML = "";
      return;
    }
    if (mode === "layers") {
      const rows = viewer
        .getLayers()
        .map(
          (layer) =>
            `<li><label><input type="checkbox" data-layer="${layer.id}" ${layer.visible ? "checked" : ""}> ${layer.label}</label></li>`,
        )
        .join("");
      panel.innerHTML = `<div class="panel-bar"><strong>Layers</strong><button type="button" class="text-button" id="close-panel">Close</button></div><div class="panel-scroll"><p>Hide a layer to see what it was carrying.</p><ul class="layer-list">${rows}</ul><button type="button" id="restore-layers">Restore all layers</button></div>`;
      return;
    }
    if (mode === "compare") {
      const options = PAIRS.map((item) => `<button type="button" data-pair="${item.id}" data-active="${pair === item.id ? "true" : "false"}">${item.name}</button>`).join("");
      panel.innerHTML = `<div class="panel-bar"><strong>Compare</strong><button type="button" class="text-button" id="close-panel">Close</button></div><div class="panel-scroll"><p>Two components, one orbit. These are studies of the types, not pieces lifted out of a monument.</p><div class="choices">${options}</div></div>`;
      return;
    }
    const item = component(selected);
    if (!item) {
      panel.innerHTML = `<div class="panel-bar"><strong>Selection</strong><button type="button" class="text-button" id="close-panel">Close</button></div><div class="panel-scroll"><p>This piece is part of the structure. Use Isolate to study it on its own.</p><button type="button" id="do-isolate">Isolate</button></div>`;
      return;
    }
    panel.innerHTML = `<div class="panel-bar"><strong>${item.name}</strong><button type="button" class="text-button" id="close-panel">Close</button></div><div class="panel-scroll"><p class="kicker">${item.style}</p><h2>${item.name}</h2><h3>Structural role</h3><p>${item.role}</p><p>${item.note}</p><div class="actions"><button type="button" id="do-isolate">Isolate</button><button type="button" id="do-restore">Restore</button></div></div>`;
  }

  function showPair() {
    viewer.showComparison(buildPair(pair), { position: [0, 1.8, 6.2], target: [0, 1.1, 0], fov: 32, min: 3, max: 14 });
  }

  async function enter(id) {
    building = getBuilding(id) || getBuilding("pantheon");
    mode = "explore";
    selected = null;
    const { previous, next } = neighbors(building.id);
    document.querySelector("#explore-name").textContent = building.name;
    document.querySelector("#explore-meta").textContent = `${building.location} · ${building.styleLabel}`;
    document.querySelector("#explore-index").textContent = `${pad(building.index)} / 06`;
    document.querySelector("#explore-prev").href = `#explore/${previous.id}`;
    document.querySelector("#explore-next").href = `#explore/${next.id}`;
    document.querySelector("#explore-prev").setAttribute("aria-label", `Previous, ${previous.name}`);
    document.querySelector("#explore-next").setAttribute("aria-label", `Next, ${next.name}`);
    sectionRange.value = "0";
    explodeRange.value = "0";
    sectionLabel.textContent = "0";
    explodeLabel.textContent = "0";
    bindPointer();
    const loaded = await viewer.show(building, { markers: true, zoom: true, pan: true, autoRotate: false, assemble: false, plinth: 6.2 });
    toolState();
    renderPanel();
    setStatus(`${loaded.detail} Drag to rotate, scroll to zoom, right-drag to pan.`);
  }

  document.querySelector(".toolrail").addEventListener("click", (event) => {
    const button = event.target.closest("[data-tool]");
    if (!button || !building) return;
    const tool = button.dataset.tool;
    if (tool === "reset") {
      mode = "explore";
      selected = null;
      viewer.resetInteraction();
      sectionRange.value = "0";
      explodeRange.value = "0";
      toolState();
      renderPanel();
      setStatus("Building restored");
      return;
    }
    if (tool === "isolate") {
      if (!selected) {
        setStatus("Select a component, then isolate it");
        return;
      }
      mode = "isolate";
      viewer.clearComparison();
      viewer.isolate(selected);
      toolState();
      renderPanel();
      setStatus(`${component(selected)?.name || "Component"} isolated`);
      return;
    }
    if (tool === "section") {
      mode = "section";
      viewer.clearComparison();
      viewer.clearIsolate();
      viewer.setExplode(0);
      explodeRange.value = "0";
      toolState();
      renderPanel();
      setStatus("Drag the slider, or open the building");
      return;
    }
    if (tool === "exploded") {
      mode = "exploded";
      viewer.clearComparison();
      viewer.clearIsolate();
      viewer.setSection(0);
      sectionRange.value = "0";
      if (Number(explodeRange.value) === 0) {
        explodeRange.value = "100";
        viewer.setExplode(1);
        viewer.frame(1.28);
      }
      toolState();
      renderPanel();
      setStatus("Drag the slider to separate the parts");
      return;
    }
    if (tool === "layers") {
      mode = "layers";
      toolState();
      renderPanel();
      setStatus("Toggle a layer to hide it");
      return;
    }
    if (tool === "compare") {
      mode = "compare";
      selected = null;
      viewer.clearIsolate();
      viewer.setSection(0);
      viewer.setExplode(0);
      showPair();
      toolState();
      renderPanel();
      setStatus("Comparing two component studies");
      return;
    }
    mode = "explore";
    viewer.clearComparison();
    viewer.clearIsolate();
    viewer.setSection(0);
    viewer.setExplode(0);
    sectionRange.value = "0";
    explodeRange.value = "0";
    toolState();
    renderPanel();
    setStatus("Drag to rotate. Select a component to inspect it.");
  });

  sectionRange.addEventListener("input", () => {
    const amount = Number(sectionRange.value) / 100;
    sectionLabel.textContent = sectionRange.value;
    viewer.setSection(amount);
    setStatus(amount === 0 ? "Exterior closed" : "Interior opening");
  });
  explodeRange.addEventListener("input", () => {
    explodeLabel.textContent = explodeRange.value;
    viewer.setExplode(Number(explodeRange.value) / 100);
    setStatus("Parts separated");
  });
  document.querySelector("#open-building").addEventListener("click", () => {
    sectionRange.value = "100";
    sectionLabel.textContent = "100";
    viewer.setSection(1, true);
    if (building?.sectionCamera) viewer.moveCamera(building.sectionCamera);
    setStatus("Interior open. Markers inside the building are now available.");
  });

  panel.addEventListener("click", (event) => {
    if (event.target.closest("#close-panel")) {
      selected = null;
      if (mode === "layers" || mode === "compare") mode = "explore";
      if (mode === "compare") viewer.clearComparison();
      viewer.select(null);
      toolState();
      renderPanel();
      return;
    }
    if (event.target.closest("#do-isolate") && selected) {
      mode = "isolate";
      viewer.isolate(selected);
      toolState();
      renderPanel();
      setStatus("Isolated. Rotate to inspect it, then restore.");
    }
    if (event.target.closest("#do-restore")) {
      mode = "explore";
      viewer.clearIsolate();
      viewer.restoreLayers();
      toolState();
      renderPanel();
      setStatus("Returned to the whole building");
    }
    if (event.target.closest("#restore-layers")) {
      viewer.restoreLayers();
      renderPanel();
      setStatus("All layers restored");
    }
    const pairButton = event.target.closest("[data-pair]");
    if (pairButton) {
      pair = pairButton.dataset.pair;
      showPair();
      renderPanel();
    }
  });
  panel.addEventListener("change", (event) => {
    const input = event.target.closest("[data-layer]");
    if (!input) return;
    viewer.setLayer(input.dataset.layer, input.checked);
    setStatus(input.checked ? "Layer restored" : "Layer hidden");
  });

  function bindPointer() {
    viewer.onSelect = (id) => {
      if (mode === "compare") return;
      selected = id;
      viewer.select(id);
      if (mode !== "layers") viewer.focus(id);
      renderPanel();
      const item = component(id);
      setStatus(item ? `${item.name} selected` : "Component selected");
    };
    viewer.labelFor = (id) => component(id)?.name || "";
    viewer.canDrag = null;
    viewer.onMove = null;
  }
  bindPointer();
  viewer.onAmounts = (section) => {
    const value = String(Math.round(section * 100));
    if (sectionRange.value !== value) {
      sectionRange.value = value;
      sectionLabel.textContent = value;
    }
  };

  return { enter };
}

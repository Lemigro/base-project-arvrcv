/**
 * arvr.js – Lógica cliente para a interface AR/VR
 *
 * Responsabilidades:
 *  - Conexão Socket.IO com o servidor
 *  - Envio de comandos via painel de controle
 *  - Recepção de eventos e atualização da cena A-Frame
 */

"use strict";

/* ── Estado local ── */
const localState = { objects: {}, people: {}, skyColor: "#87CEEB" };
let socket = null;

/* ── Elementos DOM ── */
const statusDot   = document.getElementById("statusDot");
const statusText  = document.getElementById("statusText");
const connInfo    = document.getElementById("connInfo");
const objCountEl  = document.getElementById("objCount");
const objCountBadge = document.getElementById("objCountBadge");
const objectList  = document.getElementById("objectList");
const logPanel    = document.getElementById("logPanel");

/* ── Utilitários ── */
function log(msg, type = "info") {
  const p = document.createElement("p");
  p.className = type;
  p.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
  logPanel.appendChild(p);
  logPanel.scrollTop = logPanel.scrollHeight;
  if (logPanel.children.length > 80) logPanel.removeChild(logPanel.firstChild);
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function updateCounts() {
  const n = Object.keys(localState.objects).length;
  objCountEl.textContent = n;
  const p = Object.keys(localState.people).length;
  objCountBadge.textContent = `${n} objeto${n !== 1 ? "s" : ""} • ${p} pessoa${p !== 1 ? "s" : ""}`;
}

function personEntityId(uid) {
  return `person-${String(uid).replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

function createPersonEntity(person) {
  const root = document.createElement("a-entity");
  root.setAttribute("id", personEntityId(person.uid));
  root.setAttribute("position", `${person.position.x} ${person.position.y} ${person.position.z}`);

  const base = document.createElement("a-cylinder");
  base.setAttribute("height", "0.06");
  base.setAttribute("radius", "0.24");
  base.setAttribute("position", "0 0.03 0");
  base.setAttribute("material", "color: #FF6B6B; metalness: 0.12; roughness: 0.7");
  root.appendChild(base);

  const torso = document.createElement("a-box");
  torso.setAttribute("width", "0.32");
  torso.setAttribute("height", "0.5");
  torso.setAttribute("depth", "0.2");
  torso.setAttribute("position", "0 0.55 0");
  torso.setAttribute("material", "color: #4CC3D9; metalness: 0.15; roughness: 0.78");
  root.appendChild(torso);

  const head = document.createElement("a-box");
  head.setAttribute("width", "0.22");
  head.setAttribute("height", "0.22");
  head.setAttribute("depth", "0.22");
  head.setAttribute("position", "0 0.92 0");
  head.setAttribute("material", "color: #FFD6A5; metalness: 0.08; roughness: 0.86");
  root.appendChild(head);

  const leftArm = document.createElement("a-box");
  leftArm.setAttribute("width", "0.09");
  leftArm.setAttribute("height", "0.36");
  leftArm.setAttribute("depth", "0.09");
  leftArm.setAttribute("position", "-0.22 0.56 0");
  leftArm.setAttribute("material", "color: #7DD3FC; metalness: 0.1; roughness: 0.82");
  root.appendChild(leftArm);

  const rightArm = document.createElement("a-box");
  rightArm.setAttribute("width", "0.09");
  rightArm.setAttribute("height", "0.36");
  rightArm.setAttribute("depth", "0.09");
  rightArm.setAttribute("position", "0.22 0.56 0");
  rightArm.setAttribute("material", "color: #7DD3FC; metalness: 0.1; roughness: 0.82");
  root.appendChild(rightArm);

  const leftLeg = document.createElement("a-box");
  leftLeg.setAttribute("width", "0.1");
  leftLeg.setAttribute("height", "0.32");
  leftLeg.setAttribute("depth", "0.1");
  leftLeg.setAttribute("position", "-0.08 0.22 0");
  leftLeg.setAttribute("material", "color: #9CA3AF; metalness: 0.08; roughness: 0.9");
  root.appendChild(leftLeg);

  const rightLeg = document.createElement("a-box");
  rightLeg.setAttribute("width", "0.1");
  rightLeg.setAttribute("height", "0.32");
  rightLeg.setAttribute("depth", "0.1");
  rightLeg.setAttribute("position", "0.08 0.22 0");
  rightLeg.setAttribute("material", "color: #9CA3AF; metalness: 0.08; roughness: 0.9");
  root.appendChild(rightLeg);

  const label = document.createElement("a-text");
  label.setAttribute("value", person.name || `Pessoa ${person.id}`);
  label.setAttribute("position", "0 1.2 0");
  label.setAttribute("align", "center");
  label.setAttribute("color", "#FFFFFF");
  label.setAttribute("side", "double");
  label.setAttribute("width", "4");
  root.appendChild(label);

  return root;
}

function upsertPerson(person) {
  const container = document.getElementById("peopleEntities");
  if (!container) return;
  const id = personEntityId(person.uid);
  let el = document.getElementById(id);
  if (!el) {
    el = createPersonEntity(person);
    container.appendChild(el);
  }
  el.setAttribute("position", `${person.position.x} ${person.position.y} ${person.position.z}`);
  const label = el.querySelector("a-text");
  if (label) label.setAttribute("value", person.name || `Pessoa ${person.id}`);
  localState.people[person.uid] = person;
}

function syncPeople(people) {
  const active = new Set();
  people.forEach((person) => {
    active.add(person.uid);
    upsertPerson(person);
  });

  Object.keys(localState.people).forEach((uid) => {
    if (!active.has(uid)) {
      const el = document.getElementById(personEntityId(uid));
      if (el) el.remove();
      delete localState.people[uid];
    }
  });

  updateCounts();
}

function orientPeopleToCamera() {
  const camera = document.querySelector("a-camera");
  if (camera && camera.object3D) {
    const target = camera.object3D.getWorldPosition(new AFRAME.THREE.Vector3());
    Object.values(localState.people).forEach((person) => {
      const el = document.getElementById(personEntityId(person.uid));
      if (el && el.object3D) {
        const pos = el.object3D.position;
        el.object3D.lookAt(target.x, pos.y, target.z);
      }
    });
  }
  requestAnimationFrame(orientPeopleToCamera);
}

/* ── Cena A-Frame helpers ── */
const SHAPE_MAP = {
  box:          "a-box",
  sphere:       "a-sphere",
  cylinder:     "a-cylinder",
  cone:         "a-cone",
  torus:        "a-torus",
  dodecahedron: "a-dodecahedron",
};

function createAframeEntity(obj) {
  const tag = SHAPE_MAP[obj.type] || "a-box";
  const el = document.createElement(tag);
  el.setAttribute("id", `obj-${obj.id}`);
  el.setAttribute("position", `${obj.position.x} ${obj.position.y} ${obj.position.z}`);
  el.setAttribute("material", { color: obj.color, metalness: 0.2, roughness: 0.7 });
  el.setAttribute("shadow", "cast: true; receive: true");

  // Sombra suave
  if (obj.type === "box")      el.setAttribute("depth", "0.8");
  if (obj.type === "cylinder") el.setAttribute("radius-top", "0.4");
  if (obj.type === "torus")    el.setAttribute("radius-tubular", "0.08");

  if (obj.animation) attachAnimation(el);
  return el;
}

function attachAnimation(el) {
  el.setAttribute("animation", "property: rotation; to: 0 360 0; loop: true; dur: 3000; easing: linear");
}

function removeAnimation(el) {
  el.removeAttribute("animation");
  el.setAttribute("rotation", "0 0 0");
}

/* ── Socket.IO ── */
function initSocket() {
  socket = io({ transports: ["websocket"] });

  socket.on("connect", () => {
    statusDot.classList.add("connected");
    statusText.textContent = "Conectado";
    connInfo.textContent = `ID: ${socket.id}`;
    log("Conectado ao servidor WebSocket.");
    socket.emit("join_arvr");
  });

  socket.on("disconnect", () => {
    statusDot.classList.remove("connected");
    statusText.textContent = "Desconectado";
    connInfo.textContent = "Reconectando…";
    log("Desconectado do servidor.", "warning");
  });

  /* ── Eventos de cena ── */

  socket.on("scene_state", (state) => {
    log(`Estado da cena recebido: ${state.objects.length} objetos.`);
    // Limpa cena e reconstrói
    clearLocalScene();
    document.getElementById("sky").setAttribute("color", state.sky_color);
    localState.skyColor = state.sky_color;
    state.objects.forEach(addObjectToScene);
    updateCounts();
  });

  socket.on("people_state", ({ people = [] }) => {
    log(`Presença CV→VR: ${people.length} pessoa(s)`);
    syncPeople(people);
  });

  socket.on("object_added", (obj) => {
    addObjectToScene(obj);
    updateCounts();
    log(`Objeto adicionado: #${obj.id} (${obj.type})`);
  });

  socket.on("object_removed", ({ id }) => {
    removeObjectFromScene(id);
    updateCounts();
    log(`Objeto removido: #${id}`);
  });

  socket.on("sky_changed", ({ color }) => {
    document.getElementById("sky").setAttribute("color", color);
    localState.skyColor = color;
    log(`Cor do céu alterada para ${color}`);
  });

  socket.on("scene_cleared", () => {
    clearLocalScene();
    document.getElementById("sky").setAttribute("color", "#87CEEB");
    updateCounts();
    log("Cena limpa.", "warning");
  });

  socket.on("object_moved", (obj) => {
    const el = document.getElementById(`obj-${obj.id}`);
    if (el) {
      el.setAttribute("position", `${obj.position.x} ${obj.position.y} ${obj.position.z}`);
      if (localState.objects[obj.id]) localState.objects[obj.id].position = obj.position;
    }
    log(`Objeto #${obj.id} movido para (${obj.position.x}, ${obj.position.y}, ${obj.position.z})`);
  });

  socket.on("color_changed", ({ id, color }) => {
    const el = document.getElementById(`obj-${id}`);
    if (el) el.setAttribute("material", { color: color, metalness: 0.2, roughness: 0.7 });
    if (localState.objects[id]) localState.objects[id].color = color;
    renderObjectList();
    log(`Cor do objeto #${id} alterada para ${color}`);
  });

  socket.on("animation_toggled", ({ id, animation }) => {
    const el = document.getElementById(`obj-${id}`);
    if (el) animation ? attachAnimation(el) : removeAnimation(el);
    if (localState.objects[id]) localState.objects[id].animation = animation;
    log(`Animação do objeto #${id}: ${animation ? "ativada" : "desativada"}`);
  });
}

/* ── Manipulação da lista de objetos ── */
function addObjectToScene(obj) {
  localState.objects[obj.id] = obj;
  const container = document.getElementById("sceneObjects");
  const existing = document.getElementById(`obj-${obj.id}`);
  if (existing) existing.remove();
  container.appendChild(createAframeEntity(obj));
  renderObjectList();
}

function removeObjectFromScene(id) {
  const el = document.getElementById(`obj-${id}`);
  if (el) el.remove();
  delete localState.objects[id];
  renderObjectList();
}

function clearLocalScene() {
  document.getElementById("sceneObjects").innerHTML = "";
  Object.keys(localState.objects).forEach(k => delete localState.objects[k]);
  renderObjectList();
}

function renderObjectList() {
  const objs = Object.values(localState.objects);
  if (objs.length === 0) {
    objectList.innerHTML = `<div style="color:var(--text-muted);font-size:.85rem;text-align:center;padding:1rem">Nenhum objeto ainda</div>`;
    return;
  }
  objectList.innerHTML = objs.map(obj => `
    <div class="object-item">
      <div class="object-item-info">
        <span class="color-dot" style="background:${escHtml(obj.color)}"></span>
        <span>#${escHtml(obj.id)} ${escHtml(obj.type)}</span>
      </div>
      <div class="flex gap-1">
        <input type="color" value="${escHtml(obj.color)}" title="Mudar cor"
               style="width:24px;height:24px;border:none;border-radius:4px;cursor:pointer;padding:0"
               onchange="changeColor(${Number(obj.id)}, this.value)">
        <button class="btn btn-outline btn-sm" title="${obj.animation ? 'Parar animação' : 'Animar'}"
                onclick="toggleAnimation(${Number(obj.id)})">${obj.animation ? "⏸" : "▶"}</button>
        <button class="btn btn-danger btn-sm" title="Remover"
                onclick="removeObject(${Number(obj.id)})">✕</button>
      </div>
    </div>
  `).join("");
}

/* ── Funções chamadas pelos botões HTML ── */
function sendCommand(command, payload = {}) {
  if (!socket || !socket.connected) {
    log("Não conectado ao servidor!", "error");
    return;
  }
  socket.emit("arvr_command", { command, payload });
}

function addObject(type) {
  const color = document.getElementById("objColor").value;
  sendCommand("add_object", { type, color });
}

function removeObject(id) {
  sendCommand("remove_object", { id });
}

function changeSky() {
  const color = document.getElementById("skyColor").value;
  sendCommand("change_sky", { color });
}

function setSkyPreset(color) {
  document.getElementById("skyColor").value = color;
  sendCommand("change_sky", { color });
}

function clearScene() {
  if (confirm("Limpar toda a cena?")) sendCommand("clear_scene");
}

function changeColor(id, color) {
  sendCommand("change_color", { id, color });
}

function toggleAnimation(id) {
  sendCommand("toggle_animation", { id });
}

/* ── Inicialização ── */
document.addEventListener("DOMContentLoaded", initSocket);
document.addEventListener("DOMContentLoaded", orientPeopleToCamera);

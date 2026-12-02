"use strict";

const storageKey = "secret-santa.tirage.v1";
const couples = Array.from(document.querySelectorAll(".couples li"), (row) => [
  row.firstElementChild.textContent,
  row.lastElementChild.textContent,
]);
const participants = couples.flat();
const coupleByName = new Map(
  couples.flatMap((couple, index) => couple.map((name) => [name, index])),
);

const drawView = document.querySelector("#draw-view");
const drawIntro = document.querySelector("#draw-intro");
const drawButton = document.querySelector("#draw-button");
const results = document.querySelector("#results");
const resultsTitle = document.querySelector("#results-title");
const copyButtons = document.querySelector("#copy-buttons");
const redrawButton = document.querySelector("#redraw-button");
const redrawDialog = document.querySelector("#redraw-dialog");
const storageNotice = document.querySelector("#storage-notice");
const copyStatus = document.querySelector("#copy-status");
const invitationView = document.querySelector("#invitation-view");
const invitationTitle = document.querySelector("#invitation-title");
const invalidView = document.querySelector("#invalid-view");
const invalidTitle = document.querySelector("#invalid-title");
const envelope = document.querySelector("#envelope-stage");
const revealButton = document.querySelector("#reveal-button");
const letter = document.querySelector("#letter");
const recipient = document.querySelector("#recipient");

let assignments;
let invitation;
let copyTimer;

function isAllowed(giver, receiver) {
  return coupleByName.has(giver) && coupleByName.has(receiver)
    && coupleByName.get(giver) !== coupleByName.get(receiver);
}

function isValidDraw(receivers) {
  return Array.isArray(receivers) && receivers.length === participants.length
    && new Set(receivers).size === participants.length
    && participants.every((giver, index) => isAllowed(giver, receivers[index]));
}

function shuffleParticipants() {
  const shuffled = [...participants];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swap]] = [shuffled[swap], shuffled[index]];
  }
  return shuffled;
}

function drawNames(previousDraw) {
  let receivers;
  do {
    receivers = shuffleParticipants();
  } while (!isValidDraw(receivers)
    || previousDraw?.every((receiver, index) => receiver === receivers[index]));
  return receivers;
}

function readDraw() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return isValidDraw(saved) ? saved : null;
  } catch {
    return null;
  }
}

function saveDraw(receivers) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(receivers));
    return true;
  } catch {
    return false;
  }
}

function baseUrl() {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  return url;
}

function invitationUrl(giver, receiver) {
  const url = baseUrl();
  url.hash = `${encodeURIComponent(giver)}/${encodeURIComponent(receiver)}`;
  return url.href;
}

function readInvitation() {
  try {
    const names = window.location.hash.slice(1).split("/").map(decodeURIComponent);
    if (names.length === 2 && isAllowed(...names)) {
      return { giver: names[0], receiver: names[1] };
    }
  } catch {
    // An incomplete percent-encoding is an invalid invitation too.
  }
  return null;
}

async function writeClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // This fallback also covers browsers that restrict the Clipboard API.
    const focused = document.activeElement;
    const field = document.createElement("textarea");
    field.value = text;
    field.readOnly = true;
    field.tabIndex = -1;
    field.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
    document.body.append(field);
    field.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      field.remove();
      focused?.focus({ preventScroll: true });
    }
  }
}

function showCopyStatus(message) {
  clearTimeout(copyTimer);
  copyStatus.textContent = message;
  copyTimer = setTimeout(() => { copyStatus.textContent = ""; }, 2400);
}

function renderDraw() {
  const hasDraw = Boolean(assignments);
  drawView.classList.toggle("has-draw", hasDraw);
  drawIntro.hidden = hasDraw;
  drawButton.hidden = hasDraw;
  results.hidden = !hasDraw;
}

for (const [index, name] of participants.entries()) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "button button-outline copy-button";
  const icon = document.createElement("span");
  icon.className = "copy-icon";
  icon.setAttribute("aria-hidden", "true");
  button.append(icon, `Copier le lien de ${name}`);
  button.addEventListener("click", async () => {
    const copied = await writeClipboard(invitationUrl(name, assignments[index]));
    if (!drawView.hidden) {
      showCopyStatus(copied ? "Lien copié !" : "Copie impossible dans ce navigateur.");
    }
  });
  copyButtons.append(button);
}

function createDraw() {
  assignments = drawNames(assignments);
  const saved = saveDraw(assignments);
  storageNotice.hidden = saved;
  storageNotice.textContent = saved ? "" : "Ce navigateur ne peut pas conserver le tirage après un rafraîchissement.";
  renderDraw();
  resultsTitle.focus();
}

drawButton.addEventListener("click", () => {
  assignments = readDraw() ?? assignments;
  if (assignments) {
    renderDraw();
    resultsTitle.focus();
    return;
  }
  createDraw();
});

redrawButton.addEventListener("click", () => {
  redrawDialog.returnValue = "";
  redrawDialog.showModal();
});

redrawDialog.addEventListener("close", () => {
  if (redrawDialog.returnValue === "confirm" && !drawView.hidden) {
    assignments = readDraw() ?? assignments;
    createDraw();
  }
});

revealButton.addEventListener("click", async () => {
  const openingInvitation = invitation;
  if (!openingInvitation || envelope.classList.contains("is-open")) return;

  revealButton.setAttribute("aria-disabled", "true");
  recipient.textContent = `${openingInvitation.receiver}\u00a0!`;
  letter.setAttribute("aria-hidden", "true");
  letter.hidden = false;
  envelope.classList.add("is-open");

  const movements = letter.getAnimations?.() ?? [];
  await Promise.allSettled(movements.map((movement) => movement.finished));
  if (invitation !== openingInvitation) return;

  const canFocusLetter = document.activeElement === revealButton || document.activeElement === document.body;
  letter.removeAttribute("aria-hidden");
  revealButton.hidden = true;
  if (canFocusLetter) letter.focus({ preventScroll: true });
});

function renderPage(moveFocus = false) {
  const hasFragment = Boolean(window.location.hash);
  invitation = readInvitation();
  drawView.hidden = hasFragment;
  invitationView.hidden = !invitation;
  invalidView.hidden = !hasFragment || Boolean(invitation);
  clearTimeout(copyTimer);
  copyStatus.textContent = "";

  if (invitation) {
    invitationTitle.textContent = `${invitation.giver}, ton tirage est prêt !`;
    revealButton.removeAttribute("aria-disabled");
    revealButton.hidden = false;
    letter.hidden = true;
    recipient.textContent = "";
    envelope.classList.remove("is-open");
  } else if (hasFragment) {
    invalidView.querySelector("a").href = baseUrl().href;
  } else {
    assignments = readDraw() ?? assignments;
    renderDraw();
  }

  if (moveFocus) {
    (invitation ? invitationTitle : hasFragment ? invalidTitle : drawView.parentElement).focus();
  }
}

document.querySelector(".skip-link").addEventListener("click", (event) => {
  event.preventDefault();
  document.querySelector("#contenu").focus();
});

window.addEventListener("hashchange", () => renderPage(true));
window.addEventListener("storage", (event) => {
  if (event.key === storageKey || event.key === null) {
    assignments = readDraw();
    if (!drawView.hidden) renderDraw();
  }
});

renderPage();

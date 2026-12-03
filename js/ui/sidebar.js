import { state } from "../state.js";
import { el } from "../utils/dom.js";
import { t } from "../utils/i18n.js";

const routeNames = ["chat", "overview", "users", "searches", "playlists", "settings"];

export function updateSidebar() {
  document.querySelectorAll(".nav-link").forEach((link) => {
    link.textContent = "";
    const icon = el("span", { className: "nav-icon", "aria-hidden": "true", text: link.dataset.route === "chat" ? "◌" : link.dataset.route === "overview" ? "▦" : link.dataset.route === "users" ? "◉" : link.dataset.route === "searches" ? "⌕" : link.dataset.route === "playlists" ? "▤" : "⚙" });
    link.append(icon, document.createTextNode(t(link.dataset.route)));
  });
  document.getElementById("new-chat").textContent = `＋ ${t("newChat")}`;
  const discordButton = document.getElementById("create-discord-post");
  const discordIcon = el("span", { className: "discord-button-icon", "aria-hidden": "true" });
  discordButton.replaceChildren(
    discordIcon,
    document.createTextNode(t("discordShortcut")),
  );
  if (state.route === "discord") discordButton.setAttribute("aria-current", "page");
  else discordButton.removeAttribute("aria-current");
  document.getElementById("page-title").textContent = t(state.route);
  document.querySelectorAll(".nav-link").forEach((link) => {
    if (!routeNames.includes(link.dataset.route)) return;
    if (link.dataset.route === state.route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

export function createNewConversation() {
  state.abortController?.abort();
  state.abortController = null;
  state.conversations = [];
  state.activeConversationId = null;
  updateSidebar();
  window.location.hash = "chat";
  document.dispatchEvent(new CustomEvent("frame:route"));
  closeSidebar();
}

export function setSidebarOpen(isOpen) {
  const sidebar = document.getElementById("sidebar");
  const scrim = document.getElementById("sidebar-scrim");
  const openButton = document.getElementById("open-sidebar");
  const closeButton = document.getElementById("close-sidebar");
  sidebar.classList.toggle("is-open", isOpen);
  scrim.classList.toggle("is-open", isOpen);
  scrim.setAttribute("aria-hidden", String(!isOpen));
  openButton.setAttribute("aria-expanded", String(isOpen));
  if (isOpen) closeButton.focus();
  else openButton.focus();
}

export function closeSidebar() {
  setSidebarOpen(false);
}

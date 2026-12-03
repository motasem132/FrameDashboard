import { config } from "./config.js";
import { state, persistState } from "./state.js";
import { renderRoute } from "./router.js";
import { createNewConversation, closeSidebar, setSidebarOpen, updateSidebar } from "./ui/sidebar.js";
import { setLanguage, t } from "./utils/i18n.js";
import { toast } from "./ui/toast.js";

const shell = document.getElementById("dashboard-shell");

async function enterDashboard() {
  shell.hidden = false;
  document.documentElement.dataset.theme = state.theme;
  setLanguage(state.locale);
  document.getElementById("mode-badge").textContent = t("sampleDataBadge");
  document.getElementById("mode-badge").hidden = false;
  updateSidebar();
  await renderRoute(routeCallbacks);
}

function handleLanguageChange() {
  setLanguage(state.locale);
  document.getElementById("mode-badge").textContent = t("sampleDataBadge");
  updateSidebar();
  renderRoute(routeCallbacks);
}

const routeCallbacks = { onLanguageChange: handleLanguageChange };

document.querySelectorAll(".brand-mark").forEach((image) => {
  image.addEventListener("error", () => { image.hidden = true; });
});

document.getElementById("new-chat").addEventListener("click", createNewConversation);
document.getElementById("create-discord-post").addEventListener("click", () => {
  window.location.hash = "discord";
  closeSidebar();
});
document.getElementById("theme-toggle").addEventListener("click", () => {
  state.theme = state.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = state.theme;
  persistState();
});
document.getElementById("open-sidebar").addEventListener("click", () => setSidebarOpen(true));
document.getElementById("close-sidebar").addEventListener("click", closeSidebar);
document.getElementById("sidebar-scrim").addEventListener("click", closeSidebar);
document.querySelector(".brand")?.addEventListener("click", closeSidebar);
document.querySelectorAll(".nav-link").forEach((link) => link.addEventListener("click", closeSidebar));
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && document.getElementById("sidebar").classList.contains("is-open")) closeSidebar();
});
window.addEventListener("hashchange", () => renderRoute(routeCallbacks));
document.addEventListener("frame:route", () => renderRoute(routeCallbacks));

document.title = config.APP_NAME;
enterDashboard().catch((error) => toast(error.message || "Could not start the dashboard.", "error"));

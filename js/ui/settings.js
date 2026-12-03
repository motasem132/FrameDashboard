import { state, persistState } from "../state.js";
import { el } from "../utils/dom.js";
import { t } from "../utils/i18n.js";
import { toast } from "./toast.js";

function encodeAdminKey(adminKey) {
  const bytes = new TextEncoder().encode(adminKey);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function requestDiscord(action, payload, adminKey) {
  const response = await fetch("/api/discord", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${encodeAdminKey(adminKey)}`,
    },
    body: JSON.stringify({ action, ...payload }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Discord request failed.");
  return result;
}

function labeledField(labelText, field, hint) {
  const group = el("label", { className: "discord-field" });
  group.append(el("span", { className: "discord-label", text: labelText }), field);
  if (hint) group.append(el("span", { className: "muted discord-hint", text: hint }));
  return group;
}

function createDiscordSection() {
  const section = el("section", { className: "settings-card discord-card" });
  section.append(
    el("h2", { text: t("discordTitle") }),
    el("p", { className: "muted", text: t("discordDescription") }),
  );

  const mode = el("select", { className: "field discord-input", "aria-label": t("discordModeLabel") });
  mode.append(
    el("option", { value: "announcement", text: t("discordModeAnnouncement") }),
    el("option", { value: "poll", text: t("discordModePoll") }),
  );
  section.append(labeledField(t("discordModeLabel"), mode));

  const adminKey = el("input", {
    className: "field discord-input",
    type: "password",
    placeholder: t("discordKeyPlaceholder"),
    autocomplete: "new-password",
    "aria-label": t("discordKeyLabel"),
  });
  adminKey.autocomplete = "new-password";
  adminKey.required = true;
  section.append(labeledField(t("discordKeyLabel"), adminKey, t("discordKeyHint")));

  const changes = el("textarea", {
    className: "field discord-textarea",
    rows: "5",
    placeholder: t("discordChangesPlaceholder"),
    "aria-label": t("discordChangesLabel"),
    dir: "auto",
  });
  changes.maxLength = 6000;
  changes.required = true;
  const changesField = labeledField(t("discordChangesLabel"), changes);
  const changesLabel = changesField.firstElementChild;
  section.append(changesField);

  const generate = el("button", { className: "button button-primary", type: "button", text: t("discordGenerate") });
  const status = el("p", { className: "muted discord-status", role: "status", "aria-live": "polite" });
  const draftPanel = el("div", { className: "discord-draft", hidden: true });
  const draft = el("textarea", {
    className: "field discord-textarea discord-preview",
    rows: "8",
    "aria-label": t("discordPreviewLabel"),
    dir: "auto",
  });
  draft.maxLength = 2000;
  const feedback = el("textarea", {
    className: "field discord-textarea",
    rows: "3",
    placeholder: t("discordRevisionPlaceholder"),
    "aria-label": t("discordRevisionLabel"),
    dir: "auto",
  });
  feedback.maxLength = 2000;
  const revise = el("button", { className: "button button-secondary", type: "button", text: t("discordRevise") });
  const publish = el("button", { className: "button button-primary", type: "button", text: t("discordPublish") });
  const discard = el("button", { className: "button button-secondary", type: "button", text: t("discordReject") });
  const draftActions = el("div", { className: "discord-actions" });
  draftActions.append(revise, discard, publish);
  draftPanel.append(
    el("h3", { text: t("discordPreviewTitle") }),
    el("p", { className: "muted", text: t("discordPreviewHint") }),
    labeledField(t("discordPreviewLabel"), draft),
    labeledField(t("discordRevisionLabel"), feedback),
    draftActions,
  );

  const pollQuestion = el("input", {
    className: "field discord-input",
    type: "text",
    "aria-label": t("discordPollQuestion"),
    dir: "auto",
  });
  pollQuestion.maxLength = 300;
  pollQuestion.required = true;
  const pollAnswers = el("textarea", {
    className: "field discord-textarea",
    rows: "5",
    "aria-label": t("discordPollAnswers"),
    placeholder: t("discordPollAnswersPlaceholder"),
    dir: "auto",
  });
  pollAnswers.maxLength = 600;
  pollAnswers.required = true;
  const pollDuration = el("input", {
    className: "field discord-input",
    type: "number",
    value: "24",
    "aria-label": t("discordPollDuration"),
  });
  pollDuration.min = "1";
  pollDuration.max = "768";
  pollDuration.required = true;
  const pollMultiselect = el("input", {
    type: "checkbox",
    "aria-label": t("discordPollMultiselect"),
  });
  const pollMultiselectField = el("label", { className: "discord-checkbox-field" });
  pollMultiselectField.append(pollMultiselect, el("span", { text: t("discordPollMultiselect") }));
  const pollFeedback = el("textarea", {
    className: "field discord-textarea",
    rows: "3",
    placeholder: t("discordRevisionPlaceholder"),
    "aria-label": t("discordRevisionLabel"),
    dir: "auto",
  });
  pollFeedback.maxLength = 2000;
  const revisePoll = el("button", { className: "button button-secondary", type: "button", text: t("discordRevise") });
  const publishPoll = el("button", { className: "button button-primary", type: "button", text: t("discordPollPublish") });
  const discardPoll = el("button", { className: "button button-secondary", type: "button", text: t("discordReject") });
  const pollActions = el("div", { className: "discord-actions" });
  pollActions.append(revisePoll, discardPoll, publishPoll);
  const pollPanel = el("div", { className: "discord-draft", hidden: true });
  pollPanel.append(
    el("h3", { text: t("discordPollPreviewTitle") }),
    el("p", { className: "muted", text: t("discordPreviewHint") }),
    labeledField(t("discordPollQuestion"), pollQuestion),
    labeledField(t("discordPollAnswers"), pollAnswers, t("discordPollAnswersHint")),
    labeledField(t("discordPollDuration"), pollDuration, t("discordPollDurationHint")),
    pollMultiselectField,
    labeledField(t("discordRevisionLabel"), pollFeedback),
    pollActions,
  );

  let hasAnnouncementDraft = false;
  let hasPollDraft = false;
  function updateMode() {
    const isPoll = mode.value === "poll";
    const topicLabel = t(isPoll ? "discordPollTopicLabel" : "discordChangesLabel");
    changesLabel.textContent = topicLabel;
    changes.setAttribute("aria-label", topicLabel);
    changes.placeholder = t(isPoll ? "discordPollTopicPlaceholder" : "discordChangesPlaceholder");
    generate.textContent = t(isPoll ? "discordPollGenerate" : "discordGenerate");
    draftPanel.hidden = isPoll || !hasAnnouncementDraft;
    pollPanel.hidden = !isPoll || !hasPollDraft;
  }

  let busy = false;
  function setBusy(value) {
    busy = value;
    mode.disabled = value;
    adminKey.disabled = value;
    changes.disabled = value;
    generate.disabled = value;
    draft.disabled = value;
    feedback.disabled = value;
    revise.disabled = value;
    publish.disabled = value;
    discard.disabled = value;
    pollQuestion.disabled = value;
    pollAnswers.disabled = value;
    pollDuration.disabled = value;
    pollMultiselect.disabled = value;
    pollFeedback.disabled = value;
    revisePoll.disabled = value;
    publishPoll.disabled = value;
    discardPoll.disabled = value;
    if (value) status.textContent = t("discordWorking");
  }
  async function run(action, payload, onSuccess) {
    if (busy) return;
    const key = adminKey.value.trim();
    if (!key) {
      toast(t("discordKeyRequired"), "error");
      adminKey.focus();
      return;
    }
    setBusy(true);
    try {
      const result = await requestDiscord(action, payload, key);
      onSuccess(result);
    } catch (error) {
      status.textContent = error.message;
      toast(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  generate.addEventListener("click", () => {
    if (!changes.reportValidity()) return;
    if (mode.value === "poll") {
      run("generatePoll", { topic: changes.value }, ({ poll }) => {
        pollQuestion.value = poll.question;
        pollAnswers.value = poll.answers.join("\n");
        pollDuration.value = "24";
        pollMultiselect.checked = false;
        pollFeedback.value = "";
        hasPollDraft = true;
        updateMode();
        status.textContent = t("discordPollDraftReady");
      });
    } else {
      run("generate", { changes: changes.value }, ({ message }) => {
        draft.value = message;
        feedback.value = "";
        hasAnnouncementDraft = true;
        updateMode();
        status.textContent = t("discordDraftReady");
      });
    }
  });
  revise.addEventListener("click", () => {
    if (!draft.value.trim() || !feedback.value.trim()) {
      toast(t("discordRevisionRequired"), "error");
      return;
    }
    run("revise", { message: draft.value, feedback: feedback.value }, ({ message }) => {
      draft.value = message;
      feedback.value = "";
      status.textContent = t("discordDraftReady");
    });
  });
  revisePoll.addEventListener("click", () => {
    const answers = pollAnswers.value.split(/\r?\n/).map((answer) => answer.trim()).filter(Boolean);
    if (!pollQuestion.value.trim() || answers.length < 2 || answers.length > 10 || !pollFeedback.value.trim()) {
      toast(t("discordPollRevisionRequired"), "error");
      return;
    }
    run("revisePoll", {
      question: pollQuestion.value,
      answers,
      feedback: pollFeedback.value,
    }, ({ poll }) => {
      pollQuestion.value = poll.question;
      pollAnswers.value = poll.answers.join("\n");
      pollFeedback.value = "";
      status.textContent = t("discordPollDraftReady");
    });
  });
  discard.addEventListener("click", () => {
    draft.value = "";
    feedback.value = "";
    hasAnnouncementDraft = false;
    updateMode();
    status.textContent = t("discordDraftDiscarded");
  });
  discardPoll.addEventListener("click", () => {
    pollQuestion.value = "";
    pollAnswers.value = "";
    pollFeedback.value = "";
    hasPollDraft = false;
    updateMode();
    status.textContent = t("discordDraftDiscarded");
  });
  publish.addEventListener("click", () => {
    if (!draft.value.trim() || draft.value.length > 2000) {
      toast(t("discordDraftInvalid"), "error");
      return;
    }
    run("publish", { message: draft.value }, () => {
      draft.value = "";
      feedback.value = "";
      hasAnnouncementDraft = false;
      updateMode();
      status.textContent = t("discordPublished");
    });
  });
  publishPoll.addEventListener("click", () => {
    const answers = pollAnswers.value.split(/\r?\n/).map((answer) => answer.trim()).filter(Boolean);
    if (
      !pollQuestion.reportValidity()
      || !pollDuration.reportValidity()
      || answers.length < 2
      || answers.length > 10
      || answers.some((answer) => !answer || answer.length > 55)
    ) {
      toast(t("discordPollInvalid"), "error");
      return;
    }
    run("publishPoll", {
      question: pollQuestion.value,
      answers,
      duration: Number(pollDuration.value),
      allowMultiselect: pollMultiselect.checked,
    }, () => {
      pollQuestion.value = "";
      pollAnswers.value = "";
      pollFeedback.value = "";
      hasPollDraft = false;
      updateMode();
      status.textContent = t("discordPollPublished");
    });
  });

  mode.addEventListener("change", updateMode);
  section.append(generate, draftPanel, pollPanel, status);
  return section;
}

export function showSettings(container, callbacks) {
  const page = el("div", { className: "content-page settings-page" });
  const header = el("div", { className: "page-heading" });
  header.append(el("div", {}, [
    el("div", { className: "eyebrow", text: "FRAME / PREFERENCES" }),
    el("h1", { text: t("settings") }),
    el("p", { text: t("settingsSubtitle") }),
  ]));
  page.append(header);
  const section = el("section", { className: "settings-card" });
  section.append(el("h2", { text: t("appearance") }), el("p", { className: "muted", text: t("themeDescription") }));
  const theme = el("select", { className: "field", "aria-label": "Theme" });
  [["dark", t("themeDark")], ["light", t("themeLight")], ["system", t("themeSystem")]].forEach(([value, label]) => theme.append(el("option", { value, text: label })));
  theme.value = state.theme;
  theme.addEventListener("change", () => {
    state.theme = theme.value;
    document.documentElement.dataset.theme = state.theme;
    persistState();
  });
  section.append(theme);
  const languageRow = el("div", { className: "settings-row" });
  languageRow.append(el("div", {}, [el("strong", { text: t("language") }), el("p", { className: "muted", text: t("languageDescription") })]));
  const language = el("select", { className: "field", "aria-label": "Language" });
  [["en", "English"], ["ar", "العربية"]].forEach(([value, label]) => language.append(el("option", { value, text: label })));
  language.value = state.locale;
  language.addEventListener("change", () => { state.locale = language.value; persistState(); callbacks.onLanguageChange(); });
  languageRow.append(language);
  section.append(languageRow);
  page.append(section, createDiscordSection());
  container.replaceChildren(page);
}

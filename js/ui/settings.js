import { state, persistState } from "../state.js";
import { el } from "../utils/dom.js";
import { t } from "../utils/i18n.js";
import { toast } from "./toast.js";
import { requestDiscord } from "../discord/client.js";

function labeledField(labelText, field, hint) {
  const group = el("label", { className: "discord-field" });
  group.append(el("span", { className: "discord-label", text: labelText }), field);
  if (hint) group.append(el("span", { className: "muted discord-hint", text: hint }));
  return group;
}

function discordModeOption(value, title, description, icon) {
  const option = el("label", { className: "discord-mode-option" });
  const radio = el("input", { type: "radio", value });
  radio.name = "discord-post-type";
  radio.checked = value === "announcement";
  const copy = el("span", { className: "discord-mode-copy" });
  copy.append(
    el("span", { className: "discord-mode-title", text: title }),
    el("span", { className: "discord-mode-description", text: description }),
  );
  option.append(
    el("span", { className: "discord-mode-icon", "aria-hidden": "true", text: icon }),
    copy,
    radio,
  );
  return { option, radio };
}

function createDiscordSection() {
  const section = el("section", { className: "settings-card discord-card" });
  const sectionTitle = el("h2", { text: t("discordTitle") });
  const sectionDescription = el("p", { className: "muted", text: t("discordDescription") });
  section.append(sectionTitle, sectionDescription);

  const modeGroup = el("fieldset", { className: "discord-mode-group" });
  const modeOptions = el("div", { className: "discord-mode-options" });
  const announcementMode = discordModeOption(
    "announcement",
    t("discordModeAnnouncement"),
    t("discordModeAnnouncementHint"),
    "✦",
  );
  const pollMode = discordModeOption(
    "poll",
    t("discordModePoll"),
    t("discordModePollHint"),
    "◉",
  );
  modeOptions.append(announcementMode.option, pollMode.option);
  modeGroup.append(
    el("legend", { className: "discord-label", text: t("discordModeLabel") }),
    modeOptions,
  );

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
  const generateRow = el("div", { className: "discord-generate-row" });
  generateRow.append(
    el("p", { className: "muted discord-submit-note", text: t("discordPreviewHint") }),
    generate,
  );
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
    const isPoll = pollMode.radio.checked;
    announcementMode.option.classList.toggle("is-selected", !isPoll);
    pollMode.option.classList.toggle("is-selected", isPoll);
    sectionTitle.textContent = t(isPoll ? "discordPollTitle" : "discordTitle");
    sectionDescription.textContent = t(isPoll ? "discordPollDescription" : "discordDescription");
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
    announcementMode.radio.disabled = value;
    pollMode.radio.disabled = value;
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
    setBusy(true);
    try {
      const result = await requestDiscord(action, payload);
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
    if (pollMode.radio.checked) {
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

  modeGroup.addEventListener("change", updateMode);
  updateMode();
  section.append(modeGroup, changesField, generateRow, draftPanel, pollPanel, status);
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
  page.append(section);
  container.replaceChildren(page);
}

export function showDiscordComposer(container) {
  const page = el("div", { className: "content-page settings-page discord-page" });
  const header = el("div", { className: "page-heading discord-page-heading" });
  const headingCopy = el("div", {}, [
    el("div", { className: "eyebrow", text: "FRAME / DISCORD" }),
    el("h1", { text: t("discordRoute") }),
    el("p", { text: t("discordRouteSubtitle") }),
  ]);
  const reviewNote = el("div", { className: "discord-review-note" });
  reviewNote.append(
    el("span", { className: "discord-review-check", "aria-hidden": "true", text: "✓" }),
    el("span", { text: t("discordReviewBadge") }),
  );
  header.append(headingCopy, reviewNote);
  page.append(header, createDiscordSection());
  container.replaceChildren(page);
}

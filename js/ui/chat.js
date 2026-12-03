import { state, currentConversation, persistState } from "../state.js";
import { el } from "../utils/dom.js";
import { t, detectLanguage } from "../utils/i18n.js";
import { renderMarkdown } from "./markdown.js";
import { createComposer } from "./composer.js";
import { createResultCard } from "./table.js";
import { callAiAgent } from "../agent/agentClient.js";
import { streamDemo } from "../agent/demoAgent.js";
import { updateSidebar } from "./sidebar.js";
import { toast } from "./toast.js";
import { config } from "../config.js";
import { getDiscordAdminKey, requestDiscord, setDiscordAdminKey } from "../discord/client.js";

function detectDiscordIntent(text) {
  const taskVerb = /\b(?:create|make|draft|write|prepare|post|publish|upload|want|need)\b|اعمل|اعملي|يعمل|تعمل|جهز|جهزلي|يجهز|خليه|خلّيه|اكتب|أنشئ|انشئ|انشاء|عايز|عاوزه|محتاج|اريد|أريد|ارفع|انشر|حط|نزّل|نزل/i.test(text);
  if (!taskVerb) return null;
  if (/\b(?:poll|vote|voting)\b|تصويت|استطلاع/i.test(text)) return "poll";
  if (/\b(?:announcement|announce|release notes|changelog)\b|إعلان|اعلان|أنونسمنت|انونسمنت/i.test(text)) return "announcement";
  return null;
}

function isDiscordRevisionRequest(text) {
  return /\b(?:revise|change|edit|shorten|rewrite|add|remove|update)\b|\bmake it\b|خلي|خلّ|عدل|عدّل|غيّر|غير|اختصر|زوّد|زود|ضيف|أضف|احذف|بدّل|بدل|صياغة/i.test(text);
}

function findPendingDiscordDraft(conversation) {
  return [...conversation.messages].reverse()
    .map((message) => message.discordDraft)
    .find((draft) => draft?.status === "draft");
}

function discordField(labelText, field) {
  const label = el("label", { className: "discord-chat-field" });
  label.append(el("span", { className: "discord-label", text: labelText }), field);
  return label;
}

function refreshVisibleChat() {
  if (state.route !== "chat") return;
  const view = document.getElementById("page-view");
  if (!view) return;
  currentComposer = showChat(view).composer;
}

function createDiscordDraftCard(draft) {
  const card = el("section", { className: "discord-chat-card" });
  const isPoll = draft.kind === "poll";
  card.append(el("h3", { text: t(isPoll ? "discordPollPreviewTitle" : "discordPreviewTitle") }));

  if (draft.status === "published" || draft.status === "rejected") {
    card.append(el("p", { className: "muted", text: t(draft.status === "rejected"
      ? "chatDiscordRejected"
      : isPoll ? "chatDiscordPollPublished" : "chatDiscordPublished") }));
    return card;
  }

  if (draft.busy || draft.status === "generating") {
    card.append(el("p", { className: "muted", text: t("chatDiscordWorking") }));
    return card;
  }

  const adminKey = el("input", {
    className: "field discord-chat-input",
    type: "password",
    placeholder: t("discordKeyPlaceholder"),
    autocomplete: "new-password",
    "aria-label": t("discordKeyLabel"),
  });
  adminKey.value = getDiscordAdminKey();
  adminKey.addEventListener("input", () => setDiscordAdminKey(adminKey.value));
  card.append(discordField(t("discordKeyLabel"), adminKey));

  if (draft.error) card.append(el("p", { className: "discord-chat-error", role: "alert", text: draft.error }));
  if (draft.status === "awaiting-key") {
    card.append(el("p", { className: "muted", text: t("chatDiscordNeedsKey") }));
    const generate = el("button", {
      className: "button button-primary",
      type: "button",
      text: t(isPoll ? "discordPollGenerate" : "discordGenerate"),
    });
    generate.addEventListener("click", () => performDiscordDraftAction(draft, "generate"));
    card.append(generate);
    return card;
  }

  card.append(el("p", { className: "muted", text: t(isPoll ? "discordPollDraftReady" : "discordDraftReady") }));
  const feedback = el("textarea", {
    className: "field discord-chat-textarea",
    rows: "3",
    placeholder: t("discordRevisionPlaceholder"),
    "aria-label": t("discordRevisionLabel"),
    dir: "auto",
  });
  feedback.maxLength = 2000;

  let fields;
  if (isPoll) {
    const question = el("input", {
      className: "field discord-chat-input",
      type: "text",
      "aria-label": t("discordPollQuestion"),
      dir: "auto",
    });
    question.value = draft.question || "";
    question.maxLength = 300;
    question.addEventListener("input", () => { draft.question = question.value; });
    const answers = el("textarea", {
      className: "field discord-chat-textarea",
      rows: "5",
      placeholder: t("discordPollAnswersPlaceholder"),
      "aria-label": t("discordPollAnswers"),
      dir: "auto",
    });
    answers.value = (draft.answers || []).join("\n");
    answers.maxLength = 600;
    answers.addEventListener("input", () => {
      draft.answers = answers.value.split(/\r?\n/).map((answer) => answer.trim()).filter(Boolean);
    });
    const duration = el("input", {
      className: "field discord-chat-input",
      type: "number",
      value: String(draft.duration || 24),
      "aria-label": t("discordPollDuration"),
    });
    duration.min = "1";
    duration.max = "768";
    duration.addEventListener("input", () => { draft.duration = Number(duration.value); });
    const multiselect = el("input", { type: "checkbox", "aria-label": t("discordPollMultiselect") });
    multiselect.checked = Boolean(draft.allowMultiselect);
    multiselect.addEventListener("change", () => { draft.allowMultiselect = multiselect.checked; });
    const multiselectLabel = el("label", { className: "discord-chat-checkbox" });
    multiselectLabel.append(multiselect, el("span", { text: t("discordPollMultiselect") }));
    fields = [
      discordField(t("discordPollQuestion"), question),
      discordField(t("discordPollAnswers"), answers),
      discordField(t("discordPollDuration"), duration),
      multiselectLabel,
    ];
  } else {
    const message = el("textarea", {
      className: "field discord-chat-textarea",
      rows: "7",
      "aria-label": t("discordPreviewLabel"),
      dir: "auto",
    });
    message.value = draft.message || "";
    message.maxLength = 2000;
    message.addEventListener("input", () => { draft.message = message.value; });
    fields = [discordField(t("discordPreviewLabel"), message)];
  }
  fields.forEach((field) => card.append(field));
  card.append(discordField(t("discordRevisionLabel"), feedback));

  const actions = el("div", { className: "discord-chat-actions" });
  const revise = el("button", { className: "button button-secondary", type: "button", text: t("discordRevise") });
  revise.addEventListener("click", () => {
    performDiscordDraftAction(draft, "revise", {
      feedback: feedback.value,
      question: draft.question,
      answers: draft.answers,
      message: draft.message,
    });
  });
  const reject = el("button", { className: "button button-secondary", type: "button", text: t("discordReject") });
  reject.addEventListener("click", () => performDiscordDraftAction(draft, "reject"));
  const publish = el("button", {
    className: "button button-primary",
    type: "button",
    text: t(isPoll ? "discordPollPublish" : "discordPublish"),
  });
  publish.addEventListener("click", () => performDiscordDraftAction(draft, "publish", {
    question: draft.question,
    answers: draft.answers,
    duration: draft.duration,
    allowMultiselect: draft.allowMultiselect,
    message: draft.message,
  }));
  actions.append(revise, reject, publish);
  card.append(actions);
  return card;
}

async function performDiscordDraftAction(draft, action, values = {}) {
  if (draft.busy) return;
  if (action === "reject") {
    draft.status = "rejected";
    refreshVisibleChat();
    return;
  }
  const adminKey = getDiscordAdminKey();
  if (!adminKey) {
    toast(t("discordKeyRequired"), "error");
    return;
  }
  if (action === "revise" && !values.feedback.trim()) {
    toast(t("discordRevisionRequired"), "error");
    return;
  }
  draft.busy = true;
  draft.error = "";
  refreshVisibleChat();
  try {
    const isPoll = draft.kind === "poll";
    if (action === "generate") {
      const result = await requestDiscord(
        isPoll ? "generatePoll" : "generate",
        isPoll ? { topic: draft.source } : { changes: draft.source },
      );
      if (isPoll) Object.assign(draft, result.poll, { duration: 24, allowMultiselect: false });
      else draft.message = result.message;
      draft.status = "draft";
    } else if (action === "revise") {
      const result = await requestDiscord(isPoll ? "revisePoll" : "revise", isPoll
        ? { question: values.question, answers: values.answers, feedback: values.feedback }
        : { message: values.message, feedback: values.feedback });
      if (isPoll) Object.assign(draft, result.poll);
      else draft.message = result.message;
    } else {
      await requestDiscord(isPoll ? "publishPoll" : "publish", isPoll
        ? {
          question: values.question,
          answers: values.answers,
          duration: values.duration,
          allowMultiselect: values.allowMultiselect,
        }
        : { message: values.message });
      draft.status = "published";
    }
  } catch (error) {
    draft.error = error.message;
    if (action === "generate") draft.status = "awaiting-key";
    toast(error.message, "error");
  } finally {
    draft.busy = false;
    refreshVisibleChat();
  }
}

function messageNode(message, index, actions = true) {
  const isUser = message.role === "user";
  const article = el("article", { className: `message ${isUser ? "message-user" : "message-assistant"}`, dir: "auto" });
  const content = el("div", { className: "message-content" });
  if (message.streaming) content.classList.add("stream-cursor");
  content.innerHTML = isUser ? renderMarkdown(message.content) : renderMarkdown(message.content || "");
  article.append(content);
  if (message.result && !isUser) article.append(createResultCard(message.result));
  if (message.discordDraft && !isUser) article.append(createDiscordDraftCard(message.discordDraft));
  if (message.steps?.length && !isUser) {
    for (const step of message.steps) article.append(el("div", { className: "tool-step", text: step }));
  }
  if (actions && !isUser && !message.discordDraft && !message.streaming && message.content) {
    const controls = el("div", { className: "message-actions" });
    const copy = el("button", { className: "icon-button", type: "button", title: "Copy response", "aria-label": "Copy response", text: "▢" });
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(message.content); toast("Copied to clipboard."); }
      catch { toast("Clipboard access is unavailable.", "error"); }
    });
    controls.append(copy);
    const messageId = getPinMessageId(message);
    const alreadyPinned = state.pinnedAnswers.some((item) => item.messageId === messageId);
    const pin = el("button", {
      className: "icon-button", type: "button",
      title: t(alreadyPinned ? "alreadyPinned" : "pinAnswer"),
      "aria-label": t(alreadyPinned ? "alreadyPinned" : "pinAnswer"),
      disabled: alreadyPinned,
      text: alreadyPinned ? "✓" : "⌖",
    });
    pin.addEventListener("click", () => {
      if (pinAnswer(message)) {
        pin.disabled = true;
        pin.textContent = "✓";
        pin.title = t("alreadyPinned");
        pin.setAttribute("aria-label", t("alreadyPinned"));
      }
    });
    controls.append(pin);
    const regenerate = el("button", { className: "icon-button", type: "button", title: "Regenerate response", "aria-label": "Regenerate response", text: "↻" });
    regenerate.addEventListener("click", () => regenerateAnswer(index));
    controls.append(regenerate);
    article.append(controls);
  }
  return article;
}

function getPinMessageId(message) {
  if (!message.pinId) message.pinId = crypto.randomUUID();
  return message.pinId;
}

function pinAnswer(message) {
  const messageId = getPinMessageId(message);
  if (state.pinnedAnswers.some((item) => item.messageId === messageId)) return false;
  const item = { id: crypto.randomUUID(), messageId, text: message.content, result: message.result, pinnedAt: Date.now() };
  state.pinnedAnswers.unshift(item);
  persistState();
  toast(t("answerPinned"));
  return true;
}

function renderChat(container) {
  const conversation = currentConversation();
  const page = el("div", { className: "chat-page" });
  const scroll = el("div", { className: "chat-scroll" });
  if (!conversation || conversation.messages.length === 0) {
    const standaloneAi = config.AI_BACKEND === "vercel";
    const welcome = el("section", { className: "chat-welcome" });
    ["tl", "tr", "bl", "br"].forEach((pos) => welcome.append(el("span", { className: `frame-corner frame-corner-${pos}`, "aria-hidden": "true" })));
    const badge = el("div", { className: "eyebrow" });
    badge.append(el("span", { className: "badge-dot", "aria-hidden": "true" }), document.createTextNode("FRAME / INSIGHTS"));
    welcome.append(badge);
    welcome.append(el("h1", { className: "display", text: t("greeting") }));
    welcome.append(el("p", { text: t(standaloneAi ? "standaloneGreetingSub" : "greetingSub") }));
    if (standaloneAi) {
      welcome.append(el("p", { className: "muted", text: t("standaloneAiNote") }));
    }
    const suggestions = el("div", { className: "suggestion-grid" });
    t(standaloneAi ? "standaloneSuggestions" : "suggestions").forEach((question, index) => {
      const button = el("button", { className: "suggestion", type: "button" });
      const categories = standaloneAi
        ? t("standaloneCategories")
        : document.documentElement.lang === "ar"
          ? ["اتجاهات البحث", "النمو", "جودة المحتوى", "التفاعل"]
          : ["SEARCH TRENDS", "GROWTH", "CONTENT QUALITY", "ENGAGEMENT"];
      button.append(el("span", { text: categories[index] || "INSIGHTS" }), document.createTextNode(question));
      button.addEventListener("click", () => sendQuestion(question));
      suggestions.append(button);
    });
    welcome.append(suggestions);
    scroll.append(welcome);
  } else {
    const messages = el("div", { className: "chat-messages" });
    conversation.messages.forEach((message, index) => messages.append(messageNode(message, index)));
    scroll.append(messages);
  }
  const composer = createComposer({ onSend: sendQuestion, onStop: stopGeneration });
  page.append(scroll, composer.element);
  container.replaceChildren(page);
  if (conversation?.messages.length) scroll.scrollTop = scroll.scrollHeight;
  return { page, composer };
}

let currentComposer;
let currentStreamMessage;
let currentStreamNode;

export function showChat(container) {
  const rendered = renderChat(container);
  currentComposer = rendered.composer;
  return rendered;
}

async function sendQuestion(question, reuseQuestion = false) {
  if (state.abortController) return;
  if (!currentConversation()) {
    const conversation = { id: crypto.randomUUID(), title: question.slice(0, 48), messages: [], updatedAt: Date.now() };
    state.conversations = [conversation];
    state.activeConversationId = conversation.id;
  }
  const conversation = currentConversation();
  if (conversation.messages.length === 0 || conversation.title === "New conversation") conversation.title = question.slice(0, 48);
  const discordIntent = detectDiscordIntent(question);
  const pendingDraft = discordIntent ? null : findPendingDiscordDraft(conversation);
  const isDraftRevision = pendingDraft && isDiscordRevisionRequest(question);
  if (!reuseQuestion) conversation.messages.push({ role: "user", content: question, language: detectLanguage(question) });
  const assistantMessage = { role: "assistant", content: "", streaming: true, steps: [], result: null };
  if (discordIntent) {
    assistantMessage.discordDraft = {
      kind: discordIntent,
      source: question,
      status: getDiscordAdminKey() ? "generating" : "awaiting-key",
      duration: 24,
      allowMultiselect: false,
    };
  }
  conversation.messages.push(assistantMessage);
  conversation.updatedAt = Date.now();
  persistState();
  updateSidebar();

  const pageView = document.getElementById("page-view");
  const rendered = showChat(pageView);
  currentComposer = rendered.composer;
  currentComposer.setBusy(true);
  currentStreamMessage = assistantMessage;
  currentStreamNode = pageView.querySelector(".chat-messages > .message:last-child");
  state.abortController = new AbortController();
  const onEvent = (event) => {
    if (event.type === "step") assistantMessage.steps.push(event.label);
    if (event.type === "delta") assistantMessage.content += event.text;
    if (event.type === "final") {
      assistantMessage.content = event.text || assistantMessage.content;
      assistantMessage.result = { rows: event.rows || [], chart: event.chart || null };
    }
    refreshCurrentMessage(pageView, conversation);
  };
  try {
    if (discordIntent) {
      const draft = assistantMessage.discordDraft;
      if (draft.status === "awaiting-key") {
        assistantMessage.content = t("chatDiscordNeedsKey");
      } else {
        assistantMessage.content = t("chatDiscordPreparing");
        const result = await requestDiscord(
          discordIntent === "poll" ? "generatePoll" : "generate",
          discordIntent === "poll" ? { topic: question } : { changes: question },
          getDiscordAdminKey(),
          state.abortController.signal,
        );
        if (discordIntent === "poll") Object.assign(draft, result.poll);
        else draft.message = result.message;
        draft.status = "draft";
      }
    } else if (isDraftRevision) {
      if (!getDiscordAdminKey()) {
        assistantMessage.content = t("chatDiscordNeedKeyToRevise");
      } else {
        assistantMessage.content = t("chatDiscordWorking");
        const result = await requestDiscord(
          pendingDraft.kind === "poll" ? "revisePoll" : "revise",
          pendingDraft.kind === "poll"
            ? {
              question: pendingDraft.question,
              answers: pendingDraft.answers,
              feedback: question,
            }
            : { message: pendingDraft.message, feedback: question },
          getDiscordAdminKey(),
          state.abortController.signal,
        );
        if (pendingDraft.kind === "poll") Object.assign(pendingDraft, result.poll);
        else pendingDraft.message = result.message;
        pendingDraft.error = "";
        assistantMessage.content = t("chatDiscordRevised");
      }
    } else if (config.AI_BACKEND === "vercel") {
      await callAiAgent(question, { signal: state.abortController.signal, onEvent });
    } else {
      await streamDemo(question, onEvent, state.abortController.signal);
    }
  } catch (error) {
    if (assistantMessage.discordDraft && assistantMessage.discordDraft.status === "generating") {
      assistantMessage.discordDraft.status = "awaiting-key";
      assistantMessage.discordDraft.error = error.message;
    }
    if (error.name !== "AbortError") {
      assistantMessage.content = assistantMessage.discordDraft
        ? t("chatDiscordGenerateError")
        : assistantMessage.content || `I couldn't complete that request: ${error.message}`;
      if (isDraftRevision) pendingDraft.error = error.message;
      toast(error.message, "error");
    } else if (isDraftRevision) {
      pendingDraft.error = "";
    }
  } finally {
    assistantMessage.streaming = false;
    assistantMessage.steps = [];
    state.abortController = null;
    currentStreamMessage = null;
    currentStreamNode = null;
    persistState();
    showChat(pageView);
    currentComposer?.setBusy(false);
    currentComposer?.focus();
    updateSidebar();
  }
}

function refreshCurrentMessage(pageView, conversation) {
  const messages = pageView.querySelector(".chat-messages");
  if (!messages) return;
  const index = conversation.messages.length - 1;
  const replacement = messageNode(currentStreamMessage, index, false);
  if (currentStreamNode?.isConnected) currentStreamNode.replaceWith(replacement);
  else messages.append(replacement);
  currentStreamNode = replacement;
  const scroll = pageView.querySelector(".chat-scroll");
  if (scroll) scroll.scrollTop = scroll.scrollHeight;
}

function stopGeneration() {
  state.abortController?.abort();
}

async function regenerateAnswer(index) {
  const conversation = currentConversation();
  if (!conversation || state.abortController) return;
  const userMessage = conversation.messages.slice(0, index).reverse().find((message) => message.role === "user");
  if (!userMessage) return;
  conversation.messages.splice(index);
  await sendQuestion(userMessage.content, true);
}


// Mounts Open Agentic Web browser runtime inside TideMark (Origin B).
import { App } from "./script.js";
import { ChatFollow } from "./chat-follow.js";

export class AssistantMount {
  static GREETING =
    "Ask for dawn/dusk golden-hour times, harmonic tide heights, or live Open-Meteo cloud and wind conditions at any NSW coastal station, or seal a SHA-256 almanac certificate.";

  static DIALOGS = {
    seal_sky_almanac: {
      title: "Seal this SHA-256 almanac certificate?",
      sentence: "This appends an immutable Web Crypto SHA-256 sky & tide observation record to this session.",
      confirm: "Seal certificate",
      decline: "Cancel",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      ChatFollow.start(document.querySelector("#agent-app"));
      document.querySelector("#btn-connect-ai")?.addEventListener("click", () => {
        const d = document.querySelector("#ai-settings-drawer");
        if (d) d.open = true;
        const inner = document.querySelector("#agent-app .ns-settings");
        if (inner) inner.open = true;
        document.querySelector("#assistant")?.scrollIntoView({ behavior: "smooth" });
      });
      const syncBtn = () => {
        const needsKey = !booted.engine.mockLLM && !booted.engine.publisherFundedLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo");
        const btn = document.querySelector("#btn-connect-ai");
        const lbl = document.querySelector("#btn-connect-label");
        if (btn) btn.classList.toggle("is-ready", !needsKey);
        if (lbl) lbl.textContent = needsKey ? "Connect AI" : "AI Ready";
        if (!needsKey) {
          const d = document.querySelector("#ai-settings-drawer");
          if (d) d.open = false;
        }
        if (status) status.textContent = needsKey ? "Connect an AI key in settings to chat." : "Connected · Observatory bridge active";
      };
      syncBtn();
      const appEl = document.querySelector("#agent-app");
      if (appEl && typeof MutationObserver !== "undefined") {
        new MutationObserver(syncBtn).observe(appEl, { childList: true, subtree: true, characterData: true });
      }
      if (!(!booted.engine.mockLLM && !booted.engine.publisherFundedLLM && (!booted.engine.byokKey || booted.engine.byokKey === "demo"))) {
        const first = document.querySelector("#ns-msgs .ns-msg.bot");
        if (first) first.textContent = AssistantMount.GREETING;
      }
      return booted.engine;
    } catch (error) {
      if (status) status.textContent = "Runtime offline";
      console.error(error);
      return null;
    }
  }

  static async review(items) {
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(`"${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation.`);
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) throw new Error(content.refusal);
      return new Promise(AssistantMount.openDialog.bind(null, content));
    }
    return AssistantMount.defaultReview(items);
  }

  static dialogContent(item) {
    const check = item.action === "seal_sky_almanac" ? App.page.checkSealCertificate(item.arguments) : { ok: true };
    if (!check.ok) return { refusal: check.reason };
    return {
      ...AssistantMount.DIALOGS[item.action],
      details: {
        Station: check.stationName,
        Date: check.isoDate,
        "Dawn Golden": check.dawnGolden,
        Verdict: check.verdict,
        Note: check.note,
        Version: `v${check.expectedVersion}`,
      },
      exact: `${item.action} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    const h = document.createElement("h2");
    h.textContent = content.title;
    const p = document.createElement("p");
    p.textContent = content.sentence;
    dialog.append(h, p);

    const dl = document.createElement("dl");
    for (const [k, v] of Object.entries(content.details || {})) {
      const dt = document.createElement("dt");
      dt.textContent = k;
      const dd = document.createElement("dd");
      dd.textContent = String(v);
      dl.append(dt, dd);
    }
    dialog.append(dl);

    const exact = document.createElement("details");
    const sum = document.createElement("summary");
    sum.textContent = "Technical details";
    const pre = document.createElement("pre");
    pre.textContent = content.exact;
    exact.append(sum, pre);

    const okBtn = document.createElement("button");
    okBtn.textContent = content.confirm;
    okBtn.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const noBtn = document.createElement("button");
    noBtn.className = "assistant-decline";
    noBtn.textContent = content.decline;
    noBtn.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", () => {
      dialog.remove();
      resolve(dialog.returnValue === "confirm");
    });
    dialog.append(exact, okBtn, noBtn);
    document.body.append(dialog);
    dialog.showModal();
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}

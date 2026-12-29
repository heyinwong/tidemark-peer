export class ChatFollow {
  static start(root) {
    if (!root) return;
    const msgs = root.querySelector("#ns-msgs");
    if (!msgs || typeof MutationObserver === "undefined") return;
    const obs = new MutationObserver(() => { msgs.scrollTop = msgs.scrollHeight; });
    obs.observe(msgs, { childList: true, subtree: true });
  }
}

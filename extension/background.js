// Opens the add form of marks in a small window, as the bookmarklet does, so
// the form, duplicates and tags stay on the server. The extension only adds
// what a bookmarklet cannot: a shortcut, "Save link" on links, and closing the
// window afterwards.

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "link", title: "Save link to marks", contexts: ["link"] });
});

chrome.action.onClicked.addListener((tab) => open(tab.url, tab.title, tab.id));

// Chromium gives no link text, Firefox does.
chrome.contextMenus.onClicked.addListener((info) => open(info.linkUrl, info.linkText ?? "", null));

async function open(url, title, source) {
  const { origin } = await chrome.storage.local.get("origin");
  if (!origin) return chrome.runtime.openOptionsPage();
  const query = new URLSearchParams({ popup: "1", url, title });
  // In session storage, as the background script may be stopped while the form is open.
  opening = chrome.windows
    .create({ url: `${origin}/add?${query}`, type: "popup", width: 480, height: 640 })
    .then((win) => chrome.storage.session.set({ [`popup:${win.tabs[0].id}`]: { source } }));
  await opening;
}

// The form can finish loading before its window is noted above, so the
// listener below waits for that first.
let opening;

chrome.tabs.onUpdated.addListener(async (tabId, change, tab) => {
  if (change.status !== "complete") return;
  await opening?.catch(() => {});
  const key = `popup:${tabId}`;
  const { [key]: popup } = await chrome.storage.session.get(key);
  const { origin } = await chrome.storage.local.get("origin");
  // The window may pass through the Access login on its way to the form.
  if (!popup || !tab.url?.startsWith(`${origin}/`)) return;

  const [{ result: page }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => ({ done: !!document.body.dataset.done, carry: !!document.getElementById("carry") }),
  });
  // Saved, deleted or cancelled: the page cannot always close a window it did not open.
  if (page.done || !["/add", "/save"].includes(new URL(tab.url).pathname)) {
    await chrome.storage.session.remove(key);
    return chrome.windows.remove(tab.windowId).catch(() => {});
  }
  // The server asks for the icon only when it cannot fetch it itself.
  if (page.carry && popup.source !== null) {
    const icon = await pageIcon(popup.source);
    if (icon) await chrome.scripting.executeScript({ target: { tabId }, func: fill, args: [icon] });
  }
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(`popup:${tabId}`));

// Read inside the page being saved, the one place that can reach the icon of a
// site the Worker cannot. The same search as the bookmarklet's.
async function pageIcon(tabId) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: async () => {
        const size = (e) => parseInt(e.getAttribute("sizes")) || (e.rel.includes("apple") ? 180 : 32);
        const named = [...document.querySelectorAll("link[rel~=icon],link[rel^=apple-touch-icon]")]
          .filter((e) => e.getAttribute("href"))
          .sort((a, b) => size(b) - size(a))
          .map((e) => e.href);
        for (const url of [...named.slice(0, 3), location.origin + "/favicon.ico"]) {
          try {
            const res = await fetch(url);
            const blob = res.ok && (await res.blob());
            // The server has the same limit.
            if (!blob || blob.size > 200 * 1024) continue;
            // Results must be plain data, so the icon travels as a data URL.
            return await new Promise((done) => {
              const reader = new FileReader();
              reader.onload = () => done(reader.result);
              reader.readAsDataURL(blob);
            });
          } catch {}
        }
        return null;
      },
    });
    return result;
  } catch {
    // A page no extension may run in, or one that has since moved on.
    return null;
  }
}

// Runs in the form: puts the icon into its hidden file field, where the server
// checks it like an upload.
function fill(icon) {
  const [head, data] = icon.split(",");
  const type = head.slice(5, head.indexOf(";"));
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  const files = new DataTransfer();
  files.items.add(new File([bytes], "icon", { type }));
  document.getElementById("carry").files = files.files;
  document.getElementById("carried").hidden = false;
}

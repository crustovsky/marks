// The address of marks, and the permission to run in it: needed to close the
// window after a save and to hand over a page's icon. Asked for this one site
// only, as the address is not known when the extension is built.
const form = document.querySelector("form");
const input = document.getElementById("origin");
const status = document.getElementById("status");

chrome.storage.local.get("origin").then(({ origin }) => (input.value = origin ?? ""));

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const url = new URL(input.value);
  // Firefox takes no port in a permission; without one it covers every port.
  const granted = await chrome.permissions.request({ origins: [`${url.protocol}//${url.hostname}/*`] });
  if (!granted) return (status.textContent = "Permission refused, not saved.");
  await chrome.storage.local.set({ origin: url.origin });
  input.value = url.origin;
  status.textContent = "Saved.";
});

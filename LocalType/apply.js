// Isolated world, top frame only. One stylesheet, no DOM scans or timers.
(() => {
  if (globalThis.localTypeSheet) return;
  const sheet = globalThis.localTypeSheet = new CSSStyleSheet();
  let revision = 0;
  function update(css) {
    revision++;
    sheet.replaceSync(css || '');
    if (css && !document.adoptedStyleSheets.includes(sheet)) document.adoptedStyleSheets.push(sheet);
    if (!css) document.adoptedStyleSheets = document.adoptedStyleSheets.filter(s => s !== sheet);
  }
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id === chrome.runtime.id && msg.type === 'paint' && location.hostname === msg.host) {
      update(msg.css);
      reply(true);
    }
  });
  chrome.runtime.sendMessage({type:'read'}).then(css => {
    if (!revision && typeof css === 'string' && css) update(css);
  }).catch(() => {});
})();

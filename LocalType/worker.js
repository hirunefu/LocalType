import { hostOf, pattern, cssFor } from './rules.js';
const {storage, scripting, runtime, permissions, tabs} = chrome;
const db = storage.local;
const ready = db.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
const key = host => 'site-' + host;
const grant = host => ({origins:[pattern(host)]});

async function syncScript(host, enabled) {
  const id = key(host);
  const found = await scripting.getRegisteredContentScripts({ids:[id]});
  if (!enabled && found.length) await scripting.unregisterContentScripts({ids:[id]});
  if (enabled && !found.length) await scripting.registerContentScripts([{
    id, matches:[pattern(host)], js:['apply.js'], runAt:'document_start',
    allFrames:false, world:'ISOLATED', persistAcrossSessions:true
  }]);
}
async function paint(host, css, current) {
  const matches = await tabs.query({url:pattern(host)});
  let applied = false;
  await Promise.allSettled(matches.map(async tab => {
    if (hostOf(tab.url) !== host || tab.discarded) return;
    const send = () => tabs.sendMessage(tab.id, {type:'paint',host,css}, {frameId:0});
    let ok;
    try { ok = await send(); }
    catch {
      if (!css) return;
      await scripting.executeScript({target:{tabId:tab.id}, files:['apply.js'], injectImmediately:true});
      ok = await send();
    }
    if (tab.id === current && ok) applied = true;
  }));
  return applied;
}
async function forget(host) {
  await syncScript(host,false);
  await db.remove(key(host));
  try { await paint(host,''); } finally { await permissions.remove(grant(host)); }
  return {ok:true};
}
async function change(msg) {
  const {host, rule, tabId} = msg;
  const access = grant(host);
  if (msg.type === 'remove') return forget(host);
  if (msg.type !== 'save' || !(await permissions.contains(access))) throw Error();
  const css = cssFor(rule);
  const id = key(host);
  const old = (await db.get(id))[id];
  try {
    if (hostOf((await tabs.get(tabId)).url) !== host) throw Error();
    await db.set({[id]:{font:rule.font,weight:rule.weight,spacing:rule.spacing}});
    await syncScript(host,true);
  } catch (err) {
    if (old) await db.set({[id]:old}); else await forget(host);
    throw err;
  }
  const applied = await paint(host,css,tabId).catch(() => false);
  return {ok:true,applied};
}
// Reconcile persisted registrations after permission changes or a browser restart.
async function reconcile() {
  const rules = await db.get(null);
  for (const {id} of await scripting.getRegisteredContentScripts()) {
    if (!rules[id]) await scripting.unregisterContentScripts({ids:[id]});
  }
  for (const id of Object.keys(rules)) {
    const host = id.slice(5);
    if (await permissions.contains(grant(host))) await syncScript(host,true);
    else { await syncScript(host,false); await db.remove(id); }
  }
}
let queue = Promise.resolve();
function enqueue(job) {
  const result = queue.then(() => ready).then(job);
  queue = result.catch(() => {});
  return result;
}
for (const event of [runtime.onInstalled,runtime.onStartup,permissions.onRemoved]) {
  event.addListener(() => { enqueue(reconcile); });
}
async function read(sender) {
  await ready;
  const host = hostOf(sender.url);
  if (!host || sender.frameId !== 0 || !sender.tab) return '';
  const id = key(host);
  const rule = (await db.get(id))[id];
  return rule ? cssFor(rule) : '';
}
runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== runtime.id) return;
  if (msg.type === 'read') read(sender).then(reply, () => reply(''));
  else if (sender.url === runtime.getURL('popup.html')) enqueue(() => change(msg)).then(reply, () => reply({ok:false}));
  else return;
  return true;
});

import {hostOf, pattern, family, cssFor} from './rules.js';
const $ = id => document.getElementById(id);
const controls = $('controls'), font = $('font'), weight = $('weight'), spacing = $('spacing');
const status = text => { $('status').textContent = text; };
let host = '', tabId, busy = false;
controls.disabled = true;
function current() {
  return {font:font.value,weight:Number(weight.value),spacing:Number(spacing.value)};
}
function preview() {
  const rule = current();
  const amount = (rule.spacing/100).toFixed(2)+'em';
  $('amount').value = amount;
  const style = $('preview').style;
  style.fontFamily = rule.font ? family(rule.font) : '';
  style.fontWeight = rule.weight || '';
  style.letterSpacing = amount;
}
controls.addEventListener('input',preview);
async function refresh(load=false) {
  const all = await chrome.storage.local.get(null);
  const rule = all['site-'+host];
  $('badge').textContent = !host ? '対象外' : rule ? '登録済み' : '未設定';
  $('remove').disabled = !rule;
  if (load && rule) {
    font.value = rule.font;
    if (!font.value) status('保存した書体が見つかりません。別の書体を選んでください。');
    weight.value = rule.weight;
    spacing.value = rule.spacing;
  }
  preview();
  const list = $('sites');
  list.replaceChildren();
  for (const key of Object.keys(all).sort()) {
    const name = key.slice(5);
    const row = document.createElement('div'), label = document.createElement('span'), btn = document.createElement('button');
    label.textContent = name;
    label.title = name + ' ・ ' + all[key].font;
    btn.type = 'button';
    btn.textContent = '解除';
    btn.setAttribute('aria-label',name+' の設定と権限を解除');
    btn.onclick = () => run('remove',name);
    row.append(label,btn);
    list.append(row);
  }
  if (!list.childElementCount) list.textContent = '登録したサイトはありません。';
}
async function run(type, name) {
  if (busy) return;
  busy = controls.disabled = true;
  status('');
  try {
    const rule = current();
    if (type === 'save') {
      if (!font.value) return status('書体を選んでください。');
      cssFor(rule);
      const granted = await chrome.permissions.request({origins:[pattern(name)]});
      if (!granted) return status('許可されなかったため、変更していません。');
    }
    const result = await chrome.runtime.sendMessage({type,host:name,tabId,rule});
    if (!result?.ok) throw Error();
    await refresh();
    status(type === 'remove' ? '解除しました。表示が残る場合は再読み込みしてください。' :
      result.applied ? '適用しました。次回から自動で反映します。' : '保存しました。ページを再読み込みしてください。');
  } catch { status('変更できませんでした。サイトのアクセス許可を確認してください。'); }
  finally { busy = false; controls.disabled = !host || !font.options.length; }
}
$('save').onclick = () => run('save',host);
$('remove').onclick = () => run('remove',host);
async function init() {
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  host = hostOf(tab?.url);
  tabId = tab?.id;
  $('site').textContent = host || 'このページでは設定できません';
  $('site').title = host;
  if (host) {
    const fonts = await chrome.fontSettings.getFontList();
    const collator = new Intl.Collator('ja');
    const options = document.createDocumentFragment();
    for (const {fontId,displayName} of fonts.sort((a,b) => collator.compare(a.displayName,b.displayName))) {
      try { family(fontId); } catch { continue; }
      options.append(new Option(displayName || fontId, fontId));
    }
    font.append(options);
    for (const id of ['Meiryo','Yu Gothic','Noto Sans JP']) {
      if ([...font.options].some(o => o.value === id)) { font.value = id; break; }
    }
    status(font.options.length ? '適用時にこのホストだけのアクセス許可を求めます。' : '利用可能な書体がありません。');
  } else status('通常のHTTPSページで開いてください。');
  await refresh(true);
  controls.disabled = !host || !font.options.length;
}
init().catch(() => status('設定を読み込めませんでした。拡張機能を再読み込みしてください。'));

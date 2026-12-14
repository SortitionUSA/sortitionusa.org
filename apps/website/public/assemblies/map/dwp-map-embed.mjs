import {CHANNEL, mapHash} from './dwp-map-host.mjs';
import defaults from './dwp-map-config.mjs';
import {webURL, validateManifest, validateSnapshot} from './dwp-map-feed.mjs';

const svgNS = 'http://www.w3.org/2000/svg';
const tags = new Set('desc defs rect g circle path title clipPath pattern'.split(' '));
const attrs = new Set('aria-label class clip-path cx cy d data-hover-country data-map-key fill fill-opacity fill-rule height id patternUnits preserveAspectRatio r role stroke stroke-linejoin stroke-opacity stroke-width style tabindex vector-effect viewBox width x y'.split(' '));

function loadFallback(svg, markup) {
  const parsed = new DOMParser().parseFromString(
    '<svg xmlns="'+svgNS+'">'+markup+'</svg>', 'image/svg+xml');
  if (parsed.documentElement.localName !== 'svg' || parsed.querySelector('parsererror')) throw new Error('Invalid fallback map.');
  const copy = element => {
    if (element.namespaceURI !== svgNS || !tags.has(element.localName)) return null;
    const next = document.createElementNS(svgNS,element.localName);
    for (const attribute of element.attributes) {
      const {name,value,namespaceURI} = attribute;
      if (namespaceURI || !attrs.has(name)) continue;
      if (name === 'style' && value !== 'display:none') continue;
      if (/url\s*\(/i.test(value) && !/^url\(#[a-zA-Z0-9_-]+\)$/.test(value)) continue;
      next.setAttribute(name,value);
    }
    for (const child of element.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) next.append(child.textContent);
      else if (child.nodeType === Node.ELEMENT_NODE) {
        const item = copy(child);
        if (item) next.append(item);
      }
    }
    return next;
  };
  svg.replaceChildren(...Array.from(parsed.documentElement.children,copy).filter(Boolean));
}

function getJSON(url, cache = 'default', signal = AbortSignal.timeout(30000)) {
  return fetch(url,{cache,credentials:'omit',redirect:'error',signal})
    .then(response => {
      if (!response.ok) throw new Error('Feed file unavailable: '+url.pathname);
      return response.text();
    }).then(text => JSON.parse(text,(key,value) => {
      // Dataset text is rendered as text. Disallow executable URI schemes wherever
      // renderer content might instead be used in a link.
      if (typeof value === 'string' && /^\s*(?:javascript|vbscript|data)\s*:/i.test(value.replace(/[\u0000-\u0020]/g,''))) return '';
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined;
      return value;
    }));
}
// The legend's labels, and an account of each symbol at the top of About, from the host:
// {local, standing, venue, regional, national}, each {label, about}, and an optional heading.
// What each of the legend's symbols means.
const LEGEND = {
  local: 'An assembly for a city, town or other municipality. The dot marks where it met.',
  standing: 'A permanent or regularly recurring body chosen by lottery that has been active recently. Its dot takes the place of a local or venue dot, and its card says what it is doing now.',
  venue: 'Where an assembly with a wider remit met, when that is known: a regional, national or international assembly, or one held by a university or other institution. It marks the meeting place, not the area the assembly covered.',
  regional: 'The state, province, county or other region an assembly covered.',
  national: 'The country a national assembly covered.',
};
function applyLegend(root, legend = {}) {
  const about = root.querySelector('.map-about-copy');
  const items = [];
  for (const key of ['local', 'standing', 'venue', 'regional', 'national']) {
    const entry = {about: LEGEND[key], ...legend[key]};
    const label = root.querySelector(`[data-legend-label="${key}"]`);
    if (!label) continue;
    if (entry.label) label.textContent = entry.label;
    if (!entry.about) continue;
    const item = document.createElement('li'), symbol = label.previousElementSibling.cloneNode(true);
    const text = document.createElement('p'), name = document.createElement('strong');
    symbol.classList.add('legend-about-symbol');
    name.textContent = (entry.label || label.textContent) + '. ';
    text.append(name, entry.about);
    item.append(symbol, text);
    items.push(item);
  }
  if (!about || !items.length) return;
  const heading = document.createElement('h3'), list = document.createElement('ul');
  heading.textContent = legend.heading || 'The map’s symbols';
  list.className = 'legend-about map-legend';
  heading.toggleAttribute('data-map-howto', true); list.toggleAttribute('data-map-howto', true);
  list.append(...items);
  about.prepend(heading, list);
}

// How to use, About and Suggest as tabs under the map. One panel shows at a time, and
// choosing the open tab closes it, so all can stay closed. Labels may be overridden.
function installInfoTabs(root, labels) {
  const howTo = root.querySelector('.map-howto'), about = root.querySelector('details.coverage');
  const suggest = root.querySelector('a.map-suggest'), actions = root.querySelector('.map-under-actions');
  if (!howTo || !about || !suggest || !actions) return;
  const aboutBody = about.querySelector('.map-about-copy') || about;
  // Suggest leaves the page, so it's a link in the tab row rather than a tab.
  suggest.classList.remove('map-utility-control');
  if (labels.suggest) suggest.firstChild.textContent = labels.suggest + ' ';
  const usage = document.createElement('div');
  usage.append(howTo, ...aboutBody.querySelectorAll('[data-map-howto]'));
  const entries = [
    ['howto', labels.howTo || 'How to use', usage],
    ['about', labels.about || 'About', aboutBody],
  ];
  // The tabs sit in the strip under the map; what they open spans the map and the list below.
  const wrap = document.createElement('div'), list = document.createElement('div'), panels = document.createElement('div');
  wrap.className = 'info-tabs'; panels.className = 'info-tabpanels';
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', 'About this map');
  wrap.append(list);
  const tabs = entries.map(([key, label, body]) => {
    const tab = document.createElement('button'), panel = document.createElement('div');
    tab.type = 'button'; tab.role = 'tab'; tab.id = 'map-tab-' + key; tab.textContent = label;
    panel.role = 'tabpanel'; panel.id = 'map-tabpanel-' + key; panel.hidden = true;
    panel.setAttribute('aria-labelledby', tab.id); tab.setAttribute('aria-controls', panel.id);
    panel.append(body);
    list.append(tab); panels.append(panel);
    return {tab, panel};
  });
  const select = chosen => {
    const opening = chosen.getAttribute('aria-selected') !== 'true';
    for (const {tab, panel} of tabs) {
      tab.setAttribute('aria-selected', String(opening && tab === chosen));
      tab.tabIndex = tab === chosen ? 0 : -1;
      panel.hidden = !(opening && tab === chosen);
    }
  };
  tabs.forEach(({tab}, i) => {
    tab.setAttribute('aria-selected', 'false'); tab.tabIndex = i ? -1 : 0;
    tab.onclick = () => select(tab);
    tab.onkeydown = e => {
      const step = {ArrowRight: 1, ArrowLeft: -1}[e.key];
      if (!step) return;
      e.preventDefault();
      const next = tabs[(i + step + tabs.length) % tabs.length].tab;
      for (const {tab: other} of tabs) other.tabIndex = other === next ? 0 : -1;
      next.focus();
    };
  });
  list.append(suggest);
  about.remove();
  actions.replaceChildren(wrap);
  (root.querySelector('.atlas-layout') || actions).after(panels);
}

let mounted = false;
export async function mountDwpMap(root, options = {}, {standalone = false} = {}) {
  if (!(root instanceof HTMLElement) || !root.isConnected || !root.matches('[data-dwp-map]')) {
    throw new TypeError('Mount to a connected [data-dwp-map] element.');
  }
  if (mounted) throw new Error('Only one DWP map can own the page fragment at a time.');
  mounted = true;
  const config = {...defaults, ...options};
  const original = [...root.childNodes].map(node=>node.cloneNode(true));
  const originalClass=root.getAttribute('class'), originallyEmbedded=root.hasAttribute('data-dwp-embedded');
  const abort = new AbortController();
  const cleanup = [];
  const dispose = () => {
    if (abort.signal.aborted) return;
    abort.abort();
    for (const dispose of cleanup.reverse()) dispose();
    if(originalClass===null)root.removeAttribute('class');else root.setAttribute('class',originalClass);
    root.toggleAttribute('data-dwp-embedded',originallyEmbedded);
    root.replaceChildren(...original);
    mounted = false;
  };
  try {
    if (!root.querySelector('[data-dwp-map-header]')) {
      // Load our versioned renderer markup. Script/style tags stay in the
      // fetched document; only the dedicated map root's children are imported.
      const templateURL = new URL('./dwp-map.html',import.meta.url);
      const response = await fetch(templateURL, {signal:AbortSignal.any([abort.signal,AbortSignal.timeout(30000)])});
      if (!response.ok) throw Error('Map template unavailable.');
      const template = new DOMParser().parseFromString(await response.text(),'text/html').querySelector('[data-dwp-map]');
      if (!template) throw Error('Map template is missing its root.');
      root.replaceChildren(...Array.from(template.childNodes,node=>document.importNode(node,true)));
    }
    root.classList.add('dwp-map-root',standalone?'dwp-map-standalone':'dwp-map-embed');
    root.toggleAttribute('data-dwp-embedded',!standalone);
    const pick = id=>root.querySelector('#'+id);
    if (standalone) document.title = config.title;
    // A host page with a heading of its own can leave the map's out, so the page keeps one h1.
    if (config.showTitle === false) root.querySelector('[data-dwp-map-title]').remove();
    else root.querySelector('[data-dwp-map-title]').textContent = config.title;
    const home = pick('map-return-link');
    home.href = webURL(config.home,document.baseURI);
    home.textContent = config.homeLabel;
    const manifestURL = webURL(config.manifestURL,document.baseURI);
    const signal = AbortSignal.any([abort.signal,AbortSignal.timeout(30000)]);
    const feed = validateManifest(await getJSON(manifestURL,'no-cache',signal),manifestURL);
    const [records,boundaries,editorial] = await Promise.all(
      [feed.records,feed.boundaries,feed.editorial].map(url=>getJSON(url,'default',signal)));
    validateSnapshot(records,boundaries,editorial,feed.revision);
    loadFallback(root.querySelector('svg.world-map'),boundaries.fallbackSvg);
    const topicSelect = pick('event-topic');
    if (Array.isArray(editorial.topicOptions)) {
      const accepted = editorial.topicOptions.length <= 40 &&
        editorial.topicOptions.every(o=>Array.isArray(o) && o.length===2 &&
          typeof o[0]==='string' && /^[a-z-]*$/.test(o[0]) &&
          typeof o[1]==='string' && o[1].length<=80);
      if (accepted && topicSelect && editorial.topicOptions[0]?.[0]==='') {
        topicSelect.replaceChildren(...editorial.topicOptions.map(([value,label])=>new Option(label,value)));
      }
    }
    const optionalURL = (value,base) => {
      try {
        if (typeof value !== 'string' || !value.trim()) return null;
        return webURL(value,base);
      } catch { return null; }
    };
    const share = optionalURL(config.shareBaseURL,location.href);
    const parent = optionalURL(config.parentOrigin);
    const framed = window.parent !== window;
    const embed = (framed||!standalone) ? Object.freeze({
      shareBase:share?.href, channel:CHANNEL, mapHash,
      directHistory:!standalone&&!framed,
      parentOrigin:framed && parent && parent.pathname==='/' && !parent.search && !parent.hash ? parent.origin : null,
    }) : null;
    const {mountRuntime} = await import('./dwp-map-runtime.js');
    const {mountLayout} = await import('./dwp-map-layout.js');
    mountRuntime(root,{
      embed,
      signal:abort.signal,cleanup, debug:config.debug===true, onBreadcrumb:config.onBreadcrumb,
      showPhotos:config.showPhotos ?? (standalone&&!framed),
      markerOutlines:config.markerOutlines ?? true,
      collapsedCards:config.collapsedCards===true,
      countPills:config.countPills||false,
      filterChips:config.filterChips===true,
      listHeading:typeof config.listHeading==='string'?config.listHeading:null,
      selectedOutline:Number(config.selectedOutline)>0?Number(config.selectedOutline):1,
      snapshot:{records:records.parts,context:boundaries.context,features:boundaries.parts},
      topicOverrides:editorial.topicOverrides,
      publishedSiteBase:feed.publishedSiteBase.href,
      releaseContent:editorial.content,
      editedEventStories:Object.freeze(editorial.leads),
      fetchStory:(bucket,signal)=>getJSON(feed.story(bucket),'default',AbortSignal.any([signal,abort.signal])),
    });
    mountLayout(root, abort.signal, cleanup);
    root.classList.toggle('dwp-white-rims', config.markerOutlines === 'white');
    if (config.legend !== false) applyLegend(root, config.legend);
    if (config.infoTabs) installInfoTabs(root, config.infoTabs === true ? {} : config.infoTabs);
    return dispose;
  } catch (error) {
    dispose();
    const status = root.querySelector('#case-heading') || root;
    status.textContent = 'The DWP map feed could not load. Check the feed address and reload.';
    throw error;
  }
}

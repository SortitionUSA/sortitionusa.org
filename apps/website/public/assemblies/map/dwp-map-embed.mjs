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
    root.querySelector('[data-dwp-map-title]').textContent = config.title;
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
      snapshot:{records:records.parts,context:boundaries.context,features:boundaries.parts},
      topicOverrides:editorial.topicOverrides,
      publishedSiteBase:feed.publishedSiteBase.href,
      releaseContent:editorial.content,
      editedEventStories:Object.freeze(editorial.leads),
      fetchStory:(bucket,signal)=>getJSON(feed.story(bucket),'default',AbortSignal.any([signal,abort.signal])),
    });
    mountLayout(root, abort.signal, cleanup);
    return dispose;
  } catch (error) {
    dispose();
    const status = root.querySelector('#case-heading') || root;
    status.textContent = 'The DWP map feed could not load. Check the feed address and reload.';
    throw error;
  }
}

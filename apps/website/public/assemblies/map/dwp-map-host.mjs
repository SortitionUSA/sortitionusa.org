// Optional wrapper-page glue. Configure the renderer with this page's exact origin.
import {webURL} from './dwp-map-feed.mjs';
export const CHANNEL = 'dwp-map-state-v1';
export function mapHash(value) {
  if (typeof value !== 'string' || value.length > 8192 || !value.startsWith('#')) return '';
  return new URLSearchParams(value.slice(1)).get('dwp') === '1' ? value : '';
}
function stateKey(hash) {
  const params = new URLSearchParams(hash.slice(1));
  for (const key of ['lon','lat','zoom']) params.delete(key);
  params.sort();
  return params.toString();
}
export function writeMapHash(hash) {
  if (!mapHash(hash) || location.hash === hash || (location.hash && !mapHash(location.hash))) return;
  const next = new URL(location.href);
  next.hash = hash;
  const method = stateKey(location.hash) === stateKey(hash) ? 'replaceState' : 'pushState';
  history[method](history.state, '', next);
}
export function connectDwpMap(frame, source) {
  const url = webURL(source, location.href);
  let ready = false, version = 0, restoredHref = location.href;
  const target = () => frame.contentWindow;
  function restore() {
    if (!ready) return;
    target()?.postMessage({channel:CHANNEL, type:'restore', version:++version,
      hash:mapHash(location.hash)}, url.origin);
  }
  function receive(event) {
    if (event.origin !== url.origin || event.source !== target()) return;
    const data = event.data;
    if (!data || data.channel !== CHANNEL) return;
    if (data.type === 'ready') {
      ready = true;
      restore();
    } else if (ready && location.href === restoredHref && data.type === 'state' && data.version === version && mapHash(data.hash)) {
      writeMapHash(data.hash);
      restoredHref = location.href;
    }
  }
  function navigate() {
    if (restoredHref === location.href) return;
    restoredHref = location.href;
    restore();
  }
  // Back/Forward may fire both events; navigate deduplicates by URL.
  window.addEventListener('message', receive);
  window.addEventListener('popstate', navigate);
  window.addEventListener('hashchange', navigate);
  url.hash = mapHash(location.hash);
  frame.src = url.href;
  return () => {
    window.removeEventListener('message', receive);
    window.removeEventListener('popstate', navigate);
    window.removeEventListener('hashchange', navigate);
  };
}

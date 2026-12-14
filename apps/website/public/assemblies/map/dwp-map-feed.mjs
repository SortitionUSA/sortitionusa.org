export const ADAPTER_VERSION = 'st207.1';

export function webURL(value, base) {
  const url = new URL(value, base);
  if (url.username || url.password ||
      !(url.protocol === 'https:' || (url.protocol === 'http:' &&
         ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))) {
    throw new Error('Use HTTPS for map services (HTTP is for localhost only).');
  }
  return url;
}

export function feedFile(value, manifestURL) {
  if (typeof value !== 'string' || !/^[a-z0-9][a-z0-9.-]*\.json$/i.test(value)) {
    throw new Error('A feed file must be a JSON filename in the manifest directory.');
  }
  return webURL(value, manifestURL);
}

export function validateManifest(manifest, url) {
  if (manifest?.schemaVersion !== 1 || manifest.adapterVersion !== ADAPTER_VERSION ||
      typeof manifest.revision !== 'string' || manifest.storyPattern !== 'story-{bucket}.json') {
    throw new Error('Incompatible DWP map feed version.');
  }
  return {
    revision: manifest.revision,
    records: feedFile(manifest.records,url),
    boundaries: feedFile(manifest.boundaries,url),
    editorial: feedFile(manifest.editorial,url),
    publishedSiteBase: webURL(manifest.publishedSiteBase,url),
    story(bucket) {
      if (!Number.isInteger(Number(bucket)) || !/^[0-7]$/.test(String(bucket))) throw new Error('Invalid story bucket.');
      return feedFile(manifest.storyPattern.replace('{bucket}',String(bucket)),url);
    },
  };
}

export function validateSnapshot(records, boundaries, editorial, revision) {
  const pair = item => Array.isArray(item) && item.length === 2 && item.every(Array.isArray);
  if (records?.revision !== revision || !pair(records.parts) ||
      !records.parts.flat().length ||
      records.parts.flat().some(record => !record || typeof record.id !== 'string' ||
        typeof record.name !== 'string') ||
      !pair(boundaries?.parts) || !Array.isArray(boundaries?.context?.cities) ||
      typeof boundaries.fallbackSvg !== 'string' || !editorial?.leads || !editorial?.content) {
    throw new Error('Incomplete DWP map feed.');
  }
}

import { videoOf } from "./library";

// What YouTube and Vimeo say of a video, so whoever suggests one needn't type its length or find
// a picture of it. Each address asked is built from the video's id (videoOf), never from the link
// as typed. Anything that goes wrong is an answer of null, and the form's own fields stand in.

async function ask(url: string, headers: HeadersInit = {}): Promise<Response | null> {
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(5000) });
    if (response.ok) return response;
    // A 404 is a video, or a size of its picture, that isn't there.
    if (response.status !== 404) console.warn(`${new URL(url).hostname} answered ${response.status}`);
  } catch (error) {
    console.warn(`${new URL(url).hostname} didn't answer`, error);
  }
  return null;
}

async function askJson<T>(url: string, headers?: HeadersInit): Promise<T | null> {
  const response = await ask(url, headers);
  return response ? ((await response.json().catch(() => null)) as T | null) : null;
}

/** Vimeo's public description of a video, which needs no key. */
const vimeo = (id: string) =>
  askJson<{ duration?: number; thumbnail_url?: string }>(
    `https://vimeo.com/api/oembed.json?width=1280&url=${encodeURIComponent(`https://vimeo.com/${id}`)}`,
  );

/** The seconds in a length as YouTube's API writes it (ISO 8601: PT1H4M35S), or null for none. */
export function parseIsoDuration(text: string): number | null {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(text);
  if (!match) return null;
  const [days, hours, minutes, seconds] = match.slice(1).map((part) => Number(part ?? 0));
  // A live stream still running is P0D.
  return days! * 86400 + hours! * 3600 + minutes! * 60 + seconds! || null;
}

/** How long the video at `link` runs, in seconds. YouTube tells only a holder of an API key. */
export async function videoSeconds(link: string, youtubeKey: string | undefined): Promise<number | null> {
  const video = videoOf(link);
  if (video?.service === "vimeo") return Math.round((await vimeo(video.id))?.duration ?? 0) || null;
  if (video?.service !== "youtube" || !youtubeKey) return null;
  const found = await askJson<{ items?: { contentDetails?: { duration?: string } }[] }>(
    `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${video.id}`,
    { "X-Goog-Api-Key": youtubeKey },
  );
  return parseIsoDuration(found?.items?.[0]?.contentDetails?.duration ?? "");
}

/** The picture the video at `link` is shown by on its service. */
export async function videoThumbnail(link: string): Promise<File | null> {
  const video = videoOf(link);
  if (!video) return null;
  let pictures: string[];
  if (video.service === "youtube") {
    // The larger exists only for a video uploaded in high definition.
    pictures = ["maxresdefault", "hqdefault"].map((size) => `https://i.ytimg.com/vi/${video.id}/${size}.jpg`);
  } else {
    const picture = (await vimeo(video.id))?.thumbnail_url;
    pictures = picture?.startsWith("https://i.vimeocdn.com/") ? [picture] : [];
  }
  for (const picture of pictures) {
    const response = await ask(picture, { Accept: "image/jpeg" });
    // The body can still fail to arrive once the headers have.
    const bytes = await response?.arrayBuffer().catch(() => null);
    if (bytes) return new File([bytes], "thumbnail.jpg");
  }
  return null;
}

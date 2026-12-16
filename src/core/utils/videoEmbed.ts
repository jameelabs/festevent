export type VideoEmbedProvider = 'youtube' | 'vimeo' | 'direct';

export type ParsedVideoEmbed =
  | {
      ok: true;
      provider: VideoEmbedProvider;
      embedUrl: string;
      watchUrl: string;
      thumbnailUrl: string | null;
    }
  | {
      ok: false;
      error: string;
    };

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID_REGEX = /^\d{5,15}$/;
const DIRECT_VIDEO_EXT_REGEX = /\.(mp4|webm|ogg|m4v)(\?.*)?$/i;

function extractYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = url.pathname.split('/').filter(Boolean)[0] ?? '';
    return YOUTUBE_ID_REGEX.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments[0] === 'watch') {
      const id = url.searchParams.get('v') ?? '';
      return YOUTUBE_ID_REGEX.test(id) ? id : null;
    }
    if (segments[0] === 'embed' || segments[0] === 'shorts' || segments[0] === 'live') {
      const id = segments[1] ?? '';
      return YOUTUBE_ID_REGEX.test(id) ? id : null;
    }
  }
  return null;
}

function extractVimeoId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'vimeo.com') {
    const segments = url.pathname.split('/').filter(Boolean);
    const candidate = segments[segments.length - 1] ?? '';
    return VIMEO_ID_REGEX.test(candidate) ? candidate : null;
  }
  if (host === 'player.vimeo.com') {
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments[0] === 'video' && VIMEO_ID_REGEX.test(segments[1] ?? '')) {
      return segments[1];
    }
  }
  return null;
}

export function parseSafeVideoEmbed(rawUrl: string): ParsedVideoEmbed {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Please paste a YouTube, Vimeo, or direct HTTPS MP4 video link.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Enter a valid URL starting with https://' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Only secure HTTPS video links are allowed.' };
  }

  const ytId = extractYouTubeId(parsed);
  if (ytId) {
    return {
      ok: true,
      provider: 'youtube',
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytId}?rel=0&modestbranding=1`,
      watchUrl: `https://www.youtube.com/watch?v=${ytId}`,
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
    };
  }

  const vimeoId = extractVimeoId(parsed);
  if (vimeoId) {
    return {
      ok: true,
      provider: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${vimeoId}`,
      watchUrl: `https://vimeo.com/${vimeoId}`,
      thumbnailUrl: null,
    };
  }

  if (DIRECT_VIDEO_EXT_REGEX.test(parsed.pathname)) {
    return {
      ok: true,
      provider: 'direct',
      embedUrl: parsed.toString(),
      watchUrl: parsed.toString(),
      thumbnailUrl: null,
    };
  }

  return {
    ok: false,
    error: 'Use a YouTube link (youtube.com / youtu.be), Vimeo link, or a direct HTTPS .mp4 / .webm video URL.',
  };
}

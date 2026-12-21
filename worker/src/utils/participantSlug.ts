const toSlugSegment = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  return value
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

export function sanitizeParticipantProfileSlug(value: unknown): string | null {
  const sanitized = toSlugSegment(value);
  return sanitized ? sanitized.slice(0, 120) : null;
}

export function buildParticipantProfileSlug(input: {
  name?: unknown;
  chestNumber?: unknown;
  id?: unknown;
}): string {
  const namePart = toSlugSegment(input.name) || 'participant';
  const chestPart = toSlugSegment(input.chestNumber);
  const idPart = toSlugSegment(input.id).slice(0, 4);

  const parts = [namePart];
  if (chestPart) {
    parts.push(chestPart);
  }
  if (idPart) {
    parts.push(idPart);
  } else if (!chestPart) {
    parts.push('profile');
  }

  return parts.join('-').replace(/-+/g, '-').replace(/^-+|-+$/g, '').slice(0, 120);
}

export function normalizeDrawerCode(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, '-').toUpperCase();
  if (!cleaned) return '';

  // Fix accidental doubled pastes like "OF3-L1AOF3-L1A" -> "OF3-L1A"
  if (cleaned.length >= 6 && cleaned.length % 2 === 0) {
    const half = cleaned.length / 2;
    const first = cleaned.slice(0, half);
    const second = cleaned.slice(half);
    if (first === second && /^[A-Z0-9]+-[A-Z0-9]+$/.test(first)) {
      return first;
    }
  }

  return cleaned;
}

export function parseDrawerCode(rawCode: string): { code: string; area: string; level: string } {
  const code = normalizeDrawerCode(rawCode);
  if (!code) {
    return { code: '', area: '', level: '' };
  }

  // Match structured patterns like OF3-L1A, WH1-R2B, CAB2-D3
  const structuredMatch = code.match(/^([A-Z0-9]+)-(L\d+|R\d+|S\d+|C\d+)/i);
  if (structuredMatch) {
    return {
      code,
      area: structuredMatch[1].toUpperCase(),
      level: structuredMatch[2].toUpperCase(),
    };
  }

  const parts = code.split('-').filter(Boolean);
  if (parts.length >= 2) {
    return {
      code,
      area: parts[0],
      level: parts[1],
    };
  }

  return {
    code,
    area: code,
    level: '',
  };
}

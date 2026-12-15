/** Normalisierte OSM-Schwierigkeit → Farbe/Schlüssel des Themes. */
export function pisteClass(diff: string | undefined | null): 'easy' | 'intermediate' | 'advanced' | 'freeride' | 'unknown' {
  switch (diff) {
    case 'novice':
    case 'easy':
      return 'easy';
    case 'intermediate':
      return 'intermediate';
    case 'advanced':
    case 'expert':
      return 'advanced';
    case 'freeride':
    case 'extreme':
      return 'freeride';
    default:
      return 'unknown';
  }
}

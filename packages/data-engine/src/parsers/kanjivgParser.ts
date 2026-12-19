export interface ParsedKanjiVgStroke {
  strokeNumber: number;
  svgPath: string;
  strokeType: string | null;
  startX: number | null;
  startY: number | null;
  labelX: number | null;
  labelY: number | null;
}

export interface ParsedKanjiVgEntry {
  character: string;
  unicodeHex: string;
  strokeCount: number;
  elements: string[];
  strokes: ParsedKanjiVgStroke[];
}

/**
 * Parses an authentic KanjiVG SVG document (CC BY-SA 3.0) into structured stroke records
 * with exact SVG path `d` attributes, stroke types, start coordinates, and number label positions.
 */
export function parseKanjiVgSvg(svgContent: string, character: string, unicodeHex: string): ParsedKanjiVgEntry {
  const strokes: ParsedKanjiVgStroke[] = [];
  const labelPositions = new Map<number, { x: number; y: number }>();

  // Parse stroke number label coordinates from <text transform="matrix(1 0 0 1 X Y)">N</text>
  const textRegex = /<text[^>]*transform="matrix\(\s*1\s+0\s+0\s+1\s+([-+]?\d*\.?\d+)\s+([-+]?\d*\.?\d+)\s*\)"[^>]*>(\d+)<\/text>/g;
  let textMatch: RegExpExecArray | null;
  while ((textMatch = textRegex.exec(svgContent)) !== null) {
    const x = parseFloat(textMatch[1]!);
    const y = parseFloat(textMatch[2]!);
    const num = parseInt(textMatch[3]!, 10);
    if (Number.isFinite(num) && Number.isFinite(x) && Number.isFinite(y)) {
      labelPositions.set(num, { x, y });
    }
  }

  // Parse <path ... d="..." /> strokes in document order
  const pathRegex = /<path\b([^>]*)\/?>/g;
  let pathMatch: RegExpExecArray | null;
  let fallbackIndex = 1;
  while ((pathMatch = pathRegex.exec(svgContent)) !== null) {
    const attrs = pathMatch[1]!;
    const dMatch = /\bd="([^"]+)"/.exec(attrs);
    if (!dMatch) continue;
    const svgPath = dMatch[1]!.trim();

    const idMatch = /\bid="[^"]*-s(\d+)"/.exec(attrs);
    const strokeNumber = idMatch ? parseInt(idMatch[1]!, 10) : fallbackIndex;
    fallbackIndex += 1;

    const typeMatch = /\bkvg:type="([^"]+)"/.exec(attrs);
    const strokeType = typeMatch ? typeMatch[1]! : null;

    // Extract initial M/m move coordinates
    const startMatch = /^[Mm]\s*([-+]?\d*\.?\d+)[,\s]+([-+]?\d*\.?\d+)/.exec(svgPath);
    const startX = startMatch ? parseFloat(startMatch[1]!) : null;
    const startY = startMatch ? parseFloat(startMatch[2]!) : null;

    const labelPos = labelPositions.get(strokeNumber);

    strokes.push({
      strokeNumber,
      svgPath,
      strokeType,
      startX: startX !== null && Number.isFinite(startX) ? startX : null,
      startY: startY !== null && Number.isFinite(startY) ? startY : null,
      labelX: labelPos ? labelPos.x : startX,
      labelY: labelPos ? labelPos.y : startY,
    });
  }

  strokes.sort((a, b) => a.strokeNumber - b.strokeNumber);

  // Extract radical/component elements from kvg:element="..."
  const elements = new Set<string>();
  const elemRegex = /\bkvg:element="([^"]+)"/g;
  let elemMatch: RegExpExecArray | null;
  while ((elemMatch = elemRegex.exec(svgContent)) !== null) {
    const el = elemMatch[1]!.trim();
    if (el && el !== character) {
      elements.add(el);
    }
  }

  return {
    character,
    unicodeHex: unicodeHex.toLowerCase().padStart(5, '0'),
    strokeCount: strokes.length,
    elements: Array.from(elements),
    strokes,
  };
}

import type { KanjiStrokeData, Point2D, StrokeValidationResult } from '../types/index.js';

/**
 * Parses a KanjiVG SVG path `d` string (viewBox 0 0 109 109) into an array of sampled 2D points.
 * Supports M, m, L, l, H, h, V, v, C, c, S, s, Q, q, Z, z commands.
 */
export function parseSvgPathToPoints(svgPath: string, samplesPerSegment = 14): Point2D[] {
  const tokens = svgPath.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];

  const points: Point2D[] = [];
  let i = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  let prevCtrlX: number | null = null;
  let prevCtrlY: number | null = null;

  const nextNum = (): number => {
    const val = parseFloat(tokens[i] ?? '0');
    i += 1;
    return Number.isFinite(val) ? val : 0;
  };

  const isCommand = (t: string | undefined): boolean => !!t && /^[a-zA-Z]$/.test(t);

  const sampleCubic = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number
  ) => {
    for (let s = 1; s <= samplesPerSegment; s += 1) {
      const t = s / samplesPerSegment;
      const mt = 1 - t;
      const x =
        mt * mt * mt * x0 +
        3 * mt * mt * t * x1 +
        3 * mt * t * t * x2 +
        t * t * t * x3;
      const y =
        mt * mt * mt * y0 +
        3 * mt * mt * t * y1 +
        3 * mt * t * t * y2 +
        t * t * t * y3;
      points.push({ x, y });
    }
  };

  const sampleQuad = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ) => {
    for (let s = 1; s <= samplesPerSegment; s += 1) {
      const t = s / samplesPerSegment;
      const mt = 1 - t;
      const x = mt * mt * x0 + 2 * mt * t * x1 + t * t * x2;
      const y = mt * mt * y0 + 2 * mt * t * y1 + t * t * y2;
      points.push({ x, y });
    }
  };

  const sampleLine = (x0: number, y0: number, x1: number, y1: number) => {
    for (let s = 1; s <= samplesPerSegment; s += 1) {
      const t = s / samplesPerSegment;
      points.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t });
    }
  };

  while (i < tokens.length) {
    if (isCommand(tokens[i])) {
      cmd = tokens[i]!;
      i += 1;
    }

    switch (cmd) {
      case 'M': {
        cx = nextNum();
        cy = nextNum();
        startX = cx;
        startY = cy;
        points.push({ x: cx, y: cy });
        prevCtrlX = null;
        prevCtrlY = null;
        cmd = 'L';
        break;
      }
      case 'm': {
        cx += nextNum();
        cy += nextNum();
        startX = cx;
        startY = cy;
        points.push({ x: cx, y: cy });
        prevCtrlX = null;
        prevCtrlY = null;
        cmd = 'l';
        break;
      }
      case 'L': {
        const nx = nextNum();
        const ny = nextNum();
        sampleLine(cx, cy, nx, ny);
        cx = nx;
        cy = ny;
        prevCtrlX = null;
        prevCtrlY = null;
        break;
      }
      case 'l': {
        const nx = cx + nextNum();
        const ny = cy + nextNum();
        sampleLine(cx, cy, nx, ny);
        cx = nx;
        cy = ny;
        prevCtrlX = null;
        prevCtrlY = null;
        break;
      }
      case 'H': {
        const nx = nextNum();
        sampleLine(cx, cy, nx, cy);
        cx = nx;
        prevCtrlX = null;
        prevCtrlY = null;
        break;
      }
      case 'h': {
        const nx = cx + nextNum();
        sampleLine(cx, cy, nx, cy);
        cx = nx;
        prevCtrlX = null;
        prevCtrlY = null;
        break;
      }
      case 'V': {
        const ny = nextNum();
        sampleLine(cx, cy, cx, ny);
        cy = ny;
        prevCtrlX = null;
        prevCtrlY = null;
        break;
      }
      case 'v': {
        const ny = cy + nextNum();
        sampleLine(cx, cy, cx, ny);
        cy = ny;
        prevCtrlX = null;
        prevCtrlY = null;
        break;
      }
      case 'C': {
        const x1 = nextNum();
        const y1 = nextNum();
        const x2 = nextNum();
        const y2 = nextNum();
        const x3 = nextNum();
        const y3 = nextNum();
        sampleCubic(cx, cy, x1, y1, x2, y2, x3, y3);
        prevCtrlX = x2;
        prevCtrlY = y2;
        cx = x3;
        cy = y3;
        break;
      }
      case 'c': {
        const x1 = cx + nextNum();
        const y1 = cy + nextNum();
        const x2 = cx + nextNum();
        const y2 = cy + nextNum();
        const x3 = cx + nextNum();
        const y3 = cy + nextNum();
        sampleCubic(cx, cy, x1, y1, x2, y2, x3, y3);
        prevCtrlX = x2;
        prevCtrlY = y2;
        cx = x3;
        cy = y3;
        break;
      }
      case 'S': {
        const x1 = prevCtrlX !== null ? 2 * cx - prevCtrlX : cx;
        const y1 = prevCtrlY !== null ? 2 * cy - prevCtrlY : cy;
        const x2 = nextNum();
        const y2 = nextNum();
        const x3 = nextNum();
        const y3 = nextNum();
        sampleCubic(cx, cy, x1, y1, x2, y2, x3, y3);
        prevCtrlX = x2;
        prevCtrlY = y2;
        cx = x3;
        cy = y3;
        break;
      }
      case 's': {
        const x1 = prevCtrlX !== null ? 2 * cx - prevCtrlX : cx;
        const y1 = prevCtrlY !== null ? 2 * cy - prevCtrlY : cy;
        const x2 = cx + nextNum();
        const y2 = cy + nextNum();
        const x3 = cx + nextNum();
        const y3 = cy + nextNum();
        sampleCubic(cx, cy, x1, y1, x2, y2, x3, y3);
        prevCtrlX = x2;
        prevCtrlY = y2;
        cx = x3;
        cy = y3;
        break;
      }
      case 'Q': {
        const x1 = nextNum();
        const y1 = nextNum();
        const x2 = nextNum();
        const y2 = nextNum();
        sampleQuad(cx, cy, x1, y1, x2, y2);
        prevCtrlX = x1;
        prevCtrlY = y1;
        cx = x2;
        cy = y2;
        break;
      }
      case 'q': {
        const x1 = cx + nextNum();
        const y1 = cy + nextNum();
        const x2 = cx + nextNum();
        const y2 = cy + nextNum();
        sampleQuad(cx, cy, x1, y1, x2, y2);
        prevCtrlX = x1;
        prevCtrlY = y1;
        cx = x2;
        cy = y2;
        break;
      }
      case 'Z':
      case 'z': {
        sampleLine(cx, cy, startX, startY);
        cx = startX;
        cy = startY;
        prevCtrlX = null;
        prevCtrlY = null;
        break;
      }
      default: {
        i += 1;
        break;
      }
    }
  }

  return points;
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function resamplePolyline(pts: Point2D[], count = 24): Point2D[] {
  if (pts.length === 0) return [];
  if (pts.length === 1) return Array.from({ length: count }, () => ({ ...pts[0]! }));

  let totalLen = 0;
  for (let i = 1; i < pts.length; i += 1) {
    totalLen += dist(pts[i - 1]!, pts[i]!);
  }
  if (totalLen < 1e-3) {
    return Array.from({ length: count }, () => ({ ...pts[0]! }));
  }

  const step = totalLen / (count - 1);
  const resampled: Point2D[] = [{ ...pts[0]! }];
  let accum = 0;
  let prev = pts[0]!;

  for (let i = 1; i < pts.length; i += 1) {
    let curr = pts[i]!;
    let segLen = dist(prev, curr);
    while (accum + segLen >= step && resampled.length < count) {
      const ratio = (step - accum) / (segLen || 1);
      const nx = prev.x + ratio * (curr.x - prev.x);
      const ny = prev.y + ratio * (curr.y - prev.y);
      const np = { x: nx, y: ny };
      resampled.push(np);
      prev = np;
      segLen = dist(prev, curr);
      accum = 0;
    }
    accum += segLen;
    prev = curr;
  }

  while (resampled.length < count) {
    resampled.push({ ...pts[pts.length - 1]! });
  }
  return resampled;
}

/**
 * Evaluates user-drawn Kanji strokes (normalized into 0..109 canvas coordinates, matching KanjiVG)
 * against reference KanjiVG SVG stroke paths.
 */
export function validateKanjiDrawing(
  referenceStrokes: KanjiStrokeData[],
  userStrokes: Point2D[][],
  canvasSize = 109
): StrokeValidationResult {
  const scale = 109 / (canvasSize || 109);
  const expectedCount = referenceStrokes.length;
  const drawnCount = userStrokes.length;
  const strokeCountMatched = expectedCount === drawnCount;

  const perStrokeResults: StrokeValidationResult['perStrokeResults'] = [];
  const compareCount = Math.min(expectedCount, drawnCount);

  for (let idx = 0; idx < compareCount; idx += 1) {
    const refStroke = referenceStrokes[idx]!;
    const refPtsRaw = parseSvgPathToPoints(refStroke.svgPath, 12);
    const userPtsScaled = userStrokes[idx]!.map((p) => ({ x: p.x * scale, y: p.y * scale }));

    if (refPtsRaw.length < 2 || userPtsScaled.length < 2) {
      perStrokeResults.push({
        strokeNumber: idx + 1,
        score: 0,
        passed: false,
        directionScore: 0,
        shapeScore: 0,
        feedbackVi: `Nét ${idx + 1} quá ngắn, hãy vẽ dứt khoát theo mẫu.`,
      });
      continue;
    }

    const refPts = resamplePolyline(refPtsRaw, 20);
    const usrPts = resamplePolyline(userPtsScaled, 20);

    // 1. Average point-to-point distance (KanjiVG space is 0..109)
    let sumDist = 0;
    for (let k = 0; k < refPts.length; k += 1) {
      sumDist += dist(refPts[k]!, usrPts[k]!);
    }
    const avgDist = sumDist / refPts.length;
    const shapeScore = Math.max(0, Math.min(100, Math.round(100 - avgDist * 2.2)));

    // 2. Direction cosine similarity (start → end + midpoint)
    const refDx = refPts[refPts.length - 1]!.x - refPts[0]!.x;
    const refDy = refPts[refPts.length - 1]!.y - refPts[0]!.y;
    const usrDx = usrPts[usrPts.length - 1]!.x - usrPts[0]!.x;
    const usrDy = usrPts[usrPts.length - 1]!.y - usrPts[0]!.y;

    const refMag = Math.hypot(refDx, refDy) || 1;
    const usrMag = Math.hypot(usrDx, usrDy) || 1;
    const cosSim = (refDx * usrDx + refDy * usrDy) / (refMag * usrMag);
    const directionScore = Math.max(0, Math.min(100, Math.round(((cosSim + 1) / 2) * 100)));

    // 3. Start point proximity penalty
    const startDist = dist(refPts[0]!, usrPts[0]!);
    const startScore = Math.max(0, Math.min(100, Math.round(100 - startDist * 1.9)));

    const score = Math.round(shapeScore * 0.5 + directionScore * 0.35 + startScore * 0.15);
    const passed = score >= 58 && directionScore >= 55;

    let feedbackVi = `Nét ${idx + 1}: Đẹp và đúng chiều! (${score}/100)`;
    if (directionScore < 55) {
      feedbackVi = `Nét ${idx + 1}: Bị ngược chiều nét viết! Hãy xem lại mũi tên thứ tự nét mẫu.`;
    } else if (startDist > 34) {
      feedbackVi = `Nét ${idx + 1}: Điểm đặt bút lệch vị trí mẫu hoặc sai thứ tự nét.`;
    } else if (!passed) {
      feedbackVi = `Nét ${idx + 1}: Hình dạng nét còn lệch so với chữ mẫu (${score}/100).`;
    }

    perStrokeResults.push({
      strokeNumber: idx + 1,
      score,
      passed,
      directionScore,
      shapeScore,
      feedbackVi,
    });
  }

  for (let idx = compareCount; idx < expectedCount; idx += 1) {
    perStrokeResults.push({
      strokeNumber: idx + 1,
      score: 0,
      passed: false,
      directionScore: 0,
      shapeScore: 0,
      feedbackVi: `Thiếu nét thứ ${idx + 1}.`,
    });
  }

  const avgScore =
    perStrokeResults.length > 0
      ? Math.round(
          perStrokeResults.reduce((acc, r) => acc + r.score, 0) / perStrokeResults.length
        )
      : 0;
  const extraStrokePenalty = drawnCount > expectedCount ? (drawnCount - expectedCount) * 12 : 0;
  const overallScore = Math.max(0, avgScore - extraStrokePenalty);

  const passed =
    strokeCountMatched &&
    overallScore >= 62 &&
    perStrokeResults.every((r) => r.directionScore >= 50);

  let summaryVi: string;
  if (passed) {
    summaryVi = `Xuất sắc! Bạn viết đúng thứ tự ${expectedCount} nét với độ chính xác ${overallScore}/100.`;
  } else if (!strokeCountMatched) {
    summaryVi = `Sai số nét: chữ này có ${expectedCount} nét nhưng bạn đã vẽ ${drawnCount} nét. Hãy luyện lại theo thứ tự nét mẫu.`;
  } else {
    const firstFail = perStrokeResults.find((r) => !r.passed);
    summaryVi = firstFail
      ? `Chưa đạt (${overallScore}/100). ${firstFail.feedbackVi}`
      : `Cần luyện thêm (${overallScore}/100). Hãy bật chế độ viết đè lên nét mẫu.`;
  }

  return {
    passed,
    overallScore,
    strokeCountMatched,
    expectedStrokeCount: expectedCount,
    drawnStrokeCount: drawnCount,
    perStrokeResults,
    summaryVi,
  };
}

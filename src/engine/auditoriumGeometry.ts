import type {
  AuditoriumDimensions,
  AuditoriumSpec,
  Seat3D,
  SeatAdvisorPreference,
  SeatCategory,
  SeatRecommendationCandidate,
  SeatViewMetrics,
} from '../domain/types';
import { calculateSeatPrice } from '../domain/bookingMath';

export const SEATED_EYE_HEIGHT_METERS = 1.12;
export const ROW_LABELS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function computeAuditoriumDimensions(spec: AuditoriumSpec): AuditoriumDimensions {
  const aisleWidth = 1.15;
  const totalAislesWidth = spec.aisleAfterColumns.length * aisleWidth;
  const seatingWidth = (spec.seatsPerRow - 1) * spec.seatSpacing + totalAislesWidth + 1.2;
  const sideWalkwayTotal = 2.6;
  const width = Math.max(seatingWidth + sideWalkwayTotal, spec.screenWidth + 3.2);

  const lastRowZ = spec.firstRowZ + (spec.rows - 1) * spec.rowSpacing;
  const rearWalkway = 2.6;
  const depth = lastRowZ - spec.screenZ + rearWalkway;

  const slopeRad = (spec.floorSlopeDeg * Math.PI) / 180;
  const maxFloorElevation = (spec.rows - 1) * spec.rowSpacing * Math.tan(slopeRad);
  const ceilingHeight = Math.max(
    spec.screenElevation + spec.screenHeight + 1.9,
    maxFloorElevation + 4.35,
  );

  return {
    width: Number(width.toFixed(2)),
    depth: Number(depth.toFixed(2)),
    ceilingHeight: Number(ceilingHeight.toFixed(2)),
    stageDepth: 1.8,
    stageHeight: 0.45,
    screenCenterY: Number((spec.screenElevation + spec.screenHeight / 2).toFixed(2)),
  };
}

export function generateSeatsForAuditorium(
  spec: AuditoriumSpec,
  basePrice: number = 320,
  occupiedSeatIds: ReadonlySet<string> = new Set(),
): {
  seats: Seat3D[];
  walkways: Array<{ x: number; width: number; zStart: number; zEnd: number }>;
} {
  const aisleWidth = 1.15;
  const slopeRad = (spec.floorSlopeDeg * Math.PI) / 180;
  const totalWidth =
    (spec.seatsPerRow - 1) * spec.seatSpacing + spec.aisleAfterColumns.length * aisleWidth;
  const startX = -totalWidth / 2;

  const accessibleKeySet = new Set(
    spec.accessibleSeatCoords.map((c) => `${c.rowIndex}:${c.seatNumber}`),
  );

  const seats: Seat3D[] = [];
  const aisleXs = new Map<number, number>();

  for (let r = 0; r < spec.rows; r++) {
    const rowLetter = ROW_LABELS[r] ?? `R${r + 1}`;
    const z = Number((spec.firstRowZ + r * spec.rowSpacing).toFixed(3));
    const y = Number((r * spec.rowSpacing * Math.tan(slopeRad)).toFixed(3));

    const isRecliner = r >= spec.rows - spec.reclinerRowsFromBack;
    const isPrime = !isRecliner && r >= spec.primeRowStart;

    let currentX = startX;
    for (let s = 1; s <= spec.seatsPerRow; s++) {
      const seatId = `${rowLetter}${s}`;
      const isAccessible = accessibleKeySet.has(`${r}:${s}`);
      const category: SeatCategory = isAccessible
        ? 'ACCESSIBLE'
        : isRecliner
          ? 'RECLINER'
          : isPrime
            ? 'PRIME'
            : 'CLASSIC';

      const price = calculateSeatPrice(basePrice, category);
      const status = occupiedSeatIds.has(seatId)
        ? 'OCCUPIED'
        : isAccessible
          ? 'RESTRICTED'
          : 'AVAILABLE';

      seats.push({
        id: seatId,
        auditoriumId: spec.id,
        row: rowLetter,
        rowIndex: r,
        number: s,
        x: Number(currentX.toFixed(3)),
        y,
        z,
        category,
        priceMultiplier:
          category === 'RECLINER' ? 1.75 : category === 'PRIME' ? 1.25 : 1.0,
        price,
        status,
      });

      if (spec.aisleAfterColumns.includes(s)) {
        const aisleCenterX = currentX + spec.seatSpacing / 2 + aisleWidth / 2;
        if (!aisleXs.has(s)) {
          aisleXs.set(s, Number(aisleCenterX.toFixed(3)));
        }
        currentX += spec.seatSpacing + aisleWidth;
      } else {
        currentX += spec.seatSpacing;
      }
    }
  }

  const lastRowZ = spec.firstRowZ + (spec.rows - 1) * spec.rowSpacing;
  const dims = computeAuditoriumDimensions(spec);
  const halfWidth = dims.width / 2;

  const walkways: Array<{ x: number; width: number; zStart: number; zEnd: number }> = [
    {
      x: Number((-halfWidth + 0.7).toFixed(2)),
      width: 1.1,
      zStart: spec.firstRowZ - 0.8,
      zEnd: lastRowZ + 1.2,
    },
    {
      x: Number((halfWidth - 0.7).toFixed(2)),
      width: 1.1,
      zStart: spec.firstRowZ - 0.8,
      zEnd: lastRowZ + 1.2,
    },
  ];

  for (const [, aisleX] of aisleXs) {
    walkways.push({
      x: aisleX,
      width: aisleWidth,
      zStart: spec.firstRowZ - 0.8,
      zEnd: lastRowZ + 1.2,
    });
  }

  return { seats, walkways };
}

export interface FirstPersonCameraPose {
  seatId: string;
  eyePosition: { x: number; y: number; z: number };
  screenTarget: { x: number; y: number; z: number };
  recommendedFovDeg: number;
  isEstimatedGeometry: boolean;
}

export function computeFirstPersonCameraPose(
  seat: Pick<Seat3D, 'id' | 'x' | 'y' | 'z'>,
  spec: AuditoriumSpec,
): FirstPersonCameraPose {
  const screenCenterY = Number((spec.screenElevation + spec.screenHeight / 2).toFixed(3));
  // Slight forward eye offset (-0.06m toward screen from seat center) matches seated viewer posture
  const eyeZ = Number((seat.z - 0.06).toFixed(3));
  const eyeY = Number((seat.y + SEATED_EYE_HEIGHT_METERS).toFixed(3));
  const eyeX = Number(seat.x.toFixed(3));

  return {
    seatId: seat.id,
    eyePosition: { x: eyeX, y: eyeY, z: eyeZ },
    screenTarget: { x: 0, y: screenCenterY, z: spec.screenZ },
    recommendedFovDeg: spec.format === 'IMAX 2D' ? 56 : 52,
    isEstimatedGeometry: spec.reconstructionConfidence !== 'VERIFIED',
  };
}

export function computeSeatViewMetrics(
  seat: Pick<Seat3D, 'id' | 'row' | 'number' | 'x' | 'y' | 'z' | 'category'>,
  spec: AuditoriumSpec,
): SeatViewMetrics {
  const screenCenterY = spec.screenElevation + spec.screenHeight / 2;
  const eyeX = seat.x;
  const eyeY = seat.y + SEATED_EYE_HEIGHT_METERS;
  const eyeZ = seat.z;

  const dx = 0 - eyeX;
  const dy = screenCenterY - eyeY;
  const dz = spec.screenZ - eyeZ;
  const planarDistance = Math.hypot(dx, dz);
  const distanceMeters = Math.hypot(dx, dy, dz);

  // Horizontal off-axis viewing angle from screen normal (0 deg = dead centre)
  const horizontalAngleRad = Math.atan2(Math.abs(dx), Math.abs(dz));
  const horizontalAngleDeg = (horizontalAngleRad * 180) / Math.PI;

  // Vertical elevation angle to screen center (+ means looking slightly up)
  const verticalAngleRad = Math.atan2(dy, planarDistance);
  const verticalAngleDeg = (verticalAngleRad * 180) / Math.PI;

  // Horizontal field-of-view subtended by screen width from this seat (SMPTE ideal ~36-45 deg)
  const leftEdgeAngle = Math.atan2(-spec.screenWidth / 2 - eyeX, Math.abs(dz));
  const rightEdgeAngle = Math.atan2(spec.screenWidth / 2 - eyeX, Math.abs(dz));
  const fieldOfViewCoverageDeg = Math.abs(((rightEdgeAngle - leftEdgeAngle) * 180) / Math.PI);

  // Deterministic viewing quality score (0-100) based on SMPTE/THX cinema geometry standards
  const idealFov = spec.format === 'IMAX 2D' ? 52 : 40;
  const fovPenalty = Math.min(40, Math.abs(fieldOfViewCoverageDeg - idealFov) * 1.15);
  const horizontalPenalty = Math.min(32, horizontalAngleDeg * 1.1);
  const verticalPenalty =
    verticalAngleDeg > 18
      ? Math.min(35, (verticalAngleDeg - 18) * 2.1)
      : verticalAngleDeg < -12
        ? Math.min(20, Math.abs(verticalAngleDeg + 12) * 1.4)
        : Math.abs(verticalAngleDeg - 4) * 0.45;

  const qualityScore = Math.max(
    28,
    Math.min(99, Math.round(100 - fovPenalty - horizontalPenalty - verticalPenalty)),
  );

  let qualityLabel = 'Balanced Viewing';
  let perspectiveSummary = 'Well-proportioned screen framing with comfortable neck posture.';
  if (qualityScore >= 88) {
    qualityLabel = 'Reference Sweet Spot';
    perspectiveSummary =
      'Centered sightline with ideal SMPTE field-of-view immersion and neutral vertical tilt.';
  } else if (qualityScore >= 76) {
    qualityLabel = 'Strong Immersion';
    perspectiveSummary =
      'Clear, expansive view of the screen with minimal off-axis distortion.';
  } else if (verticalAngleDeg > 19) {
    qualityLabel = 'Close Front Perspective';
    perspectiveSummary =
      'Screen fills peripheral vision; requires noticeable upward gaze toward the centre.';
  } else if (horizontalAngleDeg > 24) {
    qualityLabel = 'Angled Side Perspective';
    perspectiveSummary =
      'Noticeable horizontal viewing offset; slightly asymmetric screen framing.';
  } else if (fieldOfViewCoverageDeg < 28) {
    qualityLabel = 'Distant Overview';
    perspectiveSummary =
      'Relaxed full-frame view from the rear tier with wide acoustic surround depth.';
  }

  return {
    seatId: seat.id,
    row: seat.row,
    number: seat.number,
    category: seat.category,
    eyePosition: {
      x: Number(eyeX.toFixed(2)),
      y: Number(eyeY.toFixed(2)),
      z: Number(eyeZ.toFixed(2)),
    },
    screenTarget: {
      x: 0,
      y: Number(screenCenterY.toFixed(2)),
      z: spec.screenZ,
    },
    distanceMeters: Number(distanceMeters.toFixed(1)),
    horizontalAngleDeg: Number(horizontalAngleDeg.toFixed(1)),
    verticalAngleDeg: Number(verticalAngleDeg.toFixed(1)),
    fieldOfViewCoverageDeg: Number(fieldOfViewCoverageDeg.toFixed(1)),
    qualityScore,
    qualityLabel,
    perspectiveSummary,
    isEstimatedView: spec.reconstructionConfidence !== 'VERIFIED',
  };
}

export function recommendSeatsDeterministically(
  seats: Seat3D[],
  spec: AuditoriumSpec,
  preference: SeatAdvisorPreference,
  groupSize: number = 2,
): SeatRecommendationCandidate[] {
  const clampedGroupSize = Math.max(1, Math.min(6, Math.floor(groupSize)));
  const availableSeats = seats.filter((s) => s.status === 'AVAILABLE');
  if (availableSeats.length === 0) return [];

  // Group available seats by row
  const byRow = new Map<string, Seat3D[]>();
  for (const seat of availableSeats) {
    const list = byRow.get(seat.row) ?? [];
    list.push(seat);
    byRow.set(seat.row, list);
  }

  const aisleSet = new Set(spec.aisleAfterColumns);
  const maxZ = Math.max(...seats.map((s) => s.z));
  const minZ = Math.min(...seats.map((s) => s.z));
  const zSpan = Math.max(0.1, maxZ - minZ);

  const candidates: Array<SeatRecommendationCandidate & { rankScore: number }> = [];

  for (const [, rowSeats] of byRow) {
    rowSeats.sort((a, b) => a.number - b.number);
    for (let i = 0; i <= rowSeats.length - clampedGroupSize; i++) {
      const slice = rowSeats.slice(i, i + clampedGroupSize);
      // Verify contiguous seat numbers without crossing an aisle
      let contiguous = true;
      for (let j = 0; j < slice.length - 1; j++) {
        if (
          slice[j + 1].number !== slice[j].number + 1 ||
          aisleSet.has(slice[j].number)
        ) {
          contiguous = false;
          break;
        }
      }
      if (!contiguous) continue;

      const metricsList = slice.map((s) => computeSeatViewMetrics(s, spec));
      const avgQuality =
        metricsList.reduce((acc, m) => acc + m.qualityScore, 0) / metricsList.length;
      const avgDist =
        metricsList.reduce((acc, m) => acc + m.distanceMeters, 0) / metricsList.length;
      const avgHoriz =
        metricsList.reduce((acc, m) => acc + m.horizontalAngleDeg, 0) / metricsList.length;
      const avgVert =
        metricsList.reduce((acc, m) => acc + m.verticalAngleDeg, 0) / metricsList.length;
      const totalPrice = slice.reduce((acc, s) => acc + s.price, 0);
      const depthRatio = (slice[0].z - minZ) / zSpan; // 0 = front, 1 = back

      let rankScore = avgQuality;
      let deterministicReason = `High optical score (${Math.round(avgQuality)}/100) at ${avgDist.toFixed(1)}m from screen.`;

      switch (preference) {
        case 'centre':
          rankScore = 100 - avgHoriz * 2.8 + avgQuality * 0.35;
          deterministicReason = `Minimal off-axis offset (${avgHoriz.toFixed(1)}°) aligned near auditorium centerline.`;
          break;
        case 'farther_from_screen':
          rankScore = depthRatio * 55 + avgQuality * 0.45 - avgHoriz * 0.5;
          deterministicReason = `Relaxed rear-tier vantage at ${avgDist.toFixed(1)}m with neutral vertical sightline (${avgVert.toFixed(1)}°).`;
          break;
        case 'best_angle':
          rankScore =
            100 - avgHoriz * 1.8 - Math.abs(avgVert - 3) * 2.2 + avgQuality * 0.25;
          deterministicReason = `Near-zero neck strain (${avgVert.toFixed(1)}° vertical, ${avgHoriz.toFixed(1)}° horizontal).`;
          break;
        case 'premium':
          rankScore =
            (slice[0].category === 'RECLINER'
              ? 40
              : slice[0].category === 'PRIME'
                ? 18
                : 0) +
            avgQuality * 0.65;
          deterministicReason = `${slice[0].category === 'RECLINER' ? 'Recliner lounge tier' : 'Prime elevated tier'} pairing comfort with ${Math.round(avgQuality)}/100 screen framing.`;
          break;
        case 'group_seating':
          rankScore = avgQuality * 0.8 + (100 - avgHoriz * 1.5) * 0.2;
          deterministicReason = `${clampedGroupSize} contiguous seats in Row ${slice[0].row} without aisle split (${avgDist.toFixed(1)}m from screen).`;
          break;
        case 'best_overall':
        default:
          rankScore = avgQuality;
          deterministicReason = `Balanced SMPTE sweet spot (${Math.round(avgQuality)}/100) at ${avgDist.toFixed(1)}m with ${avgHoriz.toFixed(1)}° center alignment.`;
          break;
      }

      candidates.push({
        seatIds: slice.map((s) => s.id),
        averageScore: Math.round(avgQuality),
        distanceMeters: Number(avgDist.toFixed(1)),
        horizontalAngleDeg: Number(avgHoriz.toFixed(1)),
        verticalAngleDeg: Number(avgVert.toFixed(1)),
        totalPrice,
        category: slice[0].category,
        deterministicReason,
        rankScore,
      });
    }
  }

  candidates.sort((a, b) => b.rankScore - a.rankScore);
  return candidates.slice(0, 3).map(({ rankScore: _r, ...rest }) => rest);
}

import type { AuditoriumSpec, Seat3D } from '../domain/types';
import { computeSeatViewMetrics } from './auditoriumGeometry';
import type { BuiltDistrictSeatLayout, DistrictSeatNode } from './districtSeatLayout';

export type SeatSensePriority = 'OVERALL' | 'VALUE' | 'CENTRE' | 'PREMIUM';

export interface SeatExperienceEvaluation {
  seatId: string;
  label: string;
  rowLabel: string;
  areaName: string;
  price: number;
  category: Seat3D['category'];
  experienceScore: number; // 0..100 transparent heuristic
  distanceMeters: number;
  horizontalAngleDeg: number;
  verticalAngleDeg: number;
  fovCoverageDeg: number;
  qualityLabel: string;
  explanation: string;
  factors: {
    viewingAngle: number; // 0..100
    screenDistance: number; // 0..100
    horizontalBalance: number; // 0..100
    verticalComfort: number; // 0..100
    valueScore: number; // 0..100
  };
  isGeometryEstimated: boolean;
  disclaimer: string;
}

export type SeatSenseRecommendationTag =
  | 'BEST_OVERALL'
  | 'BEST_VALUE'
  | 'CENTRE_VIEW'
  | 'CLOSEST_TO_SCREEN'
  | 'PREMIUM_EXPERIENCE';

export interface SeatSenseRecommendation {
  tag: SeatSenseRecommendationTag;
  title: string;
  subtitle: string;
  seatId: string;
  evaluation: SeatExperienceEvaluation;
}

function clamp0100(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

/**
 * Computes a transparent, explainable SeatSense Experience Score strictly from actual
 * 3D seat coordinates, screen placement, and verified provider price/category.
 * Never claims to be an official cinema rating.
 */
export function evaluateSeatExperience(
  seat: Seat3D,
  spec: AuditoriumSpec,
  priceRange: { min: number; max: number },
  priority: SeatSensePriority = 'OVERALL',
  nodeMeta?: DistrictSeatNode,
): SeatExperienceEvaluation {
  const metrics = computeSeatViewMetrics(seat, spec);

  // 1. Horizontal viewing angle score (ideal 0°..10°, degrades past 32°)
  const absH = Math.abs(metrics.horizontalAngleDeg);
  const viewingAngle = clamp0100(100 - Math.max(0, absH - 4) * 2.6);

  // 2. Screen distance & FOV coverage score (ideal ~36°..46° horizontal FOV)
  const idealFov = 41;
  const fovDelta = Math.abs(metrics.fieldOfViewCoverageDeg - idealFov);
  const screenDistance = clamp0100(100 - fovDelta * 2.4);

  // 3. Relative horizontal balance (closer to x = 0 centreline)
  const horizontalBalance = clamp0100(100 - (Math.abs(seat.x) / Math.max(4, spec.screenWidth * 0.55)) * 65);

  // 4. Vertical viewing comfort (slight upward tilt 4°..14° is comfortable; steep >24° strains neck)
  const absV = Math.abs(metrics.verticalAngleDeg);
  const verticalComfort = clamp0100(
    absV <= 15 ? 100 - absV * 1.1 : 84 - (absV - 15) * 4.2,
  );

  // 5. Value score (relative to actual price spread in this auditorium)
  const span = Math.max(1, priceRange.max - priceRange.min);
  const normalizedCheapness =
    priceRange.max > priceRange.min ? 1 - (seat.price - priceRange.min) / span : 0.7;
  const valueScore = clamp0100(55 + normalizedCheapness * 45);

  const premiumBonus =
    seat.category === 'RECLINER' ? 100 : seat.category === 'PRIME' ? 84 : 62;

  let weighted: number;
  switch (priority) {
    case 'VALUE':
      weighted =
        viewingAngle * 0.28 +
        screenDistance * 0.24 +
        verticalComfort * 0.16 +
        valueScore * 0.32;
      break;
    case 'CENTRE':
      weighted =
        viewingAngle * 0.42 +
        horizontalBalance * 0.28 +
        screenDistance * 0.18 +
        verticalComfort * 0.12;
      break;
    case 'PREMIUM':
      weighted =
        viewingAngle * 0.26 +
        screenDistance * 0.24 +
        verticalComfort * 0.18 +
        premiumBonus * 0.32;
      break;
    case 'OVERALL':
    default:
      weighted =
        viewingAngle * 0.34 +
        screenDistance * 0.3 +
        horizontalBalance * 0.16 +
        verticalComfort * 0.2;
      break;
  }

  const experienceScore = clamp0100(weighted);

  const parts: string[] = [];
  if (absH <= 8) parts.push('Excellent central viewing angle');
  else if (absH <= 16) parts.push('Comfortable off-centre viewing angle');
  else parts.push(`Angled ${absH.toFixed(0)}° from screen centre`);

  if (fovDelta <= 7) parts.push('balanced distance from the screen');
  else if (metrics.fieldOfViewCoverageDeg > idealFov + 7)
    parts.push('close immersive screen perspective');
  else parts.push('wider rear-hall overview');

  if (absV > 18) parts.push('noticeable upward neck tilt');

  const explanation = `${parts[0]}, ${parts.slice(1).join(', ')}.`;
  const isGeometryEstimated = spec.reconstructionConfidence !== 'VERIFIED';

  return {
    seatId: seat.id,
    label: nodeMeta?.label ?? seat.id,
    rowLabel: nodeMeta?.rowLabel ?? seat.row,
    areaName: nodeMeta?.areaName ?? seat.category,
    price: seat.price,
    category: seat.category,
    experienceScore,
    distanceMeters: Number(metrics.distanceMeters.toFixed(1)),
    horizontalAngleDeg: Number(metrics.horizontalAngleDeg.toFixed(1)),
    verticalAngleDeg: Number(metrics.verticalAngleDeg.toFixed(1)),
    fovCoverageDeg: Math.round(metrics.fieldOfViewCoverageDeg),
    qualityLabel: metrics.qualityLabel,
    explanation,
    factors: {
      viewingAngle,
      screenDistance,
      horizontalBalance,
      verticalComfort,
      valueScore,
    },
    isGeometryEstimated,
    disclaimer: isGeometryEstimated
      ? 'Estimated from live seat coordinates & auditorium geometry (not an official cinema rating).'
      : 'Computed from verified auditorium dimensions & viewing geometry (CineScope metric).',
  };
}

export function buildSeatSenseRecommendations(
  layout: BuiltDistrictSeatLayout,
  priority: SeatSensePriority = 'OVERALL',
): SeatSenseRecommendation[] {
  const availableSeats = layout.seats3D.filter((s) => s.status === 'AVAILABLE');
  if (availableSeats.length === 0) return [];

  const prices = availableSeats.map((s) => s.price).filter((p) => p > 0);
  const priceRange = {
    min: prices.length > 0 ? Math.min(...prices) : 0,
    max: prices.length > 0 ? Math.max(...prices) : 0,
  };

  const evalsOverall = availableSeats.map((s) =>
    evaluateSeatExperience(s, layout.auditoriumSpec3D, priceRange, priority, layout.seatsById[s.id]),
  );
  const evalsValue = availableSeats.map((s) =>
    evaluateSeatExperience(s, layout.auditoriumSpec3D, priceRange, 'VALUE', layout.seatsById[s.id]),
  );
  const evalsCentre = availableSeats.map((s) =>
    evaluateSeatExperience(s, layout.auditoriumSpec3D, priceRange, 'CENTRE', layout.seatsById[s.id]),
  );
  const evalsPremium = availableSeats.map((s) =>
    evaluateSeatExperience(s, layout.auditoriumSpec3D, priceRange, 'PREMIUM', layout.seatsById[s.id]),
  );

  const pickBest = (list: SeatExperienceEvaluation[]) =>
    [...list].sort((a, b) => b.experienceScore - a.experienceScore || a.distanceMeters - b.distanceMeters)[0];

  const bestOverall = pickBest(evalsOverall);
  const bestValue = pickBest(evalsValue);
  const centreView = pickBest(evalsCentre);
  const closest = [...evalsOverall].sort(
    (a, b) => a.distanceMeters - b.distanceMeters || Math.abs(a.horizontalAngleDeg) - Math.abs(b.horizontalAngleDeg),
  )[0];
  const premiumPick = pickBest(evalsPremium);

  const out: SeatSenseRecommendation[] = [];
  const push = (
    tag: SeatSenseRecommendationTag,
    title: string,
    subtitle: string,
    ev: SeatExperienceEvaluation | undefined,
  ) => {
    if (!ev) return;
    out.push({ tag, title, subtitle, seatId: ev.seatId, evaluation: ev });
  };

  push('BEST_OVERALL', 'Best Overall View', 'Optimal angle & balanced distance', bestOverall);
  push('BEST_VALUE', 'Best Value', 'Strong sightline at lower ticket cost', bestValue);
  push('CENTRE_VIEW', 'Centre View', 'Minimal horizontal screen distortion', centreView);
  push('CLOSEST_TO_SCREEN', 'Closest to Screen', 'Maximum field-of-view immersion', closest);
  push('PREMIUM_EXPERIENCE', 'Premium Experience', 'Elevated category with clear acoustics', premiumPick);

  return out;
}

export function compareSeatsSideBySide(
  seatIds: string[],
  layout: BuiltDistrictSeatLayout,
  priority: SeatSensePriority = 'OVERALL',
): SeatExperienceEvaluation[] {
  const uniqueIds = Array.from(new Set(seatIds)).slice(0, 3);
  const allPrices = layout.seats3D.map((s) => s.price).filter((p) => p > 0);
  const priceRange = {
    min: allPrices.length > 0 ? Math.min(...allPrices) : 0,
    max: allPrices.length > 0 ? Math.max(...allPrices) : 0,
  };

  const out: SeatExperienceEvaluation[] = [];
  for (const id of uniqueIds) {
    const s3d = layout.seats3D.find((s) => s.id === id);
    if (!s3d) continue;
    out.push(
      evaluateSeatExperience(s3d, layout.auditoriumSpec3D, priceRange, priority, layout.seatsById[id]),
    );
  }
  return out;
}

/**
 * Finds genuine contiguous available seats on the same row for CineScope Squad group booking.
 * Respects physical aisles (null cells in row.cells) and provider maxSelectableTickets.
 */
export interface AdjacentGroupOption {
  rowLabel: string;
  areaName: string;
  unitPrice: number;
  seatIds: string[];
  labels: string[];
  totalPrice: number;
  avgExperienceScore: number;
}

export function findAdjacentSeatsForGroup(
  layout: BuiltDistrictSeatLayout,
  requestedSize: number,
): {
  groupSize: number;
  maxAllowedByProvider: number;
  options: AdjacentGroupOption[];
} {
  const maxAllowedByProvider = layout.maxSelectableTickets;
  const groupSize = Math.max(1, Math.min(maxAllowedByProvider, Math.round(requestedSize)));

  if (layout.mode !== 'COORDINATE_GRID' && layout.mode !== 'PROVISIONAL_ROW_MAP') {
    return { groupSize, maxAllowedByProvider, options: [] };
  }

  const allPrices = layout.seats3D.map((s) => s.price).filter((p) => p > 0);
  const priceRange = {
    min: allPrices.length > 0 ? Math.min(...allPrices) : 0,
    max: allPrices.length > 0 ? Math.max(...allPrices) : 0,
  };
  const s3dById = new Map(layout.seats3D.map((s) => [s.id, s]));

  const options: AdjacentGroupOption[] = [];

  for (const section of layout.sections) {
    for (const row of section.rows) {
      let run: DistrictSeatNode[] = [];

      const flushRun = () => {
        if (run.length < groupSize) {
          run = [];
          return;
        }
        // Pick the best centred window within this contiguous block
        let bestWindow: DistrictSeatNode[] | null = null;
        let bestAvgScore = -1;

        for (let start = 0; start <= run.length - groupSize; start++) {
          const slice = run.slice(start, start + groupSize);
          let sumScore = 0;
          for (const node of slice) {
            const s3d = s3dById.get(node.id);
            if (s3d) {
              sumScore += evaluateSeatExperience(
                s3d,
                layout.auditoriumSpec3D,
                priceRange,
                'OVERALL',
                node,
              ).experienceScore;
            } else {
              sumScore += 70;
            }
          }
          const avg = sumScore / slice.length;
          if (avg > bestAvgScore) {
            bestAvgScore = avg;
            bestWindow = slice;
          }
        }

        if (bestWindow) {
          const totalPrice = Number(bestWindow.reduce((sum, n) => sum + n.price, 0).toFixed(2));
          options.push({
            rowLabel: row.rowLabel,
            areaName: section.name,
            unitPrice: bestWindow[0].price,
            seatIds: bestWindow.map((n) => n.id),
            labels: bestWindow.map((n) => n.label),
            totalPrice,
            avgExperienceScore: Math.round(bestAvgScore),
          });
        }
        run = [];
      };

      for (const cell of row.cells) {
        if (cell && cell.status === 'available') {
          run.push(cell);
        } else {
          flushRun();
        }
      }
      flushRun();
    }
  }

  options.sort((a, b) => b.avgExperienceScore - a.avgExperienceScore || a.totalPrice - b.totalPrice);
  return {
    groupSize,
    maxAllowedByProvider,
    options: options.slice(0, 6),
  };
}

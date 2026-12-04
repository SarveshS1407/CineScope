import type {
  AuditoriumSpec,
  ReconstructedAuditoriumModel,
  ReconstructionConfidence,
} from '../domain/types';
import {
  computeAuditoriumDimensions,
  generateSeatsForAuditorium,
} from './auditoriumGeometry';

export interface ConfidenceMeta {
  level: ReconstructionConfidence;
  label: string;
  shortDescription: string;
  disclaimer: string;
}

export const CONFIDENCE_METADATA: Record<ReconstructionConfidence, ConfidenceMeta> = {
  VERIFIED: {
    level: 'VERIFIED',
    label: 'Verified Measurements',
    shortDescription: 'Architectural dimensions and row slope corroborated from partner specs.',
    disclaimer:
      'Demonstration verified profile: coordinates represent calibrated reference geometry for this demo auditorium.',
  },
  HIGH_CONFIDENCE: {
    level: 'HIGH_CONFIDENCE',
    label: 'High Confidence',
    shortDescription: 'Primary screen width, seating rows, and aisle placements corroborated.',
    disclaimer:
      'High-confidence reconstruction: minor armrest and riser tolerances may vary slightly in-venue.',
  },
  ESTIMATED: {
    level: 'ESTIMATED',
    label: 'Estimated Layout',
    shortDescription: 'Floor inclination and screen elevation inferred from partial cinema specifications.',
    disclaimer:
      'Estimated auditorium model: screen perspective is an approximation, not a surveyed laser scan.',
  },
  TEMPLATE: {
    level: 'TEMPLATE',
    label: 'Standard Template',
    shortDescription: 'Generic auditorium geometry applied where venue-specific measurements are unavailable.',
    disclaimer:
      'Template auditorium preview: exact row elevation and wall proportions are not verified for this venue.',
  },
};

export class CinemaReconstructionEngine {
  private modelCache = new Map<string, ReconstructedAuditoriumModel>();

  public reconstruct(
    spec: AuditoriumSpec,
    basePrice: number = 320,
    occupiedSeatIds: ReadonlySet<string> = new Set(),
  ): ReconstructedAuditoriumModel {
    const cacheKey = `${spec.id}:${spec.rows}x${spec.seatsPerRow}:${spec.screenWidth}x${spec.screenHeight}:${spec.floorSlopeDeg}`;
    const cached = this.modelCache.get(cacheKey);

    if (cached && occupiedSeatIds.size === 0 && basePrice === 320) {
      return cached;
    }

    const dimensions = computeAuditoriumDimensions(spec);
    const { seats, walkways } = generateSeatsForAuditorium(spec, basePrice, occupiedSeatIds);

    const model: ReconstructedAuditoriumModel = {
      spec,
      dimensions,
      seats,
      walkways,
      generatedAt: new Date().toISOString(),
      cacheKey,
    };

    if (occupiedSeatIds.size === 0 && basePrice === 320) {
      this.modelCache.set(cacheKey, model);
    }

    return model;
  }

  public getCachedModelCount(): number {
    return this.modelCache.size;
  }

  public clearCache(): void {
    this.modelCache.clear();
  }
}

export const reconstructionEngine = new CinemaReconstructionEngine();

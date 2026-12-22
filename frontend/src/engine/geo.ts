import type { GameDefinition, LatLng, Zone } from './schema';

const EARTH_RADIUS_METERS = 6371000;
const COMPASS_LABELS = ['N', 'NO', 'O', 'SO', 'S', 'SW', 'W', 'NW'] as const;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDegrees(from: LatLng, to: LatLng): number {
  const lat1 = toRadians(from.lat);
  const lat2 = toRadians(to.lat);
  const dLng = toRadians(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const raw = toDegrees(Math.atan2(y, x));
  return (raw + 360) % 360;
}

export function bearingToCompassLabel(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return COMPASS_LABELS[index];
}

export function getZoneCenter(zone: Zone): LatLng {
  if (zone.shape.type === 'circle') {
    return zone.shape.center;
  }
  const pts = zone.shape.points;
  if (pts.length === 0) {
    return { lat: 0, lng: 0 };
  }
  const sum = pts.reduce(
    (acc, pt) => ({ lat: acc.lat + pt.lat, lng: acc.lng + pt.lng }),
    { lat: 0, lng: 0 }
  );
  return { lat: sum.lat / pts.length, lng: sum.lng / pts.length };
}

export function isPointInPolygon(point: LatLng, polygon: LatLng[]): boolean {
  if (polygon.length < 3) {
    return false;
  }
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].lng;
    const yi = polygon[i].lat;
    const xj = polygon[j].lng;
    const yj = polygon[j].lat;

    const intersect =
      yi > point.lat !== yj > point.lat &&
      point.lng < ((xj - xi) * (point.lat - yi)) / (yj - yi) + xi;
    if (intersect) {
      inside = !inside;
    }
  }
  return inside;
}

export function isPointInZone(point: LatLng, zone: Zone): boolean {
  if (zone.shape.type === 'circle') {
    return haversineDistanceMeters(point, zone.shape.center) <= zone.shape.radiusMeters;
  }
  return isPointInPolygon(point, zone.shape.points);
}

export function distanceToZoneMeters(point: LatLng, zone: Zone): number {
  if (isPointInZone(point, zone)) {
    return 0;
  }
  if (zone.shape.type === 'circle') {
    return Math.max(
      0,
      haversineDistanceMeters(point, zone.shape.center) - zone.shape.radiusMeters
    );
  }
  const center = getZoneCenter(zone);
  let minDist = haversineDistanceMeters(point, center);
  for (const pt of zone.shape.points) {
    const d = haversineDistanceMeters(point, pt);
    if (d < minDist) {
      minDist = d;
    }
  }
  return minDist;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

export function formatCoords(pos: LatLng): string {
  return `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`;
}

export function formatGcCoordinates(pos: LatLng): string {
  const latHemi = pos.lat >= 0 ? 'N' : 'S';
  const lngHemi = pos.lng >= 0 ? 'E' : 'W';
  const absLat = Math.abs(pos.lat);
  const absLng = Math.abs(pos.lng);
  const latDeg = Math.floor(absLat);
  const lngDeg = Math.floor(absLng);
  const latMin = (absLat - latDeg) * 60;
  const lngMin = (absLng - lngDeg) * 60;
  return `${latHemi} ${String(latDeg).padStart(2, '0')}° ${latMin.toFixed(3).padStart(6, '0')} ${lngHemi} ${String(lngDeg).padStart(3, '0')}° ${lngMin.toFixed(3).padStart(6, '0')}`;
}

export function projectPoint(
  origin: LatLng,
  distanceMeters: number,
  bearingDeg: number
): LatLng {
  const angularDist = distanceMeters / EARTH_RADIUS_METERS;
  const bearingRad = toRadians(bearingDeg);
  const lat1 = toRadians(origin.lat);
  const lng1 = toRadians(origin.lng);

  const sinLat1 = Math.sin(lat1);
  const cosLat1 = Math.cos(lat1);
  const sinAd = Math.sin(angularDist);
  const cosAd = Math.cos(angularDist);

  const lat2 = Math.asin(
    Math.min(1, Math.max(-1, sinLat1 * cosAd + cosLat1 * sinAd * Math.cos(bearingRad)))
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearingRad) * sinAd * cosLat1,
      cosAd - sinLat1 * Math.sin(lat2)
    );

  const normLng = ((((toDegrees(lng2) + 540) % 360) + 360) % 360) - 180;
  return {
    lat: Number(toDegrees(lat2).toFixed(6)),
    lng: Number(normLng.toFixed(6)),
  };
}

export function shiftPointRelative(point: LatLng, origin: LatLng, anchor: LatLng): LatLng {
  const dLat = point.lat - origin.lat;
  const origCos = Math.cos(toRadians(origin.lat));
  const anchorCos = Math.max(0.2, Math.cos(toRadians(anchor.lat)));
  const dLng = (point.lng - origin.lng) * (origCos / anchorCos);
  return {
    lat: Number((anchor.lat + dLat).toFixed(6)),
    lng: Number((anchor.lng + dLng).toFixed(6)),
  };
}

export function relocateGameForPlayAnywhere(
  game: GameDefinition,
  anchor: LatLng
): GameDefinition {
  const origin = game.meta.startLocation;
  const zones: Zone[] = game.zones.map((zone) => {
    if (zone.shape.type === 'circle') {
      return {
        ...zone,
        shape: {
          ...zone.shape,
          center: shiftPointRelative(zone.shape.center, origin, anchor),
        },
      };
    }
    return {
      ...zone,
      shape: {
        ...zone.shape,
        points: zone.shape.points.map((pt) => shiftPointRelative(pt, origin, anchor)),
      },
    };
  });

  const minigames = (game.minigames ?? []).map((mg) => {
    if (
      mg.config.type === 'hotCold' &&
      !mg.config.targetZoneId &&
      typeof mg.config.targetLat === 'number' &&
      typeof mg.config.targetLng === 'number'
    ) {
      const shifted = shiftPointRelative(
        { lat: mg.config.targetLat, lng: mg.config.targetLng },
        origin,
        anchor
      );
      return {
        ...mg,
        config: {
          ...mg.config,
          targetLat: shifted.lat,
          targetLng: shifted.lng,
        },
      };
    }
    return mg;
  });

  return {
    ...game,
    meta: {
      ...game.meta,
      startLocation: {
        lat: Number(anchor.lat.toFixed(6)),
        lng: Number(anchor.lng.toFixed(6)),
      },
    },
    zones,
    minigames,
  };
}

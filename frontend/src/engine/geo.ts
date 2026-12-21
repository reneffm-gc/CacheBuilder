import type { LatLng, Zone } from './schema';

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

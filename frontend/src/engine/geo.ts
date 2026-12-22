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

function roundCoord(value: number): number {
  return Number(value.toFixed(6));
}

function normalizeDecimalString(raw: string): number {
  return Number(raw.trim().replace(',', '.'));
}

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function parseCoordinates(raw: string): LatLng | null {
  const input = raw.trim();
  if (!input) return null;

  // 1) DMS with hemisphere before or after: e.g. N 50° 00' 02.0" E 008° 40' 16.3" or 50°00'02"N 8°40'16"E
  const dmsHemiFirst =
    /^([NSns])\s*(\d{1,2})\s*[°ºd:\s]\s*(\d{1,2})\s*['′m:\s]\s*(\d{1,2}(?:[.,]\d+)?)\s*["″s]?\s*[,;/\s]+\s*([EOWOeow])\s*(\d{1,3})\s*[°ºd:\s]\s*(\d{1,2})\s*['′m:\s]\s*(\d{1,2}(?:[.,]\d+)?)\s*["″s]?$/;
  const mDmsFirst = input.match(dmsHemiFirst);
  if (mDmsFirst) {
    const latDeg = Number(mDmsFirst[2]);
    const latMin = Number(mDmsFirst[3]);
    const latSec = normalizeDecimalString(mDmsFirst[4]);
    const lngDeg = Number(mDmsFirst[6]);
    const lngMin = Number(mDmsFirst[7]);
    const lngSec = normalizeDecimalString(mDmsFirst[8]);
    if (
      latDeg >= 0 &&
      latDeg <= 90 &&
      lngDeg >= 0 &&
      lngDeg <= 180 &&
      latMin >= 0 &&
      latMin < 60 &&
      lngMin >= 0 &&
      lngMin < 60 &&
      latSec >= 0 &&
      latSec < 60 &&
      lngSec >= 0 &&
      lngSec < 60
    ) {
      const latSign = mDmsFirst[1].toUpperCase() === 'S' ? -1 : 1;
      const lngSign = mDmsFirst[5].toUpperCase() === 'W' ? -1 : 1;
      const lat = latSign * (latDeg + latMin / 60 + latSec / 3600);
      const lng = lngSign * (lngDeg + lngMin / 60 + lngSec / 3600);
      if (isValidLatLng(lat, lng)) {
        return { lat: roundCoord(lat), lng: roundCoord(lng) };
      }
    }
    return null;
  }

  const dmsHemiLast =
    /^(\d{1,2})\s*[°ºd:\s]\s*(\d{1,2})\s*['′m:\s]\s*(\d{1,2}(?:[.,]\d+)?)\s*["″s]?\s*([NSns])\s*[,;/\s]+\s*(\d{1,3})\s*[°ºd:\s]\s*(\d{1,2})\s*['′m:\s]\s*(\d{1,2}(?:[.,]\d+)?)\s*["″s]?\s*([EOWOeow])$/;
  const mDmsLast = input.match(dmsHemiLast);
  if (mDmsLast) {
    const latDeg = Number(mDmsLast[1]);
    const latMin = Number(mDmsLast[2]);
    const latSec = normalizeDecimalString(mDmsLast[3]);
    const lngDeg = Number(mDmsLast[5]);
    const lngMin = Number(mDmsLast[6]);
    const lngSec = normalizeDecimalString(mDmsLast[7]);
    if (
      latDeg >= 0 &&
      latDeg <= 90 &&
      lngDeg >= 0 &&
      lngDeg <= 180 &&
      latMin >= 0 &&
      latMin < 60 &&
      lngMin >= 0 &&
      lngMin < 60 &&
      latSec >= 0 &&
      latSec < 60 &&
      lngSec >= 0 &&
      lngSec < 60
    ) {
      const latSign = mDmsLast[4].toUpperCase() === 'S' ? -1 : 1;
      const lngSign = mDmsLast[8].toUpperCase() === 'W' ? -1 : 1;
      const lat = latSign * (latDeg + latMin / 60 + latSec / 3600);
      const lng = lngSign * (lngDeg + lngMin / 60 + lngSec / 3600);
      if (isValidLatLng(lat, lng)) {
        return { lat: roundCoord(lat), lng: roundCoord(lng) };
      }
    }
    return null;
  }

  // 2) Geocaching DDM: e.g. N 50 00.033 E 008 40.272 / N 50° 00.033' E 008° 40.272' / N50 00,033 O008 40,272
  const ddmHemiFirst =
    /^([NSns])\s*(\d{1,2})\s*[°ºd\s]\s*(\d{1,2}(?:[.,]\d+)?)\s*['′m]?\s*[,;/\s]*\s*([EOWOeow])\s*(\d{1,3})\s*[°ºd\s]\s*(\d{1,2}(?:[.,]\d+)?)\s*['′m]?$/;
  const mDdmFirst = input.match(ddmHemiFirst);
  if (mDdmFirst) {
    const latDeg = Number(mDdmFirst[2]);
    const latMin = normalizeDecimalString(mDdmFirst[3]);
    const lngDeg = Number(mDdmFirst[5]);
    const lngMin = normalizeDecimalString(mDdmFirst[6]);
    if (
      latDeg >= 0 &&
      latDeg <= 90 &&
      lngDeg >= 0 &&
      lngDeg <= 180 &&
      latMin >= 0 &&
      latMin < 60 &&
      lngMin >= 0 &&
      lngMin < 60
    ) {
      const latSign = mDdmFirst[1].toUpperCase() === 'S' ? -1 : 1;
      const lngSign = mDdmFirst[4].toUpperCase() === 'W' ? -1 : 1;
      const lat = latSign * (latDeg + latMin / 60);
      const lng = lngSign * (lngDeg + lngMin / 60);
      if (isValidLatLng(lat, lng)) {
        return { lat: roundCoord(lat), lng: roundCoord(lng) };
      }
    }
    return null;
  }

  const ddmHemiLast =
    /^(\d{1,2})\s*[°ºd\s]\s*(\d{1,2}(?:[.,]\d+)?)\s*['′m]?\s*([NSns])\s*[,;/\s]*\s*(\d{1,3})\s*[°ºd\s]\s*(\d{1,2}(?:[.,]\d+)?)\s*['′m]?\s*([EOWOeow])$/;
  const mDdmLast = input.match(ddmHemiLast);
  if (mDdmLast) {
    const latDeg = Number(mDdmLast[1]);
    const latMin = normalizeDecimalString(mDdmLast[2]);
    const lngDeg = Number(mDdmLast[4]);
    const lngMin = normalizeDecimalString(mDdmLast[5]);
    if (
      latDeg >= 0 &&
      latDeg <= 90 &&
      lngDeg >= 0 &&
      lngDeg <= 180 &&
      latMin >= 0 &&
      latMin < 60 &&
      lngMin >= 0 &&
      lngMin < 60
    ) {
      const latSign = mDdmLast[3].toUpperCase() === 'S' ? -1 : 1;
      const lngSign = mDdmLast[6].toUpperCase() === 'W' ? -1 : 1;
      const lat = latSign * (latDeg + latMin / 60);
      const lng = lngSign * (lngDeg + lngMin / 60);
      if (isValidLatLng(lat, lng)) {
        return { lat: roundCoord(lat), lng: roundCoord(lng) };
      }
    }
    return null;
  }

  // 3) Decimal degrees with hemisphere letters: e.g. N 50.00055 E 8.67120
  const decHemi =
    /^([NSns])\s*(\d{1,2}(?:[.,]\d+)?)\s*[°º]?\s*[,;/\s]+\s*([EOWOeow])\s*(\d{1,3}(?:[.,]\d+)?)\s*[°º]?$/;
  const mDecHemi = input.match(decHemi);
  if (mDecHemi) {
    const latAbs = normalizeDecimalString(mDecHemi[2]);
    const lngAbs = normalizeDecimalString(mDecHemi[4]);
    const lat = (mDecHemi[1].toUpperCase() === 'S' ? -1 : 1) * latAbs;
    const lng = (mDecHemi[3].toUpperCase() === 'W' ? -1 : 1) * lngAbs;
    if (isValidLatLng(lat, lng)) {
      return { lat: roundCoord(lat), lng: roundCoord(lng) };
    }
    return null;
  }

  // 4) Plain decimal degrees: e.g. "50.00055, 8.67120", "50.00055 8.67120", "-33.8688 / 151.2093", "50,00055; 8,67120"
  let decParts: string[] | null = null;
  if (/[;/]/.test(input)) {
    decParts = input.split(/[;/]/).map((s) => s.trim().replace(',', '.'));
  } else {
    const mCommaSep = input.match(/^([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/);
    if (mCommaSep) {
      decParts = [mCommaSep[1], mCommaSep[2]];
    } else {
      const mWsSep = input.match(/^([+-]?\d+(?:[.,]\d+)?)\s+([+-]?\d+(?:[.,]\d+)?)$/);
      if (mWsSep) {
        decParts = [mWsSep[1].replace(',', '.'), mWsSep[2].replace(',', '.')];
      }
    }
  }

  if (decParts && decParts.length === 2) {
    const lat = Number(decParts[0]);
    const lng = Number(decParts[1]);
    if (isValidLatLng(lat, lng)) {
      return { lat: roundCoord(lat), lng: roundCoord(lng) };
    }
  }

  return null;
}

export function moveZoneToCenter(zone: Zone, targetCenter: LatLng): Zone {
  const nextCenter: LatLng = {
    lat: roundCoord(targetCenter.lat),
    lng: roundCoord(targetCenter.lng),
  };
  if (zone.shape.type === 'circle') {
    return {
      ...zone,
      shape: {
        ...zone.shape,
        center: nextCenter,
      },
    };
  }
  const origin = getZoneCenter(zone);
  return {
    ...zone,
    shape: {
      ...zone.shape,
      points: zone.shape.points.map((pt) => shiftPointRelative(pt, origin, nextCenter)),
    },
  };
}

export function updatePolygonVertex(zone: Zone, index: number, pos: LatLng): Zone {
  if (
    zone.shape.type !== 'polygon' ||
    index < 0 ||
    index >= zone.shape.points.length
  ) {
    return zone;
  }
  const rounded: LatLng = { lat: roundCoord(pos.lat), lng: roundCoord(pos.lng) };
  return {
    ...zone,
    shape: {
      ...zone.shape,
      points: zone.shape.points.map((pt, i) => (i === index ? rounded : pt)),
    },
  };
}

export function insertPolygonVertex(
  zone: Zone,
  afterIndex: number,
  pos: LatLng
): Zone {
  if (
    zone.shape.type !== 'polygon' ||
    afterIndex < 0 ||
    afterIndex >= zone.shape.points.length
  ) {
    return zone;
  }
  const rounded: LatLng = { lat: roundCoord(pos.lat), lng: roundCoord(pos.lng) };
  const nextPoints = [...zone.shape.points];
  nextPoints.splice(afterIndex + 1, 0, rounded);
  return {
    ...zone,
    shape: {
      ...zone.shape,
      points: nextPoints,
    },
  };
}

export function removePolygonVertex(zone: Zone, index: number): Zone {
  if (
    zone.shape.type !== 'polygon' ||
    zone.shape.points.length <= 3 ||
    index < 0 ||
    index >= zone.shape.points.length
  ) {
    return zone;
  }
  return {
    ...zone,
    shape: {
      ...zone.shape,
      points: zone.shape.points.filter((_, i) => i !== index),
    },
  };
}

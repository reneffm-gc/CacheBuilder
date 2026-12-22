import { describe, expect, it } from 'vitest';
import {
  bearingDegrees,
  bearingToCompassLabel,
  distanceToZoneMeters,
  formatDistance,
  formatGcCoordinates,
  getZoneCenter,
  haversineDistanceMeters,
  insertPolygonVertex,
  isPointInZone,
  moveZoneToCenter,
  parseCoordinates,
  projectPoint,
  relocateGameForPlayAnywhere,
  removePolygonVertex,
  shiftPointRelative,
  updatePolygonVertex,
} from '../geo';
import { createDemoGame } from '../sampleGame';
import type { Zone } from '../schema';

describe('geo helpers', () => {
  it('calculates haversine distance accurately', () => {
    const a = { lat: 51.3127, lng: 9.4797 };
    const b = { lat: 51.3136, lng: 9.4797 }; // ~100 m north
    const dist = haversineDistanceMeters(a, b);
    expect(dist).toBeGreaterThan(95);
    expect(dist).toBeLessThan(105);
  });

  it('returns bearing and compass label', () => {
    const origin = { lat: 51.0, lng: 9.0 };
    const north = { lat: 51.01, lng: 9.0 };
    const east = { lat: 51.0, lng: 9.01 };

    const northDeg = bearingDegrees(origin, north);
    const eastDeg = bearingDegrees(origin, east);

    expect(northDeg).toBeCloseTo(0, 0);
    expect(bearingToCompassLabel(northDeg)).toBe('N');
    expect(eastDeg).toBeGreaterThan(85);
    expect(eastDeg).toBeLessThan(95);
    expect(bearingToCompassLabel(eastDeg)).toBe('O');
  });

  it('checks circle zone membership and distance', () => {
    const circleZone: Zone = {
      id: 'z1',
      name: 'Kreis',
      description: '',
      shape: {
        type: 'circle',
        center: { lat: 51.313, lng: 9.48 },
        radiusMeters: 30,
      },
      active: true,
      visible: true,
      showOnMap: true,
    };

    expect(isPointInZone({ lat: 51.3131, lng: 9.48 }, circleZone)).toBe(true);
    expect(isPointInZone({ lat: 51.314, lng: 9.48 }, circleZone)).toBe(false);
    expect(distanceToZoneMeters({ lat: 51.3131, lng: 9.48 }, circleZone)).toBe(0);
    expect(distanceToZoneMeters({ lat: 51.314, lng: 9.48 }, circleZone)).toBeGreaterThan(70);
  });

  it('checks polygon zone membership', () => {
    const polyZone: Zone = {
      id: 'z2',
      name: 'Polygon',
      description: '',
      shape: {
        type: 'polygon',
        points: [
          { lat: 51.0, lng: 9.0 },
          { lat: 51.0, lng: 9.01 },
          { lat: 51.01, lng: 9.01 },
          { lat: 51.01, lng: 9.0 },
        ],
      },
      active: true,
      visible: true,
      showOnMap: true,
    };

    expect(isPointInZone({ lat: 51.005, lng: 9.005 }, polyZone)).toBe(true);
    expect(isPointInZone({ lat: 51.02, lng: 9.005 }, polyZone)).toBe(false);
  });

  it('formats meters and kilometers in German locale', () => {
    expect(formatDistance(42.4)).toBe('42 m');
    expect(formatDistance(1250)).toBe('1,3 km');
  });

  it('shifts coordinates relatively for Play-Anywhere and preserves distances', () => {
    const origin = { lat: 51.3127, lng: 9.4797 };
    const anchor = { lat: 48.1372, lng: 11.5755 }; // Munich
    const target = { lat: 51.3137, lng: 9.4812 };

    const shifted = shiftPointRelative(target, origin, anchor);
    const origDist = haversineDistanceMeters(origin, target);
    const shiftedDist = haversineDistanceMeters(anchor, shifted);
    expect(Math.abs(origDist - shiftedDist)).toBeLessThan(2);

    const demo = createDemoGame();
    const origZ1 = demo.zones[0];
    const relocated = relocateGameForPlayAnywhere(demo, anchor);
    expect(relocated.meta.startLocation.lat).toBeCloseTo(anchor.lat, 5);
    expect(relocated.meta.startLocation.lng).toBeCloseTo(anchor.lng, 5);
    // Does not mutate original
    expect(demo.meta.startLocation.lat).toBeCloseTo(origin.lat, 5);

    if (origZ1.shape.type === 'circle' && relocated.zones[0].shape.type === 'circle') {
      const dOrig = haversineDistanceMeters(demo.meta.startLocation, origZ1.shape.center);
      const dNew = haversineDistanceMeters(
        relocated.meta.startLocation,
        relocated.zones[0].shape.center
      );
      expect(Math.abs(dOrig - dNew)).toBeLessThan(2);
    }
    // Polygon zone shifted too
    expect(relocated.zones[1].shape.type).toBe('polygon');
    if (relocated.zones[1].shape.type === 'polygon') {
      expect(relocated.zones[1].shape.points[0].lat).toBeLessThan(49);
    }
  });

  it('projects coordinates and formats Geocaching coordinates', () => {
    const origin = { lat: 51.3127, lng: 9.4797 };
    const projectedNorth = projectPoint(origin, 100, 0);
    const dist = haversineDistanceMeters(origin, projectedNorth);
    expect(Math.abs(dist - 100)).toBeLessThan(1);
    expect(bearingDegrees(origin, projectedNorth)).toBeCloseTo(0, 0);

    const formatted = formatGcCoordinates(origin);
    expect(formatted).toBe('N 51° 18.762 E 009° 28.782');
    expect(formatGcCoordinates({ lat: -33.8688, lng: -70.6693 })).toMatch(
      /^S 33° \d{2}\.\d{3} W 070° \d{2}\.\d{3}$/
    );
  });

  it('parses Geocaching DDM, DMS, and decimal coordinate formats', () => {
    // Geocaching DDM without symbols
    const gcPlain = parseCoordinates('N 50 00.033 E 008 40.272');
    expect(gcPlain).not.toBeNull();
    expect(gcPlain!.lat).toBeCloseTo(50.00055, 5);
    expect(gcPlain!.lng).toBeCloseTo(8.6712, 5);

    // DDM with degree/minute symbols
    const gcSymbols = parseCoordinates("N 50° 00.033' E 008° 40.272'");
    expect(gcSymbols).toEqual(gcPlain);

    // German O hemisphere and comma decimals
    const gcGerman = parseCoordinates('N50 00,033 O008 40,272');
    expect(gcGerman).toEqual(gcPlain);

    // Southern/Western hemispheres
    const sw = parseCoordinates('S 33° 52.128 W 151° 12.558');
    expect(sw).not.toBeNull();
    expect(sw!.lat).toBeCloseTo(-33.8688, 4);
    expect(sw!.lng).toBeCloseTo(-151.2093, 4);

    // DDM hemisphere trailing
    const trailing = parseCoordinates('50° 00.033 N 008° 40.272 E');
    expect(trailing).toEqual(gcPlain);

    // DMS hemisphere first & last
    const dms1 = parseCoordinates(`N 50° 00' 02.0" E 008° 40' 16.3"`);
    expect(dms1).not.toBeNull();
    expect(dms1!.lat).toBeCloseTo(50.000556, 4);
    expect(dms1!.lng).toBeCloseTo(8.671194, 4);

    const dms2 = parseCoordinates(`50°00'02"N 8°40'16"E`);
    expect(dms2).not.toBeNull();
    expect(dms2!.lat).toBeCloseTo(50.000556, 4);
    expect(dms2!.lng).toBeCloseTo(8.671111, 4);

    // Decimal degrees variants
    expect(parseCoordinates('50.00055, 8.67120')).toEqual({ lat: 50.00055, lng: 8.6712 });
    expect(parseCoordinates('50.00055 8.67120')).toEqual({ lat: 50.00055, lng: 8.6712 });
    expect(parseCoordinates('-33.8688 / 151.2093')).toEqual({ lat: -33.8688, lng: 151.2093 });
    expect(parseCoordinates('50,00055; 8,67120')).toEqual({ lat: 50.00055, lng: 8.6712 });
    expect(parseCoordinates('N 50.00055 E 8.67120')).toEqual({ lat: 50.00055, lng: 8.6712 });

    // Invalid / out-of-range inputs
    expect(parseCoordinates('')).toBeNull();
    expect(parseCoordinates('   ')).toBeNull();
    expect(parseCoordinates('not coordinates')).toBeNull();
    expect(parseCoordinates('91.0, 8.0')).toBeNull();
    expect(parseCoordinates('50.0, 181.0')).toBeNull();
    expect(parseCoordinates('N 50 60.000 E 008 40.000')).toBeNull();
    expect(parseCoordinates("N 50° 00' 60.0\" E 008° 40' 00.0\"")).toBeNull();
  });

  it('moves circle and polygon zones while preserving polygon shape', () => {
    const circleZone: Zone = {
      id: 'zc',
      name: 'Kreis',
      description: '',
      shape: { type: 'circle', center: { lat: 50.0, lng: 8.0 }, radiusMeters: 30 },
      active: true,
      visible: true,
      showOnMap: true,
    };
    const movedCircle = moveZoneToCenter(circleZone, { lat: 50.01234567, lng: 8.09876543 });
    expect(movedCircle.shape.type).toBe('circle');
    if (movedCircle.shape.type === 'circle') {
      expect(movedCircle.shape.center).toEqual({ lat: 50.012346, lng: 8.098765 });
      expect(movedCircle.shape.radiusMeters).toBe(30);
    }

    const polyZone: Zone = {
      id: 'zp',
      name: 'Polygon',
      description: '',
      shape: {
        type: 'polygon',
        points: [
          { lat: 50.0, lng: 8.0 },
          { lat: 50.0, lng: 8.002 },
          { lat: 50.002, lng: 8.002 },
          { lat: 50.002, lng: 8.0 },
        ],
      },
      active: true,
      visible: true,
      showOnMap: true,
    };
    const target = { lat: 48.1372, lng: 11.5755 };
    const movedPoly = moveZoneToCenter(polyZone, target);
    const newCenter = getZoneCenter(movedPoly);
    expect(Math.abs(newCenter.lat - target.lat)).toBeLessThan(0.00001);
    expect(Math.abs(newCenter.lng - target.lng)).toBeLessThan(0.00001);

    if (polyZone.shape.type === 'polygon' && movedPoly.shape.type === 'polygon') {
      const origEdge = haversineDistanceMeters(polyZone.shape.points[0], polyZone.shape.points[1]);
      const newEdge = haversineDistanceMeters(movedPoly.shape.points[0], movedPoly.shape.points[1]);
      expect(Math.abs(origEdge - newEdge)).toBeLessThan(1);
    }
  });

  it('updates, inserts, and removes polygon vertices with 3-vertex minimum guard', () => {
    const polyZone: Zone = {
      id: 'zp',
      name: 'Triangle',
      description: '',
      shape: {
        type: 'polygon',
        points: [
          { lat: 50.0, lng: 8.0 },
          { lat: 50.0, lng: 8.002 },
          { lat: 50.002, lng: 8.001 },
        ],
      },
      active: true,
      visible: true,
      showOnMap: true,
    };

    // Guard prevents dropping below 3 vertices
    const unchanged = removePolygonVertex(polyZone, 0);
    expect(unchanged).toBe(polyZone);

    // Update vertex
    const updated = updatePolygonVertex(polyZone, 1, { lat: 50.0005123, lng: 8.0031234 });
    expect(updated.shape.type === 'polygon' && updated.shape.points[1]).toEqual({
      lat: 50.000512,
      lng: 8.003123,
    });

    // Insert vertex after index 0
    const inserted = insertPolygonVertex(updated, 0, { lat: 50.0001, lng: 8.001 });
    expect(inserted.shape.type === 'polygon' && inserted.shape.points.length).toBe(4);
    expect(inserted.shape.type === 'polygon' && inserted.shape.points[1]).toEqual({
      lat: 50.0001,
      lng: 8.001,
    });

    // Now deleting vertex 1 works (4 -> 3)
    const removed = removePolygonVertex(inserted, 1);
    expect(removed.shape.type === 'polygon' && removed.shape.points.length).toBe(3);
    expect(removed.shape.type === 'polygon' && removed.shape.points[1]).toEqual({
      lat: 50.000512,
      lng: 8.003123,
    });
  });
});

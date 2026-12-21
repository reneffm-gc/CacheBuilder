import { describe, expect, it } from 'vitest';
import {
  bearingDegrees,
  bearingToCompassLabel,
  distanceToZoneMeters,
  formatDistance,
  haversineDistanceMeters,
  isPointInZone,
  relocateGameForPlayAnywhere,
  shiftPointRelative,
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
});

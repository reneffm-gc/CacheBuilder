import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { LatLng, Zone } from '../engine/schema';
import type { RuntimeZoneState } from '../engine/runtime';
import { useI18n } from '../i18n/I18nContext';

interface MapCanvasProps {
  center: LatLng;
  zoom?: number;
  zones: Zone[];
  zoneStates?: Record<string, RuntimeZoneState>;
  playerPosition?: LatLng | null;
  startLocation?: LatLng | null;
  selectedZoneId?: string | null;
  draftPolygonPoints?: LatLng[];
  showHiddenZones?: boolean;
  onMapClick?: (pos: LatLng) => void;
  onZoneClick?: (zoneId: string) => void;
  className?: string;
}

const playerIcon = L.divIcon({
  className: 'cb-player-marker',
  html: '<div class="cb-player-dot"></div>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

const startIcon = L.divIcon({
  className: 'cb-start-marker',
  html: '<div class="cb-start-pin"></div>',
  iconSize: [24, 24],
  iconAnchor: [12, 24],
});

const vertexIcon = L.divIcon({
  className: 'cb-vertex-marker',
  html: '<div class="cb-vertex-dot"></div>',
  iconSize: [12, 12],
  iconAnchor: [6, 6],
});

export function MapCanvas({
  center,
  zoom = 16,
  zones,
  zoneStates,
  playerPosition,
  startLocation,
  selectedZoneId,
  draftPolygonPoints,
  showHiddenZones = false,
  onMapClick,
  onZoneClick,
  className = 'h-[420px] w-full rounded-xl border border-slate-200',
}: MapCanvasProps) {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onMapClickRef = useRef(onMapClick);
  const onZoneClickRef = useRef(onZoneClick);

  onMapClickRef.current = onMapClick;
  onZoneClickRef.current = onZoneClick;

  // Map initialisieren
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);

    map.on('click', (evt: L.LeafletMouseEvent) => {
      onMapClickRef.current?.({
        lat: Number(evt.latlng.lat.toFixed(6)),
        lng: Number(evt.latlng.lng.toFixed(6)),
      });
    });

    mapRef.current = map;
    layerGroupRef.current = group;

    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Container-Größenänderungen abfangen
  useEffect(() => {
    const el = containerRef.current;
    const map = mapRef.current;
    if (!el || !map || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      map.invalidateSize();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Zentrum aktualisieren, wenn explizit geändert (leichtgängig)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const current = map.getCenter();
    const dist = current.distanceTo([center.lat, center.lng]);
    if (dist > 400) {
      map.setView([center.lat, center.lng], zoom);
    }
  }, [center.lat, center.lng, zoom]);

  // Zonen, Marker & Entwurfs-Polygon neu zeichnen
  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    for (const zone of zones) {
      const runtimeState = zoneStates?.[zone.id];
      const isVisible = runtimeState ? runtimeState.visible : zone.visible;
      const isActive = runtimeState ? runtimeState.active : zone.active;

      if (!showHiddenZones && (!isVisible || !zone.showOnMap)) {
        continue;
      }

      const color = zone.color || '#059669';
      const isSelected = zone.id === selectedZoneId;
      const style: L.PathOptions = {
        color,
        weight: isSelected ? 4 : 2,
        opacity: isActive ? 0.95 : 0.45,
        fillColor: color,
        fillOpacity: isActive ? (isSelected ? 0.35 : 0.22) : 0.08,
        dashArray: isVisible && isActive ? undefined : '6 6',
      };

      const labelHtml = `<strong>${escapeHtml(zone.name)}</strong>${
        !isActive
          ? `<br/><small>${escapeHtml(t('map.inactive'))}</small>`
          : !isVisible
          ? `<br/><small>${escapeHtml(t('map.hidden'))}</small>`
          : ''
      }`;

      if (zone.shape.type === 'circle') {
        const layer = L.circle([zone.shape.center.lat, zone.shape.center.lng], {
          ...style,
          radius: Math.max(1, zone.shape.radiusMeters),
        });
        layer.bindTooltip(labelHtml, { direction: 'top' });
        layer.on('click', (evt) => {
          L.DomEvent.stopPropagation(evt);
          if (onZoneClickRef.current) {
            onZoneClickRef.current(zone.id);
          } else if (onMapClickRef.current) {
            onMapClickRef.current({
              lat: Number(evt.latlng.lat.toFixed(6)),
              lng: Number(evt.latlng.lng.toFixed(6)),
            });
          }
        });
        layer.addTo(group);
      } else if (zone.shape.points.length >= 3) {
        const latlngs = zone.shape.points.map((p): [number, number] => [p.lat, p.lng]);
        const layer = L.polygon(latlngs, style);
        layer.bindTooltip(labelHtml, { direction: 'top' });
        layer.on('click', (evt) => {
          L.DomEvent.stopPropagation(evt);
          if (onZoneClickRef.current) {
            onZoneClickRef.current(zone.id);
          } else if (onMapClickRef.current) {
            onMapClickRef.current({
              lat: Number(evt.latlng.lat.toFixed(6)),
              lng: Number(evt.latlng.lng.toFixed(6)),
            });
          }
        });
        layer.addTo(group);
      }
    }

    if (draftPolygonPoints && draftPolygonPoints.length > 0) {
      const pts = draftPolygonPoints.map((p): [number, number] => [p.lat, p.lng]);
      if (pts.length >= 2) {
        L.polyline(pts, {
          color: '#f59e0b',
          weight: 3,
          dashArray: '5 5',
        }).addTo(group);
      }
      if (pts.length >= 3) {
        L.polygon(pts, {
          color: '#f59e0b',
          weight: 2,
          fillColor: '#f59e0b',
          fillOpacity: 0.18,
        }).addTo(group);
      }
      for (const p of pts) {
        L.marker(p, { icon: vertexIcon, interactive: false }).addTo(group);
      }
    }

    if (startLocation) {
      L.marker([startLocation.lat, startLocation.lng], {
        icon: startIcon,
        interactive: false,
      })
        .bindTooltip(t('map.startPoint'))
        .addTo(group);
    }

    if (playerPosition) {
      L.marker([playerPosition.lat, playerPosition.lng], {
        icon: playerIcon,
        interactive: false,
        zIndexOffset: 1000,
      })
        .bindTooltip(t('map.yourPosition'))
        .addTo(group);
    }
  }, [
    zones,
    zoneStates,
    playerPosition,
    startLocation,
    selectedZoneId,
    draftPolygonPoints,
    showHiddenZones,
    t,
  ]);

  const isCrosshair = className.includes('cursor-crosshair');

  return (
    <div
      className={`relative isolate z-0 overflow-hidden ${
        isCrosshair ? 'cb-map-crosshair' : ''
      } ${className}`}
    >
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

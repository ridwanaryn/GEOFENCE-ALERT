'use client';

import L from 'leaflet';
import 'leaflet-draw';
import { useEffect, useRef } from 'react';
import { BreachItem, HazardZoneFeature, SosItem } from '@/lib/types';

interface HazardMapProps {
  zones: HazardZoneFeature[];
  breaches: BreachItem[];
  sosList: SosItem[];
  showWms: boolean;
  isAdmin: boolean;
  theme?: 'dark' | 'light';
  focusCoords: [number, number] | null;
  onSelectZone: (zone: HazardZoneFeature) => void;
  onSelectSos: (sos: SosItem) => void;
  onDrawCreated: (shape: {
    kind: 'circle' | 'polygon';
    lat: number;
    lng: number;
    radiusM: number;
    polygon: { type: 'Polygon'; coordinates: number[][][] } | null;
  }) => void;
}

function tierColor(tier: string, alertLevel: number, hazardType?: string): string {
  if (hazardType === 'EARTHQUAKE') return '#7C3AED';
  if (tier === 'CRITICAL' && alertLevel >= 4) return '#DC2626';
  if (tier === 'CRITICAL') return '#EA580C';
  if (tier === 'ADVISORY') return '#D97706';
  return '#059669';
}

export default function HazardMap({
  zones,
  breaches,
  sosList,
  showWms,
  isAdmin,
  theme = 'dark',
  focusCoords,
  onSelectZone,
  onSelectSos,
  onDrawCreated,
}: HazardMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseTileLayerRef = useRef<L.TileLayer | null>(null);
  const zonesLayerRef = useRef<L.LayerGroup | null>(null);
  const incidentsLayerRef = useRef<L.LayerGroup | null>(null);
  const wmsLayerRef = useRef<L.TileLayer.WMS | null>(null);
  const drawControlRef = useRef<L.Control.Draw | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [-7.54, 110.45],
      zoom: 7,
      zoomControl: true,
    });

    const tileLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      className: 'dark-osm-tiles',
    }).addTo(map);
    baseTileLayerRef.current = tileLayer;

    zonesLayerRef.current = L.layerGroup().addTo(map);
    incidentsLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      baseTileLayerRef.current = null;
      zonesLayerRef.current = null;
      incidentsLayerRef.current = null;
      wmsLayerRef.current = null;
      drawControlRef.current = null;
    };
  }, []);

  useEffect(() => {
    const container = baseTileLayerRef.current?.getContainer();
    if (!container) return;
    container.classList.toggle('dark-osm-tiles', theme !== 'light');
    container.classList.toggle('geo-osm-tiles', theme === 'light');
  }, [theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (showWms && !wmsLayerRef.current) {
      wmsLayerRef.current = L.tileLayer
        .wms('https://vsi.esdm.go.id/data/api/public/geohazard/map-layer/wms', {
          layers: 'stakeholder_pvmbg:Jabar_Zonasi',
          format: 'image/png',
          transparent: true,
          version: '1.1.1',
          tiled: true,
          opacity: 0.65,
        } as L.WMSOptions)
        .addTo(map);
      map.flyTo([-6.9, 107.6], 9, { duration: 0.8 });
    } else if (!showWms && wmsLayerRef.current) {
      map.removeLayer(wmsLayerRef.current);
      wmsLayerRef.current = null;
    }
  }, [showWms]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!isAdmin) {
      if (drawControlRef.current) {
        map.removeControl(drawControlRef.current);
        drawControlRef.current = null;
      }
      return;
    }

    const drawnItems = new L.FeatureGroup().addTo(map);
    const control = new L.Control.Draw({
      edit: { featureGroup: drawnItems, edit: false, remove: false },
      draw: {
        polyline: false,
        rectangle: false,
        marker: false,
        circlemarker: false,
        circle: { shapeOptions: { color: '#DC2626', fillOpacity: 0.2 } },
        polygon: { shapeOptions: { color: '#DC2626', fillOpacity: 0.2 } },
      },
    });
    map.addControl(control);
    drawControlRef.current = control;

    const handleCreated = (ev: unknown) => {
      const e = ev as { layerType: string; layer: L.Circle | L.Polygon };
      if (e.layerType === 'circle') {
        const circle = e.layer as L.Circle;
        const center = circle.getLatLng();
        onDrawCreated({
          kind: 'circle',
          lat: center.lat,
          lng: center.lng,
          radiusM: Math.round(circle.getRadius()),
          polygon: null,
        });
      } else if (e.layerType === 'polygon') {
        const poly = e.layer as L.Polygon;
        const latLngs = (poly.getLatLngs()[0] as L.LatLng[]) ?? [];
        const ring = latLngs.map((pt) => [pt.lng, pt.lat]);
        if (ring.length > 0) ring.push(ring[0]);
        const center = poly.getBounds().getCenter();
        onDrawCreated({
          kind: 'polygon',
          lat: center.lat,
          lng: center.lng,
          radiusM: 0,
          polygon: { type: 'Polygon', coordinates: [ring] },
        });
      }
    };

    map.on(L.Draw.Event.CREATED, handleCreated);

    return () => {
      map.off(L.Draw.Event.CREATED, handleCreated);
      if (drawControlRef.current) {
        map.removeControl(drawControlRef.current);
        drawControlRef.current = null;
      }
      map.removeLayer(drawnItems);
    };
  }, [isAdmin, onDrawCreated]);

  useEffect(() => {
    const layer = zonesLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const feature of zones) {
      const p = feature.properties;
      if (!p.is_active) continue;
      const color = tierColor(p.alert_tier, p.alert_level, p.hazard_type);
      const isAdvisory = p.alert_tier === 'ADVISORY';

      if (feature.geometry.type === 'Polygon') {
        const coords = feature.geometry.coordinates[0].map(([lng, lat]) => [lat, lng] as [number, number]);
        L.polygon(coords, {
          color,
          weight: isAdvisory ? 2 : 2.5,
          dashArray: isAdvisory ? '6, 6' : undefined,
          fillColor: color,
          fillOpacity: isAdvisory ? 0.16 : 0.24,
        })
          .bindTooltip(`${p.name} (${p.alert_tier})`)
          .on('click', () => onSelectZone(feature))
          .addTo(layer);
      } else if (p.effective_radius_m > 0) {
        L.circle([p.lat, p.lng], {
          radius: p.effective_radius_m,
          color,
          weight: isAdvisory ? 2 : 2.5,
          dashArray: isAdvisory ? '6, 6' : undefined,
          fillColor: color,
          fillOpacity: isAdvisory ? 0.16 : 0.24,
        })
          .bindTooltip(`${p.name} · ${(p.effective_radius_m / 1000).toFixed(1)} km`)
          .on('click', () => onSelectZone(feature))
          .addTo(layer);
      }

      L.circleMarker([p.lat, p.lng], {
        radius: 5,
        color: '#fff',
        weight: 1.5,
        fillColor: color,
        fillOpacity: 1,
      })
        .on('click', () => onSelectZone(feature))
        .addTo(layer);
    }
  }, [zones, onSelectZone]);

  useEffect(() => {
    const layer = incidentsLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const b of breaches.slice(0, 100)) {
      const tier = b.alert_tier ?? b.alertTier ?? 'ADVISORY';
      L.circleMarker([b.lat, b.lng], {
        radius: 5,
        color: tier === 'CRITICAL' ? '#FCA5A5' : '#FCD34D',
        weight: 1,
        fillColor: tier === 'CRITICAL' ? '#DC2626' : '#F59E0B',
        fillOpacity: 0.85,
      })
        .bindTooltip(`Breach · ${b.hazard_name ?? b.hazardName ?? ''}`)
        .addTo(layer);
    }

    for (const sos of sosList) {
      if (sos.status === 'RESOLVED') continue;
      const icon = L.divIcon({
        className: 'custom-sos-icon',
        html: `<div class="sos-pulse-ring"></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
      });
      L.marker([sos.lat, sos.lng], { icon })
        .bindTooltip(`SOS #${sos.id.slice(0, 6)} · ${sos.status}`)
        .on('click', () => onSelectSos(sos))
        .addTo(layer);
    }
  }, [breaches, sosList, onSelectSos]);

  useEffect(() => {
    if (focusCoords && mapRef.current) {
      mapRef.current.flyTo(focusCoords, 11, { duration: 0.8 });
    }
  }, [focusCoords]);

  return <div ref={containerRef} className="w-full h-full min-h-[420px]" />;
}

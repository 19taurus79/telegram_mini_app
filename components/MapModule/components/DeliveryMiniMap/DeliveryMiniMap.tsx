"use client";

import React, { useEffect, useMemo, useRef, useCallback } from "react";
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { customIcon } from "../../leaflet-icon";

interface DeliveryMiniMapProps {
  latitude: number;
  longitude: number;
  onPositionChange?: (lat: number, lng: number) => void;
  height?: number | string;
  interactive?: boolean;
}

/**
 * Принудительно пересчитывает размер контейнера Leaflet при динамическом/условном появлении
 * в flex/grid-обертках, чтобы не смещались координаты и клики.
 */
function MapSizeInvalidator() {
  const map = useMap();

  useEffect(() => {
    const timers = [50, 200, 500].map((delay) =>
      window.setTimeout(() => {
        map.invalidateSize();
      }, delay)
    );

    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
    };
  }, [map]);

  return null;
}

function MapViewUpdater({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();

  useEffect(() => {
    if (lat && lng) {
      map.flyTo([lat, lng], Math.max(map.getZoom(), 13), { duration: 0.4 });
    }
  }, [lat, lng, map]);

  return null;
}

function DraggableAndClickableMarker({
  position,
  interactive,
  onPositionChange,
}: {
  position: [number, number];
  interactive: boolean;
  onPositionChange?: (lat: number, lng: number) => void;
}) {
  const markerRef = useRef<L.Marker | null>(null);

  useMapEvents({
    click: (e: L.LeafletMouseEvent) => {
      if (interactive && onPositionChange) {
        onPositionChange(e.latlng.lat, e.latlng.lng);
      }
    },
  });

  const handleDragEnd = useCallback(() => {
    const marker = markerRef.current;
    if (marker && onPositionChange) {
      const next = marker.getLatLng();
      onPositionChange(next.lat, next.lng);
    }
  }, [onPositionChange]);

  const eventHandlers = useMemo(
    () => ({
      dragend: handleDragEnd,
    }),
    [handleDragEnd]
  );

  return (
    <Marker
      draggable={interactive}
      eventHandlers={eventHandlers}
      position={position}
      ref={markerRef}
      icon={customIcon}
    />
  );
}

export default function DeliveryMiniMap({
  latitude,
  longitude,
  onPositionChange,
  height = 220,
  interactive = true,
}: DeliveryMiniMapProps) {
  const stablePosition: [number, number] = useMemo(
    () => [latitude, longitude],
    [latitude, longitude]
  );

  const handlePositionChange = useCallback(
    (lat: number, lng: number) => {
      if (onPositionChange) {
        onPositionChange(lat, lng);
      }
    },
    [onPositionChange]
  );

  return (
    <div
      style={{
        height,
        width: "100%",
        borderRadius: "12px",
        overflow: "hidden",
        border: "1px solid rgba(255, 255, 255, 0.12)",
      }}
    >
      <MapContainer
        center={stablePosition}
        zoom={13}
        style={{ height: "100%", width: "100%" }}
        scrollWheelZoom={interactive}
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap"
        />
        <MapSizeInvalidator />
        <MapViewUpdater lat={latitude} lng={longitude} />
        <DraggableAndClickableMarker
          position={stablePosition}
          interactive={interactive}
          onPositionChange={handlePositionChange}
        />
      </MapContainer>
    </div>
  );
}

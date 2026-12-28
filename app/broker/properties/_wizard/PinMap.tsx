"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import { OSM_ATTRIBUTION, coord, geocodeUrl, pointOf, readGeocode } from "@/lib/map-rules";

type Props = {
  lat: string;
  lng: string;
  tiles: string;
  city: { id: string; nameEn: string } | null;
  country: string;
  label: string;
  onMove: (lat: string, lng: string) => void;
};

const PIN =
  '<svg width="34" height="34" viewBox="0 0 24 24" fill="#FFFFFF" stroke="#B91C1C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>';

// The map with a draggable pin (Leaflet, OpenStreetMap tiles). Dragging the
// pin or clicking the map sets the coordinates; typing them moves the pin.
export function PinMap({ lat, lng, tiles, city, country, label, onMove }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<import("leaflet").Map | null>(null);
  const pin = useRef<import("leaflet").Marker | null>(null);
  const moved = useRef(onMove);
  moved.current = onMove;

  // Leaflet needs the browser, so it loads after the page.
  useEffect(() => {
    let gone = false;
    void import("leaflet").then((L) => {
      if (gone || !box.current || map.current) return;
      const start = pointOf(lat, lng);
      const m = L.map(box.current, { scrollWheelZoom: false, attributionControl: true }).setView(start ?? [26.8, 30.8], start ? 15 : 5);
      L.tileLayer(tiles, { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(m);
      const icon = L.divIcon({ html: PIN, className: "", iconSize: [34, 34], iconAnchor: [17, 32] });
      const marker = L.marker(start ?? m.getCenter(), { draggable: true, icon, keyboard: true, title: label, alt: label }).addTo(m);
      const set = (p: import("leaflet").LatLng) => moved.current(coord(p.lat, "lat"), coord(p.lng, "lng"));
      marker.on("dragend", () => set(marker.getLatLng()));
      m.on("click", (e: import("leaflet").LeafletMouseEvent) => {
        marker.setLatLng(e.latlng);
        set(e.latlng);
      });
      map.current = m;
      pin.current = marker;
    });
    return () => {
      gone = true;
      map.current?.remove();
      map.current = null;
      pin.current = null;
    };
    // The map is made once; later changes move it (below).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tiles]);

  // Typed coordinates move the pin.
  useEffect(() => {
    const p = pointOf(lat, lng);
    if (!p || !pin.current || !map.current) return;
    const at = pin.current.getLatLng();
    if (Math.abs(at.lat - p[0]) < 1e-7 && Math.abs(at.lng - p[1]) < 1e-7) return;
    pin.current.setLatLng(p);
    map.current.setView(p, Math.max(map.current.getZoom(), 15));
  }, [lat, lng]);

  // No coordinates yet: centre on the city, found once and kept.
  useEffect(() => {
    if (pointOf(lat, lng) || !city || !country) return;
    const key = `omnirent.city.${city.id}`;
    const show = (p: [number, number]) => {
      map.current?.setView(p, 13);
      pin.current?.setLatLng(p);
    };
    const kept = window.localStorage.getItem(key);
    if (kept) {
      const [a, b] = kept.split(",");
      const p = pointOf(a ?? "", b ?? "");
      if (p) return show(p);
    }
    let gone = false;
    fetch(geocodeUrl(city.nameEn, country), { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        const p = readGeocode(body);
        if (!p || gone) return;
        window.localStorage.setItem(key, `${p[0]},${p[1]}`);
        show(p);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
    // Only when the city changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city?.id]);

  return <div ref={box} role="application" aria-label={label} className="relative z-0 h-[260px] w-full overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#E8EFE0]" />;
}

import React, { useEffect, useRef, useState } from "react";
import { Box, Badge, Group, Paper, Text } from "@mantine/core";

/**
 * Interactive Live Rescue Map powered by Leaflet (with automatic clean SVG fallback if offline).
 * Shows:
 * - Red pulsing car pin (Motorist Pickup)
 * - Green shop pin (Drop-off Destination)
 * - Live moving blue/emerald Tow Truck pin + dashed/solid route polylines
 * - Optional clickable pickup pin adjustment in Step 1
 */
export function LiveRescueMap({
  pickup,
  dropoff,
  towTruck, // { lat, lng, label, etaMinutes, distanceRemainingKm, phase }
  nearbyShops = [],
  nearbyTrucks = [],
  onSelectPickup,
  height = 320,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layersRef = useRef([]);
  const [leafletAvailable, setLeafletAvailable] = useState(
    () => typeof window !== "undefined" && Boolean(window.L)
  );

  useEffect(() => {
    if (typeof window !== "undefined" && window.L) {
      setLeafletAvailable(true);
      return;
    }
    const timer = setTimeout(() => {
      if (typeof window !== "undefined" && window.L) {
        setLeafletAvailable(true);
      }
    }, 600);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!leafletAvailable || !containerRef.current || !window.L) return;
    const L = window.L;

    if (!mapRef.current) {
      const startLat = pickup?.lat ?? 43.5582;
      const startLng = pickup?.lng ?? -80.1375;
      const map = L.map(containerRef.current, {
        center: [startLat, startLng],
        zoom: 11,
        zoomControl: true,
        scrollWheelZoom: false,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      mapRef.current = map;
    }

    const map = mapRef.current;

    const handleClick = (e) => {
      if (onSelectPickup) {
        onSelectPickup(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      }
    };
    map.off("click");
    if (onSelectPickup) {
      map.on("click", handleClick);
    }

    // Clear old markers/lines
    layersRef.current.forEach((layer) => {
      try {
        map.removeLayer(layer);
      } catch {
        // ignore
      }
    });
    layersRef.current = [];

    const bounds = [];

    const makeIcon = (emoji, bg, ringColor, size = 36, pulse = false) =>
      L.divIcon({
        className: "hwy-map-pin",
        html: `<div style="
          width:${size}px;height:${size}px;border-radius:50%;
          background:${bg};border:3px solid #fff;
          box-shadow:0 4px 14px rgba(0,0,0,0.28)${pulse ? `, 0 0 0 8px ${ringColor}` : ""};
          display:flex;align-items:center;justify-content:center;
          font-size:${Math.round(size * 0.52)}px;line-height:1;
        ">${emoji}</div>`,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

    // Nearby shops (subtle pins in Step 1)
    nearbyShops.slice(0, 8).forEach((shop) => {
      const lat = shop.effectiveLocation?.lat ?? shop.homeLocation?.lat;
      const lng = shop.effectiveLocation?.lng ?? shop.homeLocation?.lng;
      if (typeof lat !== "number" || typeof lng !== "number") return;
      const m = L.marker([lat, lng], {
        icon: makeIcon("🔧", "#e7f5ff", "rgba(34,139,230,0.2)", 28, false),
      })
        .bindPopup(`<b>${shop.businessName}</b><br/>${shop.address}, ${shop.city}`)
        .addTo(map);
      layersRef.current.push(m);
    });

    // Nearby available tow trucks (Step 1/2)
    nearbyTrucks.slice(0, 8).forEach((t) => {
      const lat = t.effectiveLocation?.lat ?? t.homeLocation?.lat;
      const lng = t.effectiveLocation?.lng ?? t.homeLocation?.lng;
      if (typeof lat !== "number" || typeof lng !== "number") return;
      const m = L.marker([lat, lng], {
        icon: makeIcon("🚛", "#fff4e6", "rgba(253,126,20,0.2)", 28, false),
      })
        .bindPopup(`<b>${t.businessName}</b><br/>${t.truckType || "Tow Truck"}`)
        .addTo(map);
      layersRef.current.push(m);
    });

    // Motorist Pickup Pin
    if (pickup && typeof pickup.lat === "number" && typeof pickup.lng === "number") {
      const m = L.marker([pickup.lat, pickup.lng], {
        icon: makeIcon("🚗", "#e03131", "rgba(224,49,49,0.25)", 40, true),
        zIndexOffset: 500,
      })
        .bindPopup(`<b>📍 Your Car (Pickup)</b><br/>${pickup.address || "Live GPS"}`)
        .addTo(map);
      layersRef.current.push(m);
      bounds.push([pickup.lat, pickup.lng]);
    }

    // Drop-off Shop Pin
    if (dropoff && typeof dropoff.lat === "number" && typeof dropoff.lng === "number") {
      const m = L.marker([dropoff.lat, dropoff.lng], {
        icon: makeIcon("🏁", "#2b8a3e", "rgba(43,138,62,0.22)", 38, false),
        zIndexOffset: 450,
      })
        .bindPopup(`<b>🏁 Drop-Off Destination</b><br/>${dropoff.mechanicName || dropoff.address}`)
        .addTo(map);
      layersRef.current.push(m);
      bounds.push([dropoff.lat, dropoff.lng]);
    }

    // Pickup -> Drop-off route polyline
    if (pickup?.lat && dropoff?.lat) {
      const routeLine = L.polyline(
        [
          [pickup.lat, pickup.lng],
          [dropoff.lat, dropoff.lng],
        ],
        {
          color: "#228be6",
          weight: 4,
          opacity: 0.7,
          dashArray: "8, 8",
        }
      ).addTo(map);
      layersRef.current.push(routeLine);
    }

    // Live Approaching Tow Truck Marker + Active Approach Line!
    if (towTruck && typeof towTruck.lat === "number" && typeof towTruck.lng === "number") {
      const isTowing = towTruck.phase === "TOWING_TO_DROPOFF";
      const target = isTowing ? dropoff : pickup;
      if (target?.lat && target?.lng) {
        const approachLine = L.polyline(
          [
            [towTruck.lat, towTruck.lng],
            [target.lat, target.lng],
          ],
          {
            color: "#12b886",
            weight: 5,
            opacity: 0.95,
          }
        ).addTo(map);
        layersRef.current.push(approachLine);
      }

      const truckMarker = L.marker([towTruck.lat, towTruck.lng], {
        icon: makeIcon("🚛", "#12b886", "rgba(18,184,134,0.34)", 44, true),
        zIndexOffset: 1000,
      })
        .bindTooltip(
          `🚛 ${towTruck.label || "Your Tow Truck"} • ${
            towTruck.etaMinutes > 0 ? `${towTruck.etaMinutes} min away` : "Arrived!"
          }`,
          { permanent: true, direction: "top", offset: [0, -22] }
        )
        .addTo(map);
      layersRef.current.push(truckMarker);
      bounds.push([towTruck.lat, towTruck.lng]);
    }

    if (bounds.length >= 2) {
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 14 });
    } else if (bounds.length === 1) {
      map.setView(bounds[0], 12);
    }
  }, [leafletAvailable, pickup?.lat, pickup?.lng, dropoff?.lat, dropoff?.lng, towTruck?.lat, towTruck?.lng, towTruck?.etaMinutes, towTruck?.phase, nearbyShops.length, nearbyTrucks.length]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  if (!leafletAvailable) {
    // Clean visual SVG route fallback if Leaflet CDN is blocked/offline
    return (
      <Paper
        withBorder
        radius="lg"
        p="md"
        bg="blue.0"
        style={{
          height,
          position: "relative",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <Group justify="space-between" gap="xs" wrap="wrap">
          <Badge color="red" variant="light" size="sm">
            🚗 You: {pickup?.address || "Live GPS"}
          </Badge>
          {towTruck && (
            <Badge color="teal" variant="filled" size="sm">
              🚛 {towTruck.label || "Tow Truck"} • {towTruck.etaMinutes ?? 0} min away
            </Badge>
          )}
          {dropoff && (
            <Badge color="green" variant="light" size="sm">
              🏁 {dropoff.mechanicName || dropoff.address}
            </Badge>
          )}
        </Group>
        <svg
          width="100%"
          height={Math.max(110, height - 110)}
          viewBox="0 0 600 160"
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <linearGradient id="roadGrad" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0%" stopColor="#12b886" />
              <stop offset="50%" stopColor="#228be6" />
              <stop offset="100%" stopColor="#2b8a3e" />
            </linearGradient>
          </defs>
          <path d="M 50 100 Q 300 32 550 100" stroke="url(#roadGrad)" strokeWidth="8" fill="none" strokeLinecap="round" strokeDasharray="10 8" />
          <circle cx="90" cy="90" r="18" fill="#12b886" />
          <text x="90" y="96" textAnchor="middle" fontSize="18">🚛</text>
          <circle cx="300" cy="66" r="18" fill="#e03131" />
          <text x="300" y="72" textAnchor="middle" fontSize="18">🚗</text>
          <circle cx="515" cy="90" r="18" fill="#2b8a3e" />
          <text x="515" y="96" textAnchor="middle" fontSize="18">🏁</text>
        </svg>
        <Text size="xs" c="dimmed" ta="center">
          Live GPS Route Preview ({pickup?.lat?.toFixed?.(4)}, {pickup?.lng?.toFixed?.(4)})
        </Text>
      </Paper>
    );
  }

  return (
    <Box
      style={{
        position: "relative",
        borderRadius: 16,
        overflow: "hidden",
        border: "1px solid #dee2e6",
        boxShadow: "0 6px 22px rgba(15, 23, 42, 0.06)",
      }}
    >
      <div ref={containerRef} style={{ width: "100%", height }} />
      <Group
        gap={6}
        style={{
          position: "absolute",
          bottom: 10,
          left: 10,
          zIndex: 500,
          pointerEvents: "none",
        }}
      >
        <Badge size="sm" color="red" variant="filled">🚗 Your Car</Badge>
        {towTruck && <Badge size="sm" color="teal" variant="filled">🚛 Approaching Tow Truck</Badge>}
        {dropoff && <Badge size="sm" color="green" variant="filled">🏁 Drop-Off</Badge>}
        {onSelectPickup && (
          <Badge size="sm" color="dark" variant="filled" style={{ opacity: 0.85 }}>
            👆 Tap map to move pin
          </Badge>
        )}
      </Group>
    </Box>
  );
}

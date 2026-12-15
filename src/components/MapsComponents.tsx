/// <reference types="google.maps" />
import React, { useEffect, useState } from 'react';
import { ExternalLink, MapPin, Navigation, Search, X } from 'lucide-react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { calculateDistanceKm, findNearestDeliveryZone } from '../shared/domain';
import type { DeliveryZone, LatLngCoords } from '../shared/types';
import { cn } from '../utils/cn';

const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || '';

export const hasGoogleMapsKey = (): boolean => Boolean(GOOGLE_MAPS_API_KEY);

export function isMapsQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceededError')
  );
}

export function TamuMapsProvider({ children }: { children: React.ReactNode }) {
  if (!GOOGLE_MAPS_API_KEY) {
    return <>{children}</>;
  }
  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      libraries={['marker', 'places', 'routes']}
      language="en"
      region="KE"
    >
      {children}
    </APIProvider>
  );
}

// --- Places API (New) Autocomplete Hook ---
function serializeLatLngVal(
  pt: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined,
): string {
  if (!pt) return '';
  const lat = typeof pt.lat === 'function' ? pt.lat() : pt.lat;
  const lng = typeof pt.lng === 'function' ? pt.lng() : pt.lng;
  return `${lat},${lng}`;
}

export function useAutocompleteSuggestions(
  inputString: string,
  biasCenter?: LatLngCoords,
) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    React.useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = React.useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();
  const biasKey = biasCenter ? `${biasCenter.lat.toFixed(3)},${biasCenter.lng.toFixed(3)}` : '';

  useEffect(() => {
    if (!placesLib || !GOOGLE_MAPS_API_KEY) return;

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${biasKey}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        input: trimmed,
        sessionToken: sessionTokenRef.current,
        includedRegionCodes: ['ke'],
        ...(biasCenter
          ? {
              locationBias: {
                center: biasCenter,
                radius: 25000,
              },
            }
          : {}),
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          // Keep lastFetchedKeyRef latched to prevent retry loops
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          if (isMapsQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
            setError('Location search quota temporarily reached. Drag the map pin or enter street details below.');
          } else {
            setError('Unable to fetch address suggestions right now.');
          }
        });
    }, 280);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, biasKey, biasCenter, retryCount]);

  const retry = React.useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = React.useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
    setError(null);
    setIsLoading(false);
  }, []);

  return { suggestions, isLoading, error, retry, resetSession };
}

// --- Routes API Polyline Renderer (Zero Legacy DirectionsService) ---
interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
}

function serializeCoord(c?: LatLngCoords): string {
  if (!c || typeof c.lat !== 'number' || typeof c.lng !== 'number') return '';
  return `${c.lat.toFixed(5)},${c.lng.toFixed(5)}`;
}

function RoutePolylineLayer({
  origin,
  destination,
  onSummary,
}: {
  origin: LatLngCoords;
  destination: LatLngCoords;
  onSummary: (summary: RouteSummary | null) => void;
}) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = React.useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = React.useRef<string | null>(null);
  const originRef = React.useRef(origin);
  const destinationRef = React.useRef(destination);
  const onSummaryRef = React.useRef(onSummary);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    onSummaryRef.current = onSummary;
  });

  const originKey = serializeCoord(origin);
  const destinationKey = serializeCoord(destination);

  useEffect(() => {
    if (!originKey || !destinationKey || !routesLib || !map) {
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:DRIVING`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
    lastFetchedKeyRef.current = requestKey;

    const request: google.maps.routes.ComputeRoutesRequest = {
      origin: originRef.current,
      destination: destinationRef.current,
      travelMode: 'DRIVING' as google.maps.TravelMode,
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
    };

    routesLib.Route.computeRoutes(request)
      .then(({ routes }) => {
        if (cancelled) return;
        if (!routes || routes.length === 0) {
          onSummaryRef.current(null);
          return;
        }
        const primaryRoute = routes[0];
        const created = primaryRoute.createPolylines();
        created.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#D97706',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = created;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 48);
        }
        onSummaryRef.current({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // Keep lastFetchedKeyRef latched so failed inputs never auto-retry
        if (isMapsQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onSummaryRef.current(null);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function InteractivePin({
  position,
  title,
  subtitle,
  background,
  borderColor,
  glyphColor,
  glyphText,
}: {
  position: LatLngCoords;
  title: string;
  subtitle: string;
  background: string;
  borderColor: string;
  glyphColor: string;
  glyphText?: string;
}) {
  const [open, setOpen] = useState(false);
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={title}
        onClick={() => setOpen((o) => !o)}
      >
        <Pin
          background={background}
          borderColor={borderColor}
          glyphColor={glyphColor}
          scale={1.05}
        >
          {glyphText}
        </Pin>
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={220}
          onCloseClick={() => setOpen(false)}
        >
          <div className="p-0.5 text-xs">
            <p className="font-semibold text-[#141413]">{title}</p>
            <p className="text-[#615F59] mt-0.5">{subtitle}</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

// --- Shared Live Delivery & Rider Route Map ---
export interface DeliveryRouteMapProps {
  pickup: LatLngCoords;
  dropoff: LatLngCoords;
  riderLocation?: LatLngCoords;
  pickupLabel: string;
  dropoffLabel: string;
  riderLabel?: string;
  heightClassName?: string;
  showExternalNav?: boolean;
}

export function DeliveryRouteMap({
  pickup,
  dropoff,
  riderLocation,
  pickupLabel,
  dropoffLabel,
  riderLabel,
  heightClassName = 'h-[280px] sm:h-[320px]',
  showExternalNav = false,
}: DeliveryRouteMapProps) {
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);

  const fallbackKm = calculateDistanceKm(riderLocation || pickup, dropoff);
  const fallbackMins = Math.max(4, Math.round(fallbackKm * 4 + 3));

  const distanceDisplay = routeSummary
    ? `${(routeSummary.distanceMeters / 1000).toFixed(1)} km`
    : `${fallbackKm.toFixed(1)} km`;
  const durationDisplay = routeSummary
    ? `${Math.max(1, Math.round(routeSummary.durationMillis / 60000))} mins`
    : `~${fallbackMins} mins`;

  const routeOrigin = riderLocation || pickup;
  const center: LatLngCoords = {
    lat: (pickup.lat + dropoff.lat) / 2,
    lng: (pickup.lng + dropoff.lng) / 2,
  };

  const externalNavUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
    `${routeOrigin.lat},${routeOrigin.lng}`,
  )}&destination=${encodeURIComponent(`${dropoff.lat},${dropoff.lng}`)}&travelmode=driving`;

  return (
    <div className="space-y-2.5">
      <div
        className={cn(
          'relative w-full rounded-xl overflow-hidden border border-[#E6E4DF] bg-[#F2EFE9]',
          heightClassName,
        )}
      >
        {GOOGLE_MAPS_API_KEY ? (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={center}
            defaultZoom={13}
            gestureHandling="cooperative"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          >
            <InteractivePin
              position={pickup}
              title={`Pickup · ${pickupLabel}`}
              subtitle={`${pickup.lat.toFixed(4)}, ${pickup.lng.toFixed(4)}`}
              background="#141413"
              borderColor="#000000"
              glyphColor="#E5A00D"
              glyphText="K"
            />
            <InteractivePin
              position={dropoff}
              title={`Drop-off · ${dropoffLabel}`}
              subtitle={`${dropoff.lat.toFixed(4)}, ${dropoff.lng.toFixed(4)}`}
              background="#15803D"
              borderColor="#14532D"
              glyphColor="#FFFFFF"
              glyphText="D"
            />
            {riderLocation && (
              <InteractivePin
                position={riderLocation}
                title={riderLabel || 'Tamu Courier'}
                subtitle={`Live GPS: ${riderLocation.lat.toFixed(4)}, ${riderLocation.lng.toFixed(4)}`}
                background="#E5A00D"
                borderColor="#B45309"
                glyphColor="#141413"
                glyphText="R"
              />
            )}
            <RoutePolylineLayer
              origin={routeOrigin}
              destination={dropoff}
              onSummary={setRouteSummary}
            />
          </GoogleMap>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-2">
            <MapPin className="w-6 h-6 text-[#D97706]" />
            <p className="text-sm font-semibold text-[#141413]">
              {pickupLabel} → {dropoffLabel}
            </p>
            <p className="text-xs text-[#615F59] font-mono">
              Route estimate: {distanceDisplay} · {durationDisplay}
            </p>
          </div>
        )}

        {/* Compact floating route telemetry chip positioned at top-left so bottom-left Google logo remains clear */}
        <div className="absolute top-3 left-3 z-10 px-3 py-1.5 rounded-lg bg-[#141413]/92 text-[#FAF9F6] text-xs font-mono flex items-center gap-2.5 shadow-md">
          <span className="text-[#E5A00D] font-semibold">{distanceDisplay}</span>
          <span className="text-[#A8A49C]">·</span>
          <span>{durationDisplay} drive</span>
        </div>

        {showExternalNav && (
          <a
            href={externalNavUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-lg bg-white text-[#141413] border border-[#E6E4DF] text-xs font-semibold inline-flex items-center gap-1.5 shadow-md hover:bg-[#FAF9F6]"
          >
            <Navigation className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Turn-by-Turn</span>
            <ExternalLink className="w-3 h-3 text-[#615F59]" />
          </a>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#615F59]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#141413] inline-block" />
            Kitchen ({pickupLabel})
          </span>
          {riderLocation && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#E5A00D] inline-block" />
              {riderLabel || 'Courier'}
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#15803D] inline-block" />
            Drop-off ({dropoffLabel})
          </span>
        </div>
        <span className="font-mono">
          {serializeLatLngVal(dropoff)}
        </span>
      </div>
    </div>
  );
}

// --- Customer Precise Location Picker (GPS + Places Autocomplete + Draggable Map Pin) ---
export interface PreciseLocationSelection {
  coordinates: LatLngCoords;
  streetDetails?: string;
  placeId?: string;
  matchedZone?: DeliveryZone | null;
}

function MapCenterSync({ coords }: { coords: LatLngCoords }) {
  const map = useMap();
  const lat = coords.lat;
  const lng = coords.lng;

  useEffect(() => {
    if (!map) return;
    map.panTo({ lat, lng });
  }, [map, lat, lng]);

  return null;
}

export function PreciseLocationPicker({
  value,
  zones,
  biasCenter,
  onSelect,
  heightClassName = 'h-[210px]',
}: {
  value: LatLngCoords;
  zones: DeliveryZone[];
  biasCenter?: LatLngCoords;
  onSelect: (selection: PreciseLocationSelection) => void;
  heightClassName?: string;
}) {
  const placesLib = useMapsLibrary('places');
  const [searchText, setSearchText] = useState('');
  const [locating, setLocating] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);
  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(searchText, biasCenter || value);

  const commitCoordinates = (
    coords: LatLngCoords,
    extra?: { streetDetails?: string; placeId?: string },
  ) => {
    const matchedZone = findNearestDeliveryZone(coords, zones);
    onSelect({
      coordinates: {
        lat: Number(coords.lat.toFixed(6)),
        lng: Number(coords.lng.toFixed(6)),
      },
      streetDetails: extra?.streetDetails,
      placeId: extra?.placeId,
      matchedZone,
    });
  };

  const handleUseCurrentGps = () => {
    setGpsNotice(null);
    if (!navigator.geolocation) {
      setGpsNotice('Browser geolocation unavailable. Drag the pin or search your street.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        const matched = findNearestDeliveryZone(coords, zones);
        commitCoordinates(coords);
        setGpsNotice(
          matched
            ? `GPS locked (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}) · Nearest zone: ${matched.estate}`
            : `GPS locked (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
        );
      },
      () => {
        setLocating(false);
        setGpsNotice('Location permission declined or unavailable. Tap the map or search an address.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handlePickSuggestion = async (
    suggestion: google.maps.places.AutocompleteSuggestion,
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    const pred = suggestion.placePrediction;
    const place = pred.toPlace();
    try {
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
      });
      if (place.location) {
        const coords = {
          lat: place.location.lat(),
          lng: place.location.lng(),
        };
        const label =
          [place.displayName, place.formattedAddress]
            .filter(Boolean)
            .join(' — ') || pred.text.text;
        commitCoordinates(coords, {
          streetDetails: label,
          placeId: place.id,
        });
        setSearchText('');
        setGpsNotice(`Pinned: ${pred.text.text}`);
      }
      resetSession();
    } catch (err) {
      if (isMapsQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setGpsNotice('Could not load place details. Please tap the map directly.');
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8C8881] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder="Search Nairobi building, road, or landmark..."
            aria-label="Search precise delivery address"
            className="w-full rounded-xl border border-[#E6E4DF] bg-white pl-9 pr-8 py-2.5 min-h-[42px] text-xs text-[#141413]"
          />
          {searchText && (
            <button
              type="button"
              onClick={() => {
                setSearchText('');
                resetSession();
              }}
              aria-label="Clear address search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8C8881] hover:text-[#141413] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleUseCurrentGps}
          disabled={locating}
          className="px-3.5 py-2.5 min-h-[42px] rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
        >
          <Navigation className="w-3.5 h-3.5 text-[#E5A00D]" />
          <span>{locating ? 'Locating...' : 'Use Current GPS'}</span>
        </button>
      </div>

      {isLoading && (
        <p className="text-[11px] text-[#615F59]">Searching Kenyan addresses...</p>
      )}
      {error && (
        <p className="text-[11px] text-[#B45309]">
          {error}{' '}
          <button type="button" onClick={retry} className="underline font-semibold cursor-pointer">
            Retry
          </button>
        </p>
      )}

      {suggestions.length > 0 && (
        <ul className="rounded-xl border border-[#E6E4DF] bg-white divide-y divide-[#F0EDE6] max-h-44 overflow-y-auto shadow-md">
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handlePickSuggestion(s)}
                  className="w-full px-3.5 py-2.5 text-left text-xs hover:bg-[#FAF9F6] flex items-start gap-2 cursor-pointer"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                  <span className="text-[#141413]">{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {gpsNotice && (
        <p className="text-[11px] text-[#15803D] font-medium">{gpsNotice}</p>
      )}

      <div
        className={cn(
          'relative w-full rounded-xl overflow-hidden border border-[#E6E4DF] bg-[#F2EFE9]',
          heightClassName,
        )}
      >
        {GOOGLE_MAPS_API_KEY ? (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={value}
            defaultZoom={14}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={(ev) => {
              const latLng = ev.detail.latLng;
              if (latLng) {
                commitCoordinates({ lat: latLng.lat, lng: latLng.lng });
                setGpsNotice(
                  `Drop-off pin moved to ${latLng.lat.toFixed(4)}, ${latLng.lng.toFixed(4)}`,
                );
              }
            }}
          >
            <MapCenterSync coords={value} />
            <AdvancedMarker
              position={value}
              draggable={true}
              title="Drag to refine drop-off pin"
              onDragEnd={(ev) => {
                const pos = ev.latLng;
                if (pos) {
                  const next = { lat: pos.lat(), lng: pos.lng() };
                  commitCoordinates(next);
                  setGpsNotice(
                    `Drop-off pin refined to ${next.lat.toFixed(4)}, ${next.lng.toFixed(4)}`,
                  );
                }
              }}
            >
              <Pin background="#141413" borderColor="#000000" glyphColor="#E5A00D" />
            </AdvancedMarker>
          </GoogleMap>
        ) : (
          <div className="w-full h-full flex items-center justify-center p-4 text-center text-xs text-[#615F59]">
            Precise pin: {value.lat.toFixed(4)}, {value.lng.toFixed(4)}
          </div>
        )}

      </div>
      <p className="text-[11px] font-mono text-[#615F59] flex items-center justify-between gap-2">
        <span>Pin: {value.lat.toFixed(4)}, {value.lng.toFixed(4)}</span>
        <span>Tap map or drag pin to refine</span>
      </p>
    </div>
  );
}

"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface LocationInputProps {
  onLocationSelect: (location: {
    lat: number;
    lon: number;
    name: string;
  }) => void;
}

export default function LocationInput({
  onLocationSelect,
}: LocationInputProps) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<
    Array<{
      name: string;
      latitude: number;
      longitude: number;
      admin1?: string;
      country?: string;
    }>
  >([]);
  const [isLoading, setIsLoading] = useState(false);

  const searchLocations = async (searchQuery: string) => {
    if (searchQuery.length < 3) {
      setSuggestions([]);
      return;
    }

    setIsLoading(true);
    try {
      const response = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
          searchQuery
        )}&count=5&language=en&format=json`
      );
      const data = await response.json();
      setSuggestions(data.results || []);
    } catch (error) {
      console.error("Error fetching locations:", error);
      setSuggestions([]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setQuery(value);
    searchLocations(value);
  };

  const handleLocationSelect = (location: {
    name: string;
    latitude: number;
    longitude: number;
    admin1?: string;
    country?: string;
  }) => {
    const locationName = `${location.name}${
      location.admin1 ? `, ${location.admin1}` : ""
    }${location.country ? `, ${location.country}` : ""}`;
    setQuery(locationName);
    setSuggestions([]);
    onLocationSelect({
      lat: location.latitude,
      lon: location.longitude,
      name: locationName,
    });
  };

  const handleUseCurrentLocation = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;

          try {
            const response = await fetch(
              `https://geocoding-api.open-meteo.com/v1/search?latitude=${latitude}&longitude=${longitude}&count=1&language=en&format=json`
            );
            const data = await response.json();
            const location = data.results?.[0];

            if (location) {
              const locationName = `${location.name}${
                location.admin1 ? `, ${location.admin1}` : ""
              }${location.country ? `, ${location.country}` : ""}`;
              setQuery(locationName);
              onLocationSelect({
                lat: latitude,
                lon: longitude,
                name: locationName,
              });
            } else {
              setQuery(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
              onLocationSelect({
                lat: latitude,
                lon: longitude,
                name: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
              });
            }
          } catch (error) {
            console.error("Error reverse geocoding:", error);
            setQuery(`${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
            onLocationSelect({
              lat: latitude,
              lon: longitude,
              name: `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`,
            });
          }
        },
        (error) => {
          console.error("Error getting location:", error);
          alert(
            "Unable to get your current location. Please enter a location manually."
          );
        }
      );
    } else {
      alert("Geolocation is not supported by this browser.");
    }
  };

  return (
    <div className="relative">
      <div className="flex gap-3">
        <div className="flex-1 relative">
          <div className="relative">
            <input
              id="location"
              type="text"
              value={query}
              onChange={handleInputChange}
              placeholder="Search cities or addresses..."
              className="w-full px-3 py-2 border border-gray-200 focus:border-gray-300 focus:outline-none rounded-lg text-gray-900 placeholder-gray-400"
            />
            <AnimatePresence>
              {isLoading && (
                <div className="absolute right-3 top-2.5">
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{
                      duration: 1,
                      repeat: Infinity,
                      ease: "linear",
                    }}
                    className="h-4 w-4 border border-gray-400 border-t-transparent rounded-full"
                  ></motion.div>
                </div>
              )}
            </AnimatePresence>
          </div>
          <AnimatePresence>
            {suggestions.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -5 }}
                transition={{ duration: 0.15 }}
                className="absolute z-20 w-full mt-1 bg-white rounded-lg border border-gray-200 shadow-lg max-h-48 overflow-auto"
              >
                {suggestions.map((location, index) => (
                  <button
                    key={index}
                    onClick={() => handleLocationSelect(location)}
                    className="w-full px-3 py-2 text-left hover:bg-gray-50 border-b border-gray-100 last:border-b-0"
                  >
                    <div className="text-sm text-gray-900">{location.name}</div>
                    <div className="text-xs text-gray-500">
                      {location.admin1 && `${location.admin1}, `}
                      {location.country}
                    </div>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <button
          onClick={handleUseCurrentLocation}
          className="flex-shrink-0 px-3 py-2 bg-gray-100 hover:bg-gray-200 text-gray-600 rounded-lg transition-colors duration-150"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}

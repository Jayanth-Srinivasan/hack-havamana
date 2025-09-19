"use client";

import WeatherAnalysis from "@/components/WeatherAnalysis";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { Suspense } from "react";

function ResultsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const lat = searchParams.get("lat");
  const lon = searchParams.get("lon");
  const name = searchParams.get("name");
  const start = searchParams.get("start");
  const end = searchParams.get("end");

  if (!lat || !lon || !name || !start || !end) {
    router.push("/");
    return null;
  }

  const location = {
    lat: parseFloat(lat),
    lon: parseFloat(lon),
    name: name,
  };

  const dateRange = {
    start: start,
    end: end,
  };

  const handleGoBack = () => {
    router.push("/");
  };

  return (
    <div className="min-h-screen bg-white">
      <nav className="px-4 h-16 flex items-center justify-between border-b-2 border-black">
        <div className="flex items-center space-x-4">
          <button
            onClick={handleGoBack}
            className="inline-flex items-center space-x-2 text-gray-600 hover:text-gray-900 transition-colors"
          >
            <svg
              className="w-5 h-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M15 19l-7-7 7-7"
              />
            </svg>
            <span className="text-sm font-medium">Back</span>
          </button>
          <h1 className="font-medium text-lg">Havamana Risk Results</h1>
        </div>
        <div className="hidden sm:flex items-center space-x-2 text-sm">
          <span>By team ?</span>
        </div>
      </nav>
      <main className="max-w-6xl mx-auto p-4">
        <WeatherAnalysis location={location} dateRange={dateRange} />
      </main>
    </div>
  );
}

export default function Results() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin h-8 w-8 border-2 border-blue-500 border-t-transparent rounded-full mx-auto mb-4"></div>
            <p className="text-gray-600">Loading weather data...</p>
          </div>
        </div>
      }
    >
      <ResultsContent />
    </Suspense>
  );
}

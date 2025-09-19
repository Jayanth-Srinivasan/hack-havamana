"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";

const WEATHER_CONFIG = {
  THRESHOLDS: {
    VERY_HOT: 35,
    VERY_COLD: -5,
    VERY_WINDY: 40,
    HEAVY_RAIN: 15,
    MODERATE_RAIN: 5,
    AVG_RAIN_THRESHOLD: 8,
    HEAT_INDEX_MIN: 27,
    HEAT_INDEX_UNCOMFORTABLE: 38,
    FREEZING: 0,
  },
  API: {
    BASE_URL: "https://api.open-meteo.com/v1/forecast",
    TIMEOUT: 10000, 
    RETRY_ATTEMPTS: 3,
  },
  VALIDATION: {
    TEMP_MIN: -60,
    TEMP_MAX: 65,
    WIND_MIN: 0,
    WIND_MAX: 500,
    HUMIDITY_MIN: 0,
    HUMIDITY_MAX: 100,
    PRECIPITATION_MAX: 1000,
  },
};

interface WeatherAnalysisProps {
  location: { lat: number; lon: number; name: string };
  dateRange: { start: string; end: string };
}

interface WeatherData {
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  wind_speed_10m_max: number[];
  precipitation_sum: number[];
  relative_humidity_2m_max: number[];
  time: string[];
}

interface ValidationError {
  field: string;
  value: number;
  message: string;
}

interface APIError extends Error {
  status?: number;
  code?: string;
}

interface RiskAssessment {
  veryHot: number;
  veryCold: number;
  veryWindy: number;
  veryWet: number;
  veryUncomfortable: number;
  overallRisk: number;
}

export default function WeatherAnalysis({
  location,
  dateRange,
}: WeatherAnalysisProps) {
  const [weatherData, setWeatherData] = useState<WeatherData | null>(null);
  const [riskAssessment, setRiskAssessment] = useState<RiskAssessment | null>(
    null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // const prefersReducedMotion = useMemo(() => {
  //   if (typeof window === 'undefined') return false;
  //   return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // }, []);


  const calculateHeatIndex = useCallback(
    (tempC: number, humidity: number): number => {
      if (isNaN(tempC) || isNaN(humidity)) {
        console.warn("Invalid input to heat index calculation");
        return tempC;
      }
      if (tempC < WEATHER_CONFIG.THRESHOLDS.HEAT_INDEX_MIN) {
        return tempC;
      }
      const rh = Math.max(0, Math.min(100, humidity));
      const tempF = (tempC * 9) / 5 + 32;
      let heatIndexF;

      if (tempF < 80) {
        return tempC;
      }
      heatIndexF = 0.5 * (tempF + 61.0 + (tempF - 68.0) * 1.2 + rh * 0.094);

      // If heat index >= 80°F, use the full regression equation
      if (heatIndexF >= 80) {
        heatIndexF =
          -42.379 +
          2.04901523 * tempF +
          10.14333127 * rh +
          -0.22475541 * tempF * rh +
          -0.00683783 * tempF * tempF +
          -0.05481717 * rh * rh +
          0.00122874 * tempF * tempF * rh +
          0.00085282 * tempF * rh * rh +
          -0.00000199 * tempF * tempF * rh * rh;

        // Adjustments for specific conditions
        if (rh < 13 && tempF >= 80 && tempF <= 112) {
          const adjustment =
            ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(tempF - 95)) / 17);
          heatIndexF -= adjustment;
        } else if (rh > 85 && tempF >= 80 && tempF <= 87) {
          const adjustment = ((rh - 85) / 10) * ((87 - tempF) / 5);
          heatIndexF += adjustment;
        }
      }

      // Convert back to Celsius
      const heatIndexC = ((heatIndexF - 32) * 5) / 9;

      // Sanity check: heat index should not be lower than actual temperature
      return Math.max(tempC, heatIndexC);
    },
    []
  );
  const validateWeatherData = useCallback(
    (data: WeatherData): ValidationError[] => {
      const errors: ValidationError[] = [];
      const { VALIDATION } = WEATHER_CONFIG;

      data.temperature_2m_max.forEach((temp, i) => {
        if (temp < VALIDATION.TEMP_MIN || temp > VALIDATION.TEMP_MAX) {
          errors.push({
            field: `temperature_2m_max[${i}]`,
            value: temp,
            message: `Temperature ${temp}°C is outside valid range (${VALIDATION.TEMP_MIN}°C to ${VALIDATION.TEMP_MAX}°C)`,
          });
        }
      });

      data.temperature_2m_min.forEach((temp, i) => {
        if (temp < VALIDATION.TEMP_MIN || temp > VALIDATION.TEMP_MAX) {
          errors.push({
            field: `temperature_2m_min[${i}]`,
            value: temp,
            message: `Temperature ${temp}°C is outside valid range`,
          });
        }
      });

      data.wind_speed_10m_max.forEach((wind, i) => {
        if (wind < VALIDATION.WIND_MIN || wind > VALIDATION.WIND_MAX) {
          errors.push({
            field: `wind_speed_10m_max[${i}]`,
            value: wind,
            message: `Wind speed ${wind} km/h is outside valid range`,
          });
        }
      });

      data.relative_humidity_2m_max.forEach((humidity, i) => {
        if (
          humidity < VALIDATION.HUMIDITY_MIN ||
          humidity > VALIDATION.HUMIDITY_MAX
        ) {
          errors.push({
            field: `relative_humidity_2m_max[${i}]`,
            value: humidity,
            message: `Humidity ${humidity}% is outside valid range`,
          });
        }
      });

      data.precipitation_sum.forEach((precip, i) => {
        if (precip < 0 || precip > VALIDATION.PRECIPITATION_MAX) {
          errors.push({
            field: `precipitation_sum[${i}]`,
            value: precip,
            message: `Precipitation ${precip}mm is outside valid range`,
          });
        }
      });

      return errors;
    },
    []
  );

  const calculateRiskAssessment = useCallback(
    (data: WeatherData) => {
      const validationErrors = validateWeatherData(data);
      if (validationErrors.length > 0) {
        console.warn("Weather data validation warnings:", validationErrors);
      }

      const totalDays = data.time.length;
      let veryHotDays = 0;
      let veryColdDays = 0;
      let veryWindyDays = 0;
      let veryWetDays = 0;
      let veryUncomfortableDays = 0;
      const totalRain = data.precipitation_sum.reduce(
        (sum, rain) => sum + rain,
        0
      );
      const avgDailyRain = totalRain / totalDays;

      const { THRESHOLDS } = WEATHER_CONFIG;

      for (let i = 0; i < totalDays; i++) {
        const maxTemp = data.temperature_2m_max[i];
        const minTemp = data.temperature_2m_min[i];
        const windSpeed = data.wind_speed_10m_max[i];
        const precipitation = data.precipitation_sum[i];
        const humidity = data.relative_humidity_2m_max[i];
        if (
          isNaN(maxTemp) ||
          isNaN(minTemp) ||
          isNaN(windSpeed) ||
          isNaN(precipitation) ||
          isNaN(humidity)
        ) {
          console.warn(`Skipping invalid data for day ${i + 1}`);
          continue;
        }
        if (maxTemp > THRESHOLDS.VERY_HOT) veryHotDays++;
        if (minTemp < THRESHOLDS.VERY_COLD) veryColdDays++;
        if (windSpeed > THRESHOLDS.VERY_WINDY) veryWindyDays++;

        if (
          precipitation > THRESHOLDS.HEAVY_RAIN ||
          (precipitation > THRESHOLDS.MODERATE_RAIN &&
            avgDailyRain > THRESHOLDS.AVG_RAIN_THRESHOLD)
        ) {
          veryWetDays++;
        }

        const heatIndex =
          maxTemp >= THRESHOLDS.HEAT_INDEX_MIN
            ? calculateHeatIndex(maxTemp, humidity)
            : maxTemp;
        if (
          heatIndex > THRESHOLDS.HEAT_INDEX_UNCOMFORTABLE ||
          minTemp < THRESHOLDS.FREEZING ||
          windSpeed > THRESHOLDS.VERY_WINDY
        ) {
          veryUncomfortableDays++;
        }
      }

      const risks = {
        veryHot: Math.round((veryHotDays / totalDays) * 100),
        veryCold: Math.round((veryColdDays / totalDays) * 100),
        veryWindy: Math.round((veryWindyDays / totalDays) * 100),
        veryWet: Math.round((veryWetDays / totalDays) * 100),
        veryUncomfortable: Math.round(
          (veryUncomfortableDays / totalDays) * 100
        ),
        overallRisk: 0,
      };

      risks.overallRisk = Math.round(
        (risks.veryHot +
          risks.veryCold +
          risks.veryWindy +
          risks.veryWet +
          risks.veryUncomfortable) /
          5
      );

      setRiskAssessment(risks);
    },
    [validateWeatherData, calculateHeatIndex]
  );

  const fetchWeatherData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const abortController = new AbortController();
    const timeoutId = setTimeout(
      () => abortController.abort(),
      WEATHER_CONFIG.API.TIMEOUT
    );

    try {
      const url = new URL(WEATHER_CONFIG.API.BASE_URL);
      url.searchParams.append("latitude", location.lat.toString());
      url.searchParams.append("longitude", location.lon.toString());
      url.searchParams.append(
        "daily",
        "temperature_2m_max,temperature_2m_min,wind_speed_10m_max,precipitation_sum,relative_humidity_2m_max"
      );
      url.searchParams.append("start_date", dateRange.start);
      url.searchParams.append("end_date", dateRange.end);
      url.searchParams.append("timezone", "auto");

      const response = await fetch(url.toString(), {
        signal: abortController.signal,
        headers: {
          Accept: "application/json",
          "User-Agent": "WeatherAnalysisApp/1.0",
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        const errorData = await response.text();
        const apiError: APIError = new Error(
          `Weather API error: ${response.status} ${response.statusText}`
        );
        apiError.status = response.status;
        try {
          const parsedError = JSON.parse(errorData);
          apiError.code = parsedError.error ? "API_ERROR" : "UNKNOWN_ERROR";
          apiError.message = parsedError.reason || apiError.message;
        } catch {
          // throw shit err
        }
        throw apiError;
      }

      const data = await response.json();
      if (!data || typeof data !== "object") {
        throw new Error("Invalid API response format");
      }

      if (!data.daily || typeof data.daily !== "object") {
        throw new Error(
          "No weather data available for this location and date range"
        );
      }
      const requiredFields = [
        "temperature_2m_max",
        "temperature_2m_min",
        "wind_speed_10m_max",
        "precipitation_sum",
        "relative_humidity_2m_max",
        "time",
      ];
      for (const field of requiredFields) {
        if (!Array.isArray(data.daily[field])) {
          throw new Error(`Missing or invalid field: ${field}`);
        }
      }
      const timeLength = data.daily.time.length;
      for (const field of requiredFields.slice(0, -1)) {
        if (data.daily[field].length !== timeLength) {
          throw new Error(
            `Data length mismatch: ${field} has ${data.daily[field].length} items, expected ${timeLength}`
          );
        }
      }

      setWeatherData(data.daily);
      calculateRiskAssessment(data.daily);
    } catch (error) {
      clearTimeout(timeoutId);
      console.error("Error fetching weather data:", error);

      if (error instanceof Error) {
        if (error.name === "AbortError") {
          setError(
            "Request timed out. Please check your connection and try again."
          );
        } else {
          setError(error.message);
        }
      } else {
        setError("Failed to fetch weather data");
      }
    } finally {
      setIsLoading(false);
    }
  }, [location, dateRange, calculateRiskAssessment]);

  const generateSummary = useCallback(
    (risks: RiskAssessment, data: WeatherData) => {
      const totalDays = data.time.length;
      const avgMaxTemp =
        data.temperature_2m_max.reduce((sum, temp) => sum + temp, 0) /
        totalDays;
      const avgMinTemp =
        data.temperature_2m_min.reduce((sum, temp) => sum + temp, 0) /
        totalDays;
      const avgWind =
        data.wind_speed_10m_max.reduce((sum, wind) => sum + wind, 0) /
        totalDays;
      const totalRain = data.precipitation_sum.reduce(
        (sum, rain) => sum + rain,
        0
      );

      const summary = [];
      const recommendations = [];
      if (avgMaxTemp > 30) {
        if (risks.veryUncomfortable > 50) {
          summary.push(
            `Hot and dangerously humid weather with highs around ${Math.round(
              avgMaxTemp
            )}°C (feels dangerously hot due to humidity)`
          );
          recommendations.push(
            "Stay hydrated, seek air conditioning, limit outdoor activities, and watch for heat exhaustion signs"
          );
        } else if (risks.veryUncomfortable > 20) {
          summary.push(
            `Hot and humid weather with highs around ${Math.round(
              avgMaxTemp
            )}°C (feels significantly hotter due to humidity)`
          );
          recommendations.push(
            "Stay hydrated, seek shade/AC during peak hours, and plan activities during cooler times"
          );
        } else {
          summary.push(
            `Warm to hot weather with average highs around ${Math.round(
              avgMaxTemp
            )}°C`
          );
          if (risks.veryHot > 20) {
            recommendations.push(
              "Pack sun protection, stay hydrated, and plan activities during cooler morning/evening hours"
            );
          }
        }
      } else if (avgMaxTemp < 10) {
        summary.push(
          `Cool to cold weather with average highs around ${Math.round(
            avgMaxTemp
          )}°C`
        );
        if (risks.veryCold > 20) {
          recommendations.push(
            "Dress in layers, bring warm clothing, and check for frost warnings"
          );
        }
      } else {
        summary.push(
          `Moderate temperatures expected with highs around ${Math.round(
            avgMaxTemp
          )}°C and lows around ${Math.round(avgMinTemp)}°C`
        );
      }
      if (avgWind > 40) {
        summary.push("very windy conditions throughout the period");
        recommendations.push(
          "Secure loose items, avoid tall trees, and consider postponing outdoor activities during high wind alerts"
        );
      } else if (avgWind > 25) {
        summary.push("windy conditions throughout the period");
        if (risks.veryWindy > 20) {
          recommendations.push(
            "Be cautious of strong gusts and secure lightweight items"
          );
        }
      } else if (avgWind < 10) {
        summary.push("generally calm wind conditions");
      } else {
        summary.push("moderate wind conditions");
      }
      const avgDailyRain = totalRain / totalDays;
      if (risks.veryWet > 50) {
        summary.push(
          `heavy rainfall expected (${Math.round(
            totalRain
          )}mm total, averaging ${Math.round(avgDailyRain)}mm per day)`
        );
        recommendations.push(
          "Pack waterproof gear, plan indoor alternatives, and monitor flood warnings"
        );
      } else if (risks.veryWet > 20 || totalRain > 30) {
        summary.push(
          `moderate to significant rainfall possible (${Math.round(
            totalRain
          )}mm total)`
        );
        recommendations.push("Bring rain gear and have backup indoor plans");
      } else if (totalRain > 10) {
        summary.push(
          `light rainfall possible (${Math.round(totalRain)}mm total)`
        );
        recommendations.push("Keep an umbrella handy");
      } else {
        summary.push("mostly dry conditions expected");
      }

      let overallAssessment = "";
      if (risks.overallRisk < 20) {
        overallAssessment =
          "Excellent conditions for outdoor activities with minimal weather-related concerns.";
      } else if (risks.overallRisk < 40) {
        overallAssessment =
          "Generally good conditions with some minor weather considerations.";
      } else if (risks.overallRisk < 60) {
        overallAssessment =
          "Challenging conditions - plan carefully and monitor weather updates.";
      } else {
        overallAssessment =
          "Potentially hazardous conditions - consider postponing outdoor activities.";
      }

      return {
        summary: summary.join(", "),
        recommendations,
        overallAssessment,
      };
    },
    []
  );

  const summaryData = useMemo(() => {
    if (!weatherData || !riskAssessment) return null;
    return generateSummary(riskAssessment, weatherData);
  }, [weatherData, riskAssessment, generateSummary]);

  const condition = useMemo(() => {
    if (!riskAssessment) return "good";
    const risk = riskAssessment.overallRisk;
    if (risk < 20) return "good";
    if (risk < 40) return "average";
    return "bad";
  }, [riskAssessment]);

  const getRiskItemCondition = useCallback((risk: number) => {
    if (risk < 20)
      return {
        bg: "bg-emerald-50",
        border: "border-emerald-200",
        text: "text-emerald-700",
        label: "Low",
        dot: "bg-emerald-500",
      };
    if (risk < 40)
      return {
        bg: "bg-amber-50",
        border: "border-amber-200",
        text: "text-amber-700",
        label: "Moderate",
        dot: "bg-amber-500",
      };
    return {
      bg: "bg-red-50",
      border: "border-red-200",
      text: "text-red-700",
      label: "High",
      dot: "bg-red-500",
    };
  }, []);
  const riskItems = useMemo(() => {
    if (!riskAssessment) return [];
    return [
      {
        title: "Very Hot",
        risk: riskAssessment.veryHot,
        emoji: "🌡️",
        desc: "> 35°C",
      },
      {
        title: "Very Cold",
        risk: riskAssessment.veryCold,
        emoji: "🥶",
        desc: "< -5°C",
      },
      {
        title: "Very Windy",
        risk: riskAssessment.veryWindy,
        emoji: "💨",
        desc: "> 40 km/h",
      },
      {
        title: "Very Wet",
        risk: riskAssessment.veryWet,
        emoji: "🌧️",
        desc: "u should def go out",
      },
      {
        title: "Uncomfortable",
        risk: riskAssessment.veryUncomfortable,
        emoji: "😰",
        desc: "dood u cant go out",
      },
    ];
  }, [riskAssessment]);

  useEffect(() => {
    fetchWeatherData();
  }, [fetchWeatherData]);

  if (isLoading) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        transition={{ duration: 0.5 }}
        className="border-2 border-black p-8 bg-blue-50"
      >
        <div className="text-center">
          <motion.div
            className="inline-flex items-center justify-center w-12 h-12 mb-4"
            animate={{ rotate: 360 }}
            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          >
            <div className="h-8 w-8 border-2 border-black border-t-transparent rounded-full"></div>
          </motion.div>
          <motion.h3
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.2 }}
            className="text-lg font-medium text-gray-900 mb-2"
          >
            Loading Havamana Data
          </motion.h3>
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.4 }}
            className="text-gray-600 text-sm"
          >
            Fetching your loc havamana...
          </motion.p>
        </div>
      </motion.div>
    );
  }

  if (error) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        transition={{ duration: 0.5 }}
        className="border-2 border-black p-8 bg-red-50"
      >
        <div className="text-center">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring", stiffness: 200 }}
            className="inline-flex items-center justify-center w-12 h-12 mb-4"
          >
            <motion.svg
              animate={{ rotate: [0, 5, -5, 0] }}
              transition={{ duration: 0.5, repeat: 2 }}
              className="w-6 h-6 text-red-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.464 0L4.35 16.5c-.77.833.192 2.5 1.732 2.5z"
              />
            </motion.svg>
          </motion.div>
          <motion.h3
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="text-lg font-medium text-gray-900 mb-2"
          >
            Error Loading Data
          </motion.h3>
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="text-gray-600 text-sm mb-4"
          >
            {error}
          </motion.p>
          <motion.button
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={fetchWeatherData}
            className="px-4 py-2 bg-white border-2 border-black hover:bg-gray-50 transition-colors text-sm font-medium"
          >
            Try Again
          </motion.button>
        </div>
      </motion.div>
    );
  }

  if (!weatherData || !riskAssessment || !summaryData) {
    return null;
  }

  return (
    <AnimatePresence mode="wait">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -30 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="space-y-6"
        role="main"
        aria-label="Weather risk analysis results"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="relative overflow-hidden rounded-2xl p-6 border border-gray-200 shadow-lg"
          role="region"
          aria-labelledby="weather-risk-heading"
        >
          <div className="absolute top-0 right-0 w-40 h-40 bg-gray-200 rounded-full opacity-10 -translate-y-20 translate-x-20"></div>

          <div className="relative z-10">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.5 }}
              className="flex items-center justify-between mb-8 pb-6 border-b border-gray-200"
            >
              <div className="flex items-center gap-4">
                <motion.div
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.6, type: "spring", stiffness: 200 }}
                  className={`p-3 rounded-2xl ${
                    condition === "good"
                      ? "bg-emerald-100"
                      : condition === "bad"
                      ? "bg-red-100"
                      : "bg-amber-100"
                  }`}
                >
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.8, type: "spring", stiffness: 300 }}
                    className="text-3xl block"
                  >
                    {condition === "good"
                      ? "😊"
                      : condition === "bad"
                      ? "😟"
                      : "😐"}
                  </motion.span>
                </motion.div>
                <div>
                  <motion.h1
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.7, duration: 0.5 }}
                    id="weather-risk-heading"
                    className="text-2xl font-bold text-gray-900"
                  >
                    {location.name}
                  </motion.h1>
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.9, duration: 0.5 }}
                    className="flex items-center gap-2 mt-1"
                  >
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{
                        delay: 1.0,
                        type: "spring",
                        stiffness: 400,
                      }}
                      className={`w-2 h-2 rounded-full ${
                        condition === "good"
                          ? "bg-emerald-500"
                          : condition === "bad"
                          ? "bg-red-500"
                          : "bg-amber-500"
                      }`}
                    ></motion.div>
                    <motion.span
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 1.1, duration: 0.5 }}
                      className="text-sm font-medium text-gray-600"
                      aria-live="polite"
                    >
                      Weather risk is
                      <motion.span
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 1.2, duration: 0.5 }}
                        className={`ml-1 ${
                          condition === "good"
                            ? "text-emerald-600"
                            : condition === "bad"
                            ? "text-red-600"
                            : "text-amber-600"
                        }`}
                      >
                        {condition === "good"
                          ? "low"
                          : condition === "bad"
                          ? "high"
                          : "moderate"}
                      </motion.span>
                    </motion.span>
                  </motion.div>
                </div>
              </div>
              <div className="text-right">
                <motion.div
                  initial={{ opacity: 0, scale: 0.8, x: 20 }}
                  animate={{ opacity: 1, scale: 1, x: 0 }}
                  transition={{
                    delay: 0.8,
                    duration: 0.5,
                    type: "spring",
                    stiffness: 200,
                  }}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl ${
                    condition === "good"
                      ? "bg-emerald-100 text-emerald-800"
                      : condition === "bad"
                      ? "bg-red-100 text-red-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{
                      delay: 1.0,
                      duration: 0.8,
                      type: "spring",
                      stiffness: 300,
                    }}
                    className="text-2xl font-bold"
                    aria-label={`Overall risk level: ${riskAssessment.overallRisk} percent`}
                  >
                    {riskAssessment.overallRisk}%
                  </motion.span>
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1.2, duration: 0.5 }}
                    className="text-sm font-medium"
                  >
                    Risk
                  </motion.span>
                </motion.div>
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.3, duration: 0.5 }}
              className="grid grid-cols-2 lg:grid-cols-5 gap-4"
              role="list"
              aria-label="Weather risk categories"
            >
              {riskItems.map((item, index) => {
                const itemStyle = getRiskItemCondition(item.risk);
                return (
                  <motion.div
                    key={`${item.title}-${index}`}
                    role="listitem"
                    tabIndex={0}
                    initial={{ opacity: 0, y: 20, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      delay: 1.4 + index * 0.1,
                      duration: 0.5,
                      type: "spring",
                      stiffness: 200,
                    }}
                    whileHover={{
                      scale: 1.05,
                      y: -5,
                      transition: { duration: 0.2 },
                    }}
                    className={`relative p-4 rounded-xl border-2 ${itemStyle.bg} ${itemStyle.border} transition-all duration-300 hover:shadow-md cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2`}
                    aria-label={`${item.title}: ${item.risk}% risk level - ${itemStyle.label}`}
                  >
                    <div className="absolute top-2 right-2">
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{
                          delay: 1.6 + index * 0.1,
                          type: "spring",
                          stiffness: 400,
                        }}
                        className={`w-3 h-3 rounded-full ${itemStyle.dot}`}
                      ></motion.div>
                    </div>

                    <div className="text-center">
                      <motion.div
                        initial={{ scale: 0, rotate: -180 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{
                          delay: 1.5 + index * 0.1,
                          type: "spring",
                          stiffness: 300,
                        }}
                        className="mb-3"
                      >
                        <span className="text-3xl block">{item.emoji}</span>
                      </motion.div>
                      <motion.div
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 1.7 + index * 0.1, duration: 0.5 }}
                        className="mb-2"
                      >
                        <p
                          className="text-2xl font-bold text-gray-900"
                          aria-hidden="true"
                        >
                          {item.risk}%
                        </p>
                      </motion.div>
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 1.8 + index * 0.1, duration: 0.5 }}
                        className="space-y-1"
                      >
                        <p
                          className="text-sm font-semibold text-gray-700"
                          aria-hidden="true"
                        >
                          {item.title}
                        </p>
                        <p className="text-xs text-gray-500" aria-hidden="true">
                          {item.desc}
                        </p>
                        <motion.div
                          initial={{ opacity: 0, scale: 0.8 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{
                            delay: 1.9 + index * 0.1,
                            duration: 0.3,
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${itemStyle.text} bg-white/60`}
                        >
                          <div
                            className={`w-1.5 h-1.5 rounded-full ${itemStyle.dot}`}
                          ></div>
                          {itemStyle.label}
                        </motion.div>
                      </motion.div>
                    </div>
                  </motion.div>
                );
              })}
            </motion.div>
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 2.2, duration: 0.6 }}
          className="relative overflow-hidden bg-gradient-to-br from-blue-50 to-indigo-100 rounded-2xl p-8 border border-blue-200 shadow-sm"
          role="region"
          aria-labelledby="weather-insights-heading"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-200 rounded-full opacity-20 -translate-y-16 translate-x-16"></div>
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-indigo-200 rounded-full opacity-20 translate-y-12 -translate-x-12"></div>

          <div className="relative z-10">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 2.4, duration: 0.5 }}
              className="flex items-center gap-3 mb-6"
            >
              <motion.div
                initial={{ scaleY: 0 }}
                animate={{ scaleY: 1 }}
                transition={{
                  delay: 2.5,
                  duration: 0.5,
                  type: "spring",
                  stiffness: 200,
                }}
                className="w-2 h-8 bg-gradient-to-b from-blue-500 to-indigo-600 rounded-full"
              ></motion.div>
              <motion.h3
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 2.6, duration: 0.5 }}
                id="weather-insights-heading"
                className="text-xl font-semibold text-gray-800"
              >
                Weather Insights
              </motion.h3>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 2.7, duration: 0.5 }}
              className="mb-6"
            >
              <p
                className="text-gray-700 leading-relaxed capitalize text-base"
                aria-live="polite"
              >
                {summaryData.summary}
              </p>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 2.8, duration: 0.5 }}
              className="mb-6 p-4 bg-white/60 backdrop-blur-sm rounded-xl border border-white/40"
            >
              <div className="flex items-start gap-3">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 2.9, type: "spring", stiffness: 300 }}
                  className="w-6 h-6 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 flex items-center justify-center mt-0.5"
                >
                  <motion.svg
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 3.0, type: "spring", stiffness: 400 }}
                    className="w-3 h-3 text-white"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </motion.svg>
                </motion.div>
                <motion.p
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 3.0, duration: 0.5 }}
                  className="text-gray-800 font-medium"
                  aria-live="polite"
                >
                  {summaryData.overallAssessment}
                </motion.p>
              </div>
            </motion.div>
            {summaryData.recommendations.length > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 3.1, duration: 0.5 }}
              >
                <motion.h4
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 3.2, duration: 0.5 }}
                  className="text-sm font-semibold text-gray-600 uppercase tracking-wide mb-3"
                  id="recommendations-heading"
                >
                  Smart Recommendations
                </motion.h4>
                <div
                  className="space-y-3"
                  role="list"
                  aria-labelledby="recommendations-heading"
                >
                  {summaryData.recommendations.map((rec, index) => (
                    <motion.div
                      key={index}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 3.3 + index * 0.1, duration: 0.5 }}
                      whileHover={{ scale: 1.02, x: 5 }}
                      className="flex items-start gap-3 p-3 bg-white/50 backdrop-blur-sm rounded-lg border border-white/30"
                      role="listitem"
                    >
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{
                          delay: 3.4 + index * 0.1,
                          type: "spring",
                          stiffness: 300,
                        }}
                        className="w-5 h-5 rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 flex items-center justify-center mt-0.5 flex-shrink-0"
                      >
                        <motion.svg
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{
                            delay: 3.5 + index * 0.1,
                            type: "spring",
                            stiffness: 400,
                          }}
                          className="w-3 h-3 text-white"
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path
                            fillRule="evenodd"
                            d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                            clipRule="evenodd"
                          />
                        </motion.svg>
                      </motion.div>
                      <motion.span
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 3.5 + index * 0.1, duration: 0.5 }}
                        className="text-gray-700 text-sm leading-relaxed"
                        aria-live="polite"
                      >
                        {rec}
                      </motion.span>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import DateRangePicker from "@/components/DateRangePicker";
import LocationInput from "@/components/LocationInput";

export default function Home() {
  const router = useRouter();
  const [location, setLocation] = useState<{
    lat: number;
    lon: number;
    name: string;
  } | null>(null);
  const [dateRange, setDateRange] = useState<{
    start: string;
    end: string;
  } | null>(null);

  const handleCheckWeather = () => {
    if (location && dateRange) {
      const params = new URLSearchParams({
        lat: location.lat.toString(),
        lon: location.lon.toString(),
        name: location.name,
        start: dateRange.start,
        end: dateRange.end,
      });
      router.push(`/results?${params.toString()}`);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-white to-blue-50">
      <motion.nav
        initial={{ y: -20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6 }}
        className="px-4 h-16 flex items-center justify-between border-b border-gray-200 bg-white/80 backdrop-blur-sm"
      >
        <motion.h1
          initial={{ x: -20, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="font-semibold text-lg text-gray-800"
        >
          Hack Havamana
        </motion.h1>
        <motion.div
          initial={{ x: 20, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          transition={{ delay: 0.3, duration: 0.5 }}
          className="hidden sm:flex items-center space-x-2 text-sm"
        >
          <span className="text-gray-600 font-medium">By team ?</span>
        </motion.div>
      </motion.nav>
      <main className="max-w-4xl mx-auto p-4 space-y-8">
        <motion.section
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.6 }}
          className="relative overflow-hidden rounded-2xl p-8 bg-gradient-to-br from-blue-50 to-indigo-100 border border-blue-200 shadow-lg"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-blue-200 rounded-full opacity-20 -translate-y-16 translate-x-16"></div>
          <div className="absolute bottom-0 left-0 w-24 h-24 bg-indigo-200 rounded-full opacity-20 translate-y-12 -translate-x-12"></div>

          <div className="relative z-10">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.6, duration: 0.5 }}
              className="flex items-center gap-4 mb-4"
            >
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.8, type: "spring", stiffness: 200 }}
                className="p-3 rounded-2xl bg-white/60 backdrop-blur-sm"
              >
                <span className="text-3xl">🌤️</span>
              </motion.div>
              <div>
                <motion.h1
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.7, duration: 0.5 }}
                  className="font-bold text-3xl text-gray-800"
                >
                  Hello There,
                </motion.h1>
                <motion.p
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.9, duration: 0.5 }}
                  className="text-sm text-gray-600 font-medium"
                >
                  {new Date().toDateString()}
                </motion.p>
              </div>
            </motion.div>
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.0, duration: 0.5 }}
              className="text-gray-700 text-base leading-relaxed"
            >
              Put som desc here, Lorem ipsum dolor sit amet consectetur adipisicing elit. Corporis cupiditate natus totam cum consequatur ab pariatur doloribus quibusdam rem tempore hic iusto id inventore, quam fugiat deserunt adipisci ipsa dignissimos.
            </motion.p>
          </div>
        </motion.section>
        <motion.section
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.2, duration: 0.6 }}
          className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm"
        >
          <div className="space-y-6">
            <div className="space-y-3">
              <label className="text-sm font-medium text-gray-700">
                Location
              </label>
              <LocationInput onLocationSelect={setLocation} />
            </div>

            <div className="w-full h-px bg-gray-100"></div>

            <div className="space-y-3">
              <label className="text-sm font-medium text-gray-700">
                Date Range
              </label>
              <DateRangePicker onDateRangeSelect={setDateRange} />
            </div>
          </div>
        </motion.section>
        <AnimatePresence>
          {location && dateRange && (
            <motion.section
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
            >
              <motion.button
                onClick={handleCheckWeather}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="w-full p-4 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors duration-200"
              >
                Analyze Risk
              </motion.button>
            </motion.section>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
}

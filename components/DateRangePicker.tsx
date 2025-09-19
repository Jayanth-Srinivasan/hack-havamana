"use client";

import { useState, useMemo } from "react";

interface DateRangePickerProps {
  onDateRangeSelect: (dateRange: { start: string; end: string }) => void;
}

export default function DateRangePicker({
  onDateRangeSelect,
}: DateRangePickerProps) {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [selectingStart, setSelectingStart] = useState(true);

  const handleDateSelect = (date: Date) => {
    const dateStr = date.toISOString().split("T")[0];

    if (selectingStart) {
      setStartDate(dateStr);
      setSelectingStart(false);
      if (endDate && dateStr <= endDate) {
        onDateRangeSelect({ start: dateStr, end: endDate });
      } else {
        setEndDate("");
      }
    } else {
      if (startDate && dateStr >= startDate) {
        setEndDate(dateStr);
        onDateRangeSelect({ start: startDate, end: dateStr });
        setIsCalendarOpen(false);
      } else {
        setStartDate(dateStr);
        setEndDate("");
        setSelectingStart(false);
      }
    }
  };

  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const startDate = new Date(firstDay);
    startDate.setDate(startDate.getDate() - firstDay.getDay());

    const days = [];
    for (let i = 0; i < 42; i++) {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + i);
      days.push(date);
    }
    return days;
  }, [currentMonth]);

  const isDateInRange = (date: Date) => {
    if (!startDate || !endDate) return false;
    const dateStr = date.toISOString().split("T")[0];
    return dateStr >= startDate && dateStr <= endDate;
  };

  const isDateSelected = (date: Date) => {
    const dateStr = date.toISOString().split("T")[0];
    return dateStr === startDate || dateStr === endDate;
  };

  const isDateDisabled = (date: Date) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const maxDate = new Date(today);
    maxDate.setDate(maxDate.getDate() + 14);
    return date < today || date > maxDate;
  };

  const setQuickRange = (days: number, startOffset: number = 0) => {
    const today = new Date();
    const start = new Date(today);
    const end = new Date(today);

    start.setDate(today.getDate() + startOffset);

    if (days === 0) {
      end.setDate(start.getDate());
    } else {
      const actualDays = Math.min(days, 14);
      end.setDate(start.getDate() + actualDays);
    }

    const startStr = start.toISOString().split("T")[0];
    const endStr = end.toISOString().split("T")[0];

    setStartDate(startStr);
    setEndDate(endStr);
    setSelectingStart(true);
    onDateRangeSelect({ start: startStr, end: endStr });
  };

  const quickRangeOptions = [
    { label: "Today", days: 0, offset: 0 },
    { label: "Tomorrow", days: 0, offset: 1 },
    { label: "Next 3 days", days: 2, offset: 0 },
    { label: "This week", days: 6, offset: 0 },
    { label: "Next 2 weeks", days: 13, offset: 0 },
  ];

  return (
    <div className="p-4 bg-white rounded-lg border border-gray-200 space-y-4">
      <div>
        <h3 className="text-sm font-medium text-gray-700 mb-3">
          Select Date Range
        </h3>
        <button
          onClick={() => {
            setIsCalendarOpen(!isCalendarOpen);
            setSelectingStart(true);
          }}
          className="w-full p-3 border border-gray-300 rounded-md text-left hover:border-blue-500 transition-colors"
        >
          <div className="flex items-center justify-between">
            <div className="text-sm">
              {startDate && endDate ? (
                <span>
                  {new Date(startDate).toLocaleDateString()} -{" "}
                  {new Date(endDate).toLocaleDateString()}
                  {startDate !== endDate && (
                    <span className="ml-2 text-blue-600 text-xs">
                      (
                      {Math.ceil(
                        (new Date(endDate).getTime() -
                          new Date(startDate).getTime()) /
                          (1000 * 60 * 60 * 24)
                      ) + 1}{" "}
                      days)
                    </span>
                  )}
                </span>
              ) : startDate ? (
                <span className="text-gray-500">
                  {new Date(startDate).toLocaleDateString()} - Select end date
                </span>
              ) : (
                <span className="text-gray-500">Click to select dates</span>
              )}
            </div>
            <svg
              className="w-4 h-4 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
              />
            </svg>
          </div>
        </button>
        {isCalendarOpen && (
          <div className="mt-2 p-3 border border-gray-200 rounded-md bg-gray-50">
            <div className="flex items-center justify-between mb-3">
              <button
                onClick={() =>
                  setCurrentMonth(
                    new Date(
                      currentMonth.getFullYear(),
                      currentMonth.getMonth() - 1
                    )
                  )
                }
                className="p-1 hover:bg-gray-200 rounded"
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
                    d="M15 19l-7-7 7-7"
                  />
                </svg>
              </button>
              <h4 className="text-sm font-medium">
                {currentMonth.toLocaleDateString("en-US", {
                  month: "long",
                  year: "numeric",
                })}
              </h4>
              <button
                onClick={() =>
                  setCurrentMonth(
                    new Date(
                      currentMonth.getFullYear(),
                      currentMonth.getMonth() + 1
                    )
                  )
                }
                className="p-1 hover:bg-gray-200 rounded"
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
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1 mb-2">
              {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
                <div
                  key={day}
                  className="p-1 text-xs text-gray-500 text-center font-medium"
                >
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((date, index) => {
                const isCurrentMonth =
                  date.getMonth() === currentMonth.getMonth();
                const isDisabled = isDateDisabled(date);
                const isSelected = isDateSelected(date);
                const isInRange = isDateInRange(date);

                return (
                  <button
                    key={index}
                    onClick={() => !isDisabled && handleDateSelect(date)}
                    disabled={isDisabled}
                    className={`
                      p-1 text-xs rounded transition-colors
                      ${!isCurrentMonth ? "text-gray-300" : ""}
                      ${
                        isDisabled
                          ? "text-gray-300 cursor-not-allowed"
                          : "hover:bg-blue-100"
                      }
                      ${isSelected ? "bg-blue-500 text-white" : ""}
                      ${isInRange && !isSelected ? "bg-blue-100" : ""}
                    `}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>
            <div className="mt-3 text-xs text-gray-600 text-center">
              {selectingStart ? "Select start date" : "Select end date"}
            </div>
          </div>
        )}
      </div>
      <div>
        <h4 className="text-xs text-gray-600 mb-2">Quick Dates</h4>
        <div className="flex flex-wrap gap-2">
          {quickRangeOptions.map((option) => (
            <button
              key={option.label}
              onClick={() => setQuickRange(option.days, option.offset)}
              className="px-3 py-1 text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-md transition-colors"
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

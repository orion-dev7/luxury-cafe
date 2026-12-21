"use client";

import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import { BarChart3, TrendingUp, QrCode, Eye, Clock } from "lucide-react";

import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";

export default function AnalyticsPage() {
  const { data: analytics, isLoading } = useQuery({
    queryKey: ["adminAnalytics"],
    queryFn: () => adminApi.getAnalytics(),
  });

  if (isLoading || !analytics) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <LoadingSpinner size="md" label="Loading analytics…" />
      </div>
    );
  }

  // Format busy hours
  const busyHours = analytics.busyHours || [];

  // Calculate most busy hour
  const busiestHour =
    busyHours.length > 0
      ? busyHours.reduce(
          (max: { hour: number; count: number }, current: { hour: number; count: number }) => (current.count > max.count ? current : max),
          { hour: 0, count: 0 },
        )
      : { hour: 0, count: 0 };

  const busiestHourAmPm = busiestHour.hour >= 12 ? "PM" : "AM";
  const busiestHourDisplay = `${busiestHour.hour % 12 || 12} ${busiestHourAmPm}`;

  // Find the maximum views to calculate progress bar widths
  const maxViews = Math.max(
    ...analytics.mostViewedFoods.map((f: { views: number }) => f.views),
    1,
  );

  // Find max hourly count for busy hours bars
  const maxHourlyCount = Math.max(...busyHours.map((h: { count: number }) => h.count), 1);

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-on-surface flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-on-surface-muted" />
          Menu Analytics
        </h1>
        <p className="text-xs text-on-surface-muted mt-1">
          Detailed insights into your menu&apos;s performance and customer
          engagement.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant/40 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-on-surface-muted uppercase tracking-wider">
              Total Scans
            </p>
            <p className="text-3xl font-bold text-on-surface mt-1">
              {analytics.totalScans}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-info-container text-info">
            <QrCode className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant/40 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-on-surface-muted uppercase tracking-wider">
              Food Views
            </p>
            <p className="text-3xl font-bold text-on-surface mt-1">
              {analytics.totalFoodViews}
            </p>
          </div>
          <div className="p-3 rounded-xl bg-accent-container text-accent">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        <div className="bg-surface-container-lowest p-5 rounded-2xl border border-outline-variant/40 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-on-surface-muted uppercase tracking-wider">
              Busiest Hour
            </p>
            <p className="text-3xl font-bold text-on-surface mt-1">
              {busiestHourDisplay}
            </p>
            <p className="text-[10px] text-on-surface-faint mt-1">
              {busiestHour.count} interactions
            </p>
          </div>
          <div className="p-3 rounded-xl bg-primary-container text-primary">
            <Clock className="w-6 h-6" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-outline-variant/40">
            <h2 className="text-sm font-bold text-on-surface">
              Most Viewed Items
            </h2>
            <p className="text-xs text-on-surface-muted mt-1">
              Top performing foods based on customer clicks
            </p>
          </div>

          {analytics.mostViewedFoods.length === 0 ? (
            <EmptyState
              icon={<Eye className="w-7 h-7" />}
              title="No views recorded yet"
              description="Customer clicks on your menu items will show up here."
              className="py-12"
            />
          ) : (
            <div className="p-0">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-surface-container text-on-surface-muted text-[11px] uppercase font-semibold">
                  <tr>
                    <th className="px-5 py-3">Rank</th>
                    <th className="px-5 py-3 w-full">Food Item</th>
                    <th className="px-5 py-3 text-right">Views</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {analytics.mostViewedFoods.map((food, index) => {
                    const percentage = Math.round(
                      (food.views / maxViews) * 100,
                    );
                    return (
                      <tr
                        key={food.foodId || `food-${index}`}
                        className="hover:bg-surface-container/40 transition-colors"
                      >
                        <td className="px-5 py-3 text-xs">#{index + 1}</td>
                        <td className="px-5 py-3">
                          <div className="font-semibold text-on-surface text-xs">
                            {food.name}
                          </div>
                          <div className="w-32 h-1.5 rounded-full bg-surface-container-high mt-1">
                            <div
                              className="h-full rounded-full bg-outline"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-5 py-3 font-bold text-on-surface-muted text-right text-xs">
                          {food.views}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-outline-variant/40">
            <h2 className="text-sm font-bold text-on-surface">
              Traffic by Hour
            </h2>
            <p className="text-xs text-on-surface-muted mt-1">
              Activity breakdown across the 24-hour cycle
            </p>
          </div>

          <div className="p-5">
            {busyHours.length === 0 || maxHourlyCount === 0 ? (
              <EmptyState
                icon={<Clock className="w-7 h-7" />}
                title="No traffic recorded yet"
                description="Hourly activity across the day will show up here."
                className="py-8"
              />
            ) : (
              <div className="space-y-2 h-[350px] overflow-y-auto pr-2 scrollbar-thin">
                {busyHours.map((bh) => {
                  if (bh.count === 0) return null; // Only show active hours to save space

                  const percentage = Math.round(
                    (bh.count / maxHourlyCount) * 100,
                  );
                  const ampm = bh.hour >= 12 ? "PM" : "AM";
                  const displayHour = bh.hour % 12 || 12;

                  return (
                    <div key={bh.hour} className="flex items-center text-xs">
                      <div className="w-16 font-semibold text-on-surface-muted">
                        {displayHour} {ampm}
                      </div>
                      <div className="flex-1 ml-3">
                        <div className="h-4 rounded-md bg-primary-container overflow-hidden flex items-center">
                          <div
                            className="h-full bg-primary min-w-[4px]"
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>
                      <div className="w-12 text-right font-bold text-on-surface-muted ml-3">
                        {bh.count}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

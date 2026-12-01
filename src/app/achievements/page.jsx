"use client";

import { useEffect, useMemo, useState } from "react";
import { API_BASE_URL, apiRequest } from "@/lib/api";
import { achievementYears, filterAchievementsByYear, sortAchievementsNewestFirst } from "@/lib/achievementUtils.mjs";

const displayDate = (value) => new Date(value).toLocaleDateString("en-IN", {
  year: "numeric", month: "long", day: "numeric",
});

export default function AchievementsPage() {
  const [items, setItems] = useState([]);
  const [year, setYear] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`${API_BASE_URL}/achievements`, { signal: controller.signal, cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Could not load achievements.");
        setItems(Array.isArray(data.data?.items) ? data.data.items : []);
      })
      .catch((cause) => {
        if (cause.name !== "AbortError") setError(cause.message || "Could not load achievements.");
      })
      .finally(() => setLoading(false));
    return () => controller.abort();
  }, []);

  const years = useMemo(() => achievementYears(items), [items]);
  const visible = useMemo(() => sortAchievementsNewestFirst(filterAchievementsByYear(items, year)), [items, year]);

  return (
    <main className="min-h-screen bg-[#0e1013] px-4 pb-20 pt-16 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="mb-12 flex flex-col justify-between gap-6 border-b border-white/10 pb-8 sm:flex-row sm:items-end">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#ff6257]">NewtonBotics / Recognition</p>
            <h1 className="font-space-grotesk text-4xl font-bold sm:text-5xl">Achievements</h1>
            <p className="mt-3 max-w-xl text-white/65">Milestones earned by our teams through building, testing, and competing.</p>
          </div>
          <label className="flex items-center gap-3 text-sm text-white/70">
            Year
            <select value={year} onChange={(event) => setYear(event.target.value)} className="rounded border border-white/20 bg-[#181b20] px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-[#ff6257]">
              <option value="all">All years</option>
              {years.map((itemYear) => <option key={itemYear} value={itemYear}>{itemYear}</option>)}
            </select>
          </label>
        </div>

        {loading ? <p role="status" className="py-16 text-center text-white/60">Loading achievements...</p> : null}
        {!loading && error ? (
          <div role="alert" className="border border-red-400/30 bg-red-950/30 p-5 text-red-100">
            <p>{error}</p><button className="mt-3 underline" onClick={() => window.location.reload()}>Try again</button>
          </div>
        ) : null}
        {!loading && !error && visible.length === 0 ? (
          <p className="border border-white/10 px-6 py-16 text-center text-white/60">No published achievements{year !== "all" ? ` for ${year}` : " yet"}.</p>
        ) : null}

        <div className="grid gap-5 md:grid-cols-2">
          {visible.map((item) => (
            <article key={item._id} className="overflow-hidden border border-white/10 bg-[#15181d]">
              {item.images?.length ? (
                <div className={`grid gap-1 ${item.images.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
                  {item.images.map((image, index) => (
                    // eslint-disable-next-line @next/next/no-img-element -- achievement media URLs are managed by the backend.
                    <img key={`${image}-${index}`} src={image} alt={`${item.competitionName} photo ${index + 1}`} className="h-56 w-full object-cover" loading="lazy" />
                  ))}
                </div>
              ) : null}
              <div className="p-6">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs uppercase tracking-wider text-white/50">
                  <span>{displayDate(item.date)}</span><span>{item.location || item.organizer}</span>
                </div>
                <h2 className="font-space-grotesk text-2xl font-semibold">{item.award}</h2>
                <p className="mt-1 text-[#ff8076]">{item.competitionName}</p>
                {item.description ? <p className="mt-4 leading-relaxed text-white/70">{item.description}</p> : null}
                <details className="mt-5 border-t border-white/10 pt-4 text-sm">
                  <summary className="cursor-pointer text-white/80">Achievement details</summary>
                  <div className="mt-3 space-y-2 text-white/60">
                    {item.organizer ? <p>Organizer: {item.organizer}</p> : null}
                    {item.projectId?.title ? <p>Project: {item.projectId.title}</p> : null}
                    {item.teamMembers?.length ? <p>Team: {item.teamMembers.map((member) => `${member.firstName || ""} ${member.lastName || ""}`.trim()).join(", ")}</p> : null}
                    {item.proofUrl ? <a href={item.proofUrl} target="_blank" rel="noreferrer" className="inline-block text-[#ff8076] underline">View certificate or proof</a> : null}
                  </div>
                </details>
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}
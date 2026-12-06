"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Award, Calendar, ExternalLink, FolderKanban, MapPin, Search, Users } from "lucide-react";
import RemoteImage from "@/components/RemoteImage";
import { API_BASE_URL, apiRequest } from "@/lib/api";
import {
  achievementYears,
  filterAchievements,
  formatTeamMembers,
  getAchievementImages,
  getSafeExternalUrl,
  sortAchievementsNewestFirst,
} from "@/lib/achievementUtils.mjs";

const displayDate = (value) => {
  if (!value) return "Date unavailable";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Date unavailable";
  return parsed.toLocaleDateString("en-IN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
};

function AchievementMedia({ images, competitionName }) {
  const [failedUrls, setFailedUrls] = useState({});
  const validImages = images.filter((url) => !failedUrls[url]);

  if (validImages.length === 0) return null;

  return (
    <div className={`grid gap-1 bg-black/30 ${validImages.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
      {validImages.map((image, index) => (
        <div key={`${image}-${index}`} className="relative aspect-[16/9] w-full overflow-hidden bg-[#101216]">
          <RemoteImage
            src={image}
            alt={`${competitionName || "NewtonBotics achievement"} photo ${index + 1}`}
            displayWidth={640}
            displayHeight={360}
            crop="fill"
            fill
            className="object-cover"
            onError={() => setFailedUrls((prev) => ({ ...prev, [image]: true }))}
          />
        </div>
      ))}
    </div>
  );
}

function AchievementsSkeleton() {
  return (
    <div aria-busy="true" role="status" className="grid gap-6 md:grid-cols-2">
      <span className="sr-only">Loading achievements...</span>
      {[0, 1, 2, 3].map((slot) => (
        <div key={slot} className="overflow-hidden rounded-lg border border-white/10 bg-[#15181d]">
          <div className="aspect-[16/9] w-full bg-white/5" />
          <div className="space-y-3 p-6">
            <div className="h-3 w-1/3 rounded bg-white/10" />
            <div className="h-6 w-2/3 rounded bg-white/10" />
            <div className="h-4 w-1/2 rounded bg-white/5" />
            <div className="h-16 w-full rounded bg-white/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AchievementsPage() {
  const [items, setItems] = useState([]);
  const [year, setYear] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAchievements = useCallback(async (signal) => {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest(`${API_BASE_URL}/achievements`, {
        signal,
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Could not load achievements.");
      }
      setItems(Array.isArray(data.data?.items) ? data.data.items : []);
    } catch (cause) {
      if (cause.name !== "AbortError") {
        setError(cause.message || "Could not load achievements.");
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadAchievements(controller.signal);
    return () => controller.abort();
  }, [loadAchievements]);

  const years = useMemo(() => achievementYears(items), [items]);
  const visible = useMemo(
    () => sortAchievementsNewestFirst(filterAchievements(items, year, searchQuery)),
    [items, year, searchQuery]
  );

  const hasFilters = year !== "all" || searchQuery.trim().length > 0;

  return (
    <main className="min-h-screen bg-[#0e1013] px-4 pb-20 pt-16 text-white sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="mb-10 flex flex-col justify-between gap-6 border-b border-white/10 pb-8 lg:flex-row lg:items-end">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#ff6257]">
              NewtonBotics / Recognition
            </p>
            <h1 className="font-space-grotesk text-4xl font-bold tracking-tight sm:text-5xl">
              Achievements
            </h1>
            <p className="mt-3 max-w-xl text-white/65">
              Milestones earned by our teams through building, testing, and competing.
            </p>
            {!loading && !error && items.length > 0 ? (
              <p className="mt-3 text-xs uppercase tracking-wider text-white/45">
                Showing {visible.length} of {items.length} published achievement{items.length === 1 ? "" : "s"}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex items-center">
              <span className="sr-only">Search achievements</span>
              <Search className="pointer-events-none absolute left-3 h-4 w-4 text-white/45" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search awards or competitions..."
                className="w-full rounded-md border border-white/20 bg-[#181b20] py-2 pl-9 pr-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#ff6257] sm:w-64"
              />
            </label>

            <label className="flex items-center gap-2.5 text-sm text-white/70">
              <span>Year</span>
              <select
                value={year}
                onChange={(event) => setYear(event.target.value)}
                className="rounded-md border border-white/20 bg-[#181b20] px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#ff6257]"
              >
                <option value="all">All years</option>
                {years.map((itemYear) => (
                  <option key={itemYear} value={itemYear}>
                    {itemYear}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </header>

        {loading ? <AchievementsSkeleton /> : null}

        {!loading && error ? (
          <div role="alert" className="rounded-lg border border-red-400/30 bg-red-950/30 p-6 text-red-100">
            <p className="font-medium">{error}</p>
            <button
              type="button"
              onClick={() => loadAchievements()}
              className="mt-3 rounded-md border border-red-300/30 px-4 py-1.5 text-sm font-medium text-red-100 transition-colors hover:bg-red-900/40"
            >
              Try again
            </button>
          </div>
        ) : null}

        {!loading && !error && visible.length === 0 ? (
          <div className="rounded-lg border border-white/10 bg-[#15181d] px-6 py-16 text-center text-white/65">
            <Award className="mx-auto mb-3 h-8 w-8 text-white/35" aria-hidden="true" />
            <p>
              No published achievements
              {year !== "all" ? ` for ${year}` : ""}
              {searchQuery.trim() ? ` matching "${searchQuery.trim()}"` : " yet"}.
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setYear("all");
                  setSearchQuery("");
                }}
                className="mt-4 rounded-md border border-white/20 px-4 py-1.5 text-sm text-white/85 transition-colors hover:bg-white/10"
              >
                Clear filters
              </button>
            ) : null}
          </div>
        ) : null}

        {!loading && !error && visible.length > 0 ? (
          <div className="grid gap-6 md:grid-cols-2">
            {visible.map((item) => {
              const images = getAchievementImages(item);
              const safeProofUrl = getSafeExternalUrl(item.proofUrl);
              const teamNames = formatTeamMembers(item.teamMembers);
              const metaLabel = [item.location, item.organizer].filter(Boolean).join(" · ");

              return (
                <article
                  key={item._id}
                  className="flex flex-col overflow-hidden rounded-lg border border-white/10 bg-[#15181d]"
                >
                  <AchievementMedia images={images} competitionName={item.competitionName} />

                  <div className="flex flex-1 flex-col p-6">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs uppercase tracking-wider text-white/55">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 text-[#ff8076]" aria-hidden="true" />
                        {displayDate(item.date)}
                      </span>
                      {metaLabel ? (
                        <span className="inline-flex items-center gap-1.5 text-right">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-white/45" aria-hidden="true" />
                          <span>{metaLabel}</span>
                        </span>
                      ) : null}
                    </div>

                    <h2 className="font-space-grotesk text-2xl font-semibold text-white">
                      {item.award || "Achievement"}
                    </h2>
                    {item.competitionName ? (
                      <p className="mt-1 text-sm font-medium text-[#ff8076]">{item.competitionName}</p>
                    ) : null}

                    {item.description ? (
                      <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-white/70">
                        {item.description}
                      </p>
                    ) : null}

                    <div className="mt-auto pt-5">
                      {(item.organizer || item.projectId?.title || teamNames || safeProofUrl) ? (
                        <details className="border-t border-white/10 pt-4 text-sm">
                          <summary className="cursor-pointer select-none font-medium text-white/80 hover:text-white">
                            Achievement details
                          </summary>
                          <div className="mt-3 space-y-2 text-white/65">
                            {item.organizer ? <p>Organizer: {item.organizer}</p> : null}
                            {item.projectId?.title ? (
                              <p className="inline-flex items-center gap-1.5">
                                <FolderKanban className="h-4 w-4 text-white/45" aria-hidden="true" />
                                <span>Project: {item.projectId.title}</span>
                              </p>
                            ) : null}
                            {teamNames ? (
                              <p className="flex items-start gap-1.5">
                                <Users className="mt-0.5 h-4 w-4 shrink-0 text-white/45" aria-hidden="true" />
                                <span>Team: {teamNames}</span>
                              </p>
                            ) : null}
                            {safeProofUrl ? (
                              <div className="pt-1">
                                <a
                                  href={safeProofUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 text-[#ff8076] underline underline-offset-4 hover:text-[#ff9c94]"
                                >
                                  <span>View certificate or proof</span>
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                              </div>
                            ) : null}
                          </div>
                        </details>
                      ) : null}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}
      </div>
    </main>
  );
}

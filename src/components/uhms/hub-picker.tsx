"use client";

import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import {
  HUB_COOKIE,
  HUB_COOKIE_MAX_AGE,
  HUBS,
  type HubBrand,
} from "@/src/lib/hubs";
import { HubMark } from "./hub-mark";

/**
 * Hub chooser shown on sign-in and registration. The choice is kept in a
 * cookie so the rest of the app renders that hub's logo, name and colours.
 */
export function HubPicker({
  current,
  prompt = "Your hub",
}: {
  current: HubBrand;
  prompt?: string;
}) {
  const router = useRouter();
  const multiple = HUBS.length > 1;

  function chooseHub(id: string) {
    document.cookie = `${HUB_COOKIE}=${encodeURIComponent(id)}; path=/; max-age=${HUB_COOKIE_MAX_AGE}; samesite=lax`;
    router.refresh();
  }

  return (
    <div className="mb-6 rounded-2xl border border-hairline bg-white/70 p-3 backdrop-blur-md">
      <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-500 uppercase">
        {prompt}
      </p>
      <div className="mt-2 flex items-center gap-3">
        <HubMark hub={current} size={36} className="h-9 w-9 rounded-xl" />
        <div className="min-w-0 flex-1">
          {multiple ? (
            <div className="relative">
              <select
                aria-label={prompt}
                value={current.id}
                onChange={(event) => chooseHub(event.target.value)}
                className="w-full cursor-pointer appearance-none rounded-lg bg-transparent pr-6 text-sm font-semibold text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-uhms-blue/40"
              >
                {HUBS.map((hub) => (
                  <option key={hub.id} value={hub.id}>
                    {hub.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-1 -translate-y-1/2 text-slate-400"
              />
            </div>
          ) : (
            <p className="text-sm font-semibold text-slate-900">{current.name}</p>
          )}
          <p className="truncate text-[11px] leading-4 text-slate-500">
            {current.tagline}
          </p>
        </div>
      </div>
    </div>
  );
}

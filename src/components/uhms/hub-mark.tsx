import type { HubBrand } from "@/src/lib/hubs";
import { cn } from "./cn";

/**
 * The hub logo mark that replaces the old letter tile. Size comes from the
 * caller's classes so the same mark works on the auth panel and in the
 * dashboard sidebar.
 */
export function HubMark({
  hub,
  size = 44,
  className,
}: {
  hub: HubBrand;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white ring-1 ring-white/60",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={hub.logo}
        alt=""
        width={size}
        height={size}
        aria-hidden="true"
        className="h-full w-full object-contain"
      />
    </span>
  );
}

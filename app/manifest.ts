import type { MetadataRoute } from "next";
import { APP_NAME } from "@/src/lib/hubs";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_NAME,
    description:
      "A simple workspace for managing learning, projects, assessments, and progress.",
    start_url: "/",
    display: "standalone",
    background_color: "#07111f",
    theme_color: "#07111f",
    orientation: "any",
    icons: [
      {
        src: "/dev-app-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/dev-app-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}

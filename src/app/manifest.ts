import type { MetadataRoute } from "next";

/** Lets phones "Add to Home Screen" and open Rulve like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Rulve — Rubik's cube solver and trainer",
    short_name: "Rulve",
    description: "Scan your cube, follow the solve in 3D, learn the algorithms and time yourself.",
    start_url: "/solve",
    display: "standalone",
    orientation: "portrait",
    background_color: "#06080e",
    theme_color: "#06080e",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png", purpose: "any" },
    ],
    shortcuts: [
      { name: "Solve my cube", url: "/solve" },
      { name: "Timer", url: "/timer" },
      { name: "Train", url: "/train" },
    ],
  };
}

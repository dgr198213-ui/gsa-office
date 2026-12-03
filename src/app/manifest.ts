import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GSA Oficina Técnica",
    short_name: "GSA ITE",
    start_url: "/",
    display: "standalone",
    background_color: "#F3F1EC",
    theme_color: "#1F4E8C",
    icons: [],
  };
}

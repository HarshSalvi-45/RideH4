/**
 * Loads Leaflet (open-source map library) from the unpkg CDN once, in the browser.
 * Loading it at runtime keeps it out of the build; the integrity hashes make sure
 * the browser only runs the exact published Leaflet 1.9.4 files.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
export type LeafletNS = any;

const CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
const CSS_SRI = "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=";
const JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
const JS_SRI = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";

let loading: Promise<LeafletNS> | null = null;

export function loadLeaflet(): Promise<LeafletNS> {
  if (typeof window === "undefined") return Promise.reject(new Error("browser only"));
  if ((window as any).L) return Promise.resolve((window as any).L);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    if (!document.querySelector(`link[href="${CSS}"]`)) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = CSS;
      link.integrity = CSS_SRI;
      link.crossOrigin = "";
      document.head.appendChild(link);
    }
    const script = document.createElement("script");
    script.src = JS;
    script.integrity = JS_SRI;
    script.crossOrigin = "";
    script.async = true;
    script.onload = () => resolve((window as any).L);
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error("Map library could not load"));
    };
    document.head.appendChild(script);
  });
  return loading;
}

"use client";

/**
 * Last-resort error screen when the root layout itself fails.
 * It replaces the whole document, so it uses plain inline styles.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "grid",
          placeItems: "center",
          background: "#F5F7FB",
          color: "#0B1B3D",
          fontFamily: "system-ui, sans-serif",
          padding: 16,
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 28, margin: "0 0 8px" }}>RideH4 couldn&apos;t load</h1>
          <p style={{ color: "#5B6478", margin: "0 0 20px" }}>Something went wrong. Please try again.</p>
          <button
            type="button"
            onClick={reset}
            style={{
              minHeight: 44,
              padding: "0 18px",
              borderRadius: 10,
              border: 0,
              background: "#1F5BD8",
              color: "#fff",
              fontWeight: 600,
              fontSize: 15,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}

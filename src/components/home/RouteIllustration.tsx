/**
 * The RideH4 signature picture: one journey, Pune → Satara → Karad → Sangli,
 * with two passengers sharing different parts of it. Pure SVG, scales to its box.
 */
export function RouteIllustration() {
  const stops = [
    { x: 40, name: "Pune", time: "8:30 am" },
    { x: 200, name: "Satara", time: "10:45 am" },
    { x: 300, name: "Karad", time: "11:40 am" },
    { x: 440, name: "Sangli", time: "1:00 pm" },
  ];
  return (
    <figure className="m-0">
      <svg
        viewBox="0 0 480 300"
        className="h-auto w-full"
        role="img"
        aria-labelledby="route-ill-title route-ill-desc"
      >
        <title id="route-ill-title">One journey, shared by two passengers</title>
        <desc id="route-ill-desc">
          A journey from Pune to Sangli via Satara and Karad. Passenger A rides from Pune to Sangli. Passenger B rides
          from Pune to Satara only.
        </desc>
        <defs>
          <linearGradient id="ri-road" x1="0" x2="1">
            <stop offset="0" stopColor="#1C3A7A" />
            <stop offset="1" stopColor="#13275A" />
          </linearGradient>
        </defs>

        {/* Card */}
        <rect x="8" y="12" width="464" height="276" rx="20" fill="#13275A" stroke="#1C3A7A" />
        <text x="32" y="46" fill="#C3CCDE" fontSize="13" fontFamily="var(--font-inter), sans-serif">
          Sample journey · 238 km · 3 seats
        </text>

        {/* Road */}
        <rect x="28" y="92" width="424" height="28" rx="14" fill="url(#ri-road)" />
        <line x1="44" y1="106" x2="436" y2="106" stroke="#2F6BED" strokeOpacity=".35" strokeWidth="2" strokeDasharray="8 8" />

        {/* Stops */}
        {stops.map((s, i) => (
          <g key={s.name}>
            <circle cx={s.x} cy="106" r={i === 0 || i === 3 ? 10 : 8} fill={i === 0 ? "#2F6BED" : "#0B1B3D"} stroke="#C7D7FB" strokeWidth="3" />
            <text
              x={s.x}
              y="78"
              textAnchor={i === 0 ? "start" : i === 3 ? "end" : "middle"}
              dx={i === 0 ? -10 : i === 3 ? 10 : 0}
              fill="#FFFFFF"
              fontSize="15"
              fontWeight="600"
              fontFamily="var(--font-inter), sans-serif"
            >
              {s.name}
            </text>
            <text
              x={s.x}
              y="142"
              textAnchor={i === 0 ? "start" : i === 3 ? "end" : "middle"}
              dx={i === 0 ? -10 : i === 3 ? 10 : 0}
              fill="#C3CCDE"
              fontSize="12"
              fontFamily="var(--font-inter), sans-serif"
            >
              {s.time}
            </text>
          </g>
        ))}

        {/* Passenger A: Pune → Sangli */}
        <text x="32" y="186" fill="#C3CCDE" fontSize="12" fontFamily="var(--font-inter), sans-serif">
          Passenger A
        </text>
        <rect x="40" y="194" width="400" height="10" rx="5" fill="#2F6BED" />
        <text x="440" y="186" textAnchor="end" fill="#FFFFFF" fontSize="13" fontWeight="600" fontFamily="var(--font-inter), sans-serif">
          ₹1,003.33
        </text>

        {/* Passenger B: Pune → Satara */}
        <text x="32" y="232" fill="#C3CCDE" fontSize="12" fontFamily="var(--font-inter), sans-serif">
          Passenger B
        </text>
        <rect x="40" y="240" width="160" height="10" rx="5" fill="#C7D7FB" />
        <rect x="200" y="243" width="240" height="4" rx="2" fill="#1C3A7A" />
        <text x="440" y="232" textAnchor="end" fill="#FFFFFF" fontSize="13" fontWeight="600" fontFamily="var(--font-inter), sans-serif">
          ₹373.33
        </text>

        <text x="32" y="276" fill="#C3CCDE" fontSize="11" fontFamily="var(--font-inter), sans-serif">
          Simulated shares of a ₹2,380 trip cost
        </text>
      </svg>
    </figure>
  );
}

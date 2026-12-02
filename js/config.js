/* =====================================================================
   ACER Innovation Symposium 2027 — site configuration
   Edit the values in this file only. No other file needs to change.
   ===================================================================== */

// ===== EVENT DATE: set this. Time is Singapore time (UTC+08:00) =====
const EVENT_START = '2027-01-13T14:00:00+08:00';
const EVENT_END   = '2027-01-13T17:00:00+08:00';
// Replace MM (month, 01-12) and DD (day, 01-31) once the date is confirmed.
// While the value above still contains "MM" / "DD" (or is invalid) the
// site shows "Date to be announced" instead of a countdown.

/* ---------------------------------------------------------------------
   Visual quality tiers for the 3D universe.
   The site auto-detects a starting tier from device memory, CPU cores and
   screen size, then steps down automatically if the frame rate stays low.
   Set FORCE_QUALITY to 'low' | 'medium' | 'high' to override detection.
   --------------------------------------------------------------------- */
const FORCE_QUALITY = null;

const QUALITY_TIERS = {
  low: {
    maxDpr: 1,
    stars: [650, 420, 260],     // far, mid, near layer star counts
    streaks: 90,                // warp streak lines
    galaxyParticles: 2600,      // per galaxy
    galaxies: 1,
    nebulae: 4,
    planetSegments: 28,
    planetTexture: 256,         // procedural texture width (height = width / 2)
    moons: false,
    clouds: false,
    maxComets: 2,
    stardust: 140
  },
  medium: {
    maxDpr: 1.5,
    stars: [1400, 900, 450],
    streaks: 160,
    galaxyParticles: 6000,
    galaxies: 2,
    nebulae: 6,
    planetSegments: 44,
    planetTexture: 384,
    moons: true,
    clouds: true,
    maxComets: 3,
    stardust: 260
  },
  high: {
    maxDpr: 2,
    stars: [2600, 1500, 700],
    streaks: 260,
    galaxyParticles: 11000,
    galaxies: 3,
    nebulae: 8,
    planetSegments: 64,
    planetTexture: 512,
    moons: true,
    clouds: true,
    maxComets: 4,
    stardust: 400
  }
};

// Device pixel ratio caps (spec: 1.5 on mobile, 2 on desktop)
const DPR_CAP_MOBILE  = 1.5;
const DPR_CAP_DESKTOP = 2;

// Step the quality tier down when the average FPS stays below this value
const FPS_DOWNGRADE_THRESHOLD = 45;

// Seconds between shooting stars (random between min and max)
const COMET_INTERVAL = [2.6, 5.5];

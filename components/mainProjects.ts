// Single source of truth for all project data.
// The homepage grid and related components import from here so they stay in sync.
// To hide a project without deleting it, set `hidden: true`.
//
// Fields:
//   id          — URL slug for `/${id}` project pages under `app/[id]/`
//   image/image2/image3 — ProjectImageCycler cycles through all three
//   colors      — hex accent used for hover glow effects
//   externalLink — if present, a "Try it out" button appears on hover
//   externalOnly — card click goes to externalLink (no on-site case study page)
//   githubLink  — if present, a GitHub icon button appears on hover, left of "Try it out"
//   hidden      — excludes the project from all grids
//   thumb       — optional small still (96x96) for places that show the project tiny, like
//                 the "next case study" button. Required when `image` is a video: a 48px
//                 thumbnail must never download a whole video (it was 19 MB on /amd).
//   caption     — optional homepage line that replaces "Title — description" with a
//                 sentence naming the project inside it: { before, name, after? }.
//                 `name` is drawn bold (and glows on HDR screens in dark mode).
//                 `description` stays: the projects page and others still use it.
//   windowFrame — homepage card shows the media inside an app window on a
//                 gradient (components/window-frame.tsx); aspect = media width / height
//   banner      — where the banner sits on the project's own page, so the
//                 iOS-style launch animation (components/app-launch.tsx) can fly
//                 the card straight there: aspect = width / height, top = px
//                 from the top of the window on phones (<768px) and desktop.
//                 Measured with the page scrolled to the top. If a page header
//                 changes, a stale number only causes a small mid-air re-aim,
//                 and the real position is then remembered on that device.
/** A homepage sentence with the project's name inside it (the `caption` field above). */
export type ProjectCaption = { before: string; name: string; after?: string }

export const mainProjects = [
  {
    id: "amd",
    banner: { aspect: 16 / 9, top: { mobile: 116, desktop: 200 } },
    title: "AMD",
    year: "2026",
    description: "Building a universal data context layer for agents",
    // "as ProjectCaption" tells TypeScript the full shape, `after` included, since this
    // untyped list would otherwise only know the parts written here
    caption: { before: "Building a universal context layer at ", name: "AMD" } as ProjectCaption,
    // Generated 16:9 card from public/logos/AMD_BIG.D.png on the --card-bg tone.
    // Source capped at 1200px wide on purpose: Next never upscales past the
    // source, so capping it caps every srcset entry (same reasoning as safuture).
    // Swap this for a real banner if one ever clears review.
    image: "/images/projects/amd/card.webp",
    logo: "",
    tags: ["AI Infrastructure", "RAG", "Kubernetes"],
    colors: "#181715",
    hidden: false,
  },
  {
    id: "transitplanner",
    banner: { aspect: 960 / 594, top: { mobile: 116, desktop: 200 } },
    title: "Transit Planner",
    year: "2026",
    description: "Transit planning agents and transit modelling",
    image: "/videos/transitplanfinal.mp4",
    thumb: "/images/projects/transitplanner/thumb.webp", // a frame from the video, 3 KB
    // Homepage card: show the video as an app window on a gradient
    // (components/window-frame.tsx). The video is 960x594, but around 7 to 9s in its top
    // 15 rows go black (from the screen recording), which showed as a black strip under the
    // title bar. So the window is 16 rows shorter (578) and the video sits at the bottom
    // (object-bottom in app/page.tsx): only those top rows are trimmed.
    windowFrame: { aspect: 960 / 578 },
    logo: "",
    tags: ["iOS", "Swift", "Game Development"],
    colors: "#ffffff",
    externalLink: "https://www.transitplanner.app/map",
    githubLink: "https://github.com/evanzyang91/transit-planner",
  },
  {
    id: "safuture",
    banner: { aspect: 16 / 9, top: { mobile: 124, desktop: 208 } },
    title: "SaFuture Inc and Qwhery",
    year: "2026",
    description: "GIS, municipal AI, and FDE",
    // 900px-wide WebP, not the 2000px "SaFuture Banner.png" original. Next never
    // upscales past the source, so capping the source caps every srcset entry:
    // large screens request w=1200 but receive 900px / ~65KB instead of ~128KB.
    // The oversized original was the largest image request on the homepage and
    // was the one Chromium dropped first under concurrent-request pressure.
    image: "/images/projects/safuture/card.webp",
    logo: "",
    tags: [],
    colors: "#417193",
    hidden: false,
  },
  {
    id: "boink",
    banner: { aspect: 16 / 9, top: { mobile: 128, desktop: 212 } },
    title: "Bo!nk",
    year: "2021",
    description: "Windows Vista Inkball reloaded, physics game published on the App Store",
    image: "/images/projects/boink/hero_new.png",//"https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-OFGQDkrP2BvNmhLieOxExwEZBsCGcq.png",
    logo: "/images/projects/boink/logo.webp",
    tags: ["iOS", "Swift", "Game Development"],
    colors: "#417193",
    externalLink: "https://apps.apple.com/ca/app/bo-nk/id1570376501",
    githubLink: "https://github.com/MarkvilleDev/Boink",
  },
    {
    id: "cbtc",
    title: "Transit Control Simulator",
    year: "2026",
    description: "Simulating communications-based train control systems",
    image: "/images/projects/cbtc/thumbnail1.png",
    logo: "",
    tags: [],
    colors: "#222222",
    externalLink: "https://transitcontrol.richardli.dev/",
    externalOnly: true,
    hidden: true, // moved to the Experiments page (app/experiments/page.tsx)
  },

    {
    id: "futureforward",
    banner: { aspect: 16 / 9, top: { mobile: 124, desktop: 208 } },
    title: "Future Forward",
    year: "2024-2025",
    description: "App and events to help students discover their vocations",
    image: "/images/projects/future-forward/ffcareerslanding.png",
    //image: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/ffbanner.png-JMScQeCriXKG0sG0z3bc8GFrra41av.jpeg",
    //image2: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Frame%203.png-jKOva7clSQUCHgEUorDDX86vX0w3Me.jpeg",
    //image3: "https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Frame%204.png-NMSo9ZL9dNWIiNEavhdNlELQycDNz9.jpeg",

    logo: "/images/projects/future-forward/logo.png",
    tags: ["Non-profit", "Project Management", "Community"],
    colors: "#3B369C",
    externalLink: "https://www.ffcareers.app/",
  },
  {
    id: "fatherfigure",
    banner: { aspect: 16 / 9, top: { mobile: 108, desktop: 212 } },
    title: "Father Figure",
    year: "2025",
    description: "A virtual father Chrome extension you never knew you needed",
    image: "/images/projects/fatherfigure/banner.png",
    logo: "/images/projects/fatherfigure/logo.png",
    tags: ["Chrome Extension", "JS", "Utilities"],
    colors: "#673435",
    externalLink: "https://chromewebstore.google.com/detail/father-figure/dmkminnihibbmkjahphedaldbldpabnl",
    hidden: true, // moved to the Experiments page; the /fatherfigure case study still works
  },
  {
    id: "salespatriot",
    title: "SalesPatriot (YC W25)",
    year: "2025",
    description: "Completing an end-to-end UX for defense manufacturers",
    image: "/images/projects/salespatriot/hero.png",
    tags: ["Internship", "UI/UX", "AI"],
    colors: "#352F0C",
    hidden: true
  },
  /*{
    id: "4sight",
    banner: { aspect: 16 / 9, top: { mobile: 124, desktop: 228 } },
    title: "4sight",
    year: "2025",
    description: "Eye Tester App",
    image: "/videos/4sight.mp4",
    thumb: "/images/projects/4sight/thumb.webp", // a frame from the video, 2 KB
    logo: "/images/projects/4sight/logo.png",
    tags: ["iOS", "Swift", "App Development"],
    colors: "",
  },*/
  {
    id: "yrhacks",
    title: "YRHacks",
    year: "2024-2025",
    description: "Organized Canada's largest high school hackathon",
    image: "/images/projects/yrhacks/crowd.jpeg",
    logo: "/images/projects/yrhacks/logo.png",
    tags: ["Community", "Logistics", "Organizations"],
    colors: "#5744AF",
    hidden: true
  },
  // {
  //   id: "cec",
  //   title: "Career Education Council",
  //   year: "2024-2025",
  //   description: "",
  //   image: "",
  //   logo: "/images/projects/cec/logo.webp",
  //   tags: ["iOS", "Swift", "App Development"],
  //   colors: "#003DA5",
  // },
  
  {
    id: "transitto",
    title: "TO Transit",
    year: "2026",
    description: "An open community for Toronto's transit enthusiasts.",
    image: "/images/projects/transit/banner.png",
    logo: "",
    tags: ["iOS", "Swift", "Game Development"],
    colors: "#417193",
    hidden: true
  },
  {
    id: "formulatechhacks",
    title: "FormulaTech Hacks",
    year: "2026",
    description: "Dev for Waterloo's Formula One hackathon.",
    image: "/images/projects/formulatechhacks/formulatech-hacks-banner.webp",
    logo: "",
    tags: ["Web Development"],
    colors: "#000000",
    externalLink: "https://d8e94772.formulatech-hacks.pages.dev/",
    externalOnly: true,
    hidden: false
  }

  
]

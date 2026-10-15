# richardli.dev

HEY so you found the repo for my personal portfolio website! [richardli.dev](https://www.richardli.dev/)

Design inspired by Toronto Subway signage, the Apple Camera app, and iOS tab bars.

---

## "Cool" Features

- **AI Chatbot** — Ask anything about Richard's background, experience, and projects. Powered by Claude Haiku with real-time streaming responses and suggested question prompts. Features embeds, custom info cards, etc. Try asking it for my favourite song
- <img width="552" height="351" alt="Image of chatbot" src="https://github.com/user-attachments/assets/3533cabb-59cf-40cc-b79e-15485c747249" />
~~- **Windows XP Mode** — A toggleable nostalgia mode that transforms the site into a Windows XP desktop experience.~~
- **Light / Dark Theme and High Contrast** — Warm dark and cream light modes with a sun/moon toggle, and high contrast for accessibility of COURSE. As per my commitment to accessibility.
- **iPadOS Cursor** - Remember the iPad cursor from 2020? The little grey circle that turned into a text line over words and melted into buttons? I brought it back. Hover a button and the cursor wraps around it, hover a project and the whole thumbnail lifts up toward you.
- - **Case Studies** — Learn about the rest of my projects
---

## Tech Stack

### Languages & Frameworks

| Technology | Purpose |
|---|---|
| [Next.js 15](https://nextjs.org/) (App Router) | Full-stack React framework |
| [React 19](https://react.dev/) | UI library |
| [TypeScript](https://www.typescriptlang.org/) | Type safety |
| [Tailwind CSS](https://tailwindcss.com/) | Utility-first styling |
| [shadcn/ui](https://ui.shadcn.com/) + [Radix UI](https://www.radix-ui.com/) | Accessible component primitives |
| [next-themes](https://github.com/pacocoursey/next-themes) | Theme management |
| [Nodemailer](https://nodemailer.com/) | Server-side email delivery |
| [react-markdown](https://github.com/remarkjs/react-markdown) | Markdown rendering in chat |
| [Zod](https://zod.dev/) + [react-hook-form](https://react-hook-form.com/) | Form validation |

### AI/ML APIs

| Service | Model | Usage |
|---|---|---|
| [Anthropic](https://www.anthropic.com/) | `claude-haiku-4-5` | Conversational chatbot — answers questions about Richard in first person, streamed in real time |
| [Vercel AI SDK](https://sdk.vercel.ai/) | — | Streaming abstraction layer for LLM responses |

The chatbot is configured with a detailed system prompt covering work experience, volunteer roles, skills, achievements, and personal interests so it can respond accurately and in character.

---

### Project Structure

```
hi-sg/
├── app/
│   ├── page.tsx                  # Homepage (bio, projects, chatbot)
│   ├── layout.tsx                # Root layout + metadata
│   ├── layout-content.tsx        # Client wrapper: ThemeProvider → XPProvider → GifLoadingScreen
│   ├── globals.css               # CSS variables, custom fonts, design tokens
│   ├── api/
│   │   ├── chat/route.ts         # Claude AI chatbot endpoint (streaming)
│   │   └── contact/route.ts      # Contact form email handler
│   ├── projects/
│   │   ├── page.tsx              # Projects grid
│   │   └── [id]/page.tsx         # Individual project pages
│   ├── transit/
│   │   ├── transit.tsx           # Transit page component
│   │   ├── photography/          # Photo gallery + modal viewer
│   │   └── hypo-maps/            # Hypothetical transit maps
│   ├── chat/page.tsx             # Dedicated chatbot page
│   ├── contact/page.tsx          # Contact form
│   └── resume/page.tsx           # Resume page
├── components/
│   ├── animated-header.tsx       # Main nav: XP mode + theme toggles
│   ├── chat-box.tsx              # Chatbot UI with streaming + suggestions
│   ├── windows-xp/               # Full Windows XP theme mode
│   ├── ui/                       # shadcn/ui component library
│   └── ...
├── contexts/
│   └── windows-xp-context.tsx    # XP mode global state
├── hooks/
│   └── use-page-view-tracker.ts  # Discord webhook page analytics
├── public/
│   ├── fonts/                    # Toronto Subway + SFCamera typefaces
│   └── images/                   # Project screenshots and assets
└── styles/                       # Additional stylesheets (photography.css, etc.)
```

---

## Fonts
Toronto Subway
SFCamera

## Getting Started

```bash
npm install --legacy-peer-deps
npm run dev
```

Requires a `.env.local` file with:

```
ANTHROPIC_API_KEY=...
OPENAI_API_KEY=...
```

---

## License

All rights reserved. The code in this repository is not licensed for reuse, redistribution, or modification without explicit permission from the author.

---

## Changelog

### 10/14/2026 - v2.8.0
- "Let Richard drive" (experimental): the chatbot shrinks into an orb that points things out, clicks, opens pages and gives tours
- WebMCP tools and `/llms.txt`, so AI agents can read and drive the site
- AI assistant traffic tracking: ChatGPT, Perplexity and Claude referrals, plus AI bots that fetch pages
- Case study launches finish their morph before loading, with a skeleton while slow pages load
- Case study images load in blurred and come into focus; videos get posters
- Cursor turns grey over bright images and videos so it doesn't disappear
- Accessibility: nav and main landmarks, missing alt text added
- Team lunch photo on the AMD case study

### 10/03/2026 - v2.7.0
- iPadOS-style cursor across the site
- iOS-style launch animations into case studies and back out to the homepage
- TikTok-style scrollable projects (behind a feature flag)
- Outbound links carry referral info to my other sites

### 09/23/2026 - v2.6.0
- AMD case study, plus CBTC and FormulaTech Hacks in the work grid
- PostHog analytics; referral source now lasts the whole visit
- Oversized project images resized (largest went from 17MB to 2.8MB)

### 05/24/2026 - v2.5.0
- About page redesign and new footer
- Case studies moved from `/work/<id>` to `/<id>`, with a next-case-study button

### 04/21/2026 - v2.4.0
- Case study side navigation and shared reading width
- 404 page suggests the closest matching page

### 04/10/2026 - v2.3.0
- Squircle corners everywhere
- Chat follow-up chips and link cards

### 04/06/2026 - v2.2.1
- `/projects` → `/work`, `/more` → `/about`; light high contrast mode

### 04/05/2026 - v2.2.0
- Fonts load locally; performance pass

### 03/30/2026 - v2.1.0
- Editorial homepage and Transit Fanning photo gallery

### 03/24/2026 - v2.0.2
- 404 page, chat suggestion chips, and changelogs

---
title: Transit Planner
subtitle: Web App, 2026
link:
  - Transit Planner website | https://www.transitplanner.app/map
  - Transit Planner source code on GitHub | https://github.com/evanzyang91/transit-planner
hero: /videos/transitplanfinal.mp4
hero-alt: Transit Planner app demo
hero-poster: /images/thumbnails/transitplanfinal.jpg
hero-aspect: 960/594
below-banner: transitplanner-award
details:
  - Timeline: 2026 - Present
  - Team: [Fiona Fang](https://www.linkedin.com/in/fiona-fangg/)
  - Team: [Evan Yang](https://www.linkedin.com/in/evanzyang/)
  - Team: [Christopher Stevers](https://www.linkedin.com/in/christopher-stevers-07b9a5204)
  - Stats: 1.8K+ likes
  - Links: [Transit Planner App](https://www.transitplanner.app/map)
  - Links: [GitHub](https://github.com/evanzyang91/transit-planner)
  - Links: [Devpost](https://devpost.com/software/transit-planner)
  - Overview: Transit Planner is an AI-powered transit planning sandbox.
  - Technologies: Next.js + Mapbox frontend, Python + FastAPI backend
mission: Build a feature-rich, easy to use tool to democratize transit planning decision making.
---

## Origins

Transit Planner started at Hack Canada 2026, where it won. The idea goes back further; as a kid I spent countless hours on subway builders like JP Wright's [Brand New Subway](https://jpwright.github.io/subway/). I wanted to build my own version of this, with more advanced analysis and AI features.

::custom transitplanner-origins-pictures

It's now live at [transitplanner.app](https://www.transitplanner.app/map) and still in active development, where we keep adding map overlays, agent-based commuter simulation, and planning tools.

## Features

### Interactive transit network editor

Draw and edit lines.

### Six-agent AI council

An 11-node StateGraph. Two planners, one NIMBY (not in my back yard, or opposer to a project).

::custom transitplanner-council-graph

### Agentic map assistant

Wanted to create more than a chatbot. Capable of flying to and circling areas on the map, reading census data, and dropping pins. Useful for identifying service gaps and other queries.

![Ask AI answering 'Where are the biggest transit gaps in Scarborough?': it framed Scarborough and shaded the largest gap areas, with population figures in the panel](/images/projects/transitplanner/ask-ai-scarborough-gaps-light.webp){dark=/images/projects/transitplanner/ask-ai-scarborough-gaps-dark.webp}

### Census-grounded analysis and simulation

Layers accessible to both users and the agent include transit desert, isochrone, gravity-model ridership simulation, and equity/travel-time scoring. This was built on Statistics Canada dissemination-block population data in Supabase/PostGIS.

![The Layers menu open with the Transit deserts overlay on, shading underserved, populated areas of Toronto](/images/projects/transitplanner/layers-transit-deserts-light.webp){dark=/images/projects/transitplanner/layers-transit-deserts-dark.webp}

### Live network data

GTFS-RT for vehicle positions.

## Architecture

::custom transitplanner-architecture

::custom transitplanner-initial-architecture

### Database

Transit Planner uses PostgreSQL for its PostGIS extension.

### Frontend

Transit Planner uses Next.js, TypeScript, and is styled with Tailwind.

### CI/CD

::custom transitplanner-ci-cd

### Backend server: LLM Setup

Transit Planner uses Anthropic and Gemini APIs, allowing both as options to users. Dialog is streamed via SSE (FastAPI `StreamingResponse`), and the client renders tokens as they arrive.

### Structured routes: tool schema

Free-form text is great for reasoning, but the map needs structured data like coordinates and stop order. After a council member's reasoning, it must emit a `propose_route` tool call. The vendor's tool-use layer validates it against `inputSchema`, as shown below.

::note Constraints like `minItems`/`maxItems` on stops and required fields keep generations in a band the renderer expects (e.g. 6–20 stops, hex colour, `[lng, lat]` pairs per stop).

::custom transitplanner-tool-schema

## Models

::custom transitplanner-models

## Launch

The initial launch received 1.4K likes and positive feedback on X.

![Transit Planner Launch Tweet by Fiona Fang](/images/projects/transitplanner/launch-tweet-web.jpg)

We also had the opportunity to demo at AI Tinkerers Toronto in the Shopify office.

![Transit Planner Presentation at AI Tinkerers Toronto, Shopify. Shoutout to Amanda Xi for the photo.](/images/projects/transitplanner/ai-tinkerers.JPG)

## More features

We're excited to develop this further. Here are some features we've added since:

### Surface Route Accuracy

Initially, bus and streetcar routes floated from one point to another. I added automatic snapping to roads as well as portals to indicate underground sections that don't have to follow road medians.

::video[Road snapping feature demo](/videos/road-snapping.mp4){poster=/images/thumbnails/road-snapping.jpg}

### Agentic Commuter Simulation

This mode dispatches hundreds of AI agents to act as commuters. Eventually, this will be a tool available to the transit council members.

![The agent simulation animating 470 commuters across the TTC network at 5:17pm, coloured by income, with accessibility results in the side panel](/images/projects/transitplanner/simulation-agents-light.webp){dark=/images/projects/transitplanner/simulation-agents-dark.webp}

### More map overlays

Isochrone, Canada-wide population density, transit deserts, custom SHP/KML/KMZ uploads, GTFS live vehicle data, etc.

### Next Steps

There are still a lot of features I'd like to explore with Transit Planner. To list a few:

- Data driven analysis of accessibility
- GTFS Realtime and visualization of moving vehicles
- Transit modelling features
- Support for more cities
- Different interaction methods to initiate the AI council, such as chatting or using points of strain from agentic simulation as a jumping off point

## Conclusion

This project has introduced me to much of the small but active community of transit data and modelling professionals, from whom I have a lot to learn from.

I hope to make this project either useful professionally or as an educational tool or game for transit enthusiasts. If you have any feedback or suggestions, or would like to collaborate, please [reach out](mailto:r575li@uwaterloo.ca?subject=Transit%20Planner%20Collaboration&body=Hi%20Richard%2C%0A%0AI%27d%20love%20to%20collaborate%20on%20Transit%20Planner.%0A%0A)!

Also big shoutout to Fiona, Evan, and Chris for building this with me.

::note The project is fully open source on GitHub. [give it a star 🙏](https://github.com/evanzyang91/transit-planner)

---
title: PyroSense
page-title: PyroSense Case Study
subtitle: Data-surveying firefighting helmet
description: One live spatial view of hazards inside an unfamiliar building. The view maps indoor layout, firefighter locations, and gas concentrations.
noindex: true
link: Devpost | https://devpost.com/software/pyrosafe
hero: /images/projects/experiments/pyrosense-thumbnail.jpg
hero-alt: PyroSense, a data-surveying firefighting helmet
details:
  - Team: Tyler Zeng
  - Team: Justin Tingxuan Wang
  - Team: Jessica Zhang
  - Stats: 1st at Hack the Valley
  - Overview: Firefighters entering unfamiliar buildings have to make critical decisions.
  - Technologies: Raspberry Pi 5, LiDAR, IMU, VOC sensor, FastAPI, Tiger Cloud, three.js, Docker Compose, Vultr, Tailscale, nginx
mission: One live spatial view of hazards inside an unfamiliar building.
---

## Inspiration {#problem}

Firefighters entering unfamiliar buildings have to make critical decisions. This necessitates situational awareness, but enter smoke, heat, darkness, and changing airflow, and it becomes difficult to understand both the structure and how hazardous gases are distributed inside it. Many dangerous gases (VOCs) are **invisible** and cannot be reliably detected by humans without sensors.

Existing gas monitors are essential, but they still rely heavily on manual sampling. These readings are collected at different places and times and **thrown away** rather than forming one continuous view.

As a result, individual measurements may only be seen by the firefighter carrying the monitor or relayed verbally to command. This makes it difficult for the whole team to maintain a **unified** understanding of where hazards are concentrated, how conditions are changing, and which areas remain unmeasured.

GPS is also unreliable indoors, and building plans may be missing, outdated, or incomplete.

## What it does {#solution}

It starts with the firefighter’s **helmet**, where a compact sensing unit is mounted. As it moves with them through the structure, it generates a structural map, tracks their position, and links gas readings to where they were collected.

These readings form a live gas concentration heat map that highlights hazardous areas, shows changing conditions, and identifies unsampled regions, displayed onto the dashboard for the incident commander or chief on site. The system also visually and audibly alerts firefighters to dangerous conditions such as rapidly rising gas levels or entry into high hazard areas.

The system must fit into **existing** fireground workflows. PyroSense automatically adds mapping and environmental data to tablets or laptops already used for coordination by chiefs and incident commanders.

### Hardware design

A LiDAR sensor continuously scans the surroundings to generate the building layout and support indoor localization. An IMU measures motion and tilt to help track the orientation of the mapping system and reject unreliable LiDAR scans when the sensor is tilted too far. For environmental sensing, we use a volatile organic compounds (VOC) sensor to continuously measure relative VOC levels.

![Figure 1. Hardware overview of PyroSense. (a) Electronic architecture. (b) Fully assembled prototype.](/images/projects/pyrosense/hardware.png)

### Software architecture

For deployment, we run backend and dashboard on a single Vultr VM with Docker Compose. FastAPI pulls the Pi's stream over Tailscale, and nginx serves the dashboard. Readings go to Tiger Cloud, which turns them into the heat map, so replaying a past walk is just a time-range query.

Dashboard was made possible with three.js. We render walls from the SLAM map as it fills in, paint the gas field on the floor, and draw the air above it as drifting particles.

You can watch from overhead or drop into **first person** at the firefighter's eye height, looking where they look as they move. Incident command gets layer toggles, follow mode, per-responder exposure history, and one-click marks for victims, fire and blocked exits.

## Accomplishments that we're proud of {#results}

Full complete prototype: We successfully integrated mapping, localization, and gas sensing into a wearable solution that works in **real-time**.

### Challenges we ran into

Data streaming latency: Reduced Pi to frontend latency by **50%** by transmitting only new sensor readings, cutting traffic by about 10×, lowering SLAM map update frequency, serving live data from memory, and sending map images only when they changed.

### What we learned

When doing Raspberry Pi setup without a monitor, make sure to install Ubuntu server and not desktop!

### What's next for PyroSense

A key next step is replacing optical LiDAR with **mmWave** radar, which can continue mapping through dense smoke, darkness, and dust where cameras and optical LiDAR struggle. Thermal imaging could also be fused with radar to improve visibility and detect heat sources.

We also hope to test the system with firefighters and fire departments to gather feedback, validate its usefulness in real scenarios, and eventually bring it to market.

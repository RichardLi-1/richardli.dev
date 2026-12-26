---
title: Modernizing engineering at the Bike Parking Alliance of Toronto
page-title: Modernizing Engineering at BPAT
description: How a WhatsApp integration lets anyone on the Bike Parking Alliance of Toronto team edit bpat.ca and see changes live within minutes.
link: BPAT website | https://bpat.ca/
hero: /images/projects/experiments/bpat-site.jpg
hero-alt: The bpat.ca homepage
details:
  - Role: Head of software engineering
  - Stats: 1–5 min from WhatsApp message to live site
  - Stats: 0 GitHub accounts needed to make an edit
  - Stats: Anyone with permissions can ship changes
  - Links: [bpat.ca](https://bpat.ca/)
  - Overview: Our site is custom React, so for a long time I was the only one who could edit it. Now anyone on the team can ask for a change in WhatsApp and see it live in minutes.
  - Technologies: React, Bikespace API, WhatsApp, coding agents, GitHub
mission: Make the website something the whole team can change, not just the web developer.
---

## Origins

BPAT's predecessor organization, the Lawrence Prospect, used a Wix site.

Developing the site using React rather than using a website builder had benefits, such as creating a custom map using the Bikespace API to use their existing system to view and report bike parking. However, it also meant that only the web developer (me) was able to make edits.

## Cyclic

As Hafeez (BPAT's founder) sent me requests, I figured that this could be fully automated using a WhatsApp integration, similar to the Devin integration on Slack.

::icon[Cyclic logo](/images/projects/bpat/cyclic-logo.svg) I named the agent **Cyclic**.

## Considerations

Cyclic is a small software factory: a message goes in, and a pull request comes out. Everything in between (branches, installs, checks) has to stay out of sight, because the people using it have never needed GitHub and shouldn't have to start.

### No new tool to learn

A dashboard or request form would give the agent tidier input, but it's one more thing to sign up for and remember. The team already texts, so WhatsApp is the whole interface. There are two commands, `help` and `status`, and everything else is plain English.

### Vague requests are fine

Not every message is a ready-made ticket. If someone asks a question or isn't specific enough, Cyclic texts back instead of guessing and opening a pull request nobody wanted.

### Quality control is built in

Someone who doesn't code can't tell from a diff that a change broke the build, so the factory has to catch it. Cyclic runs the app's checks itself before it finishes, and if any fail, the pull request opens as a draft.

### One repo, so nobody has to say where

All work is done within BPAT's monorepo. People describe what they want, and Cyclic finds the right app. A brand new tool gets its own folder, with a README and tests.

### Brief replies

A full log of every step would be useful to me and noise to everyone else. Agent responses are kept brief to avoid flooding WhatsApp threads, and each job ends with a single link.

## Tradeoffs

Cyclic is deliberately simple: one Perl file, a hand-rolled HTTP server, and a TSV file as its database. Nothing needs installing beyond the Perl that ships with macOS, but it handles one request at a time and reinstalls every dependency on each job.

### Pull requests, not pushes

The fastest setup would let the agent push straight to main, but then nobody sees a change before it's live. Instead, Cyclic works on its own branch, opens a pull request, and texts back the link. A person still reviews and merges every change.

### No shell

A terminal would let the model do almost anything, including things I don't want on the machine hosting it. Instead it gets five fixed tools: edit files, search the code, run the app's checks, view its diff, and submit. The cost is that it can't open the site in a browser to see what it changed. Those checks still run code the agent wrote, so only people I'd hand my laptop to can message it.

### No memory

Every message starts a fresh job in its own copy of the repo, so jobs never step on each other. The downside is that “now make it blue” after a PR opens starts an unrelated job, so each message has to describe the whole task.

### No hosting

It runs on a laptop behind a tunnel, which costs nothing but stops whenever the laptop sleeps.

::note More details and images coming soon.

## Results

Anyone with permissions is now able to make adjustments to our site and see changes deployed within 1–5 minutes, without having to create a GitHub account, clone the BPAT repo, learn to use coding agents, push changes, and manage deployments.

This also allowed the team to develop internal tooling like custom workflows for QGIS.

## Takeaways

As much as I loved doing a lot of the manual coding work for BPAT, as it was one of my few opportunities to code by hand and reinforce my basics, I now have more time on my hands with less web development duties!

Check out BPAT at [bpat.ca](https://bpat.ca/).

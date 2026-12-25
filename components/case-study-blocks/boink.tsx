// Hand-coded pieces of the Bo!nk case study (content/case-studies/boink.md), copied as they
// were from app/boink/page.tsx. The Markdown places each one with "::custom <name>".
//
// Why these stay as code instead of Markdown:
// - The two card grids: written as "### subheadings", the paragraph that follows each grid
//   would read as part of the last card's subsection. As cards, it's clear where they end.
// - The review: a quote block has no place for the star rating, the review's title or its date.
import type { ComponentType } from "react"

/** "Design and Gameplay": the four feature cards, two per row on wider screens. */
function BoinkDesignCards() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-8">
      <div className="bg-[var(--card-bg)] p-6 rounded-lg border border-[var(--border-2)]">
        <h4 className="font-bold mb-2">Touch Controls</h4>
        <p className="text-[var(--text-2)] text-sm">
          Intuitive touch-based drawing system that lets players draw lines to guide balls into matching
          colored holes.
        </p>
      </div>

      <div className="bg-[var(--card-bg)] p-6 rounded-lg border border-[var(--border-2)]">
        <h4 className="font-bold mb-2">Physics Engine</h4>
        <p className="text-[var(--text-2)] text-sm">
          Realistic ball physics using SpriteKit's physics engine for authentic bouncing and collision
          detection.
        </p>
      </div>

      <div className="bg-[var(--card-bg)] p-6 rounded-lg border border-[var(--border-2)]">
        <h4 className="font-bold mb-2">Progressive Difficulty</h4>
        <p className="text-[var(--text-2)] text-sm">
          Multiple levels with increasing complexity, introducing new obstacles and mechanics as players
          advance.
        </p>
      </div>

      <div className="bg-[var(--card-bg)] p-6 rounded-lg border border-[var(--border-2)]">
        <h4 className="font-bold mb-2">Modern Yet Nostalgic Aesthetic</h4>
        <p className="text-[var(--text-2)] text-sm">
          Created a new visual style respecting Windows Vista's legacy, with authentic colors, fonts, and UI elements.
        </p>
      </div>
    </div>
  )
}

/** "User Reviews": one App Store review, shown as a card with its stars, author and date. */
function BoinkReview() {
  return (
    <div className="bg-[var(--card-bg)] p-6 rounded-lg border border-[var(--border-2)] mb-8">
      <div className="flex items-center mb-2">
        <div className="flex text-yellow-400 mr-2">
          <span>★★★★★</span>
        </div>
        <span className="text-[var(--text-2)] font-bold">小田小田选我不甜</span>
        <span className="text-[var(--text-4)] ml-2">2021-06-20</span>
      </div>
      <h4 className="font-bold mb-2">Awesome game</h4>
      <p className="text-[var(--text-2)] italic">
        "This game was extremely fun to play and I has lots of fun. Yes, this is definitely one of the best
        mobile games I ever played in my life! I would love to see more of these games!"
      </p>
    </div>
  )
}

/** "Results & Takeaways": the four lesson cards, two per row on wider screens. */
function BoinkTakeawayCards() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-8">
      <div className="bg-[var(--card-bg)] p-6 rounded-lg border border-[var(--border-2)]">
        <h4 className="font-bold mb-2">Game Development</h4>
        <p className="text-[var(--text-2)] text-sm">
          Learned the fundamentals of game design, physics simulation, and creating engaging user experiences
          that keep players coming back.
        </p>
      </div>

      <div className="bg-[var(--card-bg)] p-6 rounded-lg border border-[var(--border-2)]">
        <h4 className="font-bold mb-2">iOS Development</h4>
        <p className="text-[var(--text-2)] text-sm">Gained deep experience with iOS development patterns.</p>
      </div>

      <div className="bg-[var(--card-bg)] p-6 rounded-lg border border-[var(--border-2)]">
        <h4 className="font-bold mb-2">Product Launch</h4>
        <p className="text-[var(--text-2)] text-sm">
          Experienced the complete product lifecycle from concept to App Store publication, including
          marketing, user feedback, and iteration.
        </p>
      </div>

      <div className="bg-[var(--card-bg)] p-6 rounded-lg border border-[var(--border-2)]">
        <h4 className="font-bold mb-2">User-Centered Design</h4>
        <p className="text-[var(--text-2)] text-sm">
          Learned the importance of intuitive interfaces and how to adapt desktop experiences for mobile touch
          interactions.
        </p>
      </div>
    </div>
  )
}

// The names are what boink.md uses after "::custom". They start with "boink-" so they
// can't clash with another page's blocks in the shared list (components/case-study-custom-blocks.tsx).
export const boinkBlocks: Record<string, { label: string; Component: ComponentType }> = {
  "boink-design-cards": { label: "Bo!nk: design and gameplay cards", Component: BoinkDesignCards },
  "boink-review": { label: "Bo!nk: App Store review card", Component: BoinkReview },
  "boink-takeaway-cards": { label: "Bo!nk: results and takeaways cards", Component: BoinkTakeawayCards },
}

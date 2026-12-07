# Lotty Dots

The Lotty Dots drawn on the website's pages, one SVG each. A page imports one as a component
(`import TogaDot from "../assets/dots/toga.svg"`), which Astro renders inline, so the page's
styles reach inside it.

Every drawing is in the same few classes, which `src/styles/site.css` colors from the skin
under `.lotty-dot`: `body` (the dot, in `--lotty-color`), `ink` (eyes, hands, feet), `line`
(arms, legs, marks), `prop` (anything held or worn, white with an ink outline) and `mark`.
Each sets its own `stroke-width`. A drawing of one dot sets `--lotty-color` on its root; a
drawing of several sets it on each body. Opened on its own, outside the site, a drawing has
none of that and shows in plain black.

Lotty Dots have no mouths.

| File               | What it shows                                                                                                                                                                                                                                                                     | Page              |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `captain.svg`      | A Lotty Dot in a captain's hat: a dot in group 1's color, looking through a telescope held up in both hands, in black lines.                                                                                                                                                      | leadership        |
| `deliberating.svg` | Three Lotty Dots deliberating at a table, from the Lotty Dots concept: each in a group's color, with speech bubbles of an ellipsis, an exclamation and a question, in black lines.                                                                                                | code-of-conduct   |
| `gift.svg`         | A Lotty Dot giving a gift: a dot in group 5's color, holding out a wrapped present, in black lines.                                                                                                                                                                               | donate            |
| `hands.svg`        | Three Lotty Dots holding hands up over their heads, working together: dots in groups 3's, 1's and 4's colors, of different sizes, the middle one kicking up a foot and the last one's free hand down, in black lines.                                                             | members/connect   |
| `lecturing.svg`    | A Lotty Dot lecturing, from the Lotty Dots concept: a dot in group 2's color at a lectern with a microphone, one hand raised to make a point, in black lines.                                                                                                                     | members/resources |
| `mask.svg`         | A Lotty Dot in a masquerade mask: a dot in group 2's color, holding a feathered mask up to its eyes on a stick, in black lines.                                                                                                                                                   | privacy-policy    |
| `math.svg`         | A Lotty Dot doing math, from the Lotty Dots concept: a dot in group 1's color, pointing at an easel's sum (one plus one is two, checked), in black lines.                                                                                                                         | advisors          |
| `pyramid.svg`      | A Lotty Dot cheerleader pyramid: dots in groups 2's and 5's colors, each with an outer arm up in a cheer, holding up a dot in group 1's color in their raised inner hands, its arms up in a V, in black lines.                                                                    | about             |
| `reading.svg`      | A Lotty Dot reading a book: a dot in group 3's color, holding an open book, in black lines.                                                                                                                                                                                       | subscribe         |
| `selfie.svg`       | A Lotty Dot taking a selfie: a dot in group 2's color, holding a phone up at arm's length and making a peace sign, in black lines.                                                                                                                                                | subscribe         |
| `toga.svg`         | A Lotty Dot in a toga: a dot in group 4's color, its toga knotted on one shoulder, draped across to the other side, tied at the waist with a cord and hanging to the knees, in black lines.                                                                                       | about             |
| `dice.svg`         | A Lotty Dot rolling dice, from the Lotty Dots concept: a dot in group 1's color, tossing three dice through the air, in black lines. Mirrored, as the concept draws it.                                                                                                           | sortition         |
| `wheel.svg`        | Lotty Dots drawn by lot: ten dots in the five groups' colors tumbling in a lottery wheel, a wire drum on a stand with a crank, its spokes crossing their faces, and one more leaping well clear of its open door on a dotted trail, arms raised and legs kicking, in black lines. | index             |
| `thinking.svg`     | A Lotty Dot thinking, from the Lotty Dots concept: a dot in group 3's color, a hand at its chin and a thought bubble of an ellipsis. Mirrored, as the concept draws it.                                                                                                           | index             |
| `welcome.svg`      | Lotty Dots welcoming, from the Lotty Dots concept: seven dots in the five groups' colors, in rows of two, three and two, all waving, in black lines.                                                                                                                              | index             |
| `envelope.svg`     | A Lotty Dot with a letter: a dot in group 5's color holding an envelope out to its side, in black lines. Once a message is sent, the envelope goes in a puff and the dot closes its eyes and brings its hands together, saying thank you.                                         | contact           |

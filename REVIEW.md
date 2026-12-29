# Rules for reviews

What a review of a pull request flags here, and how heavily. The reviewer gets this file as it stands on main, never as the pull request changes it. The rules for the code itself are in [AGENTS.md](AGENTS.md).

## Must be mended before a merge
- A game that stops, hangs, shows a black picture or loses what a player did.
- The same input no longer gives the same game, or drawing changes the game.
- A game that was made with an older version breaks, looks clearly different or can't be upgraded, and `CHANGELOG.md` doesn't say so under "Breaks".
- Wrong maths that a game meets: a direction, a unit, a border case that comes up in play.
- Clearly more work in what runs for every picture, on the lowest level above all.
- Something fails in silence, or a command says "pass" for what it never looked at.
- A way in for somebody else's code or text: from a web page, a file, a model or an answer of a service.
- A key, a private word or a folder of somebody's computer in a file or a message.

## Should be mended, and no more
- A mended fault or a new function without a test that would fail without it.
- A line that is missing in `CHANGELOG.md` for something new that a game can use.
- A guide or a comment that says something untrue.
- At most four of these in one look.

## Leave out
- Style, names, order and wording, as long as they mislead nobody.
- What a test already holds: copies in `packages/`, `kit/plain/shader.blood`, sums and versions.
- What was wrong before and isn't touched or made worse by the change.

## Always look at
- Shaders: what Safari and iPhones do differently, and `discard` before a loop.
- New work in a step or a picture: does it grow with the number of things, and is there a limit?

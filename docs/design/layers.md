# Layers

## Purpose

Another trail's owner can make the cards their own without touching the engine, so engine updates reach a fork without conflicts. What a card holds between its navigation is the trail's content; the engine offers a framework that makes the common card easy.

## Situation

- A fork is a copy of the repository with its own trail folder; its owner instructs an AI to change it, and takes engine updates by merging. A merge is clean as long as the fork changes only `trails/<id>/`.
- Forks have developer AIs on hand to integrate changes, which changes what a framework has to offer them.
- Customisation was built to what the maintainer's own trails asked for (a look, a mark, pictures placed in the text); how other forks want to depart from the default is not known.
- The wildlife idea (docs/backlog.md, Later) brings several sounds to one card.

## How the site meets it

Three layers:

- **Shell** (`src/app/`): the map, the sheet, the selection, the top bar, the card's head and end, walking help and the audio.
- **Content framework** (`src/app/content/`): the blocks a card's body is made of, styled by a trail's `theme.css`.
- **Content** (`trails/<id>/`): the data and the look.

The seam is `src/app/content/context.ts`: a body renderer gets the item and what the shell has prepared, and returns the body. What the shell relies on in a body is stated there.

The shell plays the audio: one audio element for the page, which a body shows through any number of player views (`.player[data-audio]`), so several sounds in one card share the element and the lock screen.

## Not known

- Whether a trail brings its own body renderer, and in what form: blocks declared in `station.json` (a fork's AI edits data) or a template in the trail folder composed from the framework's functions (more freedom, code in the trail). `renderCard` takes a renderer; nothing selects one from a trail yet.
- The build side: `src/build/trail.ts` reads and checks the shell's data and the framework's together and ignores fields it doesn't know, so a custom body has nowhere to keep its own data yet.
- The card body's styles are still in `src/app/style.css` with the shell's; the player's are in `content/player.css`.
- An embedding page may want to own the language choice: `?lang=` exists; hiding the site's own choice does not.

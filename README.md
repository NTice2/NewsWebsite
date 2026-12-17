# Patch Day

Official updates and patch notes for the games we play, taken from Steam and Blizzard.

## Look at it on this computer

Open `site/index.html`. To get the newest posts first, run `node fetch-news.mjs` in this folder.

## Add or remove a game

Edit `games.json`. The `steamId` is the number in the game's Steam store address:
`store.steampowered.com/app/105600/Terraria` is `105600`. `color` is the small square beside its name.
For a Blizzard game, use `blizzardFeed` (the last part of its news.blizzard.com/en-us/feed/ address),
`titleIncludes` (only posts with this word in the title are kept) and `image` instead of `steamId`.
`patchNotesUrl` is optional: it adds a link to the game's own patch notes page.
`siteName` in the same file changes the site's name.



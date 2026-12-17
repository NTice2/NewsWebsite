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

## Put it online (free)

1. Make an account at github.com and install GitHub Desktop.
2. In GitHub Desktop choose File > Add Local Repository, pick this folder, and create the repository.
   Make sure its branch is called `main`.
3. Click Publish repository and untick "Keep this code private" (free GitHub Pages needs a public repository).
4. On github.com open the repository, then Settings > Pages, and set Source to "GitHub Actions".
5. Open the Actions tab, choose "Update news", and click Run workflow.

The address appears on that run's page when it finishes. After that it checks for news every hour by itself.
If the first automatic run failed before step 4, that is expected.

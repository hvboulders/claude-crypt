# Optional censoring

Crypt can filter bad language in the three places players type: **player names**, **room names** and **chat**. It is off by default, and there are two levels.

## 1. Each player: "Hide bad language in chat"

With the server setting off, the lobby has a checkbox, **Hide bad language in chat**. It masks swear words (as `****`) in the chat *that player sees*; everyone else is unaffected. The choice is remembered in the browser. During a game it can be switched with the chat command `/clean` (type `/clean` and press Enter), or with **Hide bad language** in the touch menu.

## 2. The host: `CENSOR=on`

Set the environment variable `CENSOR` to `on` (Render dashboard, then Environment) and the filter applies to everybody, with no way to turn it off:

* **Chat** is masked for every player.
* **Player names** that contain bad language are replaced with a neutral name such as `Hero42`, and the player is told.
* **Room names** that contain bad language are refused ("That room name is not allowed on this server"), and the lobby warns while the name is being typed.
* **Leaderboard** entries from before you switched it on are shown as `Hero` if their name is flagged.

## Adding or allowing words

* `CENSOR_WORDS=word1,word2` adds words to the filter.
* `CENSOR_ALLOW=word1,word2` stops words being filtered (for example `CENSOR_ALLOW=bastard,piss` for a more relaxed game).

## What it catches, and what it does not

It catches the common English swear words and slurs, plus simple disguises: letter swaps (`sh1t`, `$hit`, `b!tch`), stretched letters (`fuuuck`), spaced or dotted letters (`f u c k`, `f.u.c.k`), look-alike characters and hidden zero-width characters. It matches whole words, so innocent words that merely contain a bad one (class, assist, Scunthorpe, spicy, cumin) are left alone.

It is a heuristic, not a guarantee. Creative spellings, other languages, and phrases that are rude without any single bad word will get through, and an occasional innocent word may be masked. It does not replace moderating who you play with; `ROOM_PASSWORD` and the vote kick are the stronger tools.

The word list lives in `censor.js` (the file must be in the repo next to `server.js`). If the file is missing, the server still starts, and the option simply isn't offered.

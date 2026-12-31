# Many players in one game

Up to 16 people, or fewer with the game itself on the other seats, in one place for a while. It works on one computer with one command, and over the internet in two ways: [without a server](#without-a-server), where one of the friends hosts in the browser, or with [a small server of your own](#rooms-in-the-internet).

## How it works
Every machine plays the **whole game**. Only what is pressed travels: a **timekeeper** gathers it, closes sixty steps a second, and gives everybody the same list. The same list gives the same game, to the bit, so nothing in the world has to be sent, and a crowd of creatures costs no more than an empty room. Each machine plays a little ahead, so that its own player's presses show at once, and mends what it guessed wrong of the others.

From this follow the two rules of a game for many:

- **No step may ask who looks.** Whose eyes one sees through is only for the picture, the numbers and the sounds.
- **The timekeeper knows nothing of the game.** It can't say who won; the game says it, on all machines alike.

## The game
1. Say how many: `.seats(4)` in `about`.
2. `fn seats(mut g, many)` makes a player for each seat. `fn step_all(mut g, all, mut s)` takes the place of `step`: `all.there(k)` says whether somebody sits on seat k, and `all.at(k)` what they press. On an empty seat the game plays by itself, or leaves it empty: that is the game's own choice, and it may change with every step.
3. `fn seen_by(g, seat)` gives the game as the player on that seat has it, for `draw`, `numbers` and `auto`.
4. `game/web.blood` exports `orc_many`, `orc_seat`, `orc_tell`, `orc_whole` and `orc_from`. A new game has them.

The code for it stands in [kit/README.md](../kit/README.md), "Many players". [Grey Four](examples/grey-four.blood) is a whole game to copy from: a room, four places, and the game on each that is free.

## Whoever comes later
A game that has gone on for an hour is no good if one has to play that hour first. So the game gives itself as bytes: `@derive(bind.Pack)` before `Play` and each struct and enum in it, and

```
fn whole(g: Self) -> Vec<u8> { kit.packed(g) }
fn from_whole(bytes: [u8]) -> Option<Self> { kit.unpacked<Play>(bytes) }
```
Every thirty seconds the timekeeper takes the whole game from two machines that agree with more than half of all, and whoever comes begins there and plays the presses since. A machine that went apart gets the right game the same way. Whoever is alone at that moment is believed alone, also when the other one is only loading the page again, and more than half of the players together could still pass on a false game: it is made for friends, not for a contest with prizes. The game has to fit in a megabyte: what never changes, such as the level, is better a function than a field. Keep no number in it that is none (0 divided by 0): two kinds of computer may write that differently, and then their bytes differ though the game is the same.

Measured with Grey Four over a line on one computer, from opening the line to being in the game:

| The game has gone on for | With `whole` | Without, all played from the beginning |
|---|---|---|
| 10 minutes | 0.06 to 0.09 s | 1.1 to 1.3 s |
| 30 minutes | 0.05 to 0.08 s | 3.2 to 3.4 s |

Its whole game is 2.5 kB, and is made in about 0.1 ms. A bigger game takes longer for each step played, on the way to the present: at most 35 seconds of them. On a real line the way there and back comes on top.

## Try it
```sh
orc open --together
```
Open the address in several windows. Each has a seat. One that closes leaves its seat to the game, and one that is loaded again gets its own seat back. A change to the game's files begins a new game for all. Only this computer gets in.

## Messages from the house
A game for many often stands in something larger: a building with a lift, a lobby, a place that opens and closes. The program that runs the timekeeper can say things to the game, and all machines get them in the same step:

```js
keeper.tells('lift 3');       // up to 1024 bytes; false when it was too much at once
```
```
for word in all.told() { if word == "lift 3" { g.lift = 3 } }      // in step_all
```
No player can send such a message, and what the game doesn't know it passes over. For the other way, from the game to the house, there is nothing yet: a player's own page can read the game's `numbers`, but one page alone may be wrong or lie.

## A timekeeper in a program of your own
```js
import { room } from '../bloodwick/cli/lib/room.mjs';   // in your copy of this repo: a game's own folder doesn't hold it

const here = await room({ seed: 7, many: 8 }, 8130);    // on 127.0.0.1 alone
here.keeper.tells('open');
// here.url is the address for the pages; here.keeper.guests.size says how many are there; here.close() ends it
```
Without `build` the first page that comes says which game it is, and a page with another version is refused. The seed makes the game; take a new one for each game, and tell nobody before it begins.

## Your own page
`live({ many, .. })` gives your page all it needs; the line between the two is yours, a WebSocket or anything else on which all comes in its order:

```js
const line = new WebSocket(address);
line.binaryType = 'arraybuffer';
let game;
line.onopen = () => { game = many.begin({ who, send: (b) => line.send(b), say }); };
line.onmessage = ({ data }) => game.receive(new Uint8Array(data));
line.onclose = () => many.left();                       // the game goes on, by itself on the other seats
```
- `who` is a secret of this player, a random text of at most 64 bytes: whoever comes with it again gets the same seat. Keep it to yourself, and don't leave it where a copied window finds it.
- `say('ready', seat)`: one is in. `say('no', why)`: one isn't, or no longer; show it. `say('apart', step)`: this machine had another game than most.

The server of `orc open --together` lets in only its own pages, so a page of yours is best opened from it.

## Without a server
One of the friends **hosts**: the timekeeper runs in that browser window, and up to seven others have a line straight to it (WebRTC). It costs nothing and needs no account, and no server sees anything of the game.

A game with `.seats(..)` and no page of its own has a screen for it already: "Play with friends" in the settings (F1), or `?friends` behind the address.

1. The host writes who comes and gets **one text for all of them**, a link of some 150 to 600 signs.
2. Each friend opens the link, says who they are, and gets an answer of about 130 signs, which goes **back to the host**.
3. The host puts the answers in, one by one or a whole chat at once, and a second later all are in the game.

So for three friends that is one message out and three back, in any chat. It can't be fewer without a server in between: each browser has to learn a secret of the other before the two can speak, and nobody else is there to pass it on. After that nothing has to be copied any more, whatever breaks, as long as the window stays open.

- **An invitation** is good as long as the host's window is open and hosts. Each name in it is good for one friend, once. Whoever loads the page again needs a new one: a page can't keep a line. They come back as somebody new and sit in the first seat that is free, so it may be another figure in the game.
- **The friends need the same game**, so publish it somewhere, or send all of them the same file from `orc publish --one-file`, which opens by a double click. In such a file there is no link, and one puts the invitation in under "I was invited". `orc open` is for this computer alone.
- **The host's machine** plays and sends to all others, which is little: a few kilobytes a second for each. In a game without `fn whole` (above) nobody new gets in any more once the list of what was pressed is over 8 MB: after an hour of busy play with four, or half an hour with eight. Its window may be hidden, but not closed.

**When somebody goes.** When a guest's line breaks, a new one is made through the others. When the host goes, the player who has been there longest goes on with the timekeeper: at once when the host's window was closed, after some five to twelve seconds when it only fell silent. All have their seats and the game as it was. Whoever falls silent without a goodbye, as when a computer fails, has the seat kept for a minute; when all others are taken, somebody new is told so and can be invited after that. A host whose lid was shut finds the others when it wakes, if it slept no longer than about half a minute; after that it needs an invitation from whoever hosts now. When the host and whoever would take over go at the same moment the game is over for the rest, and after some 25 seconds they are told so. When the players are cut into two parts for a while, each part plays on, and when they hear each other again there is one game: the old host's, or else that of one of the two who took over. That is so as long as their lines come back. **When all lines of the host die for good** there are two games: the host plays on alone, and the others with whoever took over. Both are told so, and one needs a new invitation from the other. So it is with only two players whose line dies.

**What is asked of others.** A computer at home doesn't know what its address looks like from outside. A public helper (STUN) tells it: here that is `stun.cloudflare.com`, which [Cloudflare calls free and unlimited](https://developers.cloudflare.com/realtime/turn/faq/). It learns the network address of each player and that they ask, and nothing of the game or of who plays with whom. It is asked when somebody hosts or joins, and now and then as long as the window waits or plays. Another helper, or none, is a setting: `friends({ stun: null })`, or "We are all in one home" on the screen. In one home it works without. Some home and guest networks keep their computers apart, and there it doesn't.

**What it can't do.** Some networks let no line through from outside: many mobile networks, companies, schools. When both sides have such a network they can't reach each other. A relay (TURN) in between would help, but everything goes through it, so somebody pays for it; there is none here. Then one of the two can try another network, or you use a room (below), which works everywhere. How many pairs of homes that is we haven't measured: so far it has been tried between windows on one computer only, with a made-up network that was slow, lost packets, and had routers that let nobody in. Nobody has played over it between two homes or on a phone yet.

**Whom one has to trust.**
- **The host can cheat.** The timekeeper runs there, so whoever hosts with a changed program can press for others or give them another game. Play with friends.
- **A guest can't**, any more than with a server. A guest only sends what is pressed on the own seat. The host knows each one by a certificate that nobody can borrow, its own game is the right one whatever others say of theirs, and too much or nonsense ends the line. Whoever sits there can be sent away, and doesn't come back with the same window. What nobody can keep out is somebody who floods the host's own internet line from outside: they know its address.
- **Whoever takes over** is a guest whom the host has chosen, and a host from then on: also one who can cheat. Already as the chosen one they can bring in somebody who has no invitation, whom the host can send away. The others go there only when they themselves have lost the host. The first host goes there only when more than half of the others say so, and when it slept or heard nothing from anybody. Somebody who took over goes back to the host before, or of two who took over to one of them, when these say that they host. Whom a host has chosen can say so without need, too, and get the game from somebody who took over, though not from the first host. Whoever says so and lets nobody in has held up the game for some twenty seconds, a minute at most, and isn't believed again for a minute, then two, and so on.
- **All see each other's network address**, as in any call from browser to browser. It tells roughly where somebody lives, so invite only people who may know that. It stands in the invitation and the answer, too: don't post them where everybody reads.

**Your own page** gets the same as `live({ friends })` and makes its own screen:

```js
const f = friends({ say });                             // stun: null asks no helper, stun: 'stun:stun.example.com:3478' another one
// whoever hosts
await f.hosts();                                        // plays at once, and the others come in later
const text = await f.invites(['Ann', 'Ben']);           // send it to both, best as a link: `${location.origin}${location.pathname}#${text}`
const { came, wrong } = await f.takes(answers);         // names that will be there in a second, and sentences to show
// a friend
const it = f.reads(text);                               // { names }, or { no: why } to show, or null when there is no invitation in it
const answer = await f.joins(text, 0);                  // the first name's way in; send it back, and the game begins when the host has taken it
```
`say(what, more)` tells how it goes: `in` seat; `here` with `[{ seat, me, host }]` whenever somebody comes or goes; `lost`, the host is silent; `back`; `unreached` with a name, whose answer came and whose line didn't within half a minute; `apart`, this machine had another game than most and gets the right one; `hosts`, this window hosts now and can invite; `moved`, somebody else does; `no` why, it is over here. `f.hosting`, `f.sendsAway(seat)` and `f.tells(text)`, a message from the house, are the host's. `f.leaves()` says goodbye, and `many.end()` after it is a game for one again. `friends-panel.js` is a whole such screen.

## Rooms in the internet
`cli/rooms` is a server for friends who are far apart: a [Cloudflare Worker](https://developers.cloudflare.com/workers/) that runs one timekeeper for each room. It knows no game, so it serves any. It has run in Cloudflare's own program on one computer and in nothing else so far: nobody has yet played over it between two houses or on a phone's network.

What a page can ask of it:

| | |
|---|---|
| `POST /open` with `{ many, build, everybody }`, all three as you like | Makes a room: `{ code, key }`. The code is for friends, the key only for whoever opened it. `many` is how many seats, `build` which game (`many.build`) |
| `POST /lets?code=CODE` with `{ key, everybody: true }` | Shows the room to strangers, or with `false` no longer: `{ everybody }` |
| `POST /away?code=CODE` with `{ key, seat }` | Sends away whoever sits there: `{ seat }`. For ten minutes they get no seat in that room |
| `GET /list` | The rooms that everybody may see: `[{ code, here, many }]`, a hundred at most, the full ones last |
| WebSocket `/in?code=CODE` | The timekeeper of that room, for `many.begin` as above |

What it refuses it answers with `{ no: 'why' }`, and on the WebSocket the page hears it by `say('no', why)`: "all seats are taken", "another version of the game", "there is no such room, or it has ended" and others, all to be shown as they are.

```js
const rooms = 'https://rooms.example.workers.dev';
const { code, key, no } = await (await fetch(`${rooms}/open`, { method: 'POST', body: JSON.stringify({ many: 4, build: many.build }) })).json();
if (no) show(no);                                         // show: your page's own
else friends.href = `${location.origin}${location.pathname}#${code}`;      // behind a # it goes to no server
const line = new WebSocket(`${rooms.replace('http', 'ws')}/in?code=${code}`);
```

**A room is over** one minute after the last one left, and its code leads nowhere then. Nothing of a game is kept, so it is also over when the server restarts, as it does with each new version of it. While others still play, a seat that somebody left after ten seconds or more is kept for a minute for the same `who`, so whoever loads the page again has it back. Whoever was sent away hasn't.

**Try it on your computer.** It needs Node and no account:
```sh
cd cli/rooms
npx wrangler@4.177.0 dev --var SITES:http://127.0.0.1:8080      # the address that your page has
```

**Put it online.** It lies in your own Cloudflare account then, and anybody can reach it. Write into `SITES` in `wrangler.json` the sites that your game is played on, such as `https://game.example.com`, with a space between two; with none it lets nobody in. Then `npx wrangler@4.177.0 deploy`. The other settings there:

| | |
|---|---|
| `SEATS` 4 | Most seats of a room, up to 16. The game's own `.seats` has to allow as many |
| `MOST_ROOMS` 50, `ROOMS_EACH` 3 | Rooms at once, in all and for each address |
| `HOURS` 12 | Then a room ends, whoever is in it |
| `KNOCKS` 30, `LOOKS` 60 | How often one address may open, join or change a room in a minute, and how often ask for the list. Cloudflare counts this in each of its places by itself, and not to the last one |

**What it keeps out.** Pages of other sites; whoever guesses codes (there are a million million, and a few tries a minute); messages that are too long, too many or nonsense; whoever takes up the door or comes again and again, from all and from one address; whoever only holds a line open (ten seconds without a seat, thirty without a sign of life or two minutes while the game loads, five minutes without playing, as in a hidden tab). The address of whoever opened a room is kept until it is over, or a few minutes longer when it broke off. A program that is no browser can say it comes from your site, so `SITES` keeps out other pages and not everybody. And whoever has a room's code may play in it, so show to everybody only what may be spoiled, and give `build` when you open a room, or the first one who comes says which game it is.

**Sending somebody away.** Whoever floods a room, with more than 200 messages in a second, is sent away alone, and the others play on. If they go on, or do it again, they stay out for a minute, by their `who` and by their address; once alone it may have been a network that hung. Whoever opened the room can send away anybody else: `POST /away` with the key and the seat, the number that a player hears by `say('ready', seat)` and that the game counts by. Then it is ten minutes. Friends in one house, and often many people on one phone network, have one address: those of them who sat in the room before come back all the same after an `/away`, those who are new have to wait. That holds for the one who was sent away, too, if they sat there before under another `who`; then send them away once more. A new `who` from another address is a new person to the room, so it helps little against somebody who can change theirs. `/away` reaches only who sits there at that moment, and it goes by the seat: if somebody else has just taken it, they are the one who goes.

A program can ignore that it was sent away and go on sending. So each line goes through a small part of its own inside the room (`Line`, a [facet](https://developers.cloudflare.com/dynamic-workers/usage/durable-object-facets/)), and the room ends that part alone. A Worker of your own that takes `Room` from `rooms.mjs` has to export `Line` beside it, under that name. Without it, or when cutting doesn't help, such a flood ends the room for all, so that it costs no more. **This has been tried only in Cloudflare's program on one computer.** What only Cloudflare itself can show: whether these parts work there on the free plan, whether ending one cuts the line there too, and whether the messages that go through one are counted twice.

**What it costs**, from [Cloudflare's](https://developers.cloudflare.com/durable-objects/platform/pricing/) [own pages](https://developers.cloudflare.com/workers/platform/pricing/) on 31 December 2026; look again before you rely on it. A room with somebody in it takes 461 GB-seconds an hour, however many are in it. Somebody who plays sends 21 messages a second, twenty of which count as one request: 3,780 an hour. An empty room takes nothing.

| | Free plan | Paid plan, from $5 a month |
|---|---|---|
| Time | 13,000 GB-seconds a day: 28 hours of rooms | 400,000 a month: 868 hours of rooms. Then $12.50 for each million: about half a cent an hour |
| Requests | 100,000 a day: 26 hours of players, so four friends for six and a half hours | 1 million a month: 264 hours of players. Then $0.15 for each million: about a twentieth of a cent an hour for each player |
| When it is used up | Nothing works until midnight UTC, and nothing is charged | It goes on and is charged, each begun million whole, up to a [spending limit](https://developers.cloudflare.com/durable-objects/platform/spend-management/) if you set one |

Whether twenty messages count as one for the free plan's daily limit too, Cloudflare's page doesn't say outright. If not, the requests of a day are used up after 79 minutes of one player. And who wants to spoil it can use up a free day from one computer: what is refused was a request, too, and so was all that a flood sent before it was cut. On the paid plan 50 rooms of four, full day and night, would come to about $300 a month: set a spending limit, and `MOST_ROOMS` as low as you need.

**What it can't do.** A room has 128 MB of memory at most, and the list of what was pressed grows in it. A game that gives itself whole (`fn whole`, above) begins that list anew every half minute; of two players, one with a changed program can keep the room from it. For one that doesn't, nobody new gets in after about an hour of busy play with four, and after an hour and a half or so the room is full and ends. The house can't say anything to the game there (`tells`) without a change to `rooms.mjs`.

## A server of another kind
`cli/web/timekeeper.js` has no clock and no connection in it, so any server can run it: call `comes` for each connection, `receive` for each message, `advance` with the seconds that went by, some sixty times a second, and `tells`. `cli/lib/room.mjs` is that for this computer, `cli/rooms/rooms.mjs` for the internet, and both show what a server has to refuse.

## What it can't do yet
- **More than 16 in one game.** More people are more games side by side, each with a timekeeper.
- **Hide something.** Every machine has the whole game, so whoever looks into theirs can see all of it.

The exact form of it all stands in [cli/CONTRACT.md](../cli/CONTRACT.md), "Many players".

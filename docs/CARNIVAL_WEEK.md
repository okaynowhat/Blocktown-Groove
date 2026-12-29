# Carnival Week: the plan to 5.0.0

This is a plan, not a description of the game. Nothing below the finished stages (4.0.1, 4.1 and 4.2) is in the game, there are no dates, and any part may change or be left out. The plan was written after the review of 4.0.0 and after four proposals were compared. The Low findings of that review are sorted in [LOW_FINDINGS.md](LOW_FINDINGS.md), and the first session on a real console is described in [GATE_A.md](GATE_A.md).

## Theme and working title

**Carnival Week (Karnevalinädal).** After First Light the street parade refuses to end, so Sam makes it a weekly thing: build a parade float from blocks, drive it through town, and be the last float dancing.

Other titles that were considered: **Float Night** and **The Parade That Would Not Stop**. The Estonian title needs a native reader.

## The plan in three sentences

The plan first earns trust: it fixes the remaining review findings, makes saves safe, and puts the game on a real PS4 Pro in front of a real child for the first time. Then it joins what this child already likes (building, driving, last one standing events, dance music) into one toy to come back to, instead of a fourth story that is finished once. Bitcoin ideas ride inside the rules of three small pieces of play, each with one honest line for grown-ups, and nothing new goes online.

## Features

| # | Name | What the child does | Idea it carries | Size | Builds on | PS4 and VR notes |
|---|---|---|---|---|---|---|
| 1 | Tune-up Bench | Three minutes with Sam: press each button as its lamp glows, tap eight beats so the arrows match the sound of this screen, drive a lap, try to save a picture. Ends with a pass card | None | M | Arrow speed setting, practice timing feedback, [DEVICE_REVIEW.md](DEVICE_REVIEW.md) | Lets a parent run the PS4 check alone. The timing offset is optional, bounded and zero by default |
| 2 | Sam's Locker | Sees the dancer's last good copies with date and picture. A second open tab is announced at once with "reload" | A backup you have tested | M | The three backup places, travel files | Closes review items M4 and M5. May be the only backup on a PS4 |
| 3 | Float Garage | Stacks blocks, lamps and a crown design on a flatbed (about 5 by 3 by 3), then drives it into the city | None. Pure play | L | Building kit, crown designs, cars, the undo of the route workshop | The float is drawn once and moved as one picture. Existing build controls |
| 4 | Last Float Dancing | Joins bot floats on a lit floor that shrinks to a song the child picks: stay on lit tiles and hit short dance phrases. Floats that are out join the crowd and honk | None | M | Shrinking Dance Floor, car tag bots, Tap and Lanes, calm battles | Eight floats on low detail, twelve at most |
| 5 | Parade Van | Ten riders wait with their tips shown, the van has six seats, one big rider takes two. Pick, then drive the round. The rest wait, and a waiting rider may choose to raise the tip | Space is limited and a fee is a bid for a seat. Size matters, not only amount | M | Delivery fee choice, the "block fill" event, map pins | A pick list plus normal driving |
| 6 | The Midway (two stalls) | Cody's Copy Float: three floats look like yours, press your stamp against your sign to find the real one. Token Booth: pay odd prices with whole tokens of 5, 3 and 2 and catch the change | Looks can be copied, a check cannot. Coins are spent in whole pieces with change | S each | Copycat Cody, the notice board stamp, the Lightning kiosk | Left, right, confirm. A good fit for VR later |
| 7 | Horn Box | Fills an eight step grid with four sounds to make the float's own horn | None | S | Built-in synth, light desk | Shown as lit shapes with the sound off |
| 8 | Two on one pad | Two children share one song: one on the D-pad, one on the face buttons, one shared combo. Some linked arrows need both | Some doors need two keys | M | Lanes input, linked arrows, the two-key vault | A take turns form if the PS4 passes only half the buttons. Offline only |
| 9 | Carnival Card and start screen | The start asks "What do you feel like: build, drive, dance or event?" The card shows this week's host district, one rule twist and three stamps | None | S | Weekly quests, seasons that never close | A fixed pool, nothing expires, no streaks |

The VR edition gets no work in this plan. Headset driving stays locked.

## Why each one is in, and its main risk

- **Tune-up Bench.** Everything else depends on timing and input that nobody has measured. Risk: a bad calibration makes songs worse, so it is optional and bounded.
- **Sam's Locker.** A lost save is the one thing that makes a child stop for good. Risk: a restore that overwrites newer progress, so a restore goes to an empty slot or behind a clear question.
- **Float Garage.** "I built this and I am driving it" was the most wanted idea in all four proposals, and nothing joins building and driving today. Risk: it is the largest and least certain piece (collision, turning, a save record). It gets its own pilot, and if that fails everything after it stops.
- **Last Float Dancing.** The clearest last one standing shape with no weapons, short rounds and an instant "again". Risk: fairness and frame rate have never been seen on a console, so it is tuned only from real play.
- **Parade Van.** The best Bitcoin idea carried by a rule, and it is driving. Risk: "take the six biggest tips" gets dull, which is why one rider needs two seats.
- **The Midway.** Catching Cody is already a favourite, and the booth carries a lesson that has no play version yet. The child runs a check, because eyes are what copies fool. Risk: sliding into lesson text.
- **Horn Box.** The only music making in the plan. Thirty seconds, and it cannot sound bad. Risk: small.
- **Two on one pad.** The sofa is how an 11 year old shares a game, and the input mostly exists. Risk: the PS4 browser may not allow it.
- **Carnival Card and start screen.** Answers "what is new today" and clears a crowded welcome screen. Risk: pressure mechanics, which the rules below rule out.

## Rules for every feature

- A calm mode with no flashing.
- Cues by shape as well as colour.
- Playable with the sound off.
- A gentle "good place to stop" after a few rounds.
- Little reading.
- Estonian checked at the pilot stage.
- Saved pictures hold no profile or key data.
- Lines for grown-ups say where the game simplifies.
- Safety lines say: keep secrets from strangers and tricksters, always tell a trusted grown-up, and ask one before anything that involves real money.
- No real money, wallets, buy links, prices or advice. The currency stays "coins".
- All art, names and music are original to this game.

## Cut order

If size or time runs out: feature 8 goes first, then the card in feature 9, then feature 7, then the Token Booth of feature 6. Features 1 to 4 are the core.

## Stages

| Stage | State | Contents | What it must prove |
|---|---|---|---|
| Step zero | Open | Show the child four pictures (float, van, stalls, duet) and ask which they would play | Ten minutes. If the answer surprises us, the plan changes here |
| 4.0.1 | **Done** (released 2026-12-27) | The online fixes after the review, including check digits on codes | A stranger cannot swap in a build, and each fix has a test that fails without it. Shown on a local test relay only |
| 4.1 Honest and gated | **Done** (4.1.0, 2026-12-27) | The landing and parents pages say only what was tried; "for understanding, not for investing" is back; every test is in the release gate and the signature test can fail; a wait after songs so a late press chooses nothing; the Low findings sorted into fix, accept or drop | A deliberately broken signature check and a broken save each stop the gate. Shown with `tests/gate-proof.sh` on one machine. No workflow has run on GitHub with these changes yet |
| 4.2 Safe saves and tune-up | **Built** (4.2.0). One proof is open: no grown-up has tried the bench yet | Features 1 and 2; a test dancer with human timing errors. (The size budget, planned for this stage, joined the gate in 4.1) | The two-tab tests pass (review items M4 and M5); a grown-up finishes the bench without help |
| Gate A: real device, real child | Open | One evening, one PS4 Pro, one child, the one page checklist in [GATE_A.md](GATE_A.md), then a phone. Record load time, frame pace in the busiest scene, whether a controller is seen, sound timing, picture saving and storage limits. With the parent's consent, the child may stop at any time, and notes carry no names or photos | Written results against one named build. Nothing below starts without it |
| 4.3 Garage pilot | Planned | Fixes from Gate A; feature 3 in Downtown only; a written originality check of names, look and tunes | A child builds a float without help in five minutes and chooses to drive it |
| 4.4 First round | Planned | Features 4 and 7 | The child asks for another round; being out does not upset |
| 4.5 Ideas in play | Planned | Features 5 and 6; one glossary of play words and real words in both languages; an adult who knows Bitcoin and one who does not read every line for grown-ups, old Academy text included | The child can say why a rider waited and how they caught Cody |
| 4.6 Together | Planned | Features 8 and 9 | A friend is playing within a minute; a new player reaches a float without finishing any campaign |
| 5.0.0 candidate | Planned | Freeze, a second independent review, a native Estonian read, two weeks of real play | No High or Medium finding open, no lost save |
| 5.0.0 | Planned | The candidate, unchanged | "Stable" means offline 2D play on the devices that were really tested |

If Gate A never happens, work may go on with a slowed desktop profile as a stand-in, but the release is then called 5.0 beta and carries an "untried on" list.

Size budget: 640,000 bytes for `play.html` (611,604 at 4.1.0, 638,316 at 4.2.0, so almost nothing is left: room must be made before the Float Garage), partly paid for by merging the three existing pass the controller systems.

## Deliberately left out

- **A fourth story campaign, new districts, new Academy courses.** Three campaigns are already unverified.
- **Anything new online**, including friend lists, closed rooms and shared float cards. Online was the weak part of 4.0.0.
- **All VR work.** No headset has ever run the game.
- **Beat gates while driving.** They need sound timing that nobody has measured.
- **A memorised secret step.** A short secret the child invents teaches the wrong habit.
- **Paying for a boost in a race.** Too close to pay to win.
- **Streaks, expiring rewards, weapons, rankings against strangers, anything bought.**
- **Real money, wallets, buy links, prices or advice.**
- **Any existing game, character, song or artist.**

## Decisions only the owner can make

Each line gives the question and the answer the plan recommends. None of them has been confirmed by the owner yet.

1. Will Gate A really happen before new features? Recommended: yes. One evening is enough.
2. If it does not, may 5.0.0 be called stable? Recommended: no. Call it beta.
3. May your child and friends be playtesters? Recommended: yes, with the parents' consent, a stop rule the child controls and notes without names.
4. Is a last one standing event with bots the right tone? Recommended: yes, with the crowd ending.
5. Should online be part of "stable"? Recommended: no. Keep it off by default and call it a trial.
6. Is a single file of 640 KB acceptable? Recommended: yes, until the PS4 load time says otherwise.
7. May old content be retired to make room, such as the district vote screen? Recommended: yes. Hide first, remove later.
8. Should the Miner's hut keep twelve daily dice rolls for coins? Recommended: review it, and prefer rewards without a daily chance limit.
9. Keep, freeze or drop VR? Recommended: freeze until a headset exists.
10. Rewrite the git history that holds a personal alias email and session links? Recommended: leave it unless it worries you. Rewriting changes public history.
11. The title? Recommended: Carnival Week, after the originality check.

## Kept in reserve for after 5.0

- The Tower Clock: a tower where tampering with a low floor breaks every pattern above, and a finale where every district clock refuses Cody's "500 a tick".
- A sign and a dealt (not invented) secret, with a kind way back.
- Lights Out: only tiles near lamps you lit stay safe.
- Beat Street, once sound timing is known.
- Float cards as local files, bigger floats, new block types and new original songs.
- Closed rooms and a grown-up key, after online has run between two real homes.
- Sofa plus headset play, after a first headset session.

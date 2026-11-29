# Playtest notes: Phase 4, the office, Claude, 28–29 November 2026

**Game:** 201, world 22, Established (3 months of history), Intermediate **Played:** 4 January to 4 February 2027 (the month), then on to 10:00 on 1 March for a Data Quality Review

**How I played:** a script drove a real browser (Microsoft Edge, with no window, 1366 x 768) through the game's own screens. In the office I used only the keyboard, apart from the floor buttons. The clock and the role were changed with their own controls at the top of the page. I read the screens as text and from a few screenshots, so these notes say little about how the office feels to watch or to use with a mouse. I did not time the session. They are not a person's playthrough: the team's are still to come.

**What I did:**

* started the game from the list of games, chose "Open games at the Office" on Missions, and opened the game straight at the office;
* looked at all three floors, and at the menus of rooms, people and furniture on each;
* sent Priscilla Laryea on a matching course from the menu at their desk;
* saw "the quarterly access review is due" in Compliance, opened its 2D screen from the room with Enter, asked for the review as Head of Compliance, and came back to the same floor. The finding was gone by the next time I looked;
* took over Finance to approve bills at its desk: there were none to approve (see Confusing);
* watched a data subject sign in at reception about dispute 9;
* joined the February Data Quality Review from the technical meeting room while it was being held.

Queue items were left to the staff. No bill was approved, no lender was met and no consent sample was started from the office in this game: the first had nothing waiting, meetings need research done in 2D first, and the Compliance menu offered no sample. Those actions are covered by the P4.7 tests.

## Fun

- **The office tells you what to look at.** "1 finding(s) open" on Compliance led to the access review, and its line cleared when the review was done. This was the best moment of the month: see it, go there, fix it, see it gone.
- **Going back returns you to the floor you left.** Opening a 2D screen from the office is a short trip, not a change of place.
- **A visitor with a reason.** Someone at reception about arrears they do not recognise makes a dispute a person, not a row.
- **The review is an event.** At 10:00 the senior data officer is standing in the meeting room, and the room offers to let you join.

## Tedious

- **The office has little to do on most days.** After the first week I mostly pressed "End of day". Phase 1's notes said the same of the 2D game.
- **"End of day" skips what makes the office worth watching.** It stops at 17:00, when everyone has gone home. I saw no visitor in January, though there were disputes, and only met one by playing an hour at a time.
- **Several jobs still need a 2D screen.** Compliance's room shows that the access review is due but its menu does not offer it; Sales needs its research done in 2D before a meeting can be arranged; a bill can be approved from the office but not rejected. The menus offer what A-096 chose, so adding to them is the owner's choice.
- **Going through a room's objects one by one** takes up to 14 presses on the first floor. Pressing the room's number first keeps it short.

## Confusing

- **Finance never had a bill for me.** Bills up to GHS 20,000 are approved by Finance's own staff, even while I was Head of Finance, so the desk had nothing to offer. The room says every bill is approved, but not who approved them.
- **Two February bills from NETLINK are the same amount (7 and 9, GHS 1,800).** Both were approved without my seeing them. I did not look into whether the second is a duplicate. Either way, the office gave no sign of it.
- **Nothing said when the next Data Quality Review was,** so I jumped past the one on 1 February. *Fixed:* its room now says 10:00 to 11:00 on the first working day of each month.

## Wrong

- **The IT room said its team was at their desks at 17:00,** when everyone had gone home. *Fixed.*

## Bugs

- **Joining the Data Quality Review opened a page that does not exist** (from P4.7): its link used the date, `2027-02-28`, where the page takes the month, `2027-02`. Two P4.7 tests expected the same wrong link. *Fixed:* the backend test now opens the link, and I joined the review in this game.
- **Some menus could not open what a click opened.** The notice board opens the missions, but its menu offered only Executive Management; an empty desk to hire into opens Staff, but its menu offered only Data Operations. *Fixed,* with a test of every object except people (whose menus open their records).
- **Without WebGL, the office crashed** instead of showing its message and its lists. I found this while checking accessibility, not while playing. *Fixed,* with a test.

## If only one thing changed

Let time pass in the office in a way that shows it: a "to the next thing worth seeing" step that stops for a visitor, a meeting or a finding, not only at 17:00.

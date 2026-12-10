# Tasuki Cards website: note for the Designated Safeguarding Lead

From Fabian Loke, Trail Running. 13 November 2026. One page; decisions wanted are at the end.

## What it is

Tasuki Cards turns the trail running squad's results into ratings, cards and leaderboards. Until now it ran as a file on my laptop. I would like coaches to be able to use it on a phone or iPad at the track and on the hill, so it now also runs as a private website backed by a Google Firebase database (project `tasuki-cards`).

## What is stored about pupils

- Name, preferred name, year group, sex, house, and date of birth (needed for age-graded ratings).
- Running results: times, events, attendance at sessions, badges.
- A cartoon avatar the pupil designs. No photographs of pupils.
- **Treadmill logs (new, 18 Nov 2026, on; one switch turns it off):** a pupil can send a treadmill run (distance, time, incline, speed, how hard it felt, and the date) with a photo of the treadmill's display. The photo is read on the pupil's phone and only a small crop of the lit numbers is sent, never the rest of the picture; it is deleted as soon as a coach approves or turns the run down. The run is recorded with the pupil's school sign-in name so the coach can check it came from them.
- An optional free-text coach note per runner. I will keep medical, pastoral and SEN information out of it; that stays in the school's own systems.

- **Phone reminders (new, 19 Nov 2026; off until I switch them on):** a pupil can choose to get up to two short reminders a week about their running ("One run by Sunday keeps your 6-week trail going"). Nothing is sent unless they turn it on on their own phone, after a screen that explains what is sent and when. What is stored: which card is theirs, which reminders they chose, and an address for their phone that only these reminders can use. Nobody else can read it, coaches included; turning reminders off deletes it. Reminders never name another pupil (with Crew switched on, a nudge names the pupil who sent it, see below), are never sent at night, and stop once the week's run is done.
- **The pupil app** (19 Nov 2026) adds animal artwork, weekly missions and a squad total ("15 runners have kept this week"). It shows nothing that was not already on the cards and boards; the squad total is a count, with no names.

- **GPX files (new, Dec 2026):** a coach can load a watch recording of a race or long run into Quick Entry to fill in its distance, climb and time. Only those numbers are kept: never the route, the start or finish point, or the recording's name.
- **Crew (new, Dec 2026; off until I switch it on, and I will not before you agree):** pupils can follow up to 30 runners in the pupil view and see their news (PBs, badges, streaks: all already on the cards and boards), a "crew board" of who has run this week, and how many weeks in a row they have both run. They can tap one of four emoji cheers on a followed runner's result, and send one of three fixed nudges ("One run this week keeps your trail going. You can do it!", "Come and run with me this week?", "See you on Saturday?") to a followed runner who has not run yet this week, at most once a week each. There is no way to type anything to another pupil. A pupil's cheers and nudges carry their name only once a coach has confirmed which runner they are; any pupil can mute another (who is not told); coaches can see and delete every cheer and nudge. Who follows whom is visible only to that pupil. Hidden runners cannot be found or followed. Phone notifications from Crew (a Monday round-up, and "X nudged you") go only to pupils who turned reminders on and chose them; a nudge replaces that day's reminder rather than adding to it.

No contact details, addresses, photos of people, location tracking or messaging. Pupils cannot message each other or comment on anything: Crew's cheers and nudges are fixed choices, not messages. (I was asked whether pupils could send a selfie on the treadmill as proof: I have not built it, because it would break the "no photographs of pupils" promise above.)

- **Winter Coach (new, Dec 2026):** during the winter gym programme a pupil can log a gym session or a run in the app: the date, which workout card, minutes, how hard it felt (0–10), whether anything hurt (yes/no, never where or why), and whether they ski or snowboard. Staff on the gym staff list can log a session for a pupil at the gym desk. The coach can ask a pupil about a log by choosing one of four preset questions, and the pupil answers by choosing one of four preset answers: there is no free-text messaging between coach and pupil in either direction (changed Dec 2026; the database refuses anything else). Each pupil's phone shows them an estimate of how much fitness they are keeping (their "Winter Form"). No weights, no body measurements, no photos. Exercise demonstrations are links to NHS pages, the Oslo Sports Trauma Research Center's Fittoplay site (ad-free) and YouTube clips from NHS trusts, universities and coaching publishers, opened in YouTube's privacy-enhanced player (no comments or suggested videos, though YouTube may show adverts).
- **Runs from a watch or phone (new, Dec 2026):** a pupil can choose a GPX, TCX or FIT file (or a zip) from their watch app. The file is read on their own phone; only the date, minutes, distance, climb and the file type are sent. Routes, start locations and heart rate never leave the phone, and the database refuses any other field.
- **Treadmill calories (new, Dec 2026):** a pupil can type the calories the treadmill shows, which the app uses only to work out how much hill they climbed. No body weight is asked for or stored (the treadmill is left on its default setting), and calories are never shown as a target or compared between pupils.
- **Coach's weekly voice message (new, Dec 2026):** the coach can record up to about a minute of audio for the whole squad, which every signed-in pupil can play. It is one-to-many only; there is no way to send audio to one pupil.
- **Gym wall screen (new, Dec 2026):** a full-screen page for a tablet in the gym showing a timer and the squad's total kilometres. It shows no names and nothing about any one pupil.
- **Kept only on the pupil's phone:** the guided-session progress, four optional self-tests (balance, ankle, calf raises, landings) and "Trail Craft" skills. None of it is sent to the coach or anyone else.

## Who can see it

- **Coaches.** Signing in uses the school's own Microsoft 365 login (`@harrowappi.jp`), and the account must also be on a coach list that only I can edit. Both checks are enforced by the database itself, not just by the screen.
- **Pupils and other staff see a view-only copy** (open from 14 Nov 2026; one switch closes it): the cards, the leaderboards and each runner's "how your ratings are worked out" sheet, which is what is already printed and shown on the projector. It is a separate copy that never contains dates of birth, coach notes, real names behind an alias (names appear only as each runner's display setting allows), pasted source text or correction history, and ages appear only in whole years. Ability boards show the top 10 only. A runner whose family opts out appears only as "Hidden runner", with no card. The database refuses pupils' devices access to the full data, and they cannot change anything. The one exception, if switched on, is sending a treadmill run: the database checks every field of it (that it comes from the signed-in pupil, numbers in range, the photo crop under 150 kB), a pupil can see and withdraw only their own, and nothing appears on a card until a coach approves it.
- The site is not listed in search engines, all traffic is encrypted, and nothing is shared with third parties. There are no adverts or analytics.
- What pupils see is unchanged: printed cards and boards, and the projector in sessions. These already follow each runner's display setting (full name, first name, alias or hidden) and never show dates of birth.

## Where it is held

Google Firebase (Firestore), in Google's Tokyo region, under a Firebase project I created with my personal Google account (the school uses Microsoft, so there is no school Google account to hold it). I export a full backup weekly. A leaver's record can be deleted on request, and the whole database can be wiped from Settings.

## Decisions I would like from you

1. Are you content for pupil names, dates of birth and results to be held in Google Firebase on these terms, given that the project sits under my personal Google account and not a school-administered one?
2. Who else should be on the coach list (it currently holds only me)?
3. Are you content with the pupil view as described above? Any runner whose name should not appear can be set to an alias, or opted out of the ability boards, on their athlete page; it can also be closed at any time with one switch. The email that goes with this note is `docs/SAFEGUARDING-EMAIL.md`.
4. Are you content for pupils to send treadmill runs as described above? It is on from 18 Nov 2026; one switch turns it off at once.
5. ~~Are you content for pupils to choose phone reminders as described above?~~ Approved (2 Dec 2026). In the winter programme they also say which workout card is next and what the next session adds ("Your Endurance is 74: one more session this week keeps it climbing toward the spring trails"), at most once on a chosen day, never at night. Since Dec 2026 they no longer warn about stats slipping unless I switch that wording back on.
6. Are you content with the Winter Coach logging described above, and with gym staff (a list I keep, separate from the coach list) being able to credit sessions to any pupil? They see the pupil view and nothing more.
7. Are you content with the exercise demonstration links? If the school can use YouTube Player for Education through a learning platform, I can switch the YouTube links to it (no adverts).
8. Are you content for me to switch on Crew as described above (following, fixed cheers and nudges, a coach confirming each pupil's runner, everything visible to coaches)? It stays off until you say yes; one switch turns it off again at once.
9. Are you content with the Dec 2026 additions above (watch files with summary numbers only, the treadmill calories field, the coach's weekly voice message to the whole squad, the gym wall screen, and preset-only questions and answers in place of free text)?

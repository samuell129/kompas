# Reminders

Owner's pick, 31 Dec 2026: "Build as recommended" (drafts in `docs/mockups/reminders`).

**What was picked**

- A task with a time reminds by itself. A "Remind" line on the task changes it or turns it off. A repeating task carries it along.
- One morning message at 7:30 with the number of tasks for today and overdue ones; nothing on a day without tasks.
- Kompas locks the text for the device before it leaves. The helper keeps only the time, the push address and the locked bytes.
- Calendar events are off at first, because Google Calendar can already remind of them.

**How it works**

- A device subscribes to Web Push in Settings → Reminders (`src/reminders/device.ts`). On the iPhone this needs Kompas on the Home Screen.
- `src/reminders/webPush.ts` locks a message for one device (RFC 8291). `public/push-sw.js`, part of the service worker, shows it and opens its page on a tap.
- The helper (`helper/src/reminders.ts`) has one Durable Object per person. It wakes at the next time, sends (`push.ts`, signed as RFC 8292 asks) and forgets. A push service in trouble is tried again up to four times, a minute apart.
- The key pair that signs is made in that object the first time; there is no secret to set.
- Kompas sends the whole list each time (`PUT /reminders`), at most 300, so nothing old stays behind.

**Steps**

1. Turn on, and a test message. (built)
2. The real iPhone test: the message arrives with Kompas closed.
3. The Remind line, the list sent after each change, the strip on the task after a tap, the morning message.
4. The PC app reminds by itself while it is open; it has no push service. Needs a new installer.

**Limits**

- Reminders are set only while Kompas is open and online. A change made offline reaches the helper later, so an old reminder can still come.
- A message can be a minute late. It is not an alarm clock.

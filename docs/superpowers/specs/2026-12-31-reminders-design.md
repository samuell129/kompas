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

**What rings**

- `src/reminders/plan.ts` works it out from the tasks: `remind` and `remindAt` on a task, and `reminders` in the shared settings. With a planned time and a deadline time, the planned one counts.
- A task with only a day is counted in the morning message, set for the next 14 mornings. It can also ring at 8:00 on the day, at 18:00 the day before, or at 8:00 a week before.
- A time picked for a task, or a reminder put off, belongs to that date: a new date, or the next one of a repeating task, forgets it.
- Each device adds itself to `reminderDevices` in the shared settings. After every sync `keeper.ts` makes the whole list anew and sends it when it changed, and once an hour.
- A tap opens the task with `?reminder=HH:mm`, which shows Done, In 1 hour and Tomorrow.

**Steps**

1. Turn on, and a test message. (live 31 Dec 2026, the message reached the iPhone)
2. The Remind line, the list sent after each sync, the strip on the task after a tap, the morning message. (live 31 Dec 2026)
3. The PC app (1.3.0) reminds by itself while it runs; it has no push service. `usePcReminders.ts` gives it the list after each change, also offline, and `desktop/ringer.js` keeps the clock. After sleep a task rings up to an hour late, the morning message up to 12 hours. (built)
4. Only if wanted: calendar events.

**Limits**

- Reminders are set only while Kompas is open and online. A change made offline reaches the helper later, so an old reminder can still come.
- A message can be a minute late. It is not an alarm clock.

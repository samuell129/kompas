// The verse of the day (spec 8.3): on today's page, a day without a verse gets one from the helper
// (bible.com's verse of the day in the chosen translation), saved to the day's `verse` field. Asked
// once per day per helper; a verse already there, typed or saved, is never replaced. Saving it does
// not start the day (dayStarted ignores `verse`). Not set up or offline: nothing happens.
import { useEffect, useState } from 'react';
import { useIndex } from '../data/useIndex';
import { dayPath } from '../days/days';
import { useDays, useFileIndex } from '../notes/NotesContext';
import { useSharedSettings } from '../settings/useSharedSettings';
import { useEventsActions } from './EventsProvider';
import type { HelperClient } from './helperClient';

const hasVerse = (v: unknown) => typeof v === 'string' && v.trim() !== '';

// Days already asked for, per helper client (so the Today and Home cards together ask once).
const asked = new WeakMap<HelperClient, Set<string>>();

export function useVerseOfTheDay(dateKey: string, isToday: boolean): void {
  const { client } = useEventsActions();
  const { verseTranslation } = useSharedSettings();
  const days = useDays();
  const present = useIndex((ix) => hasVerse(ix.byPath(dayPath(dateKey))?.fields.verse));
  // Until the index's first load lands, a verse on file and the chosen translation are unknown.
  const index = useFileIndex();
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    void index.ready().then(() => live && setLoaded(true));
    return () => {
      live = false;
    };
  }, [index]);

  useEffect(() => {
    if (!loaded || !isToday || !client || present) return;
    let done = asked.get(client);
    if (!done) asked.set(client, (done = new Set()));
    if (done.has(dateKey)) return;
    done.add(dateKey);
    client
      .verse(verseTranslation)
      .then((text) => {
        const verse = text.trim();
        if (!verse) return;
        // Checked inside the update: a verse typed while the request ran wins.
        return days.update(dateKey, (f) => (hasVerse(f.verse) ? f : { ...f, verse }));
      })
      .catch(() => done.delete(dateKey)); // offline or not set up: quietly try again next time
  }, [client, dateKey, days, isToday, loaded, present, verseTranslation]);
}

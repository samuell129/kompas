// An area filter that can start from a link (/tasks?area=personal). A value that isn't one of the
// three areas is ignored; a new link to an already open screen (a tab) moves the filter to it.
import { useState } from 'react';
import { AREAS } from '../settings/sharedSettings';

export function useAreaParam(
  initial?: string,
  areas: readonly { id: string }[] = AREAS,
): [string | undefined, (a: string | undefined) => void] {
  const valid = areas.some((a) => a.id === initial) ? initial : undefined;
  const [area, setArea] = useState<string | undefined>(valid);
  const [seen, setSeen] = useState(valid);
  if (valid !== seen) {
    // A new link arrived: follow it (React's "adjust state while rendering" pattern).
    setSeen(valid);
    if (valid) setArea(valid);
  }
  return [area, setArea];
}

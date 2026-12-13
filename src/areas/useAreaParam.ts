// An area filter that can start from a link (/tasks?area=personal). A value that isn't one of the
// three areas is ignored; a new link to an already open screen (a tab) moves the filter to it.
import { useEffect, useState } from 'react';
import { AREAS } from '../settings/sharedSettings';

export function useAreaParam(initial?: string): [string | undefined, (a: string | undefined) => void] {
  const valid = AREAS.some((a) => a.id === initial) ? initial : undefined;
  const [area, setArea] = useState<string | undefined>(valid);
  useEffect(() => {
    if (valid) setArea(valid);
  }, [valid]);
  return [area, setArea];
}

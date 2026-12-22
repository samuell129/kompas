// Saves a change of Quick tasks or To buy; a failed save says so and can be tried again.
import { updateFixedFile } from '../model/fixedFile';
import type { RecordFields } from '../records/records';
import type { Store } from '../store/types';
import { saveOrTell } from '../ui/notice';
import { LISTS, listPath, type ListId } from './lists';

export function changeList(store: Store, listId: ListId, fn: (f: RecordFields) => RecordFields): Promise<boolean> {
  const name = LISTS.find((l) => l.id === listId)!.name;
  return saveOrTell(`${name} not saved`, () =>
    updateFixedFile(
      store,
      listPath(listId),
      'list',
      (f) => fn({ ...f, name }),
      () => new Date(),
    ),
  );
}

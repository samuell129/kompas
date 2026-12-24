// One line under each collection's picture on the Collections page: what is in it.
import { useIndex } from '../data/useIndex';
import { BOOK_STATUS, COLLECTION_FOLDERS } from '../collections/collectionsModel';
import { GOD_FOLDERS } from '../god/godModel';
import { isConflictCopy } from '../records/useRecords';

const plural = (n: number, one: string, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : 'Empty');

export function useCollectionFacts(): Record<string, string> {
  const live = (folder: string) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks -- the same six folders on every render
    useIndex((ix) => ix.inFolder(folder)).filter((e) => !isConflictCopy(e));
  const books = live(COLLECTION_FOLDERS.books);
  const reading = books.filter((b) => b.fields.status === BOOK_STATUS.reading).length;
  return {
    god: plural(live(GOD_FOLDERS.songs).length, 'song'),
    food: plural(live(COLLECTION_FOLDERS.recipes).length, 'recipe'),
    travel: plural(live(COLLECTION_FOLDERS.places).length, 'place'),
    entertainment: plural(live(COLLECTION_FOLDERS.entertainment).length, 'title'),
    books: reading ? `${reading} reading` : plural(books.length, 'book'),
    tools: plural(live(COLLECTION_FOLDERS.tools).length, 'tool'),
    interesting: plural(live(COLLECTION_FOLDERS.interesting).length, 'note'),
  };
}

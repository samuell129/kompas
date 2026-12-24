// One line under each collection's picture on the Collections page: what is in it.
import { useIndex } from '../data/useIndex';
import { BOOK_STATUS, COLLECTION_FOLDERS } from '../collections/collectionsModel';
import { GOD_FOLDERS } from '../god/godModel';
import { isConflictCopy } from '../records/useRecords';
import { dayKey } from '../days/dates';
import { flowOf, MONEY_FOLDER, monthOf, signedKc, toTxs, TX_FOLDER } from '../money/moneyModel';
import { useNow } from '../ui/useNow';

const plural = (n: number, one: string, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : 'Empty');

export function useCollectionFacts(): Record<string, string> {
  const live = (folder: string) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks -- the same folders on every render
    useIndex((ix) => ix.inFolder(folder)).filter((e) => !isConflictCopy(e));
  const books = live(COLLECTION_FOLDERS.books);
  const reading = books.filter((b) => b.fields.status === BOOK_STATUS.reading).length;
  const today = dayKey(useNow(60_000));
  const weight = live('days').find((d) => d.path === `days/${today}.md`)?.fields.weight;
  const months = live(TX_FOLDER);
  const payments = months.flatMap((m) => toTxs(m.fields.items)).filter((x) => monthOf(x.date) === monthOf(today));
  const anyMoney = live(MONEY_FOLDER).length + months.length > 0;
  return {
    health: typeof weight === 'number' ? `${String(weight).replace('.', ',')} kg today` : 'No weight today',
    money: payments.length ? signedKc(flowOf(monthOf(today), payments).saved) : anyMoney ? 'No payments yet' : 'Empty',
    god: plural(live(GOD_FOLDERS.songs).length, 'song'),
    food: plural(live(COLLECTION_FOLDERS.recipes).length, 'recipe'),
    travel: plural(live(COLLECTION_FOLDERS.places).length, 'place'),
    entertainment: plural(live(COLLECTION_FOLDERS.entertainment).length, 'title'),
    books: reading ? `${reading} reading` : plural(books.length, 'book'),
    tools: plural(live(COLLECTION_FOLDERS.tools).length, 'tool'),
    interesting: plural(live(COLLECTION_FOLDERS.interesting).length, 'note'),
  };
}

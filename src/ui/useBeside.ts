// Opening a thing of a list: beside it on a wide PC window, where the address keeps it (`open`, or the page's own
// `id` or `page`), as a page of its own elsewhere.
import { useRouter, type Href } from 'expo-router';
import { useSplit } from './Sheet';

/** `prefix`: the things' own pages ("/item/"). `param`: where this page's address keeps the open one. */
export function useBeside(prefix: string, param: 'open' | 'id' | 'page' = 'open', hub?: string) {
  const router = useRouter();
  const split = useSplit();
  return {
    split,
    onOpen: (href: Href) => {
      const at = typeof href === 'string' && split && href.startsWith(prefix) ? href.slice(prefix.length) : '';
      if (at) router.setParams({ [param]: at });
      else router.push(href);
    },
    onClose: () => {
      if (param === 'open') router.setParams({ open: '' });
      else if (router.canGoBack()) router.back();
      else router.navigate((hub ?? '/') as Href);
    },
  };
}

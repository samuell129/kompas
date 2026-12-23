// Which thing of a list is open beside it (Split): its row is grey.
import { createContext, useContext } from 'react';

export const SelectedContext = createContext<string | null>(null);
export const useSelected = (id: string | undefined) => useContext(SelectedContext) === id && id !== undefined;

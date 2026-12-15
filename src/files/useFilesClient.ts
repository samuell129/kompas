import { useMemo } from 'react';
import { getAuth } from '../auth';
import { createFilesClient, type FilesClient } from './filesClient';

export function useFilesClient(): FilesClient {
  return useMemo(() => createFilesClient((force) => getAuth().getAccessToken(force)), []);
}

export class Unauthorized extends Error {
  constructor(message = 'Unauthorized') {
    super(message);
    this.name = 'Unauthorized';
    Object.setPrototypeOf(this, Unauthorized.prototype);
  }
}

export interface Auth {
  isSignedIn(): Promise<boolean>;
  signIn(onDeviceCode?: (userCode: string, verificationUri: string) => void): Promise<void>;
  signOut(): Promise<void>;
  getAccessToken(forceRefresh?: boolean): Promise<string>; // throws Unauthorized
  /** Stable id of the signed-in Microsoft account, or null when signed out / not known (yet). */
  getAccountId(): Promise<string | null>;
}

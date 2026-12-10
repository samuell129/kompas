// Azure app registration values.
export const CLIENT_ID = 'ea86d36d-5374-4a0d-90a0-0ad03bd05939';
export const WEB_REDIRECT = 'https://samuell129.github.io/kompas/';
export const DEV_REDIRECT = 'http://localhost:8081/kompas/';
export const AUTHORITY = 'https://login.microsoftonline.com/consumers';
export const SCOPES = ['Files.ReadWrite.AppFolder', 'offline_access'];

// The calendar helper (helper/, a Cloudflare Worker of the owner's own). '' until the owner has set it up
// (docs/calendar-helper-setup.md); the calendar then says it is not set up.
export const HELPER_URL = 'https://kompas-helper.samuell129.workers.dev';

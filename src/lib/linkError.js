import { readLinkError } from './authErrors';

/*
 * Supabase sends people back from email links with details in the address:
 *  - a failed link (expired, already used): #error_code=otp_expired
 *  - a password-reset link: #access_token=…&type=recovery
 * Read both before anything else runs, so the app can show the right screen.
 */
export const initialLinkError = readLinkError();

export const initialRecovery = /(^|[#&?])type=recovery(&|$)/.test(window.location.hash + window.location.search);

if (initialLinkError) {
  window.history.replaceState(null, '', window.location.pathname);
}

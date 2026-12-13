# Reawaken cloud workspace

Create or choose a dedicated Supabase project. Apply supabase/migrations/202612130001_reawaken.sql using the SQL editor or Supabase migrations. Enable email/password authentication, configure confirmation email delivery, and set the Auth Site URL to the deployed app URL. Configure the GitHub repository Actions variables VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY. Use the publishable client key. Keep the service role key private.

After the migration and auth configuration, test two real accounts before switching production. Confirm an uninvited account cannot see a circle, join via its invite, start a shared timer, complete a task and a movement activity, finish the timer and sign in on another device to verify the saved records.

The web app caches its interface for installation. Accounts, daily activities, group membership and focus visits live in Postgres. Auth tokens stay in memory for the page lifetime, so reloading or restarting prompts for sign-in. The service worker ignores API requests. This release starts a new workspace; it does not upload old device-based game saves or erase them. Export any old game progress you want to retain before switching.

Group membership uses invitation codes. Each circle shares a server-timed focus session, and members' visits are recorded separately. Finished time is capped at the scheduled end. The weekly view reports finished minutes and completed tasks or movement entries. Room status refreshes every 30 seconds and on return to the tab.

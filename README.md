# Reawaken · Waypost expeditions

[Open Reawaken](https://yash-glitch-byte.github.io/solo-leveling-system/index.html) on a phone or desktop. The sign-in screen includes a short practice battle anyone can try. Sign in to keep real tasks, study sessions and character progress in the cloud.

## Your first expedition

1. Create a one-time activity, or set a habit to repeat daily or on selected weekdays. Choose its effort.
2. Start a solo boss or join your study group's expedition. Complete real activities to deal damage.
3. Check the completion receipt for your rewards. Easy, standard and hard activities earn 8, 18 and 32 base XP respectively. The first eight rewarded completions each day count toward progression.
4. Follow quests to unlock gear. Change your character palette, manage equipment or pause damage in the app.

## Development

The installable web app uses React, TypeScript and Vite, with Supabase Auth and PostgreSQL. Account progress lives in Supabase. The practice battle is temporary.

Use Node.js 20 and run `npm ci`. Supply `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for your own development project. Run `npm run dev` and open the URL printed by Vite. Use `npm run build` for the production bundle.

Apply the versioned SQL migrations in order to a development database before working on cloud features. The Waypost migration adds gameplay tables and a trigger on task completion so the reward and task update succeed together. The client uses the publishable key. Keep privileged database credentials on the server.

## Release

Pull requests run the cloud-access and mobile-web checks. Merges to `main` build and deploy the app to GitHub Pages using the two Supabase values configured as repository variables. Apply new database migrations before releasing a frontend that depends on them.

For public email registration and password recovery, configure a verified sender in Supabase Auth and test the confirmation and recovery links on the deployed site. Android users can install the web app from their browser menu.

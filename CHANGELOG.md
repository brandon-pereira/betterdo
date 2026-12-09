# Changelog

## v8.5.0 · 🤖 MCP Server Stable (2026-12-04)

- Move MCP Server to Stable
- Added better tools for agents
- Internal API refactoring to improve maintainability and performance (especially between MCP and API Servers)
- Improve task drag and drop performance and UX
- Add back confetti animation that was broken
- Better changelog rendering
- Upgrade to node 26
- Bump React to v19
- Upgrade dependencies

## v8.4.0 · 🛜 Local First (2026-11-18)

- Move app to be local first. Changes will now be synced to server when online again.
- Redesign nav to promote recap view
- Add support for virtualized lists to improve performance on large task lists
- Move from custom icons to lucide icons
- Increase session duration to 30 days
- Increase check box hit box (shout-out Emma for feedback!)
- Refactor task list component logic to be more maintainable

## v8.3.0 · 🎁 Wrapped (2026-11-03)

- Added BetterDo Wrapped (Monthly, Yearly, All Time)
- Add experimental mcp server support
- Redesigned Settings screen
- Redesigned nav styles
- Add app skelton when starting up
- Reduce initial bundle size by lazy loading auth pages, animations, and timezones
- Fix lazy loaded modals erroring for users on the previous version during deploys
- Notes handles pasting markdown correctly
- Fix issue when localStorage caches deleted lists
- Improve exit modal animations
- Remove react-helmet-async in favor of a lightweight alternative

## v8.2.0 · 📝 Smarter Notes (2026-10-03)

- Migrated styling from styled-components to Linaria (zero-runtime, build-time extracted CSS)
- Fix bug when editing task on mobile
- Bump several dependencies to latest versions
- Added a form validation library for improved form handling
- Add a shared package for constants, types, and validation utilities
- Improved automatic color a11y, including safari changes
- Add current list color accent to edit task modal
- Better and consistent max length of task validation
- Improved checklists in notes: one-click start from an empty note, strike through checked items, drag to reorder, and undo/redo support
- Remove subtasks and replace with improved notes experience

## v8.1.0 · 💾 Autosave (2026-10-01)

- Ditch mantine in favor of custom-built components
- Added ability to link Google account to Password account (enabling easier migration to new auth system)
- Add Web Haptics
- Make Cmd+S save forms automatically
- Automatically Save notes on change to match other inputs
- Automatically save notes when closing modal
- Fix several bugs when editing notes
- Improve auth/account settings ux
- Fix custom list toggles clobbering each other when switched rapidly

## v8.0.0 · 🏗️ Fresh Foundations (2026-09-01)

- Rebuilt the API from the ground up on Hono, Drizzle, and Postgres (dropping Express and MongoDB)
- Migrated authentication to Better Auth
- Added email & password accounts alongside the existing Google login
- Added Passkey support for passwordless sign in
- Added email verification and password reset flows
- Redesigned the sign in, sign up, and account settings screens (now built on Mantine)
- Added a migration script to bring existing v1 data over to the new backend
- Use Gravatar for default profile pictures
- [Internal] Introduced end-to-end test coverage for the new API using Vitest

## v7.1.0 · ✍️ Rich Text Notes (2026-01-10)

- Migrate rich text editor from basic text area to rich text editor (via TipTap)

## v7.0.1 (2025-12-28)

- Add Monochrome icon to manifest for better PWA support on some platforms

## v7.0.0 · 📦 Monorepo (2025-07-20)

- Moved to a monorepo structure
- Dropped `@loadable/component` in favour of `React.lazy`
- Dropped `simplebar-react` in favour of native scrollbars
- Bumped ESLint and Prettier to latest versions (including new flat config change)
- Upgraded to Node 22
- Upgraded Hosting Infrastructure
- Improved Build Infrastructure
- Added `knip` to catch and eliminate dead code
- Leverage Docker for local development

## v6.5.1 (2025-06-19)

- Improve performance of large lists by using `content-visibility: auto`

## v6.5.0 · 🍎 Add to Dock (2024-02-16)

- Add support for Safari "Add to Dock" feature
- Add support for themed Safari colors
- Bump Dependencies

## v6.4.0 · 🚚 New Hosting (2023-10-28)

- [Internal] Change Hosting Provider
- [Internal] Update Dependencies
- [Internal] Remove Babel from build process
- [Internal] Bump node to 18

## v6.3.0 · 🌍 Time Zones (2023-10-09)

- Fix bugs when timezone banner active
- Ability to suppress timezone notifications
- Better confetti

## v6.2.0 · 👆 Swipe Nav (2023-03-11)

- Swipe the hamburger nav left or right to quickly change lists on mobile

## v6.1.0 · 🎉 Confetti (2023-03-03)

- Add confetti animation when clearing lists (Thanks for the suggestion Emma!)

## v6.0.6 (2023-03-03)

- Fix layout animation bug

## v6.0.5 (2023-02-24)

- Upgrade Dependencies

## v6.0.4 (2022-11-28)

- App now defaults to loading last viewed list

## v6.0.3 (2022-11-11)

- Reduce core bundle size by 25%, increasing initial load time
- Enable gzip compression for faster page loads
- Initial site SEO/A11Y improvements, more could be done on color contrast

## v6.0.2 (2022-11-05)

- Fix missing notification icons in Vite migrations
- Use `showPicker` api on DueDate component in Task
- Enable dark mode by default on new devices
- Fix some relative import issues during Vite upgrade
- Use React 17 jsx runtime, and removed need to import React from components

## v6.0.1 (2022-11-01)

- Fix subtask UX on mobile

## v6.0.0 · ⚡ Vite & React 18 (2022-11-01)

- Upgrade from Snowpack to Vite since that seems to be the industry standard these days
- Upgrade to React 18
- Spring Cleaning

## v5.5.2 (2022-06-17)

- Fix small bug where "Next Week" due date would set to Tuesday if near end of the day.
- Sync subtask max-length with server
- Add back missing Input invalid styling

## v5.5.1 (2022-03-14)

- [Accessibility] Measure color contrast to ensure screens are always visible & accessible

## v5.5.0 · 🔗 Deep Links (2022-03-01)

- Upgraded `react-router` to v6.
- Migrated modal animations to Framer Motion
- Added ability to deeplink to modals
- Added animation to nav when switching lists

## v5.4.1 (2022-01-14)

- We're now 100% Typescript!
- Minor bug fixes throughout app

## v5.4.0 · 📱 Play Store (2022-01-20)

- We're now in the [Android Play Store](https://play.google.com/store/apps/details?id=app.betterdo.twa&hl=en_CA&gl=US), leveraging a TWA for the deploy process.
- Front-end is now primarily written in TypeScript, more migrations to follow.
- Rebuilt static site in Astro, now has automated deploys like the rest of the app.
- Migrate various legacy animations to Framer Motion
- Upgrade `web-notifier` dependency to v2

## v5.3.2 (2022-01-05)

- More improvements to animations when completing tasks
- Fixed gap issue on main task container
- Various perceived performance gains

## v5.3.1 (2021-12-29)

- Improvements to animations on switching lists and adding/completing tasks

## v5.3.0 · ✨ Smooth Moves (2022-01-03)

- Fixed issues with this week list
- Switched animation engines, added animations to tasks load/switching
- Better "Due By" quick action toggles
- Fix issue which broke dark mode logic
- Slowly migrating codebase to TypeScript

## v5.2.1 (2021-12-17)

- Added animation to completed tasks counter when incrementing

## v5.2.0 · ⏰ Overdue & This Week (2021-12-17)

- Added "Overdue" and "This Week" custom lists
- Custom lists now display their respective date in the navigation.
- Custom lists tasks states should now update more reliably
- Added timezone setting to improve reliability of date based custom lists
- Fix bug when editing task details from custom lists would navigate to original list

## v5.1.2 (2021-11-20)

- Improve DX when running app locally
- Improve notification handling
- Dark mode improvements
- Accessibility improvements

## v5.1.1 (2021-10-20)

- Fix notification icon being broken

## v5.1.0 · 🔧 Tune-Up (2021-10-20)

- Added back sorting to subtasks
- Automated deploys to production
- Custom scrollbars on some elements
- Initial plumbing for Typescript migration
- Various Bug Fixes

## v5.0.0 · 🪶 Lighter & Faster (2021-10-09)

- Significantly faster development boot times thanks to Snowpack
- Significantly smaller bundle size by only supporting modern browsers
- Added modal height animations
- Added tab animations
- Improved complete task animation
- Fix error when changing personal information
- Improved drag and drop logic within tasks sometimes being janky
- Dropped `date-fns` dependency in favour of vanilla Javascript relative time formatting
- Dependency upgrades

## v4.2.0 · 🛠️ TypeScript Backend (2021-09-28)

- Backend Re-written in TypeScript (no feature changes)
- Push notification when toggling Notifications on from off in settings
- Fix some style regressions introduced dark mode

## v4.1.0 · 🌙 Dark Mode (2021-07-25)

- Dark Mode 🔦
- Optimizations to reordering task logic

## v4.0.3 (2021-07-22)

- Refactored the way reordering tasks/lists is done. Now more accessible and performant.

## v4.0.2 (2021-07-05)

- Improved app accessibility
- Fixed bug when deleting task title
- Fixed bug where "All caught up" banner shown incorrectly.
- Internal refactoring of state management

## v4.0.1 (2021-02-20)

- Fix bug with changing lists sometimes erroring
- Improve "Completed Tasks" button styling
- Began implementing changelog injection

## v4.0.0 · 🎨 Redesign (2021-02-14)

- Initial v4 release.
- Features redesigned frontend infrastructure and styling.
- Features faster loading and interactions thanks to reduced server response payloads.
- Faster front-end refreshing using more focus and blur events on browser
- Occasional polling to server for data
- Rebuild frontend service worker logic, migrating to WorkerBox
- Now completely leveraging React Hooks

## v3.0.0 · 🔄 The Overhaul (2020-01-03)

- Complete overhaul of BetterDo.
- Migrate from PHP to Node
- Migrate from Angular to React

## v2.0.0 · 🅰️ Angular (2015-08-31)

- Rebuild application using Angular

## v1.0.0 · 🌱 Hello World (2013-06-13)

- Initial launch of application leveraging PHP and jQuery

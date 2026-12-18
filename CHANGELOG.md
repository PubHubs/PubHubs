_Please add a brief description of any changes and any migrations to be performed here. And use these prefixes before the description:_
_Sort as in this example list

- _[BREAKING] - If it is a breaking change that needs changes done on the deployment/installation/settings_
- _[SECURITY] - Security patch_
- _[HOTFIX] - If it is a bug that is done directly on stable_
- _[BUG] - If the change is a bugfix (from own branch)_
- _[NEW] - If it is a new feature_
- _[IMPROVED] - Extends or improves an existing feature_
- _[REMOVED] - Removes an existing feature_
- _[TYPO] - If a translation/typo in the UI has been changed or implemented_
- _[INTERNAL] - Code changes not affecting functionality_

## Not merged yet

- [SECURITY] Fixed that a member could avoid being removed from a secured room when their access expired.
- [SECURITY] Fixed that users could get a video call token for a room they are not a member of.
- [BUG] Fixed that starting a video call could block the hub server while it created the LiveKit room.
- [BUG] The end message of a videocall was only shown when the user who started the call was the one who ended it
- [BUG] Fixed cut-off Yivi QR-code on iOS Safari that prevents registration
- [BUG] Fixed that a user had to disclose yivi credentials for a room they had already joined if they entered via the discover-room page
- [NEW] Added a room edit sidebar for stewards in a room.
- [NEW] A user can add an about description that shows up in the user details sidebar.
- [NEW] Expert information can now be viewed in the user details sidebar.
- [NEW] Expert/Steward invitations can be sent and accepted from the userdetails sidebar.
- [NEW] Clicking browser notifications now brings the user to the room the notification is from.
- [NEW] The app can open links to https://app.pubhubs.net.
- [BUG] Fixed that hub and room links copied in the app did not work outside the app.
- [IMPROVED] Hubs load faster the first time: the hub client image serves its scripts and WebAssembly gzip-compressed (about 4x smaller)
- [IMPROVED] Better errormessages for videocalls
- [IMPROVED] Redesigned the edit user form on the manage users page.
- [IMPROVED] It is now possible to navigate to a room or user from the manageroles page sidebar.
- [IMPROVED] The app now says when a hub is too old for it, instead of opening a hub that only half works.
- [IMPROVED] Added more detailed browser notifications and notify per mention, room message and direct message instead of only one notificaiton per hub.
- [IMPROVED] Browser notifications now work in Chrome and other Chromium-based browsers on Android.
- [INTERNAL] Do not await the encryption of videocalls in the login function.
- [INTERNAL] MatrixRoom and MatrixEvent in Room.ts and PHEVENT.ts are made private and only accessed via these classes.
- [INTERNAL] Move matrix-js-sdk imports to a single matrix import file.
- [INTERNAL] Remove hubmanagement folder and move used functionality to composable.
- [INTERNAL] Move ApiService to service folder.
- [INTERNAL] Replace unmaintained vuedraggable package with sortablejs
- [INTERNAL] Move secured room endpoints to a new secured room service class.

## 15 December 2026 - v3.6.3

- [INTERNAL] Update: yivi 1.3.1 -> yivi 1.7.1

## 09 December 2026 - v3.6.2

- [HOTFIX] Fix transcryptor version number

## 30 November 2026 - v3.6.1

- [HOTFIX] Fixed that the Yivi button in the Android app did nothing when Yivi wasn't installed; it now opens Yivi in the Play Store.

## 24 November 2026 - v3.6.0

- [SECURITY] PubHubs Central no longer stores identifying attribute values (such as email addresses) in plain text next to the encrypted user secret; they are replaced by a hash at the user's next login.
- [BUG] Fixed that a fast switch of Hubs (or leave) can leave iframe blank
- [BUG] Fixed that changing the display name or avatar could wipe the other one, and that the avatar could disappear after closing the profile settings.
- [BUG] Fixed that new messages stay blank or below visible area in timeline
- [BUG] Fixed that ~ would break url links.
- [BUG] Fixed that the 'System' theme only followed the system theme when PubHubs was (re)loaded.
- [BUG] Fixed that a logout could redirect a user from the register page.
- [BUG] Fixed that a reply showed the original message instead of the edited one.
- [BUG] Fixed that longer messages were sometimes cut off.
- [BUG] Fixed that headings were shown in a fallback font instead of Atkinson Hyperlegible.
- [BUG] Fixed that text was shown in a fallback font instead of Inter, whose files were missing.
- [BUG] Fixed that pinned hubs were not loaded on the first login after a PubHubs Central restart.
- [BUG] Fixed zooming in/out on App's Login screen when clicking on mascotte
- [NEW] Allow stewards to promote users to stewards and experts.
- [NEW] Users can delete their account erasing all their personal data either from all of pubhubs or per hub.
- [NEW] Videocalls are available in Direct and Secured rooms. For this to work a hub needs to install a Livekit server. Note: this is still in development.
- [NEW] iOS capacitor stuff added, ready for testing
- [IMPROVED] The room library has been redesigned
- [IMPROVED] Updated the hub overview and discover page.
- [IMPROVED] Users are no longer logged out when PubHubs Central restarts. An auth token can now be refreshed until the user has been inactive for 90 days, and at most a year after logging in.
- [IMPROVED] File uploads now give feedback in the UI when they fail, instead of silently being handled.
- [IMPROVED] The app's fonts are WOFF2 instead of TTF, so they download faster; the emoji font went from 24 MB to 5 MB.
- [IMPROVED] The documentation has been restructured and brought up to date, and a CONTRIBUTING.md explains that contributions go through the PubHubs team.
- [INTERNAL, NEW] Hub owners can ask for their hub to be registered with an issue form on the GitHub mirror; the team's steps are in the GitLab `add-hub` issue template.
- [INTERNAL, NEW] The pipeline of a merge request fails when it doesn't add to CHANGELOG.md (unless it has the `No changelog` label), and that of a release tag (also `-rcN`) when CHANGELOG.md has no entries under its version, which the GitHub release takes as its notes.
- [INTERNAL] The draft GitHub release's notes leave out the changelog's INTERNAL entries; a release with only those says "Internal changes only.".
- [INTERNAL] The copyright in LICENSE is the Privacy by Design Foundation's (Stichting Privacy by Design), which PubHubs belongs to, instead of iHub's.
- [INTERNAL] The merge-to-stable template asks to update the website when a release changes what it describes.
- [INTERNAL] Refactored dialog component
- [INTERNAL] --localhost-client option added to mask and start_testhub.py for making hubs run as localhost
- [INTERNAL] Added testflight release command for iOS
- [INTERNAL] Only release tags (vX.Y.Z, vX.Y.Z-rcN) trigger build and deploy stable pipelines
- [INTERNAL] Updated Rust dependency `url` to 2.5.9 to fix security advisory RUSTSEC-2026-0592.

## 18 September 2026 - v3.5.5

- [HOTFIX] Fixed that stewards were not allowed to edit rooms.

## 10 September 2026 - v.3.5.4

- [NEW] From this version onwards pinned images will be shared for every full release and the new `latest` tag points to the latest full release. The `stable` tag is unchanged, it points to the latest full release or release-candidate.
- [NEW] When entering pubhubs home users get redirected to the last pinned hub they visited, with a fallback `MyHubs` page if the user has no pinned hubs or the loading of the hub-client fails.
- [IMPROVED] Login and registration recover from a Yivi session that is interrupted.
- [IMPROVED] The rtcSession now rules the videocallpages, instead of the usermessages
- [IMPROVED] In the file libray files can now be deleted by admins, stewards and the users that uploaded them
- [BUG] Fixed that an account could no longer be logged into when the PubHubs card had to be issued a second time during registration.
- [INTERNAL, NEW] Npm-audit was added to the cicd pipeline to check for npm package vunerabilities.
- [INTERNAL, IMPROVED] Refactored update_config.py file for better maintainability.

## 28 August 2026 - v3.5.3

- [BUG, INTERNAL] Fixed that event listeners were leaking between hub switches.
- [INTERNAL] Added a separate minimal sliding sync configuration for miniclients, to increase app performance.
- [INTERNAL] Minimized the hub-client and mini-client size to improve initial loading time of the app.
- [INTERNAL] Miniclients now wait for the hub-client to load and are then loaded in sequence to improve the initial loading time of the app.
- [INTERNAL] Removed non-vital awaits in hub login to speed up initial hub-client setup.
- [INTERNAL] Removed unused packages in the package json files and synced package version differences.

## 27 Auguest 2026 - v3.5.2

- [IMPROVED] Updated the changelog tags
- [IMPROVED, BUG] Updated the Pubhubs registration flow to handle users with slow connectivity or with settings that slow down or block background jobs not being able to register an account or obtain a Pubhubs Card.
- [BUG] Fixed that voting in a poll or datepicker broke sending messages afterwards, ending in an "updatePendingEventStatus called on an event which is not a local echo" error.

## 20 August 2026 - v3.5.1

- [NEW] Introducing expert users that can set their credentials via synapse account details and add context to messages. Expert users are appointed by stewards or room admins via a new roles page.
- [NEW] The Pubhubs Central Yivi email and phone-number login is replaced with the Yivi Pubhubs Card login.
- [NEW] Added a room sidebar where user details can be viewed.
- [BUG] Fixed that only one local testhub could be started at a time: every hub published LiveKit on the fixed host port 7880, so a second `mask run hub server <n>` failed with "port is already allocated". Each hub `n` now runs its LiveKit on `7880+n`, both inside and outside the container, so video calls work in several hubs at once.
- [BUG] Fixed that the receiver of a video call never got a join button: the call message showed only "Duration: Unknown" with no body text. `RoomMessageBubble` handed `MessageVideoCall` the raw event wrapper instead of its unwrapped `event` computed, so `event_id` was `undefined` and every incoming call was treated as an older, already-ended one.
- [BUG] Fixed that stewards could not apply timeouts or warnings because room power levels were not set yet.
- [BUG] Fixed that after leaving a direct message room with a another user, it was not possible to make a new direct message room with that user.
- [BUG] Fixed a broken synapse module endpoint pattern that was only accepted by synapse because they had a bug in their url pattern acceptence that has been fixed in the latest synapse version.
- [BUG] Fixed that the Global Bar info (Questionmark Icon) was showing the wrong version of Pubhubs.
- [BUG] Fixed that room mentions did not immediately work on page reload.
- [BUG] Fixed that code examples could not be sent properly because they would be catched as invalid html.
- [BUG] Fixed that any user could send a warning to any other users via the synapse api, which was a potential grieve risk.
- [BUG] Fixed that expired users could rejoin a secured room via the synapse api without disclosing their yivi attributes again.
- [BUG] Fixed that leaving a room from the roomlist rerouted a user to the homepage no matter on what page the user was at that time.
- [BUG] Fixed that the Roomlibrary download button was not responsive for non-mobile users.

## 15 June 2026 - v3.5.0

- [NEW] Editing of posts (text and images/files).
- [NEW] Mentions can now be navigated with the arrow-keys, tab and selected with enter.
- [NEW] Message drafts in the messageInput are now saved in localstorage so the draft is recovered on reloads and room switches.
- [NEW] Users can report messages, Stewards and HubAdmins can view reports in the new reports page.
- [NEW] The logout now directly goes to the login page, replacing the logout dialog pop up.
- [BUG] Fixed that the mentions element would overflow and not properly follow the carot.
- [BUG] Fixed that line-breaks and links would not show up when sending a message with file sharing or with a user/room mention.
- [BUG] Fixed the hub crashing on startup after an image rebuild (`module 'lib' has no attribute 'GEN_EMAIL'`); Dockerfile now upgrades pyOpenSSL with cryptography. **Cherry-pick to stable if hotfixing**, because upon tagging the same problem will appear on stable too.
- [BUG] Fixed that there was no indication that the yivi qr code was being loaded on the global-client login page.
- [BUG] Fixed that the yes button for the join room pop up was not responsive.

## 4 June 2026 - v3.4.0

- [NEW] User room warnings have been updated to show up above the message input bar.
- [NEW] RoomAdmins and Stewards can hand out (and revoke) timeouts to users in a room.
- [NEW] RoomAdmins and Stewards can hide and delete any messages and normal users can hide their own messages.
- [NEW] Different way of fetching library-files, added constant with maximum numbers of files to upload
- [NEW] Eliminated the legacy `/v3/sync` loop; the hub client now uses `SlidingSyncSdk` exclusively.
- [NEW] Added post-quantum key-exchange to protect against harvest now, decrypt later attacks.
- [NEW] Added post-quantum signatures.
- [BUG] Solved some problems with threads, making sure the shown number of replies is correct and reactive.
- [NEW] Hubs now use postgres as database instead of sqlite.
    - Migration from `homeserver.db` -> postgres happens automatically, but can take a few minutes,
      during which the hub is not reachable. Keep a close eye on the hub's output.
    - No changes to `homeserver.yaml` are necessary; the `database` field will be changed appropriately
      in `homeserver.live.yaml`.
    - If the migration was successful, `homeserver.db` is moved to `homeserver.db.bak`.
    - If the migration fails, the newly created postgres data directory (located at `/data/postgres` within the container)
      must be removed before the migration can be re-attempted.
    - Opting out from this migration is possible by passing `--no-replace-sqlite3-by-postgres`
      to the hub container's entrypoint.

## 28 April 2026 - v3.3.0

- [NEW] The synapse core module will now automatically be set with phc_url=https://phc.pubhubs.net in production if it is missing from the homeserver.yaml.
- [NEW] RoomAdmins and Stewards can bar room members from participating in a room by issuing a red card.
- [NEW] RoomAdmins and Stewards can warn room members by issuing a yellow card.
- [NEW, behind feature flag for now] Video call functionality in direct rooms and secured rooms.
- [FIX] Element observer parameter is passed correctly.

## 02 April 2026 - v3.2.2

- [NEW, behind a feature flag for now] Stewards (and users with higher privileges) can send whisper messages to other users in a room.
- [NEW] Messages can be shared.
- [NEW] Startup optimization. Instead of fetching timelines for all joined rooms,
  only a timeline of 1 entry is fetched at selecting a room.
- [NEW] Changed pagination from the standard pagination that filters client-side
  to the createMessageRequest endpoint that filters on the server.
- [BUG] Refresh does not break the navigation. User stays on the same page on refresh.
- [BUG] Fixed adding/removing group room members during group room creation.
- [FIX] Fixed memory leak on file upload.

## 11 February 2026 - v3.2.1

- [BUG] Memberlist is again shown
- [BUG] Icon reply for root of thread disabled in thread timeline
- [BUG] Removed timeout for reading of hubs for debugging

## 06 February 2026 - v3.2.0

- [NEW] Room timeline scrolling experience is optimized
- [NEW, behind feature flag for now] Reintroduced Pubhubs card for login
- [NEW] New permissions/roles for different types of users (in client).
- [NEW] Backend: adds the option to check for a reused phone number during registration
- [NEW] Backend: authentication publishes historic pubhubs card validity duration values
- [NEW] Speed optimization: the roomlist in the menu does not automatically load rooms anymore
- [BUG] Polls/datepickers were not always correctly updated
- [BUG] Searching for rooms in Discover Rooms was too slow, especially in Firefox
- [BUG] Direct messages were not showing group messages

## 09 December 2025 - v3.1.1

- [FIX] Fixed that secured room notifcations cannot be removed.

## 04 December 2025 - v3.1.0

- [NEW, BREAKING] Reintroduces support for the pubhubs card in the backend
- [NEW] Using sliding sync instead of /sync API
- [NEW] Direct url links to room and pages in the hub-client still redirect after the login or registration flow.
- [BUG] Fixed direct url links to rooms and pages not working in hub-client
- [BREAKING] The old pubhubs server (that served the global client) has been removed
- [NEW] The development setup has been simplified, see `maskfile.md`
- [BUG] The login page is no longer visible for a split second upon a refresh when logged in.
- [NEW] The login and home (hub discovery) page are now split.
- [NEW] The synchronization with the server changed from API calls to the Sliding Sync implementation.
- [BUG] Made the front-end code for the multi-server setup more robust (e.g., added checks whether a user is logged in before certain actions like ordering hubs can be performed).
- [BUG] The entire hub icon in the global bar is now clickable (including the part covered by the unread message counter).
- [BUG] Error responses from PHC, the Authentication Server and the Transcryptor are now correctly parsed.
- [NEW] To minimize calls to the stateEP, a local "shadow record" of the user state objects stored at PHC is kept.
- [NEW] Removed the plugin system
- [BUG] Removed creating superfluous admin rooms
- [NEW] Added Roomlibrary

## 11 September 2025 - v3.0.0

- [BREAKING] The old pubhubs server now needs a PHC_URL environment variable pointing to the new mss phc for the global client
- [NEW] Added the option to remove attribute values from existing secured rooms.
- [NEW] Updated validation for the form that is used to edit rooms.
- [NEW] Fast reactions on message.
- [BREAKING] Added `phc.global_client_url` to `pubhubs.toml`.

## 10 July 2025 - v2.2.0

- [UPDATE] Replaced vue.cli by Vite
- [BUG] Avatars where not visible sometimes. Refactured Avatar system.
- [NEW] Message can be added to a image or file in the chat
- [NEW] Added a markdown editor for hub description, house rules, and contact information
- [NEW] List of the members of a room can be shown now (button in header of the room)
- [UPDATE] Transfer of ownership of room by Hub administrator

## 12 June 2025 - v2.1.3

- [BUG] The search bar in rooms now covers the entire width of the screen on mobile devices.
- [BUG] Searching users for direct messages
- [NEW] Handling many admins for creating direct contact
- [FIX] Some styling issues
- [TYPO] The search bar in the emojipicker showed the text "Search for rooms", instead of "Search".

## 5 June 2025 - v2.1.2

- [FIX] Fixed that new users can not join old hubs because of a missing consent version number

## 28 May 2025 - v2.1.0

- [NEW] We improved the registration flow
- [NEW] Users can create group rooms.
- [NEW] Users can contact Hub administrator.
- [FIX] Users can enter public rooms after they have joined it.
- [NEW] New discover rooms design with member count, time of last activity and secured attributes.
- [NEW] New onboarding and consent page of which the contents can be edited in the hub settings.
- [FIX] Some buttons no longer had a background color.
- [NEW] Users are now provided with instructions to install PubHubs as a Progressive Web App (PWA) after they are logged in.
- [BUG] Rooms sometimes appeared to be empty, when they were not loaded correctly

## 15 May 2025 - v2.0.6

- [NEW] There is now a max length for the summary text with a max word counter to keep track
- [BUG] In the hub description words were split between 2 lines
- [FIX] The size of the icons on the badges for secured rooms was too large

## 01 May 2025 - v2.0.5

_NOTE:_ Tag (v.2.0.3 and v.2.0.4) was updated couple of times due to some issues identified after each tag was added.

- [NEW] New update_config script now checks the configuration in homeserver.yaml and also adds missing configuration , it supersedes the configchecker
  It will generate a checked and updated yaml file as homeserver.live.yaml as default and will use this new yaml file to set the configuration of the hub
- [TYPO] When no rooms are found on the discover rooms page, the text "no rooms were found" is shown instead of "no hubs were found".
- [NEW] Local development: changed the way `pubhubs` autodetect your IP address, making development behind a NAT possible.
- [BUG] Thread stayed open on changing room
- [BUG] In thread-view the first message could be deleted, forcing the whole thread to be deleted
- [BUG] The roomslist shows loading spinner again and shows rooms while loading
- [BUG] Signed messages are enabled again, making it possible to sign messages using an e-mailaddress.
- [BUG] Files, signed messages and the list of users that shows up when mentioning a user have a background color again.
- [BUG] The icon to change the avatar and nickname in a hub is changed back from a cog wheel to a pencil.
- [NEW] Announcements can be made by steward (and room administrator) in rooms.
- [NEW] For the hub a banner, description, summary and contact details can now be set in the hub settings.
  The summary and contact details are displayed on the discover hub page.
  The description and contact details are displayed in the hub homepage.
- [NEW] Datepicker & Pollingwidget. Add a datepicker or poll in your room. Let members choose a date or option.
  _NOTE TO MERGERS:_ The feature flag for voting widgets on stable is currently disabled. If everything works as expected, it needs to be enabled during the merge.

## 03 April 2025 - v2.0.2

_NOTE:_ Tag (v.2.0.0 and v.2.0.1) was updated couple of times due to some issues identified after each tag was added.

- [BUG] Signed messages are temporarily disabled since they were not working as intended
- [NEW] Desktop notifications for new messages are now also sent for pinned hubs when the user has the hub not currently open.
- [NEW] Update and implement Tailwind colors and add minor UX/UI improvements
- [BREAKING] Update feature flag for authenticatedMedia to `true` in hub-client/src/store/settings.ts.
- [BUG] Loading of rooms shows spinner again
- [BUG] Show Hub Settings only to hub admin
- [BUG] Sometimes threads displayed messages in the wrong order

## 20 March 2025 - v1.2.0

- [NEW] Threads are now supported
- [BUG] Error solved when creating/editing rooms with a custom type
- [BUG] Logo backgrounds where vague. Now always white
- [BUG] When a message is deleted, but someone has replied to it, the contents of the deleted message should no longer be visible in the message snippet contained in the reply.
- [TYPO] Changed the text on the discover hub page from "Welcome _at_ PubHubs" to "Welcome _to_ PubHubs".

## 6 March 2025 - v1.1.0

- [FIX] Styling fix where Search on DiscoverRoomPage was partly hidden in Header
- [BUG] Small styling issue solved where hub descriptions will be cut off on bottom.
- [TYPO] 'Unread Messages' was not translated in dutch.
- [NEW] Added 'Discover Rooms' button on HubHomepage.
- [NEW] The settings dialog now includes an option to turn notifications on or off.
- [UPDATE] Files are now uploaded to matrix synaps after clicking submit in the upload forms.
- [NEW] Attributes are now read from a curated list in the yivi.ts file, in the dropdown menu attribute descriptions are shown instead of the attribute value.
- [NEW] Restructured folders of clients.
- [UPDATE] Synapse was updated and authenticated media is now enforced by default (see [here](https://element-hq.github.io/synapse/v1.120/upgrade.html#authenticated-media-is-now-enforced-by-default)). When merging to stable, the new configuration should be added to all running hubs.
- [UPDATE] Code for automatic creation of 'General room' is removed from config (including config check). When merging to stable this config should be removed from 'homeserver.yaml'.
- [NEW] Authenticated media setting in hub configuration can be set to true when merging to stable because Hub client now supports authenticated media.
- [NEW] Adds redirect from https://main.pubhubs.ihub.ru.nl/ to https://main.pubhubs.ihub.ru.nl/client
- [BUG] Searching messages within a room no longer returns empty results.
- [BUG] Right padding of menu-items was off, weird tooltips when hovering over room in menuitem.
- [BUG] Dialog modal on Safari browser did not cover whole screen
- [BUG] Styling of Hub Icon was wrong
- [NEW] Updated the design for the discover hub & login page
- [NEW] Update input bar design & make hotfixes for the button opacity and placeholder text
- [BUG] The hub's welcome page no longer displays an error page when a user has set neither their display name nor avatar.
- [BUG] When scrolling in a room, message no longer partly overlap the message input bar.
- [BUG] The date badge (showing the date of the oldest message in view when scrolling up or the date of the most recent message in view when scrolling down) is centered again and does not cause a horizontal scrollbar to appear.
- [BUG] In the creation of OIDC authorization tokens and handles, replaced message pack by JSON: double check login an registration still works.
- [NOTE TO MERGERS] Changed yivi server on pubhubs VM used by stable and main in anticipation of the new server setup. Changes should be backwards compatible, but if there's trouble with registration/login, this might be the cause. -Bram

## 6 February 2025 - v1.0.5

- The unread message counter for hubs (in the global bar) now also updates upon receiving a new message when the user does not have the hub open.
- Hub admins can now change the hub icon from the hub settings dialog.
- Removed legacy static pages and some of the underlying code, see #1035.
- Hubs are now identified by their hubId in /bar/state and hub access tokens are stored in /bar/state.

## 21 January 2025 - v1.0.4

- Styling issues fixed #598 #980 #1030 #1017
- New feature - Admin can upload Hub icon #866 (It is behind the feature flag on stable.)
- Bug fixes #982 #1029

## 9 December 2024 - v1.0.3

- #992, Enter an emoticon is solved.
- #994, Login does not fail anymore when running full local development setup with hub-client in watch-mode.
- #995, It is possible again to change the hub from the global bar on mobile.
- #997, Hub logo fits in its container.
- #1007, Deleting a file/image will give a message that the file is not deleted from the server but not visible anymore to all users.
- #1010, PHC's autodetect does work on ip6 addresses.

## 20 November 2024 - v1.0.2

- Changed the discover room page: Also show rooms user is member of. Shows an arrow to enter these rooms. After joining a room an arrow will be shown for entering this room.
- Changed behaviour of global bar and pinning Hubs: When entering a Hub that is not pinned, it wil automatically be pinned to the top.
- Improvements to logging system. Main and stable should show 'trace' logs while only 'info' logs (and higher) should show when running locally.
- Feature flags are now configured for main and stable. The features are enabled/disabled automatically when running on main or on stable.

## 6 November 2024 - v1.0.1

- Added the option for users to delete their messages. This feature is behind a feature flag, which will be disabled on stable.
- Removes some legacy static pages from Pubhubs Central.
  (These legacy pages can be re-enabled by setting `hotfixes` -> `legacy_static_pages` to true in PHC's configuration.)
- Changed the feature flag system in the frontend, so we don't need to change any code for the merge to stable.

## 17 October 2024 - v1.0.0

- Internal improvements to the room timeline
- Adds version prometheus metric and '\_synapse/client/.ph/info' endpoint via a new 'Core' module.
  WARNING: this requires an update of the hub's homeserver.yaml
- Updated icons global and hubclient
- Added a new page where you can browse and search specific rooms.
- Hubs (in the global bar) show the amount of unread messages

## 26 September 2024 - v0.5.1

- Avatar update issue: other users can also see the update when an Avatar is updated by the user.
- Search for private messages issue: users can be found by searching either their pseudonym or their username.
- Changed the registration flow: added a wizard to guide users through the registration process.

## 11 September 2024 - v0.5.0

- Changed syncing of showing or hiding the bar between hub an global client. Also streamlined the message box start-up together with it. Changed it so the homepage of a hub does not keep the room id in the url fragment if it was there.
- Changed the search results: when there are more results than the ten initially in the list, a text 'Load more results...' is shown to load 10 more results
- User's display name can be updated without refresh. Other users can also see the change now when the display name is updated by the user.

## 28 August 2024

_nothing in particular_

## 15 August 2024

_nothing in particular_

## 24 July 2024

- app.pubhubs.net and main.pubhubs.ihub.ru.nl added to 'sso -> client_whitelist' in default homeserver.yaml and config_checker
- Changed contained data of PHC Yivi QRs, so they can be scanned with camera and Yivi app.

## 7 July 2024

- Added global client to sso whitelist in synapse default config. The config checker will crash Hubs that do not have this setting.

## 30 May 2024

- Some changes to styling of displayed hubs in global client.
- Moved synapse login from hub client to global client. Since access to local storage is not always reliable in an iframe. It looks to get even more restricted in the future.

## 9 May 2024

- Add notifications and mentions in a better way.

## 30 Apr 2024

- Refactured a lot for performance issues, pleas check the 'Restricted' room on stable. Does it has errors in the console? (see #634,#590,#636)
- Removed the normalization of display names (i.e. adding the " - 123-abc" suffix)
- Added yivi token format check during login and when entering secure rooms (see #510)
- Changes related to rendering the room timeline (see #454 and #606).
- Remove limit for getting public rooms to not have missing rooms. Might impact performance with high number of public rooms (#605).
- Add eventlisteners to the client sooner to accept invitations to private rooms that happened while offline (#640).

## 27 Mar 2024

- Several changes to Synapse `homeserver.yaml` configuration, including a `ConfigChecker` module that
  will crash synapse to tell you what changes to make. Please check login, registration, and anything
  related to secure rooms carefully.

## 28 Feb 2024

- New PHC session cookies to solve a CRSF, see #514.

    If you use your own `config.yaml` for local development, you'll probably want to
    copy this snippet from `default.yaml`:

    ```
    hotfixes:
      no_secure_cookies: true # browsers should allow secure cookies on insecure localhost, but they don't
    ```

## 1 Feb 2024

- Styling improvements: #174, #316, #370, #385
- Migration to new vm: #466
- First draft of plugin system: #204

## 14 Dec 2023

- Improvements to the PubHubs yivi registration cards, see !266.
- Scrolling functionality in room timeline: !231
- Styling update for message input: #348
- Feature: @mention functionality: #311

## 13 Nov 2023

- Bug fixes: #393, #381, #317, #373
- New features: #383, #109, #151

## 31 Oct 2023

- #163 Responsive mobile styling.

## 18 Oct 2023

- New PubHubs Yivi cards, see #162. Users will have to re-register with PubHubs Central. If they use the same email address and phone number as before, they'll keep their old account.
- File upload was tweaked, see #233 (known issues: #347)
- When a message is not sent due to connectivity loss, a retry button is shown, see #293
- Avatars were added, see #139 (known issues: #350)

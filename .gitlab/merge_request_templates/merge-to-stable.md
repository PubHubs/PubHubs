# Before merging to stable

- [ ] Notify the others that they do not merge anything into main until the merge to stable is done
- [ ] You're merging from main into stable
- [ ] Check if the [e2e test pipeline](https://gitlab.science.ru.nl/pubhubs/pubhubs-e2e-test/-/pipelines) succeeded
- [ ] Set a [new version number](https://gitlab.science.ru.nl/ilab/pubhubs_canonical/-/wikis/Tech-Information/Versioning) (`versionName` and `versionCode`) in [android/app/build.gradle](android/app/build.gradle)
- [ ] Before proceeding with the following steps please check that the [pipeline has succeeded](https://gitlab.science.ru.nl/ilab/pubhubs_canonical).
- [ ] Consider if the merge includes irreversible changes (database migrations, etc.) and plan for this
- [ ] When there are breaking changes in the hub or hub client, inform the [hosting parties](https://gitlab.science.ru.nl/ilab/pubhubs_canonical/-/wikis/Externals/External-Hub-Deployment)

## Test on main

If you do the merge together with a collegue, one of you should do the tests on an mobile phone and the other on a desktop.

- [ ] Log in with an existing admin user
- [ ] Logging out and logging in again with your original user
- [ ] Register a _new_ user, with fresh Yivi credentials
- [ ] Enter a secured room
- [ ] Send a signed message in this room
- [ ] Leave and re-enter the secured room
- [ ] Change Theme & Language, and see they are stored/fetched after logout/login
- [ ] Steward functionality works (to be added to the e2e test)
    - [ ] Inviting a Steward, the stewards accepts on the other side
    - [ ] Invite an expert, the expert accepts on the other side
    - [ ] Moderation functionality in the timeline (expert validation, reporting a message)
    - [ ] Moderation functionality in the user panel and the roles page (ban, kick, timeout, warning, whisper, demote)
- [ ] Anything related specifically to your merge request that is not covered by the e2e test. [Create an issue](https://gitlab.science.ru.nl/pubhubs/pubhubs-e2e-test/-/work_items/new?initialCreationContext=list-route) for covering this in the future
- [ ] If any issues are found, decide whether it's prudent to continue the merge
- [ ] Figure out if the merge also requires any configuration changes
- [ ] Turn on the feature flag(s) for production ready features

## Perform the merge

- [ ] **Perform the merge** (don't squash commits)
- [ ] After merging, **tag** the latest commit on stable with the version number plus `-rc0` (e.g. `v1.2.3-rc0`) to trigger the building and publishing

    > [!note]
    > Do not worry when the transcryptor does not immediately come back up. The transcryptor is rebuilt from source code when a new version is detected, which may take around 5-10 minutes.

- [ ] Check on the (dashboard)[https://uptime.pubhubs.net/dashboard/29] if all servers start up and are reachable

## Test on stable

- [ ] Check if base functionality works on https://app.pubhubs.net:
    - Turn off dev mode in Yivi app while doing this
    - Test login, logout and registration
- [ ] Make issues if there are any problems. If they are serious, consider a hotfix or revert if possible

- [ ] If everything is fine: tag with the actual version number, e.g. `v1.2.3` and check if the deployment succeeded
- [ ] Merge stable back into main. Do this on your machine. To check if main and stable are merged correctly, go to the [repository graph](https://gitlab.science.ru.nl/ilab/pubhubs_canonical/-/network/main?ref_type=heads) and check if main and stable are pointing to the same commit. See the screenshot below:

![image](/uploads/478c467465270fe24b4e3ec6ee32cc3b/image.png)

- [ ] Update dependencies on the main branch in a merge request created from [this issue](https://gitlab.science.ru.nl/ilab/pubhubs_canonical/-/issues/new?issuable_template=update-dependencies&issue[title]=Updating%20dependencies%20on%2020yy-mm-dd).
- [ ] If Frans Lammers is not available, send an email to the [external hubs](https://gitlab.science.ru.nl/ilab/pubhubs_canonical/-/wikis/Tech-Information/External-Hub-Deployment), notifing them of the update

## Celebrate!!!
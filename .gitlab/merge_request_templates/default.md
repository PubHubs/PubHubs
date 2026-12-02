# Coding steps

- [ ] Followed [coding guidelines](https://gitlab.science.ru.nl/ilab/pubhubs_canonical/-/wikis/Contributing/Code-guidelines)
- [ ] Added to [changelog](https://gitlab.science.ru.nl/ilab/pubhubs_canonical/-/blob/main/CHANGELOG.md) with appropriate prefix and human readable description (if there is nothing to add, give the merge request the `No changelog` label)
- [ ] If this changes the hub API (`pubhubs_hub/modules`) or what the hub client needs from it: older app versions still work with updated hubs, and the hub client still works with hubs that don't have the change yet (see [Compatibility with the app](https://gitlab.science.ru.nl/ilab/pubhubs_canonical/-/blob/main/docs/hub-api.md#compatibility-with-the-app))
- [ ] Checked if new functionality needs unit tests and made the tests
- [ ] Checked if new functionality needs e2e tests and made the tests in [the e2e test repo](https://gitlab.science.ru.nl/pubhubs/pubhubs-e2e-test)
- [ ] Ran the PubHubs e2e test locally without failures
- [ ] Checked if new functionality needs changes to the website's help or features pages, and made these on a new branch in [the website's repo](https://gitlab.science.ru.nl/ilab/pubhubs-website)
- [ ] Tested the (new) functionality or solved bug manually
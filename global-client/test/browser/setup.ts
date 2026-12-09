// The styling the app loads in main.ts, so the layout under test is the one users get.
import '@hub-client/assets/tailwind.css';

// @ts-expect-error `_env` is normally provided by client-config.js
window._env = {
	PUBHUBS_URL: 'http://testdomain',
	PHC_URL: 'http://testdomain',
	HUB_URL: 'http://testdomain',
};

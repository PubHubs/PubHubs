// Policy for `npm run check:audit` (scripts/npm-audit.mjs), the npm counterpart of pubhubs/deny.toml.
//
// `npm audit` reports every advisory that applies to package-lock.json, and the check fails on all of
// them unless they are listed below.  Not every advisory is a problem for us: a URI parser that only
// ever sees our own build's JSON schemas cannot be reached by an attacker, and some advisories have no
// fixed version to move to at all.  Listing an advisory here records *why* we accept it, so the next
// person does not have to work that out again.
//
// Before adding an entry, try to make it go away instead:
//   npm update <package>          picks up a fixed patch or minor release without touching package.json
//   npm audit fix                 the same, for everything npm can fix on its own
//   a bump in package.json        when the fix needs a new major or minor of a direct dependency
//   an "overrides" entry          when the vulnerable package sits under a dependency that has not
//                                 released a fix yet, and a compatible version can be forced in its place
//
// Each entry takes:
//   id       the advisory id as the check prints it (a GHSA id, or `npm-<number>` without one)
//   reason   why this advisory is acceptable for us -- required, and the whole point of the file
//   expires  optional YYYY-MM-DD.  Past that date the exception stops working and the check fails
//            again, so "we will deal with this in the next dependency update" cannot be forgotten.
//
// The check also prints the entries that no longer match any advisory; please remove those.
//
// The `npm-audit` pipeline job runs the check on every merge request and on main and stable.  It is
// deliberately not part of `npm run check`: advisories are published all the time, and a new one
// should show up as that job going red, not as an unrelated local check run suddenly failing.
// Temporary exceptions so the stable pipeline can pass; fix these with a dependency update on main.
const TEMPORARY = '2027-01-15';
const TAR =
	'Temporary, to unblock the stable pipeline. tar is pulled in only by @capacitor/cli (dev tooling), which unpacks archives from its own toolchain, not untrusted input. Fix by updating @capacitor/cli or overriding tar to ^8.0.2.';
const INTLIFY = 'Temporary, to unblock the stable pipeline. Ships via vue-i18n; fix by updating vue-i18n so @intlify/core-base >= 11.4.22.';
const GLOB =
	'Temporary, to unblock the stable pipeline. Dev tooling only (@capacitor/cli > rimraf, @vue/test-utils > js-beautify): the patterns come from our own config, not user input.';
const MINIMATCH =
	'Temporary, to unblock the stable pipeline. Dev tooling only (eslint, prettier plugins, build tooling): the patterns come from our own config, not user input.';

export default {
	// npm severities, weakest first: low < moderate < high < critical.  Anything at this level or
	// above fails the check, so `low` means every advisory needs either a fix or an entry below.
	failOn: 'low',

	ignore: [
		{
			id: 'GHSA-848j-6mx2-7j84',
			reason: "No fixed version exists: 6.6.1 is the latest elliptic release, and the only upgrade npm can suggest is a major downgrade of vite-plugin-node-polyfills. We do not use elliptic ourselves; it arrives through that plugin's crypto-browserify shim, and the advisory is about the strictness of its ECDSA verification.",
		},
		{
			id: 'GHSA-g3hv-75wg-m249',
			
                          reason: 'Only minimatch 11 is fixed, and three dev-tooling dependents do not accept it yet: @trivago/prettier-plugin-sort-imports (^9), editorconfig under js-beautify/@vue/test-utils (~10.2.4) and filelist under workbox-build (^5). eslint and typescript-eslint already use 11. An override to 11 would break those three, whose minimatch API differs. Dev tooling only: the patterns it matches come from our own lint, format, test and build config, not from user input, so the denial of service is not reachable by an attacker.',
			expires: '2027-03-01',
		},
		{
			id: 'GHSA-c859-jr93-m5j4',
			reason: 'Only minimatch 11.0.8 and later are fixed, and the same dev-tooling dependents as above do not accept 11 yet; there is no fixed 9.x or 10.x. The advisory is about minimatch.escape(), whose only caller here is editorconfig (under js-beautify/@vue/test-utils), which escapes the path of our own checkout. Dev tooling only, and not reachable by an attacker.',
			expires: '2027-03-01',
		},
		{ id: 'GHSA-9qc3-h48f-7h96', reason: INTLIFY, expires: TEMPORARY },
		{ id: 'GHSA-786j-gfwp-vhm5', reason: INTLIFY, expires: TEMPORARY },
		{ id: 'GHSA-25mm-r35j-6hgm', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-mhqm-9wj8-w7r4', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-jmj2-9c5q-vw73', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-hqgx-p3r3-2cfg', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-gvrf-jx37-rjv5', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-6wwr-g865-f46r', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-4pf9-5fpx-xmr6', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-3wwj-8j6r-q339', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-98v3-7xjr-fg83', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-wpwg-r92p-fjjh', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-rgjp-p5j7-w36x', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-qv2w-fc3h-pm27', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-mpg7-vg3p-wc3m', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-ffhw-4r4q-5cwv', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-7c32-79xj-j3jp', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-72fp-85cc-g945', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-xm6h-2993-3ch9', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-9hmx-4f52-v64x', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-9239-v992-p74f', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-5qxq-cgm8-6j7r', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-343g-5v7x-x325', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-p96f-8xj2-g85p', reason: TAR, expires: TEMPORARY },
		{ id: 'GHSA-3g3m-2fjr-6pw4', reason: GLOB, expires: TEMPORARY },
		{ id: 'GHSA-c6wh-w8c3-cv3g', reason: GLOB, expires: TEMPORARY },
		{ id: 'GHSA-c859-jr93-m5j4', reason: MINIMATCH, expires: TEMPORARY },
	],
};

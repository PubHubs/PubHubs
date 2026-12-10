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
	],
};

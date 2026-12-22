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

export default {
	// npm severities, weakest first: low < moderate < high < critical.  Anything at this level or
	// above fails the check, so `low` means every advisory needs either a fix or an entry below.
	failOn: 'low',

	ignore: [
		{
			id: 'GHSA-rwwr-mcmf-whxp',
			reason: 'The advisory is about parseBinary, which plist 3.x does not have: it only parses XML. @capacitor/cli, native-run and simple-plist all still require plist 3. Do not override it to 5: that returns Uint8Array instead of Buffer, which breaks `cap run ios` on a physical device.',
		},
	],
};

#!/usr/bin/env bash
# Checks that links to the web app (https://app.pubhubs.net/...) open the iOS app (universal links,
# Associated Domains). See docs/app/README.md, "Links to https://app.pubhubs.net".
#
# Checks, in order:
#   1. entitlements  ios/App/App/App.entitlements has applinks:<domain> and aps-environment (push).
#                    Both must stay; a merge that drops one breaks the links or push.
#   2. profiles      exactly one "PubHubs - development" and one "PubHubs app-store" provisioning
#                    profile is installed, not expired, with Associated Domains and push.
#   3. aasa          https://<domain>/.well-known/apple-app-site-association is served (200, no
#                    redirect, JSON) and lists the app, and is the same as the copy in global-client.
#                    Also Apple's CDN copy, which is what iOS actually reads (it can lag by a day).
#   4. app           (with --app) the signed App.app or .xcarchive has both entitlements.
#   5. simulator     (with --simulator) builds the app for a Simulator with its entitlements, opens
#                    --url with `simctl openurl` and fails if Safari opens instead of the app.
#                    Skipped when check 3 fails, because iOS can't verify the domain then.
#
# A link tapped inside the app (in a room) doesn't need the AASA: AppLinksPlugin in
# PubHubsBridgeViewController.swift keeps it in the app. Test that by hand, see --device.
#
# Usage: scripts/ios-applinks-test.sh [options]   (or: npm run test:ios:applinks -- [options])
#   --domain <host>          Domain to check (default: app.pubhubs.net)
#   --app <path>             Also check a signed App.app or .xcarchive (for example from an Archive)
#   --simulator [name|udid]  Also open --url on a Simulator (default name: "iPhone 11")
#   --url <url>              Link to open (default: https://<domain>/#/hub/)
#   --force                  With --simulator: open the link even when check 3 fails
#   --no-sync                With --simulator: skip `npm run cap:sync:ios`, reuse the last web build
#   --device                 Print the steps to test on a device by hand
#   -h, --help               Show this help

set -uo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_ID="T5VXGLDWLZ.net.pubhubs.app"
BUNDLE_ID="net.pubhubs.app"
ENTITLEMENTS="$REPO_ROOT/ios/App/App/App.entitlements"
AASA_LOCAL="$REPO_ROOT/global-client/public/.well-known/apple-app-site-association"
PROFILES_DIRS=("$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles" "$HOME/Library/MobileDevice/Provisioning Profiles")
PROFILE_NAMES=("PubHubs - development" "PubHubs app-store")
PROJECT="$REPO_ROOT/ios/App/App.xcodeproj"
DERIVED_DATA="$REPO_ROOT/ios/DerivedData/applinks-test"

domain="app.pubhubs.net"
app_path=""
simulator=""
url=""
do_sync=1
force=0

usage() {
	sed -n '/^# Usage:/,/^$/p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

die() {
	echo "ios-applinks-test: $*" >&2
	exit 2
}

device_steps() {
	cat <<EOF
Testing on a device (build and install it first: npm run test:ios -- --device <name> --keep-running):

  In the app (works without the AASA on the server):
    1. Log in and open a room. Use "copy room link": it must start with https://$domain/#/hub/.
    2. Post the link in a room and tap it. The app must go to that room; Safari must not open.

  From outside the app (needs check 3 to pass, and iOS fetches the AASA when the app is installed,
  so reinstall after the AASA changes):
    3. Paste a room link in Notes or Messages and tap it: the app opens on that room.
    4. Long-press the link: the menu offers "Open in PubHubs".
    A link typed in Safari's address bar, or followed on the site itself, stays in Safari (by design).

  Device logs for the AASA fetch: Console.app, filter on "swcd".
EOF
}

while [[ $# -gt 0 ]]; do
	case "$1" in
		--domain) domain="${2:?--domain needs a value}"; shift 2 ;;
		--app) app_path="${2:?--app needs a value}"; shift 2 ;;
		--simulator)
			if [[ $# -ge 2 && "$2" != --* ]]; then simulator="$2"; shift 2; else simulator="iPhone 11"; shift; fi ;;
		--url) url="${2:?--url needs a value}"; shift 2 ;;
		--no-sync) do_sync=0; shift ;;
		--force) force=1; shift ;;
		--device) device_steps; exit 0 ;;
		-h | --help) usage; exit 0 ;;
		*) die "unknown option: $1 (see --help)" ;;
	esac
done
[[ -n "$url" ]] || url="https://$domain/#/hub/"

for tool in security plutil curl jq codesign; do
	command -v "$tool" >/dev/null || die "$tool not found"
done

failures=0
step() { printf '\n==> %s\n' "$*"; }
ok() { echo "  ok    $*"; }
bad() { echo "  FAIL  $*"; failures=$((failures + 1)); }
warn() { echo "  warn  $*"; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# Checks an entitlements plist (file) for push and the applinks domain. $2 labels the messages.
check_entitlements_plist() {
	local plist="$1" label="$2" aps domains
	local json
	# Not `plutil -extract`: it reads the dots in the key names as a key path.
	json="$(plutil -convert json -o - "$plist" 2>/dev/null)" || json="{}"
	aps="$(jq -r '.["aps-environment"] // empty' <<<"$json")"
	if [[ -n "$aps" ]]; then ok "$label: aps-environment = $aps"; else bad "$label: no aps-environment (push)"; fi
	domains="$(jq -c '.["com.apple.developer.associated-domains"] // empty' <<<"$json")"
	if [[ -z "$domains" ]]; then
		bad "$label: no com.apple.developer.associated-domains"
	elif jq -e --arg d "applinks:$domain" 'if type == "array" then index($d) != null else . == "*" end' <<<"$domains" >/dev/null; then
		ok "$label: associated-domains = $(jq -c . <<<"$domains")"
	else
		bad "$label: associated-domains $(jq -c . <<<"$domains") doesn't have applinks:$domain"
	fi
}

# --- 1. Entitlements file ------------------------------------------------------------------------

step "1. ${ENTITLEMENTS#"$REPO_ROOT/"}"
if plutil -lint -s "$ENTITLEMENTS"; then
	check_entitlements_plist "$ENTITLEMENTS" "App.entitlements"
else
	bad "App.entitlements isn't a valid plist"
fi

# --- 2. Installed provisioning profiles ----------------------------------------------------------

step "2. Installed provisioning profiles"
now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
for name in "${PROFILE_NAMES[@]}"; do
	found=0
	for dir in "${PROFILES_DIRS[@]}"; do
		[[ -d "$dir" ]] || continue
		for f in "$dir"/*.mobileprovision; do
			[[ -f "$f" ]] || continue
			security cms -D -i "$f" >"$TMP/profile.plist" 2>/dev/null || continue
			[[ "$(plutil -extract Name raw -o - "$TMP/profile.plist" 2>/dev/null)" == "$name" ]] || continue
			found=$((found + 1))
			expires="$(plutil -extract ExpirationDate raw -o - "$TMP/profile.plist")"
			app_id="$(plutil -extract Entitlements.application-identifier raw -o - "$TMP/profile.plist")"
			label="\"$name\" ($(basename "$f"))"
			if [[ "$expires" < "$now" ]]; then bad "$label expired on $expires"; else ok "$label valid until $expires"; fi
			[[ "$app_id" == "$APP_ID" ]] || bad "$label is for $app_id, not $APP_ID"
			plutil -extract Entitlements xml1 -o "$TMP/profile-ent.plist" "$TMP/profile.plist"
			check_entitlements_plist "$TMP/profile-ent.plist" "$label"
		done
	done
	if [[ $found -eq 0 ]]; then
		bad "\"$name\" isn't installed (double-click the .mobileprovision from pubhubs-ios-signing)"
	elif [[ $found -gt 1 ]]; then
		bad "\"$name\" is installed $found times; Xcode picks one by name, so remove the old ones"
	fi
done

# --- 3. apple-app-site-association ---------------------------------------------------------------

step "3. apple-app-site-association for $domain"
aasa_ok=1
check_aasa() {
	local src="$1" label="$2" status
	status="$(curl -s -o "$TMP/aasa.json" -w '%{http_code} %{redirect_url}' --max-time 15 "$src")"
	if [[ "${status%% *}" != "200" ]]; then
		bad "$label: HTTP ${status%% *}${status#* } ($src)"
		return 1
	fi
	if ! jq -e . "$TMP/aasa.json" >/dev/null 2>&1; then
		bad "$label: not JSON ($src)"
		return 1
	fi
	if ! jq -e --arg id "$APP_ID" '[.applinks.details[]? | (.appIDs // [.appID])[]] | index($id) != null' "$TMP/aasa.json" >/dev/null; then
		bad "$label: doesn't list $APP_ID"
		return 1
	fi
	if [[ -f "$AASA_LOCAL" ]] && ! diff -q <(jq -S . "$AASA_LOCAL") <(jq -S . "$TMP/aasa.json") >/dev/null; then
		warn "$label differs from ${AASA_LOCAL#"$REPO_ROOT/"} (not deployed yet?)"
	fi
	ok "$label lists $APP_ID"
}
check_aasa "https://$domain/.well-known/apple-app-site-association" "site" || aasa_ok=0
if ! check_aasa "https://app-site-association.cdn-apple.com/a/v1/$domain" "Apple CDN"; then
	aasa_ok=0
	echo "        Apple's CDN refreshes within about a day after the site serves the file."
fi

# --- 4. Signed app -------------------------------------------------------------------------------

if [[ -n "$app_path" ]]; then
	step "4. Signed app $app_path"
	[[ "$app_path" == *.xcarchive ]] && app_path="$app_path/Products/Applications/App.app"
	if [[ ! -d "$app_path" ]]; then
		bad "no app at $app_path"
	elif ! codesign -d --entitlements "$TMP/app-ent.plist" --xml "$app_path" 2>/dev/null || [[ ! -s "$TMP/app-ent.plist" ]]; then
		bad "can't read the entitlements of $app_path (not signed?)"
	else
		check_entitlements_plist "$TMP/app-ent.plist" "App.app"
		signer="$(codesign -dvv "$app_path" 2>&1 | sed -n 's/^Authority=//p' | head -n 1)"
		[[ -n "$signer" ]] && ok "signed by $signer"
		if [[ -f "$app_path/embedded.mobileprovision" ]] &&
			security cms -D -i "$app_path/embedded.mobileprovision" >"$TMP/embedded.plist" 2>/dev/null; then
			ok "profile \"$(plutil -extract Name raw -o - "$TMP/embedded.plist")\" ($(plutil -extract UUID raw -o - "$TMP/embedded.plist"))"
		fi
	fi
fi

# --- 5. Simulator --------------------------------------------------------------------------------

if [[ -n "$simulator" ]]; then
	step "5. Opening $url on Simulator $simulator"
	if [[ $aasa_ok -eq 0 && $force -eq 0 ]]; then
		warn "skipped (--force runs it anyway): check 3 failed, so iOS would open the link in Safari anyway"
	else
		udid="$(xcrun simctl list devices available -j | jq -r --arg s "$simulator" '
			[.devices | to_entries[] | select(.key | test("SimRuntime\\.iOS-"))
				| (.key | sub(".*SimRuntime\\.iOS-"; "") | split("-") | map(tonumber)) as $ver
				| .value[] | select(.udid == $s or .name == $s) | {udid, ver: $ver}]
			| sort_by(.ver) | last | .udid // empty')"
		[[ -n "$udid" ]] || die "no available Simulator '$simulator'"
		mkdir -p "$DERIVED_DATA"
		if [[ $do_sync -eq 1 ]]; then
			(cd "$REPO_ROOT" && npm run cap:sync:ios) >"$DERIVED_DATA/sync.log" 2>&1 ||
				die "cap:sync:ios failed, see $DERIVED_DATA/sync.log"
		fi
		# Ad-hoc signed, but with the entitlements: the smoke test's CODE_SIGNING_ALLOWED=NO leaves
		# them out, and without associated-domains iOS never hands the link to the app.
		if ! xcodebuild -project "$PROJECT" -scheme App -configuration Debug -sdk iphonesimulator \
			-destination "id=$udid" -derivedDataPath "$DERIVED_DATA" \
			CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual PROVISIONING_PROFILE_SPECIFIER= build \
			>"$DERIVED_DATA/build.log" 2>&1; then
			grep -E 'error:' "$DERIVED_DATA/build.log" | tail -n 10
			die "build failed, see $DERIVED_DATA/build.log"
		fi
		sim_app="$DERIVED_DATA/Build/Products/Debug-iphonesimulator/App.app"
		xcrun simctl boot "$udid" 2>/dev/null || true
		open -a Simulator --args -CurrentDeviceUDID "$udid" || true
		xcrun simctl bootstatus "$udid" -b >/dev/null
		# Reinstalling makes iOS fetch the AASA again.
		xcrun simctl uninstall "$udid" "$BUNDLE_ID" >/dev/null 2>&1 || true
		xcrun simctl install "$udid" "$sim_app"
		xcrun simctl launch "$udid" "$BUNDLE_ID" >/dev/null
		sleep 8
		xcrun simctl terminate "$udid" com.apple.mobilesafari >/dev/null 2>&1 || true
		xcrun simctl openurl "$udid" "$url"
		sleep 5
		running="$(xcrun simctl spawn "$udid" launchctl list 2>/dev/null)"
		screenshot="$DERIVED_DATA/applink-$(date +%Y%m%d-%H%M%S).png"
		xcrun simctl io "$udid" screenshot "$screenshot" >/dev/null 2>&1 || screenshot=""
		if grep -q "UIKitApplication:com.apple.mobilesafari" <<<"$running"; then
			bad "Safari opened $url instead of the app"
		elif ! grep -q "UIKitApplication:$BUNDLE_ID" <<<"$running"; then
			bad "the app isn't running after opening $url"
		else
			ok "the app opened $url (Safari didn't)"
		fi
		[[ -n "$screenshot" ]] && echo "        screenshot: $screenshot"
	fi
fi

echo
if [[ $failures -eq 0 ]]; then
	echo "PASS"
	exit 0
fi
echo "FAIL: $failures check(s) failed"
exit 1

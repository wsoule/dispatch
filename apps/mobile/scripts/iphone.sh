#!/usr/bin/env bash
# Builds the app in Release and installs it on the iPhone plugged into this
# Mac, signed with the Apple ID in Xcode: no TestFlight, no Expo Go, no Metro.
# The JavaScript is bundled into the app, so it runs with the Mac unplugged.
#
#   bash apps/mobile/scripts/iphone.sh
#
# Optional: DISPATCH_TEAM=<team id> to pick the signing team,
# DISPATCH_BUNDLE_ID=<id> to choose the app's bundle id.
set -euo pipefail

here="$(cd "$(dirname "$0")/.." && pwd)"
repo="$(cd "$here/../.." && pwd)"
ios="$here/ios"
build="$ios/build"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
stop() {
  printf '\n\033[31m%s\033[0m\n' "$*" >&2
  exit 1
}

export LANG=en_US.UTF-8
# CocoaPods lives in its own gem folder, run by Homebrew's prebuilt Ruby.
ruby_bin="$(ls -d /usr/local/Homebrew/Library/Homebrew/vendor/portable-ruby/*/bin 2>/dev/null | sort -V | tail -1 || true)"
export GEM_HOME="$HOME/.cocoapods-gems"
export PATH="$GEM_HOME/bin:${ruby_bin:+$ruby_bin:}$PATH"
if ! command -v pod >/dev/null; then
  say "Installing CocoaPods"
  gem install cocoapods --no-document >/dev/null
fi

say "Finding your iPhone"
xcrun devicectl list devices --json-output "$scratch/devices.json" >/dev/null 2>&1 || true
read -r device udid devmode name < <(
  /usr/bin/python3 -I - "$scratch/devices.json" <<'PY'
import json, sys
try:
    devices = json.load(open(sys.argv[1]))["result"]["devices"]
except Exception:
    devices = []
def ok(d):
    h, c = d.get("hardwareProperties", {}), d.get("connectionProperties", {})
    # A paired phone that is plugged in or on the network; its tunnel stays
    # "disconnected" until something uses it, and Xcode opens it on demand.
    return (h.get("platform") == "iOS" and h.get("deviceType") == "iPhone"
            and c.get("pairingState") == "paired"
            and c.get("tunnelState") in ("connected", "disconnected")
            and c.get("transportType") is not None)
for d in sorted(filter(ok, devices),
                key=lambda d: d["connectionProperties"].get("transportType") != "wired"):
    h, p = d["hardwareProperties"], d.get("deviceProperties", {})
    print(d["identifier"], h.get("udid", "-"), p.get("developerModeStatus", "-"),
          p.get("name", "iPhone").replace(" ", "_"))
    break
else:
    print("- - - -")
PY
)
[ "$device" = "-" ] && stop "No iPhone found. Plug it in with a cable, unlock it, and tap Trust."
[ "$devmode" = "disabled" ] && stop "Developer Mode is off on ${name//_/ }.
  On the phone: Settings > Privacy & Security > Developer Mode, turn it on,
  restart, unlock, and tap Turn On. Then run this again."
echo "  ${name//_/ } ($udid)"

# Xcode builds for a device only once its iOS platform is downloaded.
if xcodebuild -showdestinations -workspace "$ios/Dispatch.xcworkspace" -scheme Dispatch 2>/dev/null |
  grep -q "iOS .* is not installed"; then
  say "Downloading the iOS platform for Xcode (several GB, once)"
  xcodebuild -downloadPlatform iOS
fi

say "Building the packages the app uses"
(cd "$repo" && moon run client:build remote:build >/dev/null)

if ! cmp -s "$ios/Podfile.lock" "$ios/Pods/Manifest.lock"; then
  say "Installing native dependencies"
  (cd "$ios" && pod install >/dev/null)
fi
[ -f "$ios/.xcode.env.local" ] || echo "export NODE_BINARY=$(command -v node)" >"$ios/.xcode.env.local"

# The app's Swift module would take its product name, Dispatch, which is also
# Apple's Grand Central Dispatch module: Swift then reports a module cycle.
# ios/ is generated, so give the app target its own module name here.
pbxproj="$ios/Dispatch.xcodeproj/project.pbxproj"
if ! grep -q 'PRODUCT_MODULE_NAME' "$pbxproj"; then
  perl -0pi -e 's/(\n(\s*)PRODUCT_NAME = Dispatch;)/$1\n$2PRODUCT_MODULE_NAME = DispatchApp;/g' "$pbxproj"
fi
# Expo finds its native modules (ExpoAsset, ExpoConstants...) as
# <module>.ExpoModulesProvider, taking the module from the executable name
# unless told otherwise; without this the app starts on a blank screen.
plist="$ios/Dispatch/Info.plist"
/usr/libexec/PlistBuddy -c "Set :ExpoModulesProviderModuleName DispatchApp" "$plist" 2>/dev/null ||
  /usr/libexec/PlistBuddy -c "Add :ExpoModulesProviderModuleName string DispatchApp" "$plist"

# The home-screen icon, the desktop app's, from assets/icon.png (app.json's
# icon, which a fresh prebuild also uses).
cp "$here/assets/icon.png" "$ios/Dispatch/Images.xcassets/AppIcon.appiconset/App-Icon-1024x1024@1x.png"

# The signing team: asked for, else the one picked in Xcode for this project,
# else the team of an Apple Development certificate in the keychain.
team="${DISPATCH_TEAM:-}"
if [ -z "$team" ]; then
  team="$(grep -m1 -oE 'DEVELOPMENT_TEAM = [A-Z0-9]{10}' "$ios/Dispatch.xcodeproj/project.pbxproj" | awk '{print $3}' || true)"
fi
if [ -z "$team" ]; then
  team="$(security find-certificate -a -c "Apple Development" -p 2>/dev/null |
    openssl x509 -noout -subject 2>/dev/null | grep -oE 'OU *= *[A-Z0-9]{10}' | head -1 | grep -oE '[A-Z0-9]{10}' || true)"
fi
if [ -z "$team" ]; then
  open "$ios/Dispatch.xcworkspace"
  stop "Pick a signing team once (Xcode is opening):
  click Dispatch in the left sidebar > target Dispatch > Signing & Capabilities,
  tick Automatically manage signing, choose your team (Personal Team is fine),
  then quit Xcode and run this again."
fi
# A bundle id of this team's own, so a free Personal Team can sign it.
bundle="${DISPATCH_BUNDLE_ID:-foo.dispatch.mobile.$(echo "$team" | tr 'A-Z' 'a-z')}"
echo "  team $team, app $bundle"

say "Building Dispatch for the phone (the first time takes a while)"
xcodebuild -workspace "$ios/Dispatch.xcworkspace" -scheme Dispatch \
  -configuration Release -destination "id=$udid" -derivedDataPath "$build" \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  DEVELOPMENT_TEAM="$team" PRODUCT_BUNDLE_IDENTIFIER="$bundle" \
  CODE_SIGN_STYLE=Automatic CODE_SIGN_IDENTITY="Apple Development" \
  build >"$scratch/build.log" 2>&1 || {
  grep -E "error:" "$scratch/build.log" | sort -u | head -15 >&2
  cp "$scratch/build.log" "$build/last-build.log"
  stop "The build failed. Full log: $build/last-build.log"
}
app="$build/Build/Products/Release-iphoneos/Dispatch.app"

say "Installing on ${name//_/ }"
xcrun devicectl device install app --device "$device" "$app" >/dev/null

say "Opening Dispatch"
if ! xcrun devicectl device process launch --device "$device" "$bundle" >/dev/null 2>&1; then
  stop "Installed, but iOS will not open it until you trust the developer:
  on the phone, Settings > General > VPN & Device Management, tap your Apple ID,
  then Trust. Then open Dispatch from the home screen."
fi
say "Dispatch is running on ${name//_/ }."

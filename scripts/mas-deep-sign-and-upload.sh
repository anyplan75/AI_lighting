#!/usr/bin/env bash
# Electron MAS: 헬퍼·리소스 재서명 → productbuild → altool 맥 TestFlight 업로드.
# Lighting Assistant (com.anyplan75.ailighting.remote) ASC MAC_OS 용.
set -euo pipefail

export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

unset CSC_NAME CSC_LINK CSC_KEY_PASSWORD || true

APP="${APP:-$ROOT/EXE/mas-arm64/AI Lighting.app}"
PROF_MAIN="$ROOT/build/mac_app_store.provisionprofile"
PROF_DIR="$ROOT/build/helper-profiles"
IDENT_APP="3rd Party Mac Developer Application: JUN CHO (ZJYZ656BL8)"
IDENT_INST="3rd Party Mac Developer Installer: JUN CHO (ZJYZ656BL8)"
TEAM="ZJYZ656BL8"
BUNDLE="com.anyplan75.ailighting.remote"
SHORT_VERSION="${SHORT_VERSION:-1.0}"
BUILD_VERSION="${BUILD_VERSION:-2}"
# Dock/Finder 표시명 — iOS Remote(「AI Lighting Remote」)와 구분
DISPLAY_NAME="${DISPLAY_NAME:-AI Lighting}"
PKG="$ROOT/EXE/AILighting-mac-${SHORT_VERSION}-mas-빌드${BUILD_VERSION}.pkg"

redact() {
  python3 -c 'import sys,re
t=sys.stdin.read()
t=re.sub(r"(apiKey\s+)\S+",r"\1[redacted]",t)
t=re.sub(r"(apiIssuer\s+)\S+",r"\1[redacted]",t)
t=re.sub(r"AuthKey_[A-Za-z0-9]+\.p8","AuthKey_[redacted].p8",t)
t=re.sub(r"(ASC_KEY_ID=)\S+",r"\1[redacted]",t)
t=re.sub(r"(ASC_ISSUER_ID=)\S+",r"\1[redacted]",t)
sys.stdout.write(t)'
}

if [[ ! -d "$APP" ]]; then
  echo "앱 없음: $APP — 먼저 npm run dist:mas 하세요." >&2
  exit 1
fi

make_ent() {
  local out="$1" app_id="$2" inherit="$3"
  if [[ "$inherit" == "1" ]]; then
    cat > "$out" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>com.apple.application-identifier</key><string>${TEAM}.${app_id}</string>
  <key>com.apple.developer.team-identifier</key><string>${TEAM}</string>
  <key>com.apple.security.app-sandbox</key><true/>
  <key>com.apple.security.inherit</key><true/>
  <key>com.apple.security.cs.allow-jit</key><true/>
  <key>com.apple.security.cs.allow-unsigned-executable-memory</key><true/>
</dict></plist>
EOF
  else
    cat > "$out" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>com.apple.application-identifier</key><string>${TEAM}.${app_id}</string>
  <key>com.apple.developer.team-identifier</key><string>${TEAM}</string>
  <key>com.apple.security.application-groups</key>
  <array><string>${TEAM}.${BUNDLE}</string></array>
  <key>com.apple.security.app-sandbox</key><true/>
  <key>com.apple.security.cs.allow-jit</key><true/>
  <key>com.apple.security.cs.allow-unsigned-executable-memory</key><true/>
  <key>com.apple.security.network.client</key><true/>
  <key>com.apple.security.network.server</key><true/>
  <key>com.apple.security.files.user-selected.read-write</key><true/>
</dict></plist>
EOF
  fi
}

ENT_APP=$(mktemp /tmp/ail-mas-app.XXXXXX)
make_ent "$ENT_APP" "$BUNDLE" 0

sign_resource() {
  local f="$1"
  local base id
  base=$(basename "$f")
  id="${base%.*}"
  [[ -z "$id" || "$id" == "$base" ]] && id="resource"
  if file "$f" 2>/dev/null | grep -q 'Mach-O'; then
    codesign --force --sign "$IDENT_APP" --timestamp --options runtime --identifier "$id" "$f" >/dev/null
  else
    codesign --force --sign "$IDENT_APP" --timestamp --identifier "$id" "$f" >/dev/null
  fi
}

echo "== Info.plist MinOS 12 / $SHORT_VERSION ($BUILD_VERSION) / display=$DISPLAY_NAME / ElectronTeamID =="
/usr/libexec/PlistBuddy -c 'Set :LSMinimumSystemVersion 12.0' "$APP/Contents/Info.plist" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c 'Add :LSMinimumSystemVersion string 12.0' "$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion ${BUILD_VERSION}" "$APP/Contents/Info.plist" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleVersion string ${BUILD_VERSION}" "$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString ${SHORT_VERSION}" "$APP/Contents/Info.plist" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleShortVersionString string ${SHORT_VERSION}" "$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleIdentifier ${BUNDLE}" "$APP/Contents/Info.plist" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleIdentifier string ${BUNDLE}" "$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleDisplayName ${DISPLAY_NAME}" "$APP/Contents/Info.plist" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleDisplayName string ${DISPLAY_NAME}" "$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :CFBundleName ${DISPLAY_NAME}" "$APP/Contents/Info.plist" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :CFBundleName string ${DISPLAY_NAME}" "$APP/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Set :ElectronTeamID ${TEAM}" "$APP/Contents/Info.plist" 2>/dev/null \
  || /usr/libexec/PlistBuddy -c "Add :ElectronTeamID string ${TEAM}" "$APP/Contents/Info.plist"

echo "== Main provision =="
cp -f "$PROF_MAIN" "$APP/Contents/embedded.provisionprofile"

echo "== Sign nested resources =="
while IFS= read -r -d '' f; do
  [[ -f "$f" ]] || continue
  case "$f" in
    *.provisionprofile|*/Info.plist|*/PkgInfo) continue ;;
    */Contents/MacOS/*) continue ;;
  esac
  base=$(basename "$f")
  contested=0
  case "$base" in
    *.pak|*.nib|*.asar|*.dat|*.bin|*.icns|*.dylib|*.so|*.node|icudtl.dat|electron.icns|v8_context_snapshot*) contested=1 ;;
  esac
  already=0
  if codesign -d "$f" >/dev/null 2>&1; then already=1; fi
  if [[ "$contested" -eq 1 || "$already" -eq 1 ]]; then
    sign_resource "$f" || true
  fi
done < <(find "$APP" -type f -print0)

echo "== Helper apps =="
helper_profile_for() {
  case "$1" in
    "${BUNDLE}.helper") echo "$PROF_DIR/helper.provisionprofile" ;;
    "${BUNDLE}.helper.Renderer") echo "$PROF_DIR/helper.Renderer.provisionprofile" ;;
    "${BUNDLE}.helper.GPU") echo "$PROF_DIR/helper.GPU.provisionprofile" ;;
    "${BUNDLE}.helper.Plugin") echo "$PROF_DIR/helper.Plugin.provisionprofile" ;;
    "${BUNDLE}.loginhelper") echo "$PROF_DIR/loginhelper.provisionprofile" ;;
    *) echo "" ;;
  esac
}

while IFS= read -r -d '' helper; do
  [[ "$helper" == "$APP" ]] && continue
  bid=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$helper/Contents/Info.plist" 2>/dev/null || true)
  echo "  helper: $bid"
  hp=$(helper_profile_for "$bid")
  if [[ -n "$hp" && -f "$hp" ]]; then
    cp -f "$hp" "$helper/Contents/embedded.provisionprofile"
  else
    echo "  WARN: no profile for $bid" >&2
  fi
  /usr/libexec/PlistBuddy -c 'Set :LSMinimumSystemVersion 12.0' "$helper/Contents/Info.plist" 2>/dev/null \
    || /usr/libexec/PlistBuddy -c 'Add :LSMinimumSystemVersion string 12.0' "$helper/Contents/Info.plist" 2>/dev/null || true

  ENT_H=$(mktemp /tmp/ail-mas-h.XXXXXX)
  make_ent "$ENT_H" "${bid:-$BUNDLE.helper}" 1
  codesign --force --sign "$IDENT_APP" --entitlements "$ENT_H" --timestamp --options runtime \
    --identifier "${bid:-helper}" "$helper"
  rm -f "$ENT_H"
done < <(find "$APP" -name '*.app' ! -path "$APP" -print0)

echo "== Frameworks =="
while IFS= read -r -d '' fw; do
  if [[ -d "$fw/Versions/A" ]]; then
    codesign --force --sign "$IDENT_APP" --timestamp --options runtime "$fw/Versions/A" 2>/dev/null || true
  fi
  codesign --force --sign "$IDENT_APP" --timestamp --options runtime "$fw"
done < <(find "$APP/Contents/Frameworks" -name '*.framework' -print0 2>/dev/null)

echo "== Main app =="
codesign --force --sign "$IDENT_APP" --entitlements "$ENT_APP" --timestamp --options runtime \
  --identifier "$BUNDLE" "$APP"

echo "== Verify =="
bad=0
auth=$(set +o pipefail; codesign -dv --verbose=2 "$APP" 2>&1 | awk -F= '/^Authority=/{print $2; exit}') || true
echo "  main Authority=$auth"
if [[ "$auth" != "$IDENT_APP" ]]; then
  echo "WRONG_CERT: main -> $auth" >&2
  bad=1
fi
while IFS= read -r -d '' helper; do
  [[ "$helper" == "$APP" ]] && continue
  if [[ ! -f "$helper/Contents/embedded.provisionprofile" ]]; then
    echo "NO_PROFILE: $helper" >&2
    bad=1
  else
    echo "  OK profile $(basename "$helper")"
  fi
done < <(find "$APP" -name '*.app' -print0)
[[ "$bad" -eq 0 ]] || exit 2
codesign -vv --deep --strict "$APP" 2>&1 | tail -8

echo "== productbuild =="
mkdir -p "$ROOT/EXE/맥"
rm -f "$PKG"
productbuild --component "$APP" /Applications --sign "$IDENT_INST" "$PKG"
ls -lh "$PKG"
cp -f "$PKG" "$ROOT/EXE/맥/AILighting-맥-${SHORT_VERSION}-mas-빌드${BUILD_VERSION}.pkg"

echo "== altool upload =="
KEY_DIR="${HOME}/.appstoreconnect/private_keys"
META_FILE="$(find "$KEY_DIR" -maxdepth 1 -name '*.txt' -print -quit)"
eval "$(python3 - "$META_FILE" <<'PY'
import shlex, sys
from pathlib import Path
vals = {}
for line in Path(sys.argv[1]).read_text().splitlines():
    if "=" not in line or line.strip().startswith("#"):
        continue
    k, v = line.split("=", 1)
    vals[k.strip()] = v.strip().strip('"').strip("'")
print(f"ASC_KEY_ID={shlex.quote(vals['ASC_KEY_ID'])}")
print(f"ASC_ISSUER_ID={shlex.quote(vals['ASC_ISSUER_ID'])}")
PY
)"

set +e
out=$(xcrun altool --upload-app --type osx --file "$PKG" \
  --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID" 2>&1)
ec=$?
set -e
printf '%s\n' "$out" | redact
echo ALTOOL_EXIT:$ec
rm -f "$ENT_APP"

if echo "$out" | grep -q 'UPLOAD SUCCEEDED'; then
  echo "UPLOAD_OK BUILD=$BUILD_VERSION BUNDLE=$BUNDLE"
  exit 0
fi
echo "UPLOAD_NOT_ACCEPTED" >&2
exit 1

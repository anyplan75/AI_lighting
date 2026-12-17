#!/usr/bin/env bash
# AI Lighting Remote iOS → App Store Connect / TestFlight 업로드
# 서명 없이 Archive → export에서 Apple Distribution 서명.
# 시크릿은 커밋하지 않는다. ASC API 키는 환경 변수로만 넘긴다.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Command Line Tools만 잡혀 있어도 전체 Xcode로 빌드
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"

TEAM_ID="${APPLE_TEAM_ID:-ZJYZ656BL8}"
BUNDLE_ID="${IOS_BUNDLE_ID:-com.anyplan75.ailighting.remote}"
BUILD_DIR="${IOS_BUILD_DIR:-$ROOT/build/ios}"
ARCHIVE_PATH="$BUILD_DIR/App.xcarchive"
EXPORT_DIR="$BUILD_DIR/export"
UPLOAD_DIR="$BUILD_DIR/upload"
MARKETING_VERSION="${IOS_MARKETING_VERSION:-1.0}"
BUILD_NUMBER="${IOS_BUILD_NUMBER:-1}"

# 기본: 맥미니 App Store Connect API 키 (값은 출력하지 않음)
if [[ -z "${APP_STORE_CONNECT_API_KEY_PATH:-}" ]]; then
  DEFAULT_KEY="$HOME/.appstoreconnect/private_keys/AuthKey_6663F8C3UY.p8"
  if [[ -f "$DEFAULT_KEY" ]]; then
    export APP_STORE_CONNECT_API_KEY_PATH="$DEFAULT_KEY"
    export APP_STORE_CONNECT_KEY_ID="${APP_STORE_CONNECT_KEY_ID:-6663F8C3UY}"
    export APP_STORE_CONNECT_ISSUER_ID="${APP_STORE_CONNECT_ISSUER_ID:-dc6b7c0c-8a89-4448-8960-4514072c2f78}"
  fi
fi

write_export_options() {
  local dest="$1"
  local path="$2"
  cat > "$path" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>method</key>
	<string>app-store-connect</string>
	<key>destination</key>
	<string>${dest}</string>
	<key>signingStyle</key>
	<string>automatic</string>
	<key>teamID</key>
	<string>${TEAM_ID}</string>
	<key>uploadSymbols</key>
	<true/>
	<key>manageAppVersionAndBuildNumber</key>
	<true/>
</dict>
</plist>
PLIST
}

echo "== 1) Capacitor iOS 동기화 =="
npx cap sync ios

mkdir -p "$BUILD_DIR"
write_export_options export "$BUILD_DIR/ExportOptions-export.plist"
write_export_options upload "$BUILD_DIR/ExportOptions-upload.plist"

echo "== 2) 서명 없이 Archive (버전 ${MARKETING_VERSION} / 빌드 ${BUILD_NUMBER}) =="
rm -rf "$ARCHIVE_PATH"
xcodebuild archive \
  -project ios/App/App.xcodeproj \
  -scheme App \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE_PATH" \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  PRODUCT_BUNDLE_IDENTIFIER="$BUNDLE_ID" \
  MARKETING_VERSION="$MARKETING_VERSION" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER" \
  CODE_SIGNING_ALLOWED=NO

echo "== 3) Distribution 서명으로 IPA export =="
rm -rf "$EXPORT_DIR"
mkdir -p "$EXPORT_DIR"

AUTH_ARGS=()
if [[ -n "${APP_STORE_CONNECT_API_KEY_PATH:-}" && -n "${APP_STORE_CONNECT_KEY_ID:-}" && -n "${APP_STORE_CONNECT_ISSUER_ID:-}" ]]; then
  AUTH_ARGS=(
    -authenticationKeyPath "$APP_STORE_CONNECT_API_KEY_PATH"
    -authenticationKeyID "$APP_STORE_CONNECT_KEY_ID"
    -authenticationKeyIssuerID "$APP_STORE_CONNECT_ISSUER_ID"
  )
fi

set +e
if [[ ${#AUTH_ARGS[@]} -gt 0 ]]; then
  xcodebuild -exportArchive \
    -archivePath "$ARCHIVE_PATH" \
    -exportOptionsPlist "$BUILD_DIR/ExportOptions-export.plist" \
    -exportPath "$EXPORT_DIR" \
    -allowProvisioningUpdates \
    "${AUTH_ARGS[@]}"
else
  xcodebuild -exportArchive \
    -archivePath "$ARCHIVE_PATH" \
    -exportOptionsPlist "$BUILD_DIR/ExportOptions-export.plist" \
    -exportPath "$EXPORT_DIR" \
    -allowProvisioningUpdates
fi
EXPORT_STATUS=$?
set -e

if [[ $EXPORT_STATUS -ne 0 ]]; then
  echo "IPA export 실패 (exit $EXPORT_STATUS)." >&2
  exit "$EXPORT_STATUS"
fi

IPA="$EXPORT_DIR/App.ipa"
if [[ ! -f "$IPA" ]]; then
  # Capacitor 기본 스키마 이름이 App이 아닐 수 있음
  IPA="$(find "$EXPORT_DIR" -maxdepth 1 -name '*.ipa' | head -1 || true)"
fi
if [[ -z "${IPA:-}" || ! -f "$IPA" ]]; then
  echo "IPA가 없습니다: $EXPORT_DIR" >&2
  ls -la "$EXPORT_DIR" >&2 || true
  exit 1
fi
echo "IPA: $IPA (bundle $BUNDLE_ID)"

echo "== 4) App Store Connect 업로드 =="
rm -rf "$UPLOAD_DIR"
mkdir -p "$UPLOAD_DIR"

set +e
if [[ ${#AUTH_ARGS[@]} -gt 0 ]]; then
  xcodebuild -exportArchive \
    -archivePath "$ARCHIVE_PATH" \
    -exportOptionsPlist "$BUILD_DIR/ExportOptions-upload.plist" \
    -exportPath "$UPLOAD_DIR" \
    -allowProvisioningUpdates \
    "${AUTH_ARGS[@]}"
else
  xcodebuild -exportArchive \
    -archivePath "$ARCHIVE_PATH" \
    -exportOptionsPlist "$BUILD_DIR/ExportOptions-upload.plist" \
    -exportPath "$UPLOAD_DIR" \
    -allowProvisioningUpdates
fi
UPLOAD_STATUS=$?
set -e

if [[ $UPLOAD_STATUS -ne 0 ]]; then
  echo "" >&2
  echo "업로드 실패. 흔한 원인:" >&2
  echo "  1) App Store Connect에 번들 ID $BUNDLE_ID 앱 레코드가 없음 → ASC에서 앱을 먼저 만드세요." >&2
  echo "  2) Xcode 계정 세션 만료 → Xcode → Settings → Accounts 에서 다시 로그인." >&2
  echo "  3) API 키 권한(앱 CREATE 불가) — Admin이 웹에서 앱 생성 필요." >&2
  echo "로컬 IPA는 준비됨: $IPA" >&2
  exit "$UPLOAD_STATUS"
fi

echo "업로드 요청 완료. App Store Connect → TestFlight 에서 처리·내부 테스트 그룹을 확인하세요."
echo "버전 ${MARKETING_VERSION} · 빌드 ${BUILD_NUMBER} · bundle ${BUNDLE_ID}"

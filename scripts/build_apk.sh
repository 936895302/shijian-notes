#!/usr/bin/env bash
# =========================================================
# 拾笺 · 一键构建 APK
#
# 依赖：JDK 17+、aapt2、zipalign、apksigner、zip
# 首次运行会自动下载 Android 平台 jar 与 R8（D8）到 .toolchain/
#
# 可通过环境变量覆盖：
#   ANDROID_JAR   platforms/android-34/android.jar 路径
#   R8_JAR        r8-9.6.3.jar 路径
#   AAPT2 / ZIPALIGN / APKSIGNER 工具路径
#   KEYSTORE / KEYSTORE_PASS / KEY_ALIAS 签名配置
# =========================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

VERSION_NAME="${VERSION_NAME:-3.2.2}"
VERSION_CODE="${VERSION_CODE:-9}"
MIN_SDK="${MIN_SDK:-26}"
TARGET_SDK="${TARGET_SDK:-34}"

BUILD_DIR="${BUILD_DIR:-$ROOT/build}"
DIST_DIR="${DIST_DIR:-$ROOT/dist}"
TOOLCHAIN_DIR="${TOOLCHAIN_DIR:-$ROOT/.toolchain}"
APK_NAME="Shijian-Notes-v${VERSION_NAME}.apk"

AAPT2="${AAPT2:-$(command -v aapt2 || true)}"
ZIPALIGN="${ZIPALIGN:-$(command -v zipalign || true)}"
APKSIGNER="${APKSIGNER:-$(command -v apksigner || true)}"
R8_JAR="${R8_JAR:-$TOOLCHAIN_DIR/r8-9.6.3.jar}"
ANDROID_JAR="${ANDROID_JAR:-}"
R8_URL="https://dl.google.com/dl/android/maven2/com/android/tools/r8/9.6.3/r8-9.6.3.jar"
PLATFORM_URL="https://dl.google.com/android/repository/platform-34-ext7_r03.zip"

KEYSTORE="${KEYSTORE:-$ROOT/signing/shijian-release.keystore}"
KEYSTORE_PASS="${KEYSTORE_PASS:-shijian2026}"
KEY_ALIAS="${KEY_ALIAS:-shijian}"

for tool_name in AAPT2 ZIPALIGN APKSIGNER; do
    if [ -z "${!tool_name}" ]; then
        echo "缺少工具：$tool_name（请安装 Android build-tools 或通过环境变量指定）" >&2
        exit 1
    fi
done
for cmd in java javac keytool zip unzip curl; do
    if ! command -v "$cmd" >/dev/null 2>&1; then
        echo "缺少命令：$cmd" >&2
        exit 1
    fi
done

# ---------- 准备 Android 平台 jar ----------
if [ -z "$ANDROID_JAR" ]; then
    if [ -n "${ANDROID_HOME:-}" ] && [ -f "$ANDROID_HOME/platforms/android-34/android.jar" ]; then
        ANDROID_JAR="$ANDROID_HOME/platforms/android-34/android.jar"
    elif [ -f "$TOOLCHAIN_DIR/android-34/android.jar" ]; then
        ANDROID_JAR="$TOOLCHAIN_DIR/android-34/android.jar"
    else
        echo "==> 下载 Android 14 平台包（约 60MB）…"
        mkdir -p "$TOOLCHAIN_DIR"
        curl -fL --retry 3 -o "$TOOLCHAIN_DIR/platform-34.zip" "$PLATFORM_URL"
        unzip -q -o "$TOOLCHAIN_DIR/platform-34.zip" 'android-34/android.jar' -d "$TOOLCHAIN_DIR"
        rm -f "$TOOLCHAIN_DIR/platform-34.zip"
        ANDROID_JAR="$TOOLCHAIN_DIR/android-34/android.jar"
    fi
fi
if [ ! -f "$ANDROID_JAR" ]; then
    echo "找不到 android.jar：$ANDROID_JAR" >&2
    exit 1
fi

# ---------- 准备 R8 / D8 ----------
if [ ! -f "$R8_JAR" ]; then
    echo "==> 下载 R8（D8 编译器）…"
    mkdir -p "$(dirname "$R8_JAR")"
    curl -fL --retry 3 -o "$R8_JAR" "$R8_URL"
fi

# ---------- 准备签名密钥 ----------
if [ ! -f "$KEYSTORE" ]; then
    echo "==> 生成项目签名密钥：$KEYSTORE"
    mkdir -p "$(dirname "$KEYSTORE")"
    keytool -genkeypair \
        -keystore "$KEYSTORE" \
        -storepass "$KEYSTORE_PASS" \
        -keypass "$KEYSTORE_PASS" \
        -alias "$KEY_ALIAS" \
        -keyalg RSA -keysize 2048 -validity 10000 \
        -dname "CN=Shijian Notes, OU=Local, O=Shijian Notes, L=Local, ST=Local, C=CN" \
        -noprompt >/dev/null
fi

echo "==> 清理构建目录"
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR/gen" "$BUILD_DIR/classes" "$BUILD_DIR/dex" "$DIST_DIR"

echo "==> 1/5 编译资源"
"$AAPT2" compile --dir "$ROOT/res" -o "$BUILD_DIR/compiled_res.zip"

echo "==> 2/5 链接资源与清单"
"$AAPT2" link \
    -o "$BUILD_DIR/resources.apk" \
    -I "$ANDROID_JAR" \
    --manifest "$ROOT/AndroidManifest.xml" \
    -A "$ROOT/assets" \
    --java "$BUILD_DIR/gen" \
    --min-sdk-version "$MIN_SDK" \
    --target-sdk-version "$TARGET_SDK" \
    --version-code "$VERSION_CODE" \
    --version-name "$VERSION_NAME" \
    "$BUILD_DIR/compiled_res.zip"

echo "==> 3/5 编译 Java 并生成 DEX"
JAVA_FILES=("$BUILD_DIR/gen/com/shijian/notes/R.java")
while IFS= read -r -d '' src_file; do
    JAVA_FILES+=("$src_file")
done < <(find "$ROOT/src" -name '*.java' -print0)

javac --release 17 -encoding UTF-8 -classpath "$ANDROID_JAR" -d "$BUILD_DIR/classes" "${JAVA_FILES[@]}"

CLASS_FILES=()
while IFS= read -r -d '' class_file; do
    CLASS_FILES+=("$class_file")
done < <(find "$BUILD_DIR/classes" -name '*.class' -print0)

java -cp "$R8_JAR" com.android.tools.r8.D8 \
    --release \
    --min-api "$MIN_SDK" \
    --lib "$ANDROID_JAR" \
    --output "$BUILD_DIR/dex" \
    "${CLASS_FILES[@]}"

echo "==> 4/5 打包与对齐"
cp "$BUILD_DIR/resources.apk" "$BUILD_DIR/unsigned.apk"
(cd "$BUILD_DIR/dex" && zip -q -X "$BUILD_DIR/unsigned.apk" classes.dex)
"$ZIPALIGN" -f -p 4 "$BUILD_DIR/unsigned.apk" "$BUILD_DIR/aligned.apk"

echo "==> 5/5 签名 APK"
OUT_APK="$DIST_DIR/$APK_NAME"
rm -f "$OUT_APK"
"$APKSIGNER" sign \
    --ks "$KEYSTORE" \
    --ks-pass "pass:$KEYSTORE_PASS" \
    --key-pass "pass:$KEYSTORE_PASS" \
    --ks-key-alias "$KEY_ALIAS" \
    --v4-signing-enabled false \
    --out "$OUT_APK" \
    "$BUILD_DIR/aligned.apk"

"$APKSIGNER" verify --verbose "$OUT_APK" | sed -n '1,8p'

echo
echo "✅ 构建完成：$OUT_APK"
ls -lh "$OUT_APK"

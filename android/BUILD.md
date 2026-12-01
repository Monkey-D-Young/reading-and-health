# 安卓壳工程构建说明

`android/` 是 WebView 原生壳工程：加载打包进 assets 的单文件网页应用，并桥接安卓返回键（`appHandleBack`）与文件选择器。采用 aapt2 + d8 + apksigner 命令行打包，无需 Android Studio。

## 依赖

- JDK 17
- Android Build-Tools（示例使用 android-14 / API 34 平台包）
- Git Bash（Windows）或任意 POSIX shell

## 打包步骤

先把网页版单文件产物放入 `assets/index.html`：

```bash
cd web && node build.js && mkdir -p ../android/assets && cp "读书与健康.html" ../android/assets/index.html
```

然后在 `android/` 目录执行（`$BT` 为 build-tools 目录，`$AJ` 为 android.jar）：

```bash
BT="<build-tools 目录，含 aapt2/d8/apksigner>"
AJ="<platforms/android-34/android.jar>"

# 1. 编译资源
"$BT/aapt2.exe" compile --dir res -o res.zip

# 2. 链接生成未签名 APK（含 assets）
"$BT/aapt2.exe" link -o unsigned.apk -I "$AJ" --manifest AndroidManifest.xml -A assets res.zip

# 3. 编译 Java（WebView Activity）
mkdir -p classes dexout
javac -encoding UTF-8 --release 8 -classpath "$AJ" -d classes java/com/dushu/health/MainActivity.java

# 4. 转 DEX 并并入 APK
java -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --lib "$AJ" --release --output dexout classes/com/dushu/health/*.class
(cd dexout && jar uf ../unsigned.apk classes.dex)

# 5. 对齐与签名（首次先自签：keytool -genkeypair -v -keystore my.keystore -alias myapp）
"$BT/zipalign.exe" -f 4 unsigned.apk aligned.apk
java -jar "$BT/lib/apksigner.jar" sign --ks my.keystore --out app.apk aligned.apk
java -jar "$BT/lib/apksigner.jar" verify app.apk
```

## 结构说明

- `AndroidManifest.xml`：单 Activity 应用，申请相机权限（页内取景拍摄封面）
- `java/com/dushu/health/MainActivity.java`：WebView 容器；`onKeyDown` 拦截返回键并调用页面的 `window.appHandleBack()`，实现"弹层 → 空间 → 首页 → 退出"的层级导航
- `res/mipmap-*/ic_launcher.png`：应用图标（五档分辨率）

> 注意：仓库不含签名密钥。请自行生成 keystore 并妥善保管；同一签名才能覆盖安装升级。

mkdir -p ket-qua
adb root; sleep 5; adb wait-for-device; adb shell setenforce 0
adb shell settings put global hide_error_dialogs 1
adb shell am force-stop com.google.android.apps.nexuslauncher
sleep 20
adb install -g app-thu.apk
adb logcat -c
timeout 1500 python3 -u gia-lap/thu.py canh ket-qua 2>&1 | tee ket-qua/chay.log
ma=${PIPESTATUS[0]}
adb logcat -d -v time ReactNativeJS:V AndroidRuntime:E ExpoCamera:V PlasmaSeg:V '*:F' | tail -300 > ket-qua/logcat.txt
exit $ma

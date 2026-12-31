#!/usr/bin/env python3
"""Patch Capacitor's generated AndroidManifest.xml and generate SakuHarian launcher icons."""

import subprocess
from pathlib import Path


def patch_manifest() -> None:
    manifest_path = Path("android/app/src/main/AndroidManifest.xml")
    xml = manifest_path.read_text(encoding="utf-8")

    extra_perms = [
        '<uses-permission android:name="android.permission.CAMERA" />',
        '<uses-permission android:name="android.permission.RECORD_AUDIO" />',
        '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
        '<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />',
        '<uses-feature android:name="android.hardware.camera" android:required="false" />',
    ]
    missing_perms = [p for p in extra_perms if p not in xml]
    if missing_perms:
        xml = xml.replace(
            "</manifest>",
            "    " + "\n    ".join(missing_perms) + "\n</manifest>",
        )

    service_block = (
        "\n        <service\n"
        '            android:name=".SakuHarianNotifService"\n'
        '            android:label="SakuHarian Auto-Detect"\n'
        '            android:exported="true"\n'
        '            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">\n'
        "            <intent-filter>\n"
        '                <action android:name="android.service.notification.NotificationListenerService" />\n'
        "            </intent-filter>\n"
        "        </service>\n"
    )
    if "SakuHarianNotifService" not in xml:
        xml = xml.replace("</application>", service_block + "    </application>")

    receiver_block = (
        "\n        <receiver\n"
        '            android:name=".NotifActionReceiver"\n'
        '            android:exported="false" />\n'
        "        <receiver\n"
        '            android:name=".ReminderReceiver"\n'
        '            android:exported="false" />\n'
    )
    if "NotifActionReceiver" not in xml:
        xml = xml.replace("</application>", receiver_block + "    </application>")

    manifest_path.write_text(xml, encoding="utf-8")
    print("Patched AndroidManifest.xml with native NotificationListenerService & permissions.")


def resize_save(src: Path, dst: Path, px: int) -> None:
    try:
        from PIL import Image

        Image.open(src).convert("RGBA").resize((px, px), Image.LANCZOS).save(dst)
    except Exception:
        subprocess.run(
            ["convert", str(src), "-resize", f"{px}x{px}", str(dst)],
            check=True,
        )


def generate_icons() -> None:
    src_any = Path("public/pwa-512x512.png")
    src_mask = Path("public/pwa-maskable-512x512.png")
    if not src_mask.exists():
        src_mask = src_any
    res_dir = Path("android/app/src/main/res")
    sizes = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    try:
        for folder, px in sizes.items():
            out_dir = res_dir / folder
            if not out_dir.exists():
                continue
            resize_save(src_any, out_dir / "ic_launcher.png", px)
            resize_save(src_any, out_dir / "ic_launcher_round.png", px)
            resize_save(src_mask, out_dir / "ic_launcher_foreground.png", int(px * 2.25))
        print("Generated crisp SakuHarian Android launcher icons.")
    except Exception as exc:
        print("Skipping custom launcher icon resize:", exc)


if __name__ == "__main__":
    patch_manifest()
    generate_icons()

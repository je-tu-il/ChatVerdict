"""Déclare ChatVerdict dans le menu de partage d'Android."""
import sys
p = sys.argv[1]; s = open(p, encoding="utf-8").read()
types = "".join(f'<data android:mimeType="{t}" />' for t in ("text/*", "application/zip", "application/json", "application/xml"))
add = "".join(f'\n            <intent-filter><action android:name="android.intent.action.{a}" /><category android:name="android.intent.category.DEFAULT" />{types}</intent-filter>' for a in ("SEND", "SEND_MULTIPLE"))
assert s.count("</intent-filter>") == 1
open(p, "w", encoding="utf-8").write(s.replace("</intent-filter>", "</intent-filter>" + add))

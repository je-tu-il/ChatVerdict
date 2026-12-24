# Déclare ChatVerdict comme destination des fichiers .txt, .zip, .json et .xml dans la feuille de partage de l'iPhone
P="$1"; B=/usr/libexec/PlistBuddy
$B -c "Add :CFBundleDocumentTypes array" -c "Add :CFBundleDocumentTypes:0 dict" \
   -c "Add :CFBundleDocumentTypes:0:CFBundleTypeName string Conversation" \
   -c "Add :CFBundleDocumentTypes:0:CFBundleTypeRole string Viewer" \
   -c "Add :CFBundleDocumentTypes:0:LSHandlerRank string Alternate" \
   -c "Add :CFBundleDocumentTypes:0:LSItemContentTypes array" "$P"
i=0; for t in public.zip-archive com.pkware.zip-archive public.plain-text public.json public.xml; do $B -c "Add :CFBundleDocumentTypes:0:LSItemContentTypes:$i string $t" "$P"; i=$((i+1)); done
$B -c "Add :LSSupportsOpeningDocumentsInPlace bool false" "$P"
$B -c "Add :NSCameraUsageDescription string Pour photographier une conversation." "$P"

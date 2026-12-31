# Déclare ChatVerdict comme destination des fichiers .txt, .zip, .json et .xml dans la feuille de partage de l'iPhone
# Ajoute également les descriptions de permissions iOS obligatoires et la conformité cryptographie App Store
P="$1"; B=/usr/libexec/PlistBuddy
$B -c "Add :CFBundleDocumentTypes array" -c "Add :CFBundleDocumentTypes:0 dict" \
   -c "Add :CFBundleDocumentTypes:0:CFBundleTypeName string Conversation" \
   -c "Add :CFBundleDocumentTypes:0:CFBundleTypeRole string Viewer" \
   -c "Add :CFBundleDocumentTypes:0:LSHandlerRank string Alternate" \
   -c "Add :CFBundleDocumentTypes:0:LSItemContentTypes array" "$P"
i=0; for t in public.zip-archive com.pkware.zip-archive public.plain-text public.json public.xml; do $B -c "Add :CFBundleDocumentTypes:0:LSItemContentTypes:$i string $t" "$P"; i=$((i+1)); done
$B -c "Add :LSSupportsOpeningDocumentsInPlace bool false" "$P"
$B -c "Add :NSCameraUsageDescription string ChatVerdict utilise l'appareil photo uniquement pour photographier une conversation et la lire hors-ligne. / ChatVerdict uses the camera only to photograph a conversation for on-device OCR." "$P"
$B -c "Add :NSPhotoLibraryUsageDescription string ChatVerdict accède à vos photos uniquement pour lire des captures d'écran de conversation localement ou enregistrer votre carte verdict. / ChatVerdict accesses your photo library only to read conversation screenshots on-device or save your verdict card." "$P"
$B -c "Add :ITSAppUsesNonExemptEncryption bool false" "$P"

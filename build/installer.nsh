; Registers G Desktop Suite as a browser for the current user, so it can be picked for
; http/https in Settings > Apps > Default apps. Nothing changes until the user picks it there.
; The app opens Google Docs/Drive links itself and forwards every other link to Chrome/Edge.

!define GDS_PROGID "GDesktopSuiteURL"
!define GDS_CLIENT "Software\Clients\StartMenuInternet\GDesktopSuite"

!macro customInstall
  WriteRegStr HKCU "Software\Classes\${GDS_PROGID}" "" "${PRODUCT_NAME} link"
  WriteRegStr HKCU "Software\Classes\${GDS_PROGID}" "URL Protocol" ""
  WriteRegStr HKCU "Software\Classes\${GDS_PROGID}\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "Software\Classes\${GDS_PROGID}\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'

  WriteRegStr HKCU "${GDS_CLIENT}" "" "${PRODUCT_NAME}"
  WriteRegStr HKCU "${GDS_CLIENT}\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "${GDS_CLIENT}\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}"'
  WriteRegStr HKCU "${GDS_CLIENT}\Capabilities" "ApplicationName" "${PRODUCT_NAME}"
  WriteRegStr HKCU "${GDS_CLIENT}\Capabilities" "ApplicationDescription" "Opens Google Docs, Sheets, Slides and Drive links in G Desktop Suite. Other links go to your browser."
  WriteRegStr HKCU "${GDS_CLIENT}\Capabilities" "ApplicationIcon" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr HKCU "${GDS_CLIENT}\Capabilities\URLAssociations" "http" "${GDS_PROGID}"
  WriteRegStr HKCU "${GDS_CLIENT}\Capabilities\URLAssociations" "https" "${GDS_PROGID}"
  WriteRegStr HKCU "Software\RegisteredApplications" "${PRODUCT_NAME}" "${GDS_CLIENT}\Capabilities"

  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customUnInstall
  DeleteRegKey HKCU "Software\Classes\${GDS_PROGID}"
  DeleteRegKey HKCU "${GDS_CLIENT}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "${PRODUCT_NAME}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

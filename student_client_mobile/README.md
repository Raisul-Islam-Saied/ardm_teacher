# ARDM

This Expo app opens the existing student client in a React Native WebView. The
website UI, routes, authentication flow, and backend behavior remain in the
existing `student_client` project; this app does not copy or modify that code.

The app loads `https://ardm.netlify.app` by default. It requires an internet
connection and the portal to be deployed and available. When the device is
offline, ARDM shows a native connection screen and automatically reloads the
portal after internet access returns. Student records and portal pages are not
available offline. Website updates appear in the app without rebuilding it.

## Run

```powershell
npm install
Copy-Item .env.example .env
npm start
```

Scan the Expo QR code with Expo Go, or run `npm run android` with an Android
emulator. Building/running the iOS app locally requires macOS.

Web print actions are forwarded to the device's native print dialog.

To point the wrapper at a different deployed portal, set
`EXPO_PUBLIC_STUDENT_PORTAL_URL` in `.env` to its HTTPS URL before starting or
building the app. Only pages on that same host open inside the WebView; external
links are handed to the device.

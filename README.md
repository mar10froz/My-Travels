# My Travels

An Android app that keeps a history of your trips: a timeline from 2019, photos and videos, spending by category, and an animated "Wrapped" recap of each trip.

**Download:** https://mar10froz.github.io/My-Travels/

## Layout

- `app/src/main/assets/www/` is the app itself: plain HTML, CSS and JavaScript, no build step.
  - `store.js` storage (IndexedDB), `util.js` helpers, `app.js` screens and forms, `wrapped.js` the recap, `backup.js` backup and restore (an ordinary ZIP file).
  - `sample/` the sample trip. Photo and video credits are in `sample.json`.
- `app/src/main/java/` is the Android shell that shows the app and opens the photo picker.

Everything stays on the phone. The app has no internet permission.

## Try it in a browser

    cd app/src/main/assets/www && python3 -m http.server 8080

## Build

Android Studio: open the folder and run, or `gradle assembleDebug`.
Without the Android SDK: see the notes at the top of `build.sh`, which made the first APKs.

`docs/` is the download page, served by GitHub Pages. `release.sh` builds the app and updates that page.

Raise `versionCode` in `app/build.gradle.kts` for every release, and sign with the same key each time, or phones will refuse the update.

## Fonts

Barlow, Barlow Condensed, Alegreya Sans and Sriracha, SIL Open Font License.

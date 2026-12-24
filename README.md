# FocusGuard

FocusGuard is a Chrome extension that times your work in one tab. Switch tabs and the timer pauses. A reminder gives you a shortcut back. If you're watching a YouTube lecture, you can keep that video available while hiding Shorts and recommendations.

## Install locally

You'll need Chrome 120 or later. No build step is required.

1. [Download the ZIP](https://github.com/Neerajkr-jha/focusguard/archive/refs/heads/main.zip) and extract it, or clone the repository with `git clone https://github.com/Neerajkr-jha/focusguard.git`.
2. Open `chrome://extensions` in Chrome and enable **Developer mode**.
3. Click **Load unpacked** and select the folder where `manifest.json` sits alongside `README.md`. This is usually `focusguard-main` for a ZIP download or `focusguard` for a Git clone.
4. Open Chrome's Extensions menu and pin **FocusGuard** for easy access.

**Upgrading from the old folder layout?** If Chrome still points to the old nested folder, disable that copy and use **Load unpacked** to select the repository root. Verify the new copy works before removing the old one.

## Start a session

1. Open the website you want to work on.
2. Click **FocusGuard** and choose **Turn on for** the displayed site.
3. Close the popup and start working.

FocusGuard tracks **one tab at a time**. Following a link in that tab keeps the session going. Opening the same website in another tab counts as switching away.

| What you do | What happens |
| --- | --- |
| Open FocusGuard on the focus tab | Check your elapsed time, then close the popup to focus. |
| Switch to another tab | The timer pauses. Chrome shows a notification, and supported pages display a banner with a **Go back** button. |
| Switch to another app or minimize Chrome | The timer pauses until you return to the focus tab. |
| Open FocusGuard on another tab | Choose **Return to focus tab** or start a new session here. Starting a new session saves the previous session's time. |
| Turn off FocusGuard or close the focus tab | The session ends. The popup shows the last site's name, elapsed time, and end date. |

## Focus on one YouTube video

For a lecture or tutorial, open the video on `www.youtube.com` before starting a session. FocusGuard locks playback to that video. If you start on the YouTube homepage, the first video you open becomes the selected video.

While a session is active, FocusGuard hides Shorts and redirects Shorts links to the YouTube homepage. Once a video is selected, the lock applies across YouTube tabs. FocusGuard hides recommendations and end cards, disables autoplay, and blocks shortcuts for skipping to other videos.

Turn off FocusGuard to choose a different video. YouTube changes its layout regularly, so some controls may still appear.

## Privacy and permissions

FocusGuard stores the current session, the most recent completed session, and YouTube playback progress locally in Chrome. It requires no account and sends no session data to an external server.

| Permission | How FocusGuard uses it |
| --- | --- |
| Tabs | Identify the focus tab, detect switches, and return you to it. |
| Storage and alarms | Save session details and periodically check the timer. |
| Notifications | Remind you when you switch tabs. |
| Scripting and HTTP/HTTPS site access | Display and remove reminders on websites you switch to and apply YouTube controls. |
| Web navigation | Detect YouTube video changes and Shorts links. |

Chrome restricts extensions on internal pages such as `chrome://settings`, so reminders cannot appear there. FocusGuard lets you switch tabs and close the browser at any time.

## Project structure

```text
focusguard/
|-- icons/
|-- background.js
|-- manifest.json
|-- popup.css
|-- popup.html
|-- popup.js
|-- README.md
`-- youtube.js
```

## Development

The extension uses Manifest V3 and plain JavaScript, HTML, and CSS.

- [manifest.json](manifest.json) declares permissions, scripts, and the toolbar popup.
- [background.js](background.js) manages sessions, timing, alerts, and YouTube navigation.
- [popup.html](popup.html), [popup.css](popup.css), and [popup.js](popup.js) define the popup and its controls.
- [youtube.js](youtube.js) manages YouTube page elements and playback restrictions.

After editing the files, open `chrome://extensions`, click **Reload** on FocusGuard, and refresh any open YouTube tabs.

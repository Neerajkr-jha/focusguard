# FocusGuard (simple)

Open a website, click the toolbar icon, press **Turn on**. While it is on:

- The timer runs only while you are on that tab (and Chrome is focused). Switch tabs or leave Chrome and it stops; come back and it resumes.
- Switching to another tab or window pauses the timer and shows a Chrome notification plus a stronger warning banner on each newly selected web tab, including when you move between distraction tabs. The banner includes a **Go back** button.
- YouTube Shorts are hidden and /shorts/ links go back to the YouTube home page.
- On YouTube, only one video is allowed: the one you turned it on for (or the first one you open, if you turned it on from the home page). Other videos, the Next button, Shift+N / Shift+P, autoplay, end cards and recommendations are blocked.
- Open the popup on a different site to see the last site's time. Turning it on there saves the previous time as the "last site".
- Turn off from the popup (this also unlocks the video). Closing the tab turns it off.

Install: chrome://extensions, turn on Developer mode, Load unpacked, choose this folder (Chrome 120+).

Limits: an extension cannot stop you switching tabs, closing tabs or disabling itself, so it stops the timer and alerts instead. Video blocking is for YouTube only. YouTube changes its page often, so hiding is best-effort; redirects back to your video are the backstop.

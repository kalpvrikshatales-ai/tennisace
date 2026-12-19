# TennisAce — Google Play listing (ready to paste)

## Basics
- **App name (max 30):** TennisAce: Tennis Partners
- **Package name:** live.tennisace.app  (choose once; it can never change)
- **Category:** Sports  (tags: Social, Community)
- **Default language:** English (India) — add English (UK/US) with the same text later
- **Contact email:** (use your support address)
- **Website:** https://www.tennisace.live
- **Privacy policy URL:** https://www.tennisace.live/privacy
- **Account deletion URL (required):** https://www.tennisace.live/delete-account

## Short description (max 80)
Find tennis partners & coaches near you. Share your game. Play more.

## Full description (max 4000)
Tennis is better together.

TennisAce helps you find tennis partners and coaches near you — and see how they play before you meet. Whether you want a regular hitting partner, a practice match, a doubles team or a coach, start here.

FIND PEOPLE TO PLAY WITH
• Browse players and coaches in your city, filtered by level, surface and availability
• Send a hitting invite — chat opens once they accept
• Post or join play requests: singles, doubles, hitting sessions

SHARE YOUR GAME
• Add photos and short videos of your tennis to your profile
• Follow players you like and see who follows you
• Show your level, favourite surface, play style and when you're free

BUILD YOUR CITY'S TENNIS COMMUNITY
• City communities — live in Bangalore, Dubai and Barcelona, growing
• Not in your city yet? Join the waitlist and we'll tell you when we arrive

STAY SAFE
• Report or block anyone from their profile
• Your phone number and exact location are never shown publicly
• Delete your account and all your data any time, inside the app or at tennisace.live/delete-account

STAY IN THE LOOP
• Notifications when someone invites you, accepts your invite, follows you or messages you

TennisAce is free to use for now.

Keywords this text covers: tennis partner, find a tennis partner near me, tennis hitting partner, tennis coach, tennis community, play tennis, tennis players near me.

## Graphics (in this folder)
- App icon 512×512: icon-512.png
- Feature graphic 1024×500: feature-graphic-1024x500.png
- Phone screenshots (1080×1920): screenshots/01-home.png is ready.
  02-discover.png and 03-community.png currently show EMPTY states ("0 founding members") —
  retake them once there are real profiles (re-run the screenshot script), then upload 4–8 screenshots.

## Content rating (IARC questionnaire answers)
- Category: Social networking / Communication
- User-generated content: YES (profiles, photos, videos, chat)
- Users can interact/chat: YES;  share location: NO (city only);  share personal info: YES (name, optional phone shared after accept)
- Violence / sexual content / gambling / drugs: NO
- Moderation: reports + block + account deletion are in the app
- Expect a Teen-type rating.

## Target audience
- Select **18+** (simplest; avoids the Families/children policies). The privacy policy says the service is not for under-16s.

## Data safety form (what to declare)
Collected:
- Personal info: name, email address, phone number (optional)
- Location: approximate location (city and country typed by the user — not GPS)
- Photos and videos (user uploads); Messages (in-app chat); Other user-generated content (bio)
- App activity: follows, invites, play requests
- Device/other IDs: push notification token (if the user enables notifications)
Purposes: app functionality, account management, communications (notifications). Not for advertising.
Shared with third parties: no sale of data. Service providers only (Supabase hosting/storage, Resend email, Vercel hosting).
Security: data encrypted in transit: YES.  Users can request deletion: YES (link above).

## Release notes (first version)
First release: find tennis partners and coaches near you, share photos and videos of your game, chat after an invite is accepted.

## Build the Android app (free, no coding)
1. Go to https://www.pwabuilder.com and enter https://www.tennisace.live
2. Click "Package for stores" → Android → use package ID live.tennisace.app
   (keep "Signing key: create new" and DOWNLOAD the zip; it contains the signing key and its password — back it up safely, you need it for every update)
3. Upload the .aab from the zip to Play Console (Production or Internal testing).
4. In Play Console → App integrity → copy the SHA-256 certificate fingerprint of the *app signing key*
   and give it to Claude — it goes into https://www.tennisace.live/.well-known/assetlinks.json,
   which removes the browser address bar inside the app.

# Money tracker setup

The website signs in to kmimoneytracker@gmail.com with Google and reads bank emails (read-only).
Google requires each website to have its own free **client ID**. You do this once.

## 1. Create the client ID (sign in as kmimoneytracker@gmail.com)

1. Open https://console.cloud.google.com/projectcreate and create a project named Money tracker.
2. Open https://console.cloud.google.com/apis/library/gmail.googleapis.com and press **Enable**.
3. Open https://console.cloud.google.com/auth/overview, press **Get started**, enter the app name and your email, and choose **External**.
4. Open **Audience**. Under **Test users**, add kmimoneytracker@gmail.com.
5. Open https://console.cloud.google.com/auth/clients, press **Create client**, choose **Web application**.
6. Under **Authorized JavaScript origins** add `https://karthimi.github.io` (and `http://localhost`, `http://localhost:8080` to run it on your computer).
7. Press **Create**, copy the client ID and paste it into `config.js`. You do not need the client secret; never put it in these files.
   Visitors never see or type the client ID; they only see **Sign in with Google**.

## Add to your phone's home screen

- **iPhone:** open the site in Safari, tap **Share**, then **Add to Home Screen**. Turn **Open as Web App** off, then tap **Add**.
- **Android:** open the site in Chrome, tap the three dots, then **Add to Home screen** or **Install app**.

## Sync savings between devices

Open https://console.cloud.google.com/apis/library/drive.googleapis.com and press **Enable**. Then on the
Savings tab press **Sync with my Google account** and tick the Drive box. The app can only see its own
hidden folder, not your other Drive files.

## 2. Run it on your Windows computer

1. Install Node.js from https://nodejs.org if you don't have it.
2. Unzip the folder and double-click **start.bat**. The site opens at http://localhost:8080.
3. Press **Sign in with Google**.
4. Google warns that the app is not verified. This is your own app, so choose **Continue**.

## Good to know

- Emails sync by themselves after sign-in and every 5 minutes while the page is open.
- A Google sign-in lasts about an hour. After that, press Sign in once.
- While the project is in Testing, Google asks for permission again every 7 days.
- Emails and payment edits stay in this browser. Sign out removes the saved emails.

## Shareable link (GitHub Pages)

1. In the repository, open **Settings**, then **Pages**.
2. Under **Source** choose **Deploy from a branch**, branch **main**, folder **/ (root)**, and Save.
3. The site appears at https://karthimi.github.io/money-tracker/

On a free GitHub plan, Pages needs the repository to be **public**. The files hold no emails or
money details, but they do show the Gmail address in `config.js`. Anyone can open the link,
but only your test user can sign in and see your money.

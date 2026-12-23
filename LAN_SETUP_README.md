# THULIR – Same-Wi-Fi setup

## Requirements

- Start MySQL/XAMPP and make sure the existing THULIR database is available.
- Extract the project ZIP on the Windows computer.
- Keep the existing `.env` files and database name unchanged.
- Allow Node.js through Windows Defender Firewall on **Private networks**.

## First-time dependency setup

After extracting the ZIP, install dependencies once in each project folder (skip this step if dependencies are already installed in that extracted folder):

```powershell
cd backend
npm install
cd ..\user-website
npm install
cd ..\admin-panel
npm install
cd ..\seller-panel
npm install
```

Return to the project root before opening the four service terminals below.

## Start the four services

Open four separate VS Code terminals. Run one service in each terminal, from the extracted THULIR project folder.

**Terminal 1 – Backend**

```powershell
cd backend
npm start
```

**Terminal 2 – User Website**

```powershell
cd user-website
npm start
```

**Terminal 3 – Admin Panel**

```powershell
cd admin-panel
npm start
```

**Terminal 4 – Seller Panel**

```powershell
cd seller-panel
npm start
```

Keep one process per service. If a terminal reports that a port is already in use, stop the earlier instance of that same THULIR service with `Ctrl+C` before starting another. The expected ports are backend `4000`, website `3000`, Admin `3001`, Seller `3002`.

## Open on the Windows computer

- User Website: `http://localhost:3000`
- Admin: `http://localhost:3001`
- Seller: `http://localhost:3002`

## Open on a phone on the same Wi-Fi

1. On Windows, run `ipconfig` and find the Wi-Fi adapter's **IPv4 Address**.
2. On the phone, connected to the same Wi-Fi network, open:
   - `http://YOUR-IP:3000` – User Website
   - `http://YOUR-IP:3001` – Admin Panel
   - `http://YOUR-IP:3002` – Seller Panel
3. Replace `YOUR-IP` with the Windows computer's current IPv4 address.

The development frontend resolves the API against the hostname used to open the site, and the backend development CORS policy permits private-LAN origins on these frontend ports. If the phone cannot connect, verify both devices are on the same non-guest Wi-Fi, Windows Firewall allows Node.js on Private networks, and all four terminals remain running.


## Seller policy acceptance troubleshooting
After extracting a new THULIR package, stop the old backend terminal with `Ctrl+C` and start `backend/server.js` from the newly extracted folder. Open `http://localhost:4000/health`; the updated backend returns `sellerPolicyAcceptance: "onboarding-token-v1"`. The Join Us policy page uses the email-verified onboarding token and must not require a normal seller login. If the health marker is missing, an older backend process is still answering on port 4000.


## Seller deletion and OTP sign-in update
After extracting the updated package, stop the old backend terminal with `Ctrl+C` and restart `backend` using `npm start`. Open `http://localhost:4000/health` and confirm the response includes:
- `sellerDeletion: "archive-v1"`
- `otpLogin: "legacy-contact-v1"`

If either marker is missing, an older backend process or older project folder is still running. The updated Admin delete action removes any seller account and catalogue while preserving historical orders and financial records. Buyer and seller OTP login will send to the registered contact even if an older verification flag was never set.

### If Admin still says only rejected sellers can be deleted
The Admin Panel now checks the backend `/health` response when it opens. If the deletion marker is missing, it displays an **Older backend detected** warning and prevents the outdated API from returning the misleading rejected-only message.

The Admin Panel on port `3001` and the API on port `4000` are separate processes. Restarting only the Admin Panel is not enough. Stop the old API process with `Ctrl+C` in its backend terminal. If that terminal is no longer open and port `4000` is still occupied, open PowerShell and run:

```powershell
netstat -ano | findstr :4000
```

Find the `LISTENING` row and note the final PID number, then stop only that process:

```powershell
taskkill /PID <PID> /F
```

Open a new terminal in this extracted project folder and run:

```powershell
cd backend
npm start
```

Keep that terminal running. Open `http://localhost:4000/health` in the browser. It must show `"sellerDeletion":"archive-v1"`. Then refresh `http://localhost:3001`. The warning will disappear when the Admin Panel detects the updated API.


## Admin Panel blank page fix
The Admin Panel now includes the missing React state used by the backend compatibility warning. If this is the first run from a newly extracted folder, install dependencies in `admin-panel` before starting it:

```powershell
cd admin-panel
npm install
npm start
```

Then open `http://localhost:3001`. Keep the backend running separately on port `4000`.

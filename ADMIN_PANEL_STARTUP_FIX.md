# Admin Panel startup fix

The Admin Panel previously crashed during its first React render because `Root` referenced `backendCompatibility` and `setBackendCompatibility` without declaring the React state. This caused a blank page at `http://localhost:3001`.

The state is now declared in `admin-panel/src/core.jsx` and initialized to an empty string. The backend compatibility banner can now render normally, and the Admin Panel can continue loading its dashboard/login view.

## Start Admin Panel

From the extracted project folder, open a terminal and run:

```powershell
cd admin-panel
npm install
npm start
```

Open `http://localhost:3001`. Keep the backend terminal running separately on port `4000`.

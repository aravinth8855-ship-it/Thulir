// Only a new authenticated session should replace a stale bookmarked panel route.
export function enterAdminHome(role, action, navigation = window.history) {
  if (role === "admin" && (action === "login" || action === "otp-login")) {
    navigation.replaceState(null, "", "#page=Overview");
  }
}

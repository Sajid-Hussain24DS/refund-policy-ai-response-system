# Test Plan: Auth System

## 1. Feature scope
Validate user and admin identity flows, Route separation, and Role-based security within the application via Firebase.

## 2. Test Cases (Step-by-step)
- [ ] **Test Case 3.1:** Unauthorized users cannot access the Admin Dashboard.
  - **Step 1:** Attempt to load the Admin Dashboard route as a standard user.
  - **Step 2:** Ensure dashboard component blocks load or redirects.
- [ ] **Test Case 3.2:** Only authenticated admins see the Admin actions in the routing/navigation.
  - **Step 1:** Log in with Admin Firebase rules.
  - **Step 2:** Validate 'Admin Panel' visible. Log out and ensure standard user does not see it.

## 3. Expected Results
- Unauthorized accounts have strictly restricted visibility and interaction capabilities.
- Admin users seamlessly load privileged route controls.

## 4. Failure Scenarios
- Privileged operations leaking into public/standard component render maps.
- Session persistence fails upon tab refresh.

## 5. Integration Checks
- Firebase Identity context verification cross-platform.

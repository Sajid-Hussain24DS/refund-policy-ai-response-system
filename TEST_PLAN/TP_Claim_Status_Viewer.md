# Test Plan: My Claims Feed

## 1. Feature scope
Validate the My Claims Feed view so that it accurately fetches data from Airtable but successfully isolates/filters records client-side ensuring users only see their own claims (`Created_By`), including Search, Status filtering, pagination (if applicable), and LIVE SYNC updates.

## 2. Test Cases (Step-by-step)
- [ ] **Test Case 1.1:** Data Ownership / Filtering.
  - **Step 1:** Log in and navigate to the My Claims / Status tab.
  - **Step 2:** Ensure only claims matching the user's exact account `email` are mapped into the cards. All other users' claims should be entirely hidden.
- [ ] **Test Case 1.2:** Menu RBAC enforcement.
  - **Step 1:** While logged in as a normal user, verify the sidebar navigation ONLY displays "Create Claim" and "My Claims". Manually verify that options like Admin, Analytics, and Users are hidden.
- [ ] **Test Case 1.2:** Search and Filter Capabilities.
  - **Step 1:** Enter a keyword into the top Search bar.
  - **Step 2:** Validate the card list filters accordingly to keyword match in `Input` or `Output` or `SNO`.
  - **Step 3:** Change the status dropdown from 'All' to 'Pending' and verify list updates accordingly.
- [ ] **Test Case 1.3:** Timeline and Status Tracking.
  - **Step 1:** Validate a claim configured as 'Pending' highlights the top node (Received) and pulses the second.
  - **Step 2:** Validate 'Approved', 'Rejected', or 'Under Review' status mapping respectively to matching timeline node states and colors (e.g., Rejected goes RED).
- [ ] **Test Case 1.4:** Formatted Markdown Outputs and Accordion.
  - **Step 1:** Validate `react-markdown` parses AI structural output into clean HTML formats in the card grid.
  - **Step 2:** Ensure cards load compactly with `line-clamp-3` shortening the texts.
  - **Step 3:** Click "View Full Details" and ensure it smoothly expands to reveal the full Progress Timeline and un-truncated resolution.
- [ ] **Test Case 1.5:** Live Sync Indicator.
  - **Step 1:** Ensure the "LIVE SYNC" header pulses on short intervals indicating records successfully retrieved directly from Airtable every ~5 seconds.

## 3. Expected Results
- Cards display exactly: Claim ID, Input, Output, Status, Output_Timestamp, and Created By.
- Claims accurately isolate down to an individual user's view properly without leaking other records.
- Status filters behave accurately according to exact strings.

## 4. Failure Scenarios
- Missing `Created_By` parameter blocks users who assume it would fallback securely (Falls back to Sajid Hussain smoothly).

## 5. Integration Checks
- Verifies Airtable backend sends raw results while frontend filters robustly.

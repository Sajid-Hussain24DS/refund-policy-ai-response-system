# Test Plan: Admin Panel

## 1. Feature scope
Validate the Admin Panel, including dashboard access, KPI cards, status filters (Pending, Approved, Rejected, Under Review), inline status editing, pagination controls, and content management forms using `react-hook-form`.

## 2. Test Cases (Step-by-step)
- [ ] **Test Case 1.1:** Submitting a draft via Admin UI triggers an HTTP POST/creation request.
  - **Step 1:** Complete form inputs (e.g., Title, Content) and submit draft.
  - **Step 2:** Observe `react-hook-form` catching required fields before backend transmission.
  - **Step 3:** Observe submission state and backend propagation on valid inputs.
- [ ] **Test Case 1.2:** KPI Cards and Filtering.
  - **Step 1:** Load the Admin panel and verify Total, Pending, Approved, and Rejected counts are accurate based on the displayed data.
  - **Step 2:** Change the status dropdown from "All" to "Under Review", ensuring the table only shows those records.
- [ ] **Test Case 1.3:** Pagination Controls.
  - **Step 1:** Assuming more than 10 records exist, verify the footer shows "Showing 1 to 10".
  - **Step 2:** Click 'Next' and ensure records 11-20 are displayed. Click 'Previous' to go back.
- [ ] **Test Case 1.4:** Inline status dropown.
  - **Step 1:** Click the inline dropdown for the status of a Pending record.
  - **Step 2:** Change it to 'Approved'.
  - **Step 3:** Observe the status update to Approved and the API is triggered to update the record.
- [ ] **Test Case 1.5:** Live Sync Indicator.
  - **Step 1:** Look at the top right of the dashboard.
  - **Step 2:** Verify the Live Sync text correctly captures the last sync timestamp and the green dot pulses rhythmically.
- [ ] **Test Case 1.6:** AI Decision Engine JSON Formatting.
  - **Step 1:** Create or edit a claim in the Airtable backend or via external tool so the `Output` column reads valid JSON containing AI parameters.
  - **Step 2:** Reload the Admin Panel. Identify the record in the table. Verify the inline Output renderer cleanly collapses it into `[AI] {Recommendation}`.
  - **Step 3:** Open the "Claim Status View" or Admin edit view and check how the Output displays. Verify the premium AI presentation block renders.

## 3. Expected Results
- Form submit completes and clears correctly via `react-hook-form` resets, updating the status.
- KPI metrics sync properly with loaded array state.
- Pagination truncates lists properly mapping items per page cleanly on 10 boundaries.
- Live sync functions and refreshes table smoothly without aggressive loading states.
- The UI perfectly interprets auto-generated backend JSON in the `Output` field, converting raw configuration text into the styled `AIDecisionViewer` component natively.

## 4. Failure Scenarios
- Required field validation bypass.
- Form hangs indefinitely on submit without timeout or failure notice.
- Filter criteria returning an empty set does not show empty state.
- Live sync fails silently without catching an error.

## 5. Integration Checks
- Verifies Firebase Auth states (Admin check).
- Tests Airtable payload structure matching.

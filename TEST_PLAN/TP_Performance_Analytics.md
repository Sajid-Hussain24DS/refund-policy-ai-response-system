# Test Plan: Performance Analytics

## 1. Feature scope
Validate the Performance Analytics Dashboard functionality spanning KPI summary aggregators, daily activity bar charts, dynamic category mapping in the pie chart, and the recent activity mini-feed. Restricted exclusively to Admins.

## 2. Test Cases (Step-by-step)
- [ ] **Test Case 1.1:** Role-based Access & UI Rendering.
  - **Step 1:** Log in as a User. Verify "Performance Analytics" is NOT in the sidebar.
  - **Step 2:** Log in as an Admin. Verify the sidebar contains the new icon and clicking it navigates to the Analytics view.
- [ ] **Test Case 1.2:** KPI Summary Accuracy.
  - **Step 1:** Note the counts generated in the top cards (Pending, Approved, Rejected, Reviewing).
  - **Step 2:** Cross-reference these sizes against the raw data visible in the Admin Dashboard table. They must match exactly.
- [ ] **Test Case 1.3:** Data Visualizations (Charts).
  - **Step 1:** Hover over a bar on the "Claim Volumes & Activity" chart. Ensure the Tooltip displays rounded edges and accurately renders the claim count. Toggle the buttons on the chart between "Weekly", "Monthly", and "Yearly" to verify the layout smoothly changes between sets.
  - **Step 2:** Hover over the "Category Distribution" donut chart. Ensure the inner label prominently calculates Total Claims, while outer segments represent all 8 major categories accurately according to the bottom legend matrix.
- [ ] **Test Case 1.4:** Recent Activity Feed.
  - **Step 1:** Navigate to the 'Recent Claims Activity' block at the bottom of the dashboard.
  - **Step 2:** Validate that exactly the latest 5 records load and render with mapped status icon highlights.
  - **Step 3:** Introduce a new record manually from the User Feed side. Switch back to Analytics and check if the miniature sync indicator pulses and updates the top feed record within 5 seconds.

## 3. Expected Results
- Charts scale correctly on variable screen sizes preserving aspect ratios via `ResponsiveContainer`.
- Categorization logic safely parses unstructured inputs and falls back to deterministic random mapping on `SNO` without breaking the page.
- Auth routing maintains a robust seal blocking non-admin navigation.

## 4. Failure Scenarios
- Missing Airtable timestamps break sorting logic or throw NaN errors across Recharts structures.
- Invalid categories cause pie chart colors to map identically making it impossible to differentiate segments.

## 5. Integration Checks
- Verifies Recharts logic operates harmoniously alongside Airtable API structures mapping to component states flawlessly.

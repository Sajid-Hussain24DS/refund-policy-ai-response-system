# Test Plan: Blog Reader View

## 1. Feature scope
Validate the public or authenticated blog reader interface, including dynamic rendering of tags, UI responsiveness, and badges.

## 2. Test Cases (Step-by-step)
- [ ] **Test Case 2.1:** Blogs pull successfully from Airtable and render in UI.
  - **Step 1:** Access Blog Reader interface.
  - **Step 2:** Verify list is populated and readable.
- [ ] **Test Case 2.2:** Verify responsiveness on mobile views.
  - **Step 1:** Simulate a mobile viewing dimension (viewport width < 768px).
  - **Step 2:** Ensure Hamburger menu exists and viewport readability is maintained.
- [ ] **Test Case 2.3:** AI-generated badges ("vibe" tags) map to correct visual color states.
  - **Step 1:** Observe tags on existing entries.
  - **Step 2:** Validate color mappings to badge text.

## 3. Expected Results
- Dynamic content fully propagates into UI via mapping.
- Viewport handles mobile breakpoints without visual overlaps.
- Badges reflect proper thematic colors correctly instead of default gray.

## 4. Failure Scenarios
- Long content overflows bounding boxes rather than breaking/truncating.
- Layout breaks upon window resize.

## 5. Integration Checks
- Airtable Integration data mapping.

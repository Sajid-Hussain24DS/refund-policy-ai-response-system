# Test Plan: Claim Creator

## 1. Feature scope
Validate the Claim Creator UI, including `react-hook-form` validation rules, dropdowns for Complaint Type, Refund Type, Order ID, Claim Date, Delivery Date (with icons), structured text input, and Gemini Assist auto-population.

## 2. Test Cases (Step-by-step)
- [ ] **Test Case 1.1:** Gemini Assist auto-formatting.
  - **Step 1:** Enter unstructured text in Complaint Data field, and also fill out Complaint Type, Refund Type, Delivery Date, Claim Date, and Order ID.
  - **Step 2:** Click 'Gemini Assist' button.
  - **Step 3:** Ensure the unstructured text is replaced with a formatted structured sentence (e.g. "Order #PK-55290 delivered on...").
- [ ] **Test Case 1.2:** Claim submission bundles data correctly.
  - **Step 1:** Fill out all required fields: Order ID, Claim Date, Delivery Date, Refund Type, Complaint Type, and textarea input. Apply Gemini Assist to format the textarea.
  - **Step 2:** Click submit.
  - **Step 3:** Ensure Airtable receives ONLY the exact Gemini-formatted sentence in the Input column without other prepended field values.
- [ ] **Test Case 1.3:** Date Picker & Form Validation Constraints.
  - **Step 1:** Attempt to select a future date for Claim Date or Delivery Date.
  - **Step 2:** Attempt to enter invalid characters in Order ID or leave mandatory fields empty.
  - **Step 3:** Ensure the `react-hook-form` error messages appear accurately beneath fields and prevent form submission.

## 3. Expected Results
- Gemini API interprets string context to update the textarea cleanly.
- Form submissions carry only the final formatted sentence to Airtable accurately, dropping the raw form values from the payload.
- Real-time or submit-time validation explicitly shows missing fields or invalid format.

## 4. Failure Scenarios
- Gemini returning empty text.
- Form bypassed validation through unknown bugs.

## 5. Integration Checks
- Gemini GenAI model latency and mapping.
- Airtable POST endpoint structure combinations.

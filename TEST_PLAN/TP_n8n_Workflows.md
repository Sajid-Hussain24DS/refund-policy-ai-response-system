# Test Plan: n8n Workflows

## 1. Feature scope
Validate background AI processing, execution latency constraints, and payload hook transitions via webhook triggers.

## 2. Test Cases (Step-by-step)
- [ ] **Test Case 4.1:** Verify n8n Webhook formatting from frontend.
  - **Step 1:** Issue draft via frontend interface.
  - **Step 2:** Ensure payload formatting translates cleanly to expected n8n JSON headers.
- [ ] **Test Case 4.2:** What happens if n8n times out while Gemini/Groq is processing?
  - **Step 1:** Force processing limit or extended response simulation.
  - **Step 2:** Check frontend for pending indicator vs infinite loop or hard crash.

## 3. Expected Results
- Application triggers cleanly off n8n.
- Loading states map directly to processing latency without dropping requests completely.

## 4. Failure Scenarios
- Webhook JSON mismatches preventing initiation.
- Lack of pending indicator on UI while waiting for deep Groq/Gemini response.

## 5. Integration Checks
- n8n / AI Processing nodes / Webhooks mappings.

# Product Requirements Document: Claim Creator

- Feature Name: Structured Claim Creator with Gemini Assist
- Purpose: Provide users with structured options (Complaint Type, Refund Type, Order ID, Claim Date, Delivery Date) and an AI button to automatically format raw frustration text into a specific structured sentence format.
- UI Impact: Refactored forms to use `react-hook-form` for better state management. Upgraded inputs for Claim Date and Delivery Date to use a responsive, production-grade datepicker with maximum date limits and integrated custom Calendar icons. Removed "Main Resolution Category" block. Removed "Structured Output" block and Simple Input field to simplify UI. The AI assist now formats data directly in the raw complaint input rather than mapping to individual selects.
- Data Flow (Airtable / n8n / Firebase): Only the exact Gemini-formatted sentence from the raw complaint field is sent to Airtable's Input column. The dropdown state values are purely used as context for the AI prompt and are not prepended to the final payload. Claim submittal explicitly commits `user.email` into the `Created_By` column to support secure record identification.
- Security Considerations: Validates Gemini API Key at runtime. Form validation is rigorously applied using `react-hook-form` rules.
- User Role Impact (Admin/User): Exclusively available to standard Users submitting claims.
- Dependencies: `@google/genai`, Airtable POST API, `react-hook-form`.
- Notes: Simplifies UX by removing redundant input fields while retaining AI capability for the main complaint block and extending direct date entry capabilities.

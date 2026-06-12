# Product Requirements Document: My Claims Feed

- Feature Name: My Claims Feed (User Facing)
- Purpose: Provide users with a centralized, secure dashboard to track the status of their OWN submitted refund claims and view detailed resolutions.
- UI Impact: Redesigned the card layout into a premium, compact horizontal grid feed. Reduced long vertical stretching by implementing a 2-column inline preview of Input and Output restricted by a `line-clamp-3`. Added a "View Full Details" expandable accordion to reveal the full Progress Timeline and un-truncated AI responses. Kept Claim ID, Status, and creation details visible at the top. Included 'LIVE SYNC' indicator and search/filters on top.
- Data Flow (Airtable / n8n / Firebase): AirTable records are fetched using live-sync short-polling (every 5 seconds) and filtered securely client-side to strictly map to the authenticated user's email address matching the `Created_By` column.
- Security Considerations: Tightened visibility so individual users ONLY see their own claim history (tied to `Created_By` column storing user email), restoring data privacy isolation to the User Feed context. Let Airtable RBAC remain consistent.
- User Role Impact (Admin/User): Accessible to all authenticated users, revealing their isolated claim histories.
- Dependencies: Airtable GET API, `react-markdown`.
- Notes: Improved UI with a Stripe/Linear/Notion inspired aesthetic using soft shadows, rounded corners, and exact requested data fields.

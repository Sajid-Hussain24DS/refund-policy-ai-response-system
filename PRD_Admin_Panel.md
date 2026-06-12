# Product Requirements Document: Admin Panel

- Feature Name: Admin Panel Premium Dashboard Update & AI Decision Engine
- Purpose: Provide a premium enterprise dashboard layout for admins. Include an AI Decision Engine backend integration to automatically assist admins in making optimized resolution choices and display them securely in the Output fields.
- UI Impact: Added top-level KPI cards (Total Claims, Pending, Approved, Rejected). Replaced static status with inline dropdowns in table rows. When backend AI workflows populate Output JSON string, the UI intelligently catches this format and mounts premium AI Decision cards (Displaying Recommendation, Reasoning, Policy Tags, and Confidence Level) in the claim viewers, bypassing standard markdown format.
- Data Flow (Airtable / n8n / Firebase): Updates and creates are funneled through `react-hook-form` and direct row state changes. The true AI Decision Engine runs on the backend matching n8n logic upon claim creation/update, parsing the Output field autonomously.
- Security Considerations: Retains existing role checks (isAdmin visibility). Zero AI API Keys exposed on the frontend since decision processing is offloaded completely to backend systems.
- User Role Impact (Admin/User): Exclusively available to users meeting the isAdmin condition. Admins now have augmented decision support.
- Dependencies: Lucide React icons, Airtable APIs, `react-hook-form`.
- Notes: Provides a 'Stripe / Linear / Notion' vibe. Manual API hook removed in favor of fully decoupled backend architecture handling Output field overwrites automatically per request.

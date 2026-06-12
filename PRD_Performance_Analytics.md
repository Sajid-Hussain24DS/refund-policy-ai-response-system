# Product Requirements Document: Performance Analytics

- Feature Name: Admin Performance Analytics Dashboard
- Purpose: Provide Admin users with a premium, SaaS-style analytical overview of system performance, claim lifecycles, and category distributions.
- UI Impact: Improved the analytics screen with a strong SaaS design (similar to Stripe/Linear). Category Distribution now shows an 8-item robust Donut chart with an inner KPI label and a clean grid legend. The activity graph has been upgraded to a `ComposedChart` showing a trend area line combined with bars, and includes an interactive toggle to switch between Weekly, Monthly, and Yearly views.
- Data Flow (Airtable / n8n / Firebase): Pulls from Airtable on the existing 5-second polling cycle. Derives daily, weekly, and monthly data aggregates directly from real data points. Matches real text using keywords against 8 fixed semantic categories.
- Security Considerations: Inherits global 'isAdmin' boolean logic, ensuring standard users cannot access analytical charts reflecting PII or global patterns.
- User Role Impact (Admin/User): Accessible exclusively to Admins. Normal users do not see the sidebar tab.
- Dependencies: `recharts`, Lucide React icons, Airtable GET API.
- Notes: Emphasizes a production-ready presentation quality with refined shadows (`#f1f5f9`), smooth area gradients, professional categorical spacing, and 100% strict adherence to rendering absolute live data (displaying zeroed items accurately if data is sparse, with no synthetic filling).

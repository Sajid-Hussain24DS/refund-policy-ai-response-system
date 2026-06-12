# Product Requirements Document (PRD)
**Project:** Vibe Code Blog + AI Automation System
**Status:** Initial Draft
**Date:** 2026-05-05

## 1. Overview
A production-grade "Vibe Code Blog + AI Automation System" using Google AI Studio (Frontend + Logic), Airtable (Database), n8n (Backend Automation), and Gemini/Groq (AI processing).

## 2. Tech Stack
- **Frontend:** React, Vite, Tailwind CSS, TypeScript
- **Database:** Airtable
- **Automation / Backend:** n8n
- **AI Processing:** Gemini / Groq models
- **Authentication:** Firebase Auth

## 3. Core Features
### 3.1 Admin Panel
- Secure login and identity verification.
- Content ingestion interface for drafting blog posts.
- Trigger mechanisms for n8n AI automations (e.g., summarize, tag, generate vibe headers).
- Live preview of draft status.

### 3.2 Blog Reader UI
- Public or authenticated reader feed.
- Dynamic tags, AI-generated summaries, and "vibe" indicators.
- Responsive, modern design (Slate & Indigo palette).

### 3.3 AI Automation System
- n8n webhooks linking the Airtable database and Frontend.
- Automated AI processing of draft submissions (enrichment, categorization, SEO tagging).

## 4. Current State Tracker
- **Phase 1:** App is configured with Firebase Auth, a base Airtable connection (Refund Portal), and a unified Modern SaaS Design System (global standardized border-radius, cohesive typography, centralized layout structure, and sidebar navigation).

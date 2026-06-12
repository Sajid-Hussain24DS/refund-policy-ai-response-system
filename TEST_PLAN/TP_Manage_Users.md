# Test Plan: Manage Users

- Feature scope: Manage Users Dashboard for full CRUD operations (Create, Read, Update, Delete) hooked up directly into the Airtable database.

- Test Cases (Step-by-step):
  1. Login & Rendering: Log in as Admin. Navigate to 'Manage Users'. Ensure user lists populate from Airtable.
  2. Search & Filter: Filter via role dropdown and search via text input. 
  3. Create User: Click 'Add User'. Fill form with valid details. Click 'Create User'.
  4. Duplicate Form Error: Try to 'Add User' with an email that is already listed.
  5. Edit User: Click the Edit icon on an existing user row. Change status/role, and click 'Save Changes'.
  6. Delete User: Click the Trash icon on a specific user row. Press 'Delete' within the confirmation modal.

- Expected Results:
  1. The user list correctly polls Airtable via the `fetchSystemUsers` API and binds into state.
  2. The table limits the visibility properly. 
  3. A new row immediately populates after `createSystemUser` API responds successfully.
  4. An error text is bound to the form and it prevents submission.
  5. The row changes values instantly and a backend update runs successfully via `updateSystemUser`.
  6. The row is purged simultaneously from Airtable (`deleteSystemUser`) and the local interface.

- Failure Scenarios:
  1. Airtable failure during edit/create prompts standard JS alert/log to check connection.
  2. Non-admins cannot execute the fetch because the UI route restricts their session.
  3. Clicking "Cancel" on Modals successfully closes without uncommitted data changes.

- Integration Checks:
  1. All 4 operations strictly bind to the defined Vite environmental variables parsing the user table (`VITE_AIRTABLE_USERS_TABLE_ID`).

# MemoryWeaver Testing Rules

## Test Account

When browser testing, debugging, or manually verifying the MemoryWeaver application:

- Always use the dedicated MemoryWeaver test account configured through environment variables.
- Never use the developer's personal MemoryWeaver account.
- Never create a new account unless explicitly instructed.
- Never modify, delete, reset, or otherwise damage the test account's data unless explicitly required by the task.
- Never expose authentication secrets in responses, screenshots, logs, commits, documentation, or generated files.

The test account credentials must be obtained from:

TEST_USER_EMAIL
TEST_USER_PASSWORD

These values must come from the project's local environment configuration.

Never hard-code the actual credentials into this rule.

## Browser Authentication Workflow

When browser testing requires authentication:

1. Open the MemoryWeaver application.
2. Check whether an authenticated session already exists.
3. If not authenticated, navigate to the MemoryWeaver login page.
4. Use TEST_USER_EMAIL from the environment.
5. Use TEST_USER_PASSWORD from the environment.
6. Continue testing using that existing test account.

If the credentials are unavailable or invalid:
- Do not guess credentials.
- Do not create another account.
- Report the problem clearly.

## Safety

Never:
- print the password
- expose credentials in screenshots
- commit .env files
- hard-code credentials into React/frontend code
- hard-code credentials into backend source code
- put secrets into this rule file
- put secrets into AGENTS.md
- put secrets into documentation

## Project Testing Principle

When a task requires browser verification, prefer the dedicated MemoryWeaver test account so that testing is isolated from real user data.

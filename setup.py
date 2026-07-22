import os

folders = [
    "src/components",
    "src/pages",
    "src/styles",
    "src/services",
    "src/utils",
]

files = [
    # Components
    "src/components/Navbar.jsx",
    "src/components/Footer.jsx",
    "src/components/Button.jsx",
    "src/components/Input.jsx",
    "src/components/PasswordInput.jsx",
    "src/components/FeatureCard.jsx",

    # Pages
    "src/pages/LandingPage.jsx",
    "src/pages/LoginPage.jsx",
    "src/pages/SignupPage.jsx",
    "src/pages/ForgotPasswordPage.jsx",
    "src/pages/DashboardPage.jsx",

    # Styles
    "src/styles/global.css",

    # API / Services
    "src/services/api.js",

    # Utilities
    "src/utils/validators.js",
]


print("\nCreating MemoryWeaver structure...\n")

# Create folders
for folder in folders:
    os.makedirs(folder, exist_ok=True)
    print(f"[DIR]  {folder}")

print()

# Create files
for file_path in files:
    if not os.path.exists(file_path):
        with open(file_path, "w", encoding="utf-8"):
            pass

        print(f"[FILE] {file_path}")
    else:
        print(f"[SKIP] {file_path}")


# -----------------------------------
# .env
# -----------------------------------

if not os.path.exists(".env"):
    with open(".env", "w", encoding="utf-8") as file:
        file.write(
            "VITE_API_URL=http://localhost:5000/api\n"
        )

    print("[FILE] .env")
else:
    print("[SKIP] .env")


# -----------------------------------
# .env.example
# -----------------------------------

if not os.path.exists(".env.example"):
    with open(".env.example", "w", encoding="utf-8") as file:
        file.write(
            "VITE_API_URL=http://localhost:5000/api\n"
        )

    print("[FILE] .env.example")
else:
    print("[SKIP] .env.example")


# -----------------------------------
# Update .gitignore
# -----------------------------------

gitignore_required = [
    ".env",
    ".env.local",
    ".env.development.local",
    ".env.test.local",
    ".env.production.local",
]

gitignore_path = ".gitignore"

if os.path.exists(gitignore_path):

    with open(gitignore_path, "r", encoding="utf-8") as file:
        existing = file.read()

    missing = [
        entry
        for entry in gitignore_required
        if entry not in existing.splitlines()
    ]

    if missing:
        with open(gitignore_path, "a", encoding="utf-8") as file:
            file.write("\n# Environment Variables\n")

            for entry in missing:
                file.write(entry + "\n")

        print("[UPDATE] .gitignore")

    else:
        print("[SKIP] .gitignore already configured")

else:

    with open(gitignore_path, "w", encoding="utf-8") as file:
        file.write("# Environment Variables\n")

        for entry in gitignore_required:
            file.write(entry + "\n")

    print("[FILE] .gitignore")


print("\n--------------------------------")
print("MemoryWeaver structure created!")
print("--------------------------------\n")
# Configure local Git credentials for this repository
Write-Host "Configuring Git credentials..." -ForegroundColor Cyan
git config user.name "saisaurisho"
git config user.email "saisaurish9@gmail.com"

# Initialize Git repository if not already initialized
if (!(Test-Path .git)) {
    Write-Host "Initializing Git repository..." -ForegroundColor Cyan
    git init
    git branch -M maste
} else {
    Write-Host "Git repository already initialized." -ForegroundColor Green
}

# Stage and commit files
Write-Host "Staging files..." -ForegroundColor Cyan
git add .

Write-Host "Committing changes..." -ForegroundColor Cyan
git commit -m "Addeed different themes, sidebar changes, default themes changes"

# Check if GitHub CLI is installed to automate creation
$ghInstalled = Get-Command gh -ErrorAction SilentlyContinue

if ($ghInstalled) {
    Write-Host "GitHub CLI detected. Attempting to create private repository 'MemoryWeaver'..." -ForegroundColor Green
    # This will create a private repository under the authenticated user and push the code
    gh repo create MemoryWeaver --private --source=. --push
} else {
    Write-Host "`n[Action Required] GitHub CLI (gh) is not installed." -ForegroundColor Yellow
    Write-Host "To complete the push, please follow these steps:" -ForegroundColor Yellow
    Write-Host "1. Go to https://github.com/new and create a private repository named 'MemoryWeaver'." -ForegroundColor White
    Write-Host "2. Run the following commands in your terminal:" -ForegroundColor White
    Write-Host "   git remote add origin https://github.com/saisaurisho/MemoryWeaver.git" -ForegroundColor Cyan
    Write-Host "   git push -u origin main" -ForegroundColor Cyan
}

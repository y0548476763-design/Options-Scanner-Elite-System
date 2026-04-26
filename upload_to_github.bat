@echo off
chcp 65001 >nul
echo =========================================
echo 🚀 Push to Options Scanner Elite System
echo =========================================
echo.

:: מעבר לתיקיית הפרויקט
cd /d "%~dp0"

:: בדיקה אם Git מאותחל
if not exist .git (
    echo [!] Initializing Git...
    git init
)

:: הגדרת ה-Remote (החלף את YOUR_USERNAME בשם המשתמש האמיתי שלך)
git remote | findstr /C:"origin" >nul
if %errorlevel% neq 0 (
    echo [1/4] Adding Remote...
    git remote add origin https://github.com/y0548476763-design/Options-Scanner-Elite-System.git
)

echo [2/4] Adding all files...
git add .

echo [3/4] Committing...
set msg="Update Scanner: %date% %time%"
git commit -m %msg%

echo [4/4] Pushing to GitHub...
git branch -M main
git push -u origin main

echo.
echo =========================================
echo ✅ System Updated Successfully!
echo =========================================
pause
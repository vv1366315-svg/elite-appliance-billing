@echo off
title Deploy Elite Appliance Service to Vercel
cd /d "%~dp0"
cls
echo ===================================================================
echo     DEPLOY ELITE APPLIANCE SERVICE TO VERCEL (FREE CLOUD LINK)
echo ===================================================================
echo.
echo   This will generate your permanent link like:
echo   https://elite-appliance-service.vercel.app
echo.
echo   If this is your first time, it will prompt you to log in to Vercel
echo   using your Google, GitHub, or Email account (free).
echo.
echo ===================================================================
echo.
npx vercel --prod
echo.
pause

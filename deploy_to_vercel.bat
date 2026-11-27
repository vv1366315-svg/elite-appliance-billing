@echo off
title Deploy Elite Appliance Service to Vercel
cd /d "%~dp0"
cls
echo ===================================================================
echo     DEPLOY ELITE APPLIANCE SERVICE TO VERCEL (FREE CLOUD LINK)
echo ===================================================================
echo.
echo   Step 1: If not logged in yet, we will log you in to Vercel (free).
echo   Step 2: We will deploy directly to your production URL.
echo.
echo ===================================================================
echo.
echo Logging in to Vercel...
call npx vercel login
echo.
echo Deploying to production...
call npx vercel --prod
echo.
echo ===================================================================
echo   Deployment complete! Copy the link above to use on any device.
echo ===================================================================
echo.
pause

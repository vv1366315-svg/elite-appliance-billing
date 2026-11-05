@echo off
title Elite Appliance Service Billing System
cd /d "%~dp0"
cls
echo ===================================================================
echo     ELITE APPLIANCE SERVICE - BILLING & INVOICING SYSTEM
echo ===================================================================
echo.
echo   [PC Access]:    http://localhost:3000
echo   [Phone Access]: http://10.157.253.220:3000
echo.
echo   * Keep this window open while using the app on your phone.
echo   * Ensure your phone is connected to the same Wi-Fi / Hotspot.
echo.
echo ===================================================================
echo Starting server...
node server.js
pause
